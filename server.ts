import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  checkRateLimit,
  clearFailedAttempts,
  generateShortCode,
  hashPassword,
  isSafeMediaUrl,
  isValidCoordinate,
  isValidDigitString,
  isValidEmail,
  isValidIntRange,
  isValidPrice,
  recordFailedAttempt,
  safeCompareStrings,
  SessionPayload,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/security.ts';
import { DatabaseState, getStore, persistStore, StoredUser } from './server/store.ts';
import type {
  ActivityType,
  AppointmentStatus,
  BeautyProduct,
  BeautyService,
  Establishment,
  PortfolioWork,
  ProductCategory,
  ProfessionalApplication,
  PublicCatalogPayload,
  PurchaseRequestStatus,
  UserRole,
} from './src/types/beautyzone.ts';
import { PRODUCT_CATEGORIES } from './src/types/beautyzone.ts';

dotenv.config();

interface AuthedRequest extends Request {
  session?: SessionPayload;
  currentUser?: StoredUser;
}

const ROOT_ADMIN_EMAIL = 'damianresendiz@beautyzone.mx';
const ROOT_ADMIN_DISPLAY_EMAIL = 'damianResendiz@beautyzone.mx';
const ROOT_ADMIN_PASSWORD_HASH =
  'cf4013b32ed3a3306df9ebdc3fd8df62:4aa598a7378812b13e46bec559b36e846962c9676cf01bc1d0707e7303dfc8e063fcff7ecc75bec363c3eccca00e79b05614824f4e75f1c121fe0183829a4a1b';

function verifyRootAdminCredentials(normalizedEmail: string, password: string): boolean {
  return (
    normalizedEmail === ROOT_ADMIN_EMAIL &&
    verifyPassword(password, ROOT_ADMIN_PASSWORD_HASH)
  );
}

function sanitizeUser(u: StoredUser) {
  const { passwordHash, activationCode, recoveryCode, recoveryExpiresAt, ...rest } = u;
  void passwordHash;
  void activationCode;
  void recoveryCode;
  void recoveryExpiresAt;
  return rest;
}

function generateUniqueEstablishmentIdentifiers(
  db: DatabaseState,
  name: string
): { id: string; publicSlug: string } {
  const existingIds = new Set(db.establishments.map((e) => e.id));
  const existingSlugs = new Set(
    db.establishments.map((e) => e.publicSlug).filter((s): s is string => Boolean(s))
  );

  let id = `est-${crypto.randomUUID().slice(0, 8)}`;
  while (existingIds.has(id)) {
    id = `est-${crypto.randomUUID().slice(0, 8)}`;
  }

  const baseSlug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'estudio';

  let publicSlug = `${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
  while (existingSlugs.has(publicSlug) || existingIds.has(publicSlug)) {
    publicSlug = `${baseSlug}-${crypto.randomBytes(4).toString('hex')}`;
  }

  return { id, publicSlug };
}

function pushNotification(
  db: DatabaseState,
  userId: string,
  title: string,
  body: string,
  category: 'appointment' | 'message' | 'review' | 'purchase' | 'admin' | 'system'
) {
  db.notifications.unshift({
    id: `not-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    title,
    body,
    category,
    read: false,
    createdAt: new Date().toISOString(),
  });
}

function addAudit(
  db: DatabaseState,
  adminId: string,
  adminEmail: string,
  action: string,
  targetAccountOrEntity: string,
  reason: string
) {
  db.auditLogs.unshift({
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    adminId,
    adminEmail,
    action,
    targetAccountOrEntity,
    reason,
    createdAt: new Date().toISOString(),
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const requireAuth = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Sesión no iniciada o token faltante.' });
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifySessionToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Sesión expirada o inválida.' });
    }

    const db = await getStore();
    if (payload.role === 'admin') {
      if (payload.userId === 'admin-root') {
        req.session = payload;
        return next();
      }
      const adminUser = db.users.find(
        (u) => u.id === payload.userId && u.role === 'admin' && u.status === 'active'
      );
      if (!adminUser) {
        return res.status(403).json({
          error: 'Cuenta administrativa suspendida o inactiva.',
        });
      }
      req.session = payload;
      req.currentUser = adminUser;
      return next();
    }

    const user = db.users.find((u) => u.id === payload.userId);
    if (!user || user.status !== 'active') {
      return res.status(403).json({
        error:
          user?.status === 'suspended'
            ? 'Tu cuenta se encuentra suspendida temporalmente.'
            : 'Cuenta no disponible o pendiente de activación.',
      });
    }

    req.session = payload;
    req.currentUser = user;
    return next();
  };

  const requireRole =
    (...roles: UserRole[]) =>
    (req: AuthedRequest, res: Response, next: NextFunction) => {
      if (!req.session || !roles.includes(req.session.role)) {
        return res.status(403).json({ error: 'No tienes permisos para realizar esta acción.' });
      }
      return next();
    };

  const requireRootAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.session || req.session.role !== 'admin' || req.session.userId !== 'admin-root') {
      return res.status(403).json({
        error: 'Solo el administrador principal (Admin1) puede administrar cuentas de administrador.',
      });
    }
    return next();
  };

  const requireAdminWritePermission = (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.session || req.session.role !== 'admin') {
      return res.status(403).json({ error: 'No tienes permisos para realizar esta acción.' });
    }
    if (req.session.userId === 'admin-root') {
      return next();
    }
    if (!req.currentUser || req.currentUser.adminCanModify !== true) {
      return res.status(403).json({
        error:
          'Tu cuenta administrativa tiene acceso únicamente visual. Solicita autorización a Admin1 para realizar modificaciones.',
      });
    }
    return next();
  };

  // Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public Catalog (filtered: active establishments, verified pros, published services/products, non-hidden portfolio/reviews)
  app.get('/api/catalog', async (_req, res) => {
    const db = await getStore();
    let migratedSlug = false;
    for (const est of db.establishments) {
      if (!est.publicSlug) {
        est.publicSlug = generateUniqueEstablishmentIdentifiers(db, est.name).publicSlug;
        migratedSlug = true;
      }
    }
    if (migratedSlug) {
      await persistStore(db);
    }

    const activeProUserIds = new Set(
      db.users
        .filter((u) => u.role === 'professional' && u.status !== 'suspended' && u.status !== 'deleted')
        .map((u) => u.id)
    );
    const visibleProfessionals = db.professionals.filter((p) => activeProUserIds.has(p.userId));
    const visibleProIds = new Set(visibleProfessionals.map((p) => p.id));

    const payload: PublicCatalogPayload = {
      categories: db.categories.filter((c) => c.approved),
      establishments: db.establishments.filter((e) => e.status === 'active'),
      professionals: visibleProfessionals,
      services: db.services.filter((s) => s.published && visibleProIds.has(s.professionalId)),
      portfolio: db.portfolio.filter((w) => !w.hiddenByAdmin && visibleProIds.has(w.professionalId)),
      products: db.products.filter((p) => p.published && visibleProIds.has(p.professionalId)),
      reviews: db.reviews.filter((r) => !r.hiddenByAdmin && visibleProIds.has(r.professionalId)),
    };
    res.json(payload);
  });

  // Public Permanent Establishment Profile (for QR scans & direct links, independent of login)
  app.get('/api/public/establishments/:identifier', async (req, res) => {
    const identifier = String(req.params.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ error: 'Identificador de establecimiento inválido.' });
    }
    const db = await getStore();
    const est = db.establishments.find(
      (e) => (e.publicSlug === identifier || e.id === identifier) && e.status === 'active'
    );
    if (!est) {
      return res.status(404).json({ error: 'Establecimiento no encontrado o temporalmente oculto.' });
    }

    const activeProUserIds = new Set(
      db.users
        .filter((u) => u.role === 'professional' && u.status !== 'suspended' && u.status !== 'deleted')
        .map((u) => u.id)
    );
    const linkedProfessionals = db.professionals.filter(
      (p) => p.establishmentId === est.id && activeProUserIds.has(p.userId)
    );
    const proIds = new Set(linkedProfessionals.map((p) => p.id));

    return res.json({
      establishment: est,
      professionals: linkedProfessionals,
      services: db.services.filter(
        (s) => s.published && (s.establishmentId === est.id || proIds.has(s.professionalId))
      ),
      portfolio: db.portfolio.filter((w) => !w.hiddenByAdmin && proIds.has(w.professionalId)),
      products: db.products.filter((p) => p.published && proIds.has(p.professionalId)),
      reviews: db.reviews.filter((r) => !r.hiddenByAdmin && proIds.has(r.professionalId)),
    });
  });

  // Auth status
  app.get('/api/auth/status', async (_req, res) => {
    res.json({
      adminConfigured: true,
      usingEnvAdmin: false,
    });
  });

  // Admin creation from the login screen is disabled; only Admin1 can create secondary admins inside the Admin panel.
  app.post('/api/auth/admin/claim', async (_req, res) => {
    return res.status(403).json({
      error:
        'El registro de administradores desde el inicio de sesión está deshabilitado. Ingresa como Administrador 1.',
    });
  });

  // Unified Login (Client, Professional, Admin1, and Admin1-created Admins)
  app.post('/api/auth/login', async (req, res) => {
    const { email, password, asAdmin } = req.body ?? {};
    if (!isValidEmail(email) || typeof password !== 'string' || !password) {
      return res.status(400).json({ error: 'Ingresa correo electrónico y contraseña válidos.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const rateKey = `${req.ip || 'unknown'}:${normalizedEmail}`;
    const rateCheck = checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: `Demasiados intentos fallidos. Intenta de nuevo en ${rateCheck.retryAfterSec} segundos.`,
      });
    }

    const db = await getStore();

    // Check Root Admin (Admin1) first whenever email matches ROOT_ADMIN_EMAIL or asAdmin is true
    if (asAdmin || normalizedEmail === ROOT_ADMIN_EMAIL) {
      if (normalizedEmail === ROOT_ADMIN_EMAIL) {
        if (!verifyRootAdminCredentials(normalizedEmail, password)) {
          recordFailedAttempt(rateKey);
          return res.status(401).json({ error: 'Credenciales administrativas incorrectas.' });
        }
        clearFailedAttempts(rateKey);
        const token = signSessionToken({
          userId: 'admin-root',
          email: ROOT_ADMIN_DISPLAY_EMAIL,
          role: 'admin',
        });
        return res.json({
          token,
          user: {
            id: 'admin-root',
            email: ROOT_ADMIN_DISPLAY_EMAIL,
            fullName: 'Administrador Principal (Admin1)',
            role: 'admin' as UserRole,
            isRootAdmin: true,
            adminCanModify: true,
            status: 'active',
            phone: '0000000000',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        });
      }

      // Check secondary admin accounts created by Admin1
      const secondaryAdmin = db.users.find(
        (u) => u.email.toLowerCase() === normalizedEmail && u.role === 'admin'
      );
      if (!secondaryAdmin) {
        recordFailedAttempt(rateKey);
        return res.status(401).json({ error: 'Credenciales administrativas incorrectas.' });
      }
      if (secondaryAdmin.status === 'suspended') {
        return res.status(403).json({
          error: `Tu cuenta administrativa está suspendida.${
            secondaryAdmin.suspensionReason ? ` Motivo: ${secondaryAdmin.suspensionReason}` : ''
          }`,
        });
      }
      if (secondaryAdmin.status !== 'active') {
        return res.status(403).json({ error: 'Esta cuenta administrativa no está activa.' });
      }
      if (!secondaryAdmin.passwordHash || !verifyPassword(password, secondaryAdmin.passwordHash)) {
        recordFailedAttempt(rateKey);
        return res.status(401).json({ error: 'Credenciales administrativas incorrectas.' });
      }

      clearFailedAttempts(rateKey);
      const token = signSessionToken({
        userId: secondaryAdmin.id,
        email: secondaryAdmin.email,
        role: 'admin',
      });
      return res.json({
        token,
        user: {
          ...sanitizeUser(secondaryAdmin),
          isRootAdmin: false,
          adminCanModify: Boolean(secondaryAdmin.adminCanModify),
        },
      });
    }

    // Standard Client / Professional / Secondary Admin login
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user) {
      recordFailedAttempt(rateKey);
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    if (user.status === 'pending_activation') {
      return res.status(403).json({
        error:
          'Tu cuenta aún no ha sido activada. Usa la pestaña "Activar cuenta" con tu código de invitación o aprobación.',
      });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({
        error: `Tu cuenta está suspendida.${user.suspensionReason ? ` Motivo: ${user.suspensionReason}` : ''}`,
      });
    }
    if (user.status === 'deleted') {
      return res.status(403).json({ error: 'Esta cuenta ya no está activa.' });
    }

    if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      recordFailedAttempt(rateKey);
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    clearFailedAttempts(rateKey);
    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    const professionalProfile =
      user.role === 'professional' ? db.professionals.find((p) => p.userId === user.id) : undefined;

    return res.json({
      token,
      user: {
        ...sanitizeUser(user),
        ...(user.role === 'admin'
          ? { isRootAdmin: false, adminCanModify: Boolean(user.adminCanModify) }
          : {}),
      },
      professionalProfile,
    });
  });

  // Public Client-Only Self Registration (professionals must submit an application to admins)
  app.post('/api/auth/register-client', async (req, res) => {
    const { fullName, email, phone, password, city, postalCode } = req.body ?? {};
    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      return res.status(400).json({ error: 'Ingresa tu nombre completo.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
    }
    if (!isValidDigitString(phone, 10, 10)) {
      return res.status(400).json({
        error: 'Teléfono inválido: debe contener exactamente 10 dígitos numéricos.',
      });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'La contraseña debe tener entre 8 y 128 caracteres.' });
    }
    if (postalCode && !isValidDigitString(String(postalCode), 4, 10)) {
      return res.status(400).json({ error: 'Código postal inválido (solo dígitos).' });
    }

    const db = await getStore();
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail === ROOT_ADMIN_EMAIL) {
      return res.status(409).json({ error: 'Este correo está reservado para administración.' });
    }
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail && u.status !== 'deleted')) {
      return res.status(409).json({ error: 'Ya existe una cuenta registrada con este correo.' });
    }

    const newClient: StoredUser = {
      id: `usr-cli-${crypto.randomUUID().slice(0, 8)}`,
      email: normalizedEmail,
      fullName: fullName.trim(),
      role: 'client',
      status: 'active',
      phone: phone.trim(),
      city: city ? String(city).trim() : undefined,
      postalCode: postalCode ? String(postalCode).trim() : undefined,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    db.users.unshift(newClient);
    await persistStore(db);

    const token = signSessionToken({
      userId: newClient.id,
      email: newClient.email,
      role: 'client',
    });

    res.status(201).json({
      token,
      user: sanitizeUser(newClient),
    });
  });

  // Activate account (Approved Professional with Admin access code)
  app.post('/api/auth/activate', async (req, res) => {
    const { email, activationCode, password } = req.body ?? {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Correo electrónico inválido.' });
    }
    if (typeof activationCode !== 'string' || activationCode.trim().length < 4) {
      return res.status(400).json({ error: 'Ingresa el código de activación recibido.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Define una contraseña segura de al menos 8 caracteres.' });
    }

    const db = await getStore();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || user.status === 'deleted' || user.status === 'suspended') {
      return res.status(404).json({ error: 'No encontramos una cuenta habilitada para activar con ese correo.' });
    }
    if (!user.activationCode || !safeCompareStrings(activationCode.trim().toUpperCase(), user.activationCode)) {
      return res.status(400).json({ error: 'El código de activación es incorrecto o ya fue utilizado.' });
    }

    user.passwordHash = hashPassword(password);
    user.status = 'active';
    delete user.activationCode;
    await persistStore(db);

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });
    const professionalProfile =
      user.role === 'professional' ? db.professionals.find((p) => p.userId === user.id) : undefined;

    res.json({
      token,
      user: sanitizeUser(user),
      professionalProfile,
    });
  });

  // Password recovery request & reset
  app.post('/api/auth/recover-request', async (req, res) => {
    const { email } = req.body ?? {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Correo electrónico inválido.' });
    }
    const db = await getStore();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || user.status !== 'active') {
      return res.json({
        ok: true,
        message: 'Si el correo corresponde a una cuenta activa, se generó un código de recuperación.',
      });
    }
    const code = generateShortCode();
    user.recoveryCode = code;
    user.recoveryExpiresAt = Date.now() + 15 * 60 * 1000;
    await persistStore(db);

    pushNotification(
      db,
      user.id,
      'Código de recuperación de contraseña',
      `Tu código temporal es ${code} (válido por 15 minutos).`,
      'system'
    );
    await persistStore(db);

    res.json({
      ok: true,
      message: 'Código de recuperación generado. Revisa tus notificaciones o el aviso en pantalla.',
      previewCode: code,
    });
  });

  app.post('/api/auth/recover-reset', async (req, res) => {
    const { email, code, newPassword } = req.body ?? {};
    if (!isValidEmail(email) || typeof code !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Datos incompletos para restablecer contraseña.' });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    }
    const db = await getStore();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (
      !user ||
      !user.recoveryCode ||
      !user.recoveryExpiresAt ||
      user.recoveryExpiresAt < Date.now() ||
      !safeCompareStrings(code.trim().toUpperCase(), user.recoveryCode)
    ) {
      return res.status(400).json({ error: 'Código de recuperación inválido o expirado.' });
    }
    user.passwordHash = hashPassword(newPassword);
    delete user.recoveryCode;
    delete user.recoveryExpiresAt;
    await persistStore(db);
    res.json({ ok: true, message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' });
  });

  // Public Professional Application Submission (Section 5)
  app.post('/api/applications', async (req, res) => {
    const b = req.body ?? {};
    if (typeof b.fullName !== 'string' || b.fullName.trim().length < 3) {
      return res.status(400).json({ error: 'Nombre completo requerido.' });
    }
    if (!isValidEmail(b.email)) {
      return res.status(400).json({ error: 'Correo electrónico inválido.' });
    }
    if (!isValidDigitString(b.phone, 10, 10)) {
      return res.status(400).json({
        error: 'Teléfono inválido: debe contener exactamente 10 dígitos numéricos.',
      });
    }
    if (!isValidIntRange(Number(b.age), 18, 99)) {
      return res.status(400).json({ error: 'La edad debe ser un número entero entre 18 y 99.' });
    }
    if (!isValidIntRange(Number(b.yearsExperience), 0, 70)) {
      return res.status(400).json({ error: 'Años de experiencia debe ser un número entero válido.' });
    }
    if (!isValidDigitString(b.postalCode, 4, 10)) {
      return res.status(400).json({ error: 'El código postal debe contener únicamente dígitos.' });
    }
    const lat = Number(b.latitude ?? 19.4326);
    const lng = Number(b.longitude ?? -99.1332);
    if (!isValidCoordinate(lat, -90, 90) || !isValidCoordinate(lng, -180, 180)) {
      return res.status(400).json({ error: 'Coordenadas geográficas inválidas.' });
    }
    if (!b.officialIdDocName || !b.officialIdDocNumber) {
      return res.status(400).json({ error: 'Documento oficial de identidad requerido.' });
    }
    const validActivityTypes: ActivityType[] = [
      'own_establishment',
      'third_party_establishment',
      'independent',
      'home_service',
    ];
    if (!validActivityTypes.includes(b.activityType)) {
      return res.status(400).json({ error: 'Tipo de actividad inválido.' });
    }

    const db = await getStore();
    const normalizedAppEmail = b.email.trim().toLowerCase();
    if (normalizedAppEmail === ROOT_ADMIN_EMAIL) {
      return res.status(409).json({ error: 'Este correo está reservado para administración.' });
    }
    const existingApp = db.applications.find(
      (a) => a.email.toLowerCase() === normalizedAppEmail && a.status !== 'rejected'
    );
    if (existingApp) {
      return res.status(409).json({ error: 'Ya existe una solicitud registrada con este correo.' });
    }

    const now = new Date().toISOString();
    const appRecord: ProfessionalApplication = {
      id: `app-${crypto.randomUUID().slice(0, 8)}`,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      fullName: b.fullName.trim(),
      birthDate: String(b.birthDate || '1995-01-01'),
      age: Number(b.age),
      email: b.email.trim().toLowerCase(),
      phone: b.phone.trim(),
      residence: String(b.residence || '').trim(),
      profilePhotoUrl: isSafeMediaUrl(b.profilePhotoUrl) ? b.profilePhotoUrl : '',
      officialIdDocName: String(b.officialIdDocName).trim(),
      officialIdDocNumber: String(b.officialIdDocNumber).trim(),
      commercialName: String(b.commercialName || b.fullName).trim(),
      experienceSummary: String(b.experienceSummary || '').trim(),
      yearsExperience: Number(b.yearsExperience),
      specialties: Array.isArray(b.specialties) ? b.specialties.map(String).slice(0, 15) : [],
      customSpecialty: b.customSpecialty ? String(b.customSpecialty).trim() : undefined,
      customSpecialtyDescription: b.customSpecialtyDescription
        ? String(b.customSpecialtyDescription).trim()
        : undefined,
      offeredServicesSummary: String(b.offeredServicesSummary || '').trim(),
      certificatesSummary: b.certificatesSummary ? String(b.certificatesSummary).trim() : undefined,
      professionalLicense: b.professionalLicense ? String(b.professionalLicense).trim() : undefined,
      previousWorkPhotos: Array.isArray(b.previousWorkPhotos)
        ? b.previousWorkPhotos.filter(isSafeMediaUrl).slice(0, 6)
        : [],
      establishmentName: String(b.establishmentName || 'Estudio Independiente').trim(),
      establishmentAddress: String(b.establishmentAddress || '').trim(),
      postalCode: b.postalCode.trim(),
      latitude: lat,
      longitude: lng,
      establishmentPhotos: Array.isArray(b.establishmentPhotos)
        ? b.establishmentPhotos.filter(isSafeMediaUrl).slice(0, 4)
        : [],
      scheduleSummary: String(b.scheduleSummary || 'Martes a Sábado · 10:00 – 19:00').trim(),
      activityType: b.activityType,
    };

    db.applications.unshift(appRecord);
    if (appRecord.customSpecialty) {
      const customName = appRecord.customSpecialty.trim();
      const exists = db.categories.some((c) => c.name.toLowerCase() === customName.toLowerCase());
      if (!exists && customName.length >= 2) {
        db.categories.push({
          id: `cat-${crypto.randomUUID().slice(0, 8)}`,
          name: customName,
          subcategories: [customName],
          approved: false,
          requestedByProId: appRecord.id,
        });
      }
    }
    pushNotification(
      db,
      'admin-root',
      'Nueva solicitud profesional',
      `${appRecord.fullName} envió su solicitud para ${appRecord.commercialName}.`,
      'admin'
    );
    await persistStore(db);

    res.status(201).json({
      ok: true,
      applicationId: appRecord.id,
      message:
        'Solicitud enviada correctamente. El equipo administrativo revisará tu información antes de habilitar tu cuenta.',
    });
  });

  // Current authenticated user profile
  app.get('/api/me', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    if (req.session!.role === 'admin') {
      if (req.session!.userId === 'admin-root') {
        return res.json({
          user: {
            id: 'admin-root',
            email: ROOT_ADMIN_DISPLAY_EMAIL,
            fullName: 'Administrador Principal (Admin1)',
            role: 'admin',
            isRootAdmin: true,
            adminCanModify: true,
            status: 'active',
            phone: '0000000000',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        });
      }
      return res.json({
        user: {
          ...sanitizeUser(req.currentUser!),
          isRootAdmin: false,
          adminCanModify: Boolean(req.currentUser!.adminCanModify),
        },
      });
    }
    const user = req.currentUser!;
    const professionalProfile =
      user.role === 'professional' ? db.professionals.find((p) => p.userId === user.id) : undefined;
    return res.json({ user: sanitizeUser(user), professionalProfile });
  });

  app.patch('/api/me', requireAuth, async (req: AuthedRequest, res) => {
    if (req.session!.role === 'admin') {
      return res.status(400).json({ error: 'Perfil administrativo gestionado por entorno o configuración inicial.' });
    }
    const db = await getStore();
    const user = db.users.find((u) => u.id === req.session!.userId);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });

    const b = req.body ?? {};
    if (b.fullName !== undefined) {
      if (typeof b.fullName !== 'string' || b.fullName.trim().length < 2) {
        return res.status(400).json({ error: 'Nombre completo inválido.' });
      }
      user.fullName = b.fullName.trim();
    }
    if (b.phone !== undefined) {
      if (!isValidDigitString(b.phone, 10, 10)) {
        return res.status(400).json({
          error: 'Teléfono inválido: debe contener exactamente 10 dígitos numéricos.',
        });
      }
      user.phone = b.phone.trim();
    }
    if (b.postalCode !== undefined && b.postalCode !== '') {
      if (!isValidDigitString(b.postalCode, 4, 10)) {
        return res.status(400).json({ error: 'Código postal inválido: usa únicamente dígitos.' });
      }
      user.postalCode = b.postalCode.trim();
    }
    if (b.city !== undefined) user.city = String(b.city).trim();
    if (b.avatarUrl !== undefined && isSafeMediaUrl(b.avatarUrl)) {
      user.avatarUrl = b.avatarUrl;
    }

    let professionalProfile =
      user.role === 'professional' ? db.professionals.find((p) => p.userId === user.id) : undefined;
    if (professionalProfile) {
      if (b.commercialName !== undefined) professionalProfile.commercialName = String(b.commercialName).trim();
      if (b.bio !== undefined) professionalProfile.bio = String(b.bio).trim();
      if (b.scheduleSummary !== undefined) professionalProfile.scheduleSummary = String(b.scheduleSummary).trim();
      if (b.locationLabel !== undefined) professionalProfile.locationLabel = String(b.locationLabel).trim();
      if (Array.isArray(b.specialties)) professionalProfile.specialties = b.specialties.map(String).slice(0, 20);
      if (b.yearsExperience !== undefined && isValidIntRange(Number(b.yearsExperience), 0, 70)) {
        professionalProfile.yearsExperience = Number(b.yearsExperience);
      }
      if (b.avatarUrl !== undefined && isSafeMediaUrl(b.avatarUrl)) {
        professionalProfile.avatarUrl = b.avatarUrl;
      }
      professionalProfile.fullName = user.fullName;
    }

    await persistStore(db);
    res.json({ user: sanitizeUser(user), professionalProfile });
  });

  // Appointments (Client & Professional)
  app.get('/api/appointments', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    if (req.session!.role === 'admin') {
      return res.json(db.appointments);
    }
    if (req.session!.role === 'client') {
      return res.json(db.appointments.filter((a) => a.clientId === req.session!.userId));
    }
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    if (!pro) return res.json([]);
    return res.json(db.appointments.filter((a) => a.professionalId === pro.id));
  });

  app.post('/api/appointments', requireAuth, requireRole('client'), async (req: AuthedRequest, res) => {
    const { professionalId, serviceId, date, time, notes } = req.body ?? {};
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Fecha inválida (formato YYYY-MM-DD).' });
    }
    if (typeof time !== 'string' || !/^\d{2}:\d{2}$/.test(time)) {
      return res.status(400).json({ error: 'Horario inválido (formato HH:mm).' });
    }

    const db = await getStore();
    const pro = db.professionals.find((p) => p.id === professionalId);
    const service = db.services.find((s) => s.id === serviceId && s.professionalId === professionalId && s.published);
    if (!pro || !service || !service.available) {
      return res.status(404).json({ error: 'Profesional o servicio no disponible.' });
    }

    // Check rest day & blocked slots
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (pro.restDays.includes(weekday)) {
      return res.status(400).json({ error: 'El profesional no labora en la fecha seleccionada.' });
    }
    if (pro.blockedSlots.some((b) => b.date === date && b.time === time)) {
      return res.status(409).json({ error: 'Este horario fue bloqueado por el profesional.' });
    }

    // Prevent duplicate / overlapping booking for same pro, date, time
    const conflict = db.appointments.some(
      (a) =>
        a.professionalId === pro.id &&
        a.date === date &&
        a.time === time &&
        ['pending', 'confirmed', 'proposed'].includes(a.status)
    );
    if (conflict) {
      return res.status(409).json({ error: 'Este horario ya está ocupado o reservado. Elige otro horario disponible.' });
    }

    const client = req.currentUser!;
    const now = new Date().toISOString();
    const apt = {
      id: `apt-${crypto.randomUUID().slice(0, 8)}`,
      clientId: client.id,
      clientName: client.fullName,
      professionalId: pro.id,
      professionalName: pro.fullName,
      establishmentId: pro.establishmentId,
      establishmentName: pro.establishmentName,
      serviceId: service.id,
      serviceName: service.name,
      price: service.price,
      requiresValuation: service.requiresValuation,
      durationMinutes: service.durationMinutes,
      date,
      time,
      status: 'pending' as AppointmentStatus,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 400) : undefined,
      createdAt: now,
      updatedAt: now,
    };

    db.appointments.unshift(apt);
    pushNotification(
      db,
      pro.userId,
      'Nueva solicitud de cita',
      `${client.fullName} solicitó ${service.name} para el ${date} a las ${time}.`,
      'appointment'
    );
    await persistStore(db);
    res.status(201).json(apt);
  });

  app.patch('/api/appointments/:id', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const apt = db.appointments.find((a) => a.id === req.params.id);
    if (!apt) return res.status(404).json({ error: 'Cita no encontrada.' });

    const { action, proposedDate, proposedTime, proposalNote } = req.body ?? {};
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const isClientOwner = req.session!.role === 'client' && apt.clientId === req.session!.userId;
    const isProOwner = req.session!.role === 'professional' && pro && apt.professionalId === pro.id;

    if (!isClientOwner && !isProOwner && req.session!.role !== 'admin') {
      return res.status(403).json({ error: 'No autorizado para modificar esta cita.' });
    }

    if (isProOwner || req.session!.role === 'admin') {
      if (action === 'confirm') {
        const conflict = db.appointments.some(
          (other) =>
            other.id !== apt.id &&
            other.professionalId === apt.professionalId &&
            other.date === apt.date &&
            other.time === apt.time &&
            other.status === 'confirmed'
        );
        if (conflict) {
          return res.status(409).json({ error: 'Ya tienes una cita confirmada en ese mismo horario.' });
        }
        apt.status = 'confirmed';
        pushNotification(
          db,
          apt.clientId,
          'Cita aceptada',
          `${apt.professionalName} confirmó tu cita de ${apt.serviceName} (${apt.date} ${apt.time}).`,
          'appointment'
        );
      } else if (action === 'propose') {
        if (!proposedDate || !proposedTime) {
          return res.status(400).json({ error: 'Indica nueva fecha y horario propuesto.' });
        }
        const conflict = db.appointments.some(
          (other) =>
            other.id !== apt.id &&
            other.professionalId === apt.professionalId &&
            other.date === proposedDate &&
            other.time === proposedTime &&
            other.status === 'confirmed'
        );
        if (conflict) {
          return res.status(409).json({ error: 'El horario propuesto ya está confirmado con otro cliente.' });
        }
        apt.status = 'proposed';
        apt.proposedDate = String(proposedDate);
        apt.proposedTime = String(proposedTime);
        apt.proposalNote = typeof proposalNote === 'string' ? proposalNote.trim() : undefined;
        pushNotification(
          db,
          apt.clientId,
          'Propuesta de nuevo horario',
          `${apt.professionalName} propone cambiar tu cita al ${apt.proposedDate} a las ${apt.proposedTime}.`,
          'appointment'
        );
      } else if (action === 'reject') {
        apt.status = 'rejected';
        pushNotification(
          db,
          apt.clientId,
          'Cita rechazada',
          `${apt.professionalName} no pudo aceptar la solicitud de ${apt.serviceName}.`,
          'appointment'
        );
      } else if (action === 'complete') {
        apt.status = 'completed';
        pushNotification(
          db,
          apt.clientId,
          'Cita completada — Evalúa tu experiencia',
          `Ya puedes calificar tu cita de ${apt.serviceName} con ${apt.professionalName}.`,
          'review'
        );
      } else if (action === 'no_show') {
        apt.status = 'no_show';
      } else if (action === 'cancel') {
        apt.status = 'cancelled';
        pushNotification(
          db,
          apt.clientId,
          'Cita cancelada',
          `La cita de ${apt.serviceName} (${apt.date}) fue cancelada.`,
          'appointment'
        );
      } else {
        return res.status(400).json({ error: 'Acción no válida.' });
      }
    } else if (isClientOwner) {
      if (action === 'accept_proposal' && apt.status === 'proposed' && apt.proposedDate && apt.proposedTime) {
        const conflict = db.appointments.some(
          (other) =>
            other.id !== apt.id &&
            other.professionalId === apt.professionalId &&
            other.date === apt.proposedDate &&
            other.time === apt.proposedTime &&
            other.status === 'confirmed'
        );
        if (conflict) {
          return res.status(409).json({ error: 'El horario propuesto ya no está disponible.' });
        }
        apt.date = apt.proposedDate;
        apt.time = apt.proposedTime;
        apt.proposedDate = undefined;
        apt.proposedTime = undefined;
        apt.status = 'confirmed';
        const targetPro = db.professionals.find((p) => p.id === apt.professionalId);
        if (targetPro) {
          pushNotification(
            db,
            targetPro.userId,
            'Propuesta aceptada por cliente',
            `${apt.clientName} aceptó el nuevo horario (${apt.date} ${apt.time}).`,
            'appointment'
          );
        }
      } else if (action === 'cancel') {
        apt.status = 'cancelled';
        const targetPro = db.professionals.find((p) => p.id === apt.professionalId);
        if (targetPro) {
          pushNotification(
            db,
            targetPro.userId,
            'Cita cancelada por el cliente',
            `${apt.clientName} canceló su cita de ${apt.serviceName} (${apt.date}).`,
            'appointment'
          );
        }
      } else {
        return res.status(400).json({ error: 'Acción no permitida para el estado actual de la cita.' });
      }
    }

    apt.updatedAt = new Date().toISOString();
    await persistStore(db);
    res.json(apt);
  });

  // Reviews (1 per completed appointment, rating int 1..5)
  app.post('/api/reviews', requireAuth, requireRole('client'), async (req: AuthedRequest, res) => {
    const { appointmentId, rating, comment } = req.body ?? {};
    const parsedRating = Number(rating);
    if (!isValidIntRange(parsedRating, 1, 5)) {
      return res.status(400).json({ error: 'La calificación debe ser un número entero del 1 al 5.' });
    }
    if (typeof comment !== 'string' || comment.trim().length < 5) {
      return res.status(400).json({ error: 'Escribe una opinión de al menos 5 caracteres.' });
    }

    const db = await getStore();
    const apt = db.appointments.find((a) => a.id === appointmentId && a.clientId === req.session!.userId);
    if (!apt) return res.status(404).json({ error: 'Cita no encontrada.' });
    if (apt.status !== 'completed') {
      return res.status(400).json({ error: 'Solo puedes calificar citas completadas.' });
    }
    if (db.reviews.some((r) => r.appointmentId === apt.id)) {
      return res.status(409).json({ error: 'Esta cita ya fue evaluada.' });
    }

    const review = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      appointmentId: apt.id,
      clientId: apt.clientId,
      clientName: apt.clientName,
      professionalId: apt.professionalId,
      serviceName: apt.serviceName,
      rating: parsedRating,
      comment: comment.trim().slice(0, 600),
      createdAt: new Date().toISOString(),
    };

    db.reviews.unshift(review);
    const pro = db.professionals.find((p) => p.id === apt.professionalId);
    if (pro) {
      pushNotification(
        db,
        pro.userId,
        'Nueva calificación verificada',
        `${apt.clientName} te calificó con ${parsedRating}/5 estrellas en ${apt.serviceName}.`,
        'review'
      );
    }
    await persistStore(db);
    res.status(201).json(review);
  });

  // Purchase Requests (Section 14)
  app.get('/api/purchase-requests', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    if (req.session!.role === 'admin') return res.json(db.purchaseRequests);
    if (req.session!.role === 'client') {
      return res.json(db.purchaseRequests.filter((p) => p.clientId === req.session!.userId));
    }
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    return res.json(pro ? db.purchaseRequests.filter((p) => p.professionalId === pro.id) : []);
  });

  app.post('/api/purchase-requests', requireAuth, requireRole('client'), async (req: AuthedRequest, res) => {
    const { productId, quantity, selectedVariant, note } = req.body ?? {};
    const qty = Number(quantity);
    if (!isValidIntRange(qty, 1, 999)) {
      return res.status(400).json({ error: 'La cantidad debe ser un número entero positivo.' });
    }

    const db = await getStore();
    const product = db.products.find((p) => p.id === productId && p.published);
    if (!product) return res.status(404).json({ error: 'Producto no disponible.' });
    if (product.stock < qty) {
      return res.status(400).json({ error: `Existencias insuficientes (${product.stock} disponibles).` });
    }
    const pro = db.professionals.find((p) => p.id === product.professionalId);
    if (!pro) return res.status(404).json({ error: 'Profesional no encontrado.' });

    const client = req.currentUser!;
    const requestRecord = {
      id: `pur-${crypto.randomUUID().slice(0, 8)}`,
      clientId: client.id,
      clientName: client.fullName,
      professionalId: pro.id,
      professionalName: pro.fullName,
      productId: product.id,
      productName: product.name,
      unitPrice: product.price,
      quantity: qty,
      selectedVariant: typeof selectedVariant === 'string' ? selectedVariant : undefined,
      note: typeof note === 'string' ? note.trim().slice(0, 300) : undefined,
      status: 'pending' as PurchaseRequestStatus,
      createdAt: new Date().toISOString(),
    };

    db.purchaseRequests.unshift(requestRecord);
    pushNotification(
      db,
      pro.userId,
      'Nueva solicitud de compra',
      `${client.fullName} solicita ${qty}x ${product.name}. Confirma disponibilidad y coordina entrega por mensajería.`,
      'purchase'
    );
    await persistStore(db);
    res.status(201).json(requestRecord);
  });

  app.patch('/api/purchase-requests/:id', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const { status } = req.body ?? {};
    if (!['confirmed', 'rejected', 'completed'].includes(status)) {
      return res.status(400).json({ error: 'Estado de solicitud inválido.' });
    }
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const pr = db.purchaseRequests.find((r) => r.id === req.params.id && pro && r.professionalId === pro.id);
    if (!pr) return res.status(404).json({ error: 'Solicitud de compra no encontrada.' });

    if (status === 'confirmed' && pr.status === 'pending') {
      const product = db.products.find((p) => p.id === pr.productId);
      if (product && product.stock >= pr.quantity) {
        product.stock -= pr.quantity;
      }
    }
    pr.status = status;
    pushNotification(
      db,
      pr.clientId,
      status === 'confirmed'
        ? 'Disponibilidad de producto confirmada'
        : status === 'completed'
        ? 'Compra completada'
        : 'Solicitud de compra rechazada',
      `${pr.professionalName} actualizó tu solicitud de ${pr.productName} a "${status}".`,
      'purchase'
    );
    await persistStore(db);
    res.json(pr);
  });

  // Messaging Directory & Threads (Cliente↔Profesional, Cliente↔Cliente, Profesional↔Profesional)
  app.get('/api/directory', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const myBlocks = new Set(
      db.blocks.filter((b) => b.blockerId === req.session!.userId).map((b) => b.blockedUserId)
    );
    const peers = db.users
      .filter((u) => u.id !== req.session!.userId && u.status !== 'suspended' && u.status !== 'deleted')
      .map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        avatarUrl: u.avatarUrl,
        blocked: myBlocks.has(u.id),
      }));
    res.json(peers);
  });

  app.get('/api/messages', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const uid = req.session!.userId;
    const msgs = db.messages.filter((m) => m.senderId === uid || m.recipientId === uid);
    res.json(msgs);
  });

  app.post('/api/messages', requireAuth, async (req: AuthedRequest, res) => {
    const { recipientId, text, photoUrl } = req.body ?? {};
    if (typeof recipientId !== 'string' || !recipientId) {
      return res.status(400).json({ error: 'Destinatario requerido.' });
    }
    const cleanText = typeof text === 'string' ? text.trim() : '';
    const hasPhoto = photoUrl && isSafeMediaUrl(photoUrl);
    if (!cleanText && !hasPhoto) {
      return res.status(400).json({ error: 'Escribe un mensaje o adjunta una fotografía válida.' });
    }

    const db = await getStore();
    const sender = req.currentUser;
    const recipient = db.users.find((u) => u.id === recipientId && u.status !== 'deleted');
    if (!recipient) return res.status(404).json({ error: 'Usuario destinatario no encontrado.' });

    const isBlocked = db.blocks.some(
      (b) =>
        (b.blockerId === req.session!.userId && b.blockedUserId === recipientId) ||
        (b.blockerId === recipientId && b.blockedUserId === req.session!.userId)
    );
    if (isBlocked) {
      return res.status(403).json({ error: 'No es posible enviar mensajes porque existe un bloqueo entre usuarios.' });
    }

    const sortedPair = [req.session!.userId, recipient.id].sort().join('__');
    const msg = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      conversationId: sortedPair,
      senderId: req.session!.userId,
      senderName: sender?.fullName || 'Administrador BEAUTY ZONE',
      senderRole: req.session!.role,
      recipientId: recipient.id,
      recipientName: recipient.fullName,
      recipientRole: recipient.role,
      text: cleanText.slice(0, 1200),
      photoUrl: hasPhoto ? photoUrl : undefined,
      createdAt: new Date().toISOString(),
    };

    db.messages.push(msg);
    pushNotification(
      db,
      recipient.id,
      `Nuevo mensaje de ${msg.senderName}`,
      cleanText ? cleanText.slice(0, 90) : 'Envió una fotografía.',
      'message'
    );
    await persistStore(db);
    res.status(201).json(msg);
  });

  app.patch('/api/messages/read', requireAuth, async (req: AuthedRequest, res) => {
    const { conversationId } = req.body ?? {};
    const db = await getStore();
    const now = new Date().toISOString();
    let changed = false;
    for (const m of db.messages) {
      if (m.conversationId === conversationId && m.recipientId === req.session!.userId && !m.readAt) {
        m.readAt = now;
        changed = true;
      }
    }
    if (changed) await persistStore(db);
    res.json({ ok: true });
  });

  // Blocks & Reports (Section 11 & 15)
  app.get('/api/blocks', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    res.json(db.blocks.filter((b) => b.blockerId === req.session!.userId));
  });

  app.post('/api/blocks', requireAuth, async (req: AuthedRequest, res) => {
    const { targetUserId } = req.body ?? {};
    if (typeof targetUserId !== 'string' || targetUserId === req.session!.userId) {
      return res.status(400).json({ error: 'Usuario inválido.' });
    }
    const db = await getStore();
    if (!db.blocks.some((b) => b.blockerId === req.session!.userId && b.blockedUserId === targetUserId)) {
      db.blocks.push({
        id: `blk-${crypto.randomUUID().slice(0, 8)}`,
        blockerId: req.session!.userId,
        blockedUserId: targetUserId,
        createdAt: new Date().toISOString(),
      });
      await persistStore(db);
    }
    res.json({ ok: true });
  });

  app.delete('/api/blocks/:targetUserId', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    db.blocks = db.blocks.filter(
      (b) => !(b.blockerId === req.session!.userId && b.blockedUserId === req.params.targetUserId)
    );
    await persistStore(db);
    res.json({ ok: true });
  });

  app.post('/api/reports', requireAuth, async (req: AuthedRequest, res) => {
    const { targetType, targetId, targetLabel, reason } = req.body ?? {};
    if (typeof reason !== 'string' || reason.trim().length < 5) {
      return res.status(400).json({ error: 'Describe el motivo del reporte (mínimo 5 caracteres).' });
    }
    const db = await getStore();
    const report = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      reporterId: req.session!.userId,
      reporterName: req.currentUser?.fullName || req.session!.email,
      targetType: targetType || 'incident',
      targetId: String(targetId || 'general'),
      targetLabel: String(targetLabel || 'Reporte de plataforma'),
      reason: reason.trim().slice(0, 600),
      status: 'open' as const,
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    pushNotification(
      db,
      'admin-root',
      'Nuevo reporte recibido',
      `${report.reporterName} reportó: ${report.targetLabel}.`,
      'admin'
    );
    await persistStore(db);
    res.status(201).json(report);
  });

  // Notifications
  app.get('/api/notifications', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    res.json(db.notifications.filter((n) => n.userId === req.session!.userId));
  });

  app.patch('/api/notifications/read', requireAuth, async (req: AuthedRequest, res) => {
    const db = await getStore();
    for (const n of db.notifications) {
      if (n.userId === req.session!.userId) n.read = true;
    }
    await persistStore(db);
    res.json({ ok: true });
  });

  // Professional CRUD (Services, Portfolio, Products, Schedule)
  app.post('/api/pro/services', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    if (!pro) return res.status(404).json({ error: 'Perfil profesional no encontrado.' });

    const b = req.body ?? {};
    const price = Number(b.price ?? 0);
    const duration = Number(b.durationMinutes);
    const requiresValuation = Boolean(b.requiresValuation);

    if (typeof b.name !== 'string' || b.name.trim().length < 2) {
      return res.status(400).json({ error: 'Nombre del servicio requerido.' });
    }
    if (!isValidPrice(price) || (!requiresValuation && price <= 0)) {
      return res.status(400).json({ error: 'Precio inválido (debe ser número decimal positivo).' });
    }
    if (!isValidIntRange(duration, 10, 600)) {
      return res.status(400).json({ error: 'Duración inválida (número entero de minutos entre 10 y 600).' });
    }
    if (typeof b.description !== 'string' || b.description.trim().length < 5) {
      return res.status(400).json({ error: 'Describe el servicio con al menos 5 caracteres.' });
    }
    if (!isSafeMediaUrl(b.photoUrl)) {
      return res.status(400).json({ error: 'Debes tomar una fotografía o elegir una imagen de tu galería para el servicio.' });
    }

    const service: BeautyService = {
      id: `srv-${crypto.randomUUID().slice(0, 8)}`,
      professionalId: pro.id,
      establishmentId: pro.establishmentId,
      name: b.name.trim(),
      category: String(b.category || 'Cabello y peluquería'),
      specialty: String(b.specialty || pro.specialties[0] || 'General'),
      price: requiresValuation ? price : Math.round(price * 100) / 100,
      requiresValuation,
      durationMinutes: duration,
      description: b.description.trim(),
      conditions: b.conditions ? String(b.conditions).trim() : undefined,
      photoUrl: b.photoUrl,
      available: b.available !== false,
      published: b.published !== false,
    };

    db.services.unshift(service);
    await persistStore(db);
    res.status(201).json(service);
  });

  app.patch('/api/pro/services/:id', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const service = db.services.find((s) => s.id === req.params.id && pro && s.professionalId === pro.id);
    if (!service) return res.status(404).json({ error: 'Servicio no encontrado.' });

    const b = req.body ?? {};
    if (b.name !== undefined) service.name = String(b.name).trim();
    if (b.category !== undefined) service.category = String(b.category);
    if (b.specialty !== undefined) service.specialty = String(b.specialty);
    if (b.requiresValuation !== undefined) service.requiresValuation = Boolean(b.requiresValuation);
    if (b.price !== undefined) {
      const p = Number(b.price);
      if (!isValidPrice(p)) return res.status(400).json({ error: 'Precio inválido.' });
      service.price = Math.round(p * 100) / 100;
    }
    if (b.durationMinutes !== undefined) {
      const d = Number(b.durationMinutes);
      if (!isValidIntRange(d, 10, 600)) return res.status(400).json({ error: 'Duración debe ser entero.' });
      service.durationMinutes = d;
    }
    if (b.description !== undefined) service.description = String(b.description).trim();
    if (b.conditions !== undefined) service.conditions = String(b.conditions).trim();
    if (b.available !== undefined) service.available = Boolean(b.available);
    if (b.published !== undefined) service.published = Boolean(b.published);
    if (b.photoUrl !== undefined && isSafeMediaUrl(b.photoUrl)) service.photoUrl = b.photoUrl;

    await persistStore(db);
    res.json(service);
  });

  app.delete('/api/pro/services/:id', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const beforeLen = db.services.length;
    db.services = db.services.filter((s) => !(s.id === req.params.id && pro && s.professionalId === pro.id));
    if (db.services.length === beforeLen) return res.status(404).json({ error: 'Servicio no encontrado.' });
    await persistStore(db);
    res.json({ ok: true });
  });

  // Portfolio (Section 12)
  app.post('/api/pro/portfolio', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    if (!pro) return res.status(404).json({ error: 'Profesional no encontrado.' });

    const b = req.body ?? {};
    if (!b.clientAuthorized) {
      return res.status(400).json({ error: 'Se requiere autorización del cliente para publicar fotografías.' });
    }
    if (typeof b.title !== 'string' || b.title.trim().length < 2) {
      return res.status(400).json({ error: 'Título del trabajo requerido.' });
    }
    if (typeof b.description !== 'string' || b.description.trim().length < 5) {
      return res.status(400).json({ error: 'Incluye una descripción del trabajo (mínimo 5 caracteres).' });
    }
    const mediaType = ['photo', 'video', 'before_after'].includes(b.mediaType) ? b.mediaType : 'photo';
    if (mediaType === 'before_after') {
      if (!isSafeMediaUrl(b.beforePhotoUrl) || !isSafeMediaUrl(b.afterPhotoUrl)) {
        return res.status(400).json({ error: 'Debes capturar o seleccionar ambas fotografías (Antes y Después).' });
      }
    } else if (!isSafeMediaUrl(b.mediaUrl)) {
      return res.status(400).json({ error: 'Debes capturar o seleccionar una fotografía o video válido de tu galería.' });
    }

    const work: PortfolioWork = {
      id: `work-${crypto.randomUUID().slice(0, 8)}`,
      professionalId: pro.id,
      title: b.title.trim(),
      description: b.description.trim(),
      mediaType,
      mediaUrl: mediaType === 'before_after' ? b.afterPhotoUrl : b.mediaUrl,
      beforePhotoUrl: isSafeMediaUrl(b.beforePhotoUrl) ? b.beforePhotoUrl : undefined,
      afterPhotoUrl: isSafeMediaUrl(b.afterPhotoUrl) ? b.afterPhotoUrl : undefined,
      clientAuthorized: true,
      publishedAt: new Date().toISOString(),
    };

    db.portfolio.unshift(work);
    await persistStore(db);
    res.status(201).json(work);
  });

  app.delete('/api/pro/portfolio/:id', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const before = db.portfolio.length;
    db.portfolio = db.portfolio.filter((w) => !(w.id === req.params.id && pro && w.professionalId === pro.id));
    if (db.portfolio.length === before) return res.status(404).json({ error: 'Trabajo no encontrado.' });
    await persistStore(db);
    res.json({ ok: true });
  });

  // Products CRUD (Section 14)
  app.post('/api/pro/products', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    if (!pro) return res.status(404).json({ error: 'Profesional no encontrado.' });

    const b = req.body ?? {};
    const price = Number(b.price);
    const stock = Number(b.stock);
    if (typeof b.name !== 'string' || b.name.trim().length < 2) {
      return res.status(400).json({ error: 'Nombre del producto requerido.' });
    }
    if (typeof b.brand !== 'string' || b.brand.trim().length < 2) {
      return res.status(400).json({ error: 'La marca del producto es obligatoria.' });
    }
    if (typeof b.presentation !== 'string' || b.presentation.trim().length < 2) {
      return res.status(400).json({ error: 'La presentación o contenido neto es obligatorio.' });
    }
    if (typeof b.deliveryMode !== 'string' || b.deliveryMode.trim().length < 3) {
      return res.status(400).json({ error: 'Especifica la modalidad de entrega del producto.' });
    }
    if (typeof b.description !== 'string' || b.description.trim().length < 5) {
      return res.status(400).json({ error: 'Incluye una descripción completa del producto (mínimo 5 caracteres).' });
    }
    if (!isValidPrice(price) || price <= 0) {
      return res.status(400).json({ error: 'Precio inválido.' });
    }
    if (!isValidIntRange(stock, 0, 100000)) {
      return res.status(400).json({ error: 'Existencias debe ser un número entero mayor o igual a 0.' });
    }
    if (!isSafeMediaUrl(b.photoUrl)) {
      return res.status(400).json({ error: 'Debes tomar o seleccionar una fotografía del producto.' });
    }
    const category: ProductCategory = PRODUCT_CATEGORIES.includes(b.category) ? b.category : 'Otros';

    const product: BeautyProduct = {
      id: `prd-${crypto.randomUUID().slice(0, 8)}`,
      professionalId: pro.id,
      name: b.name.trim(),
      brand: b.brand.trim(),
      price: Math.round(price * 100) / 100,
      description: b.description.trim(),
      category,
      presentation: b.presentation.trim(),
      stock,
      variants: Array.isArray(b.variants) ? b.variants.map(String).filter(Boolean) : [],
      deliveryMode: b.deliveryMode.trim(),
      photoUrl: b.photoUrl,
      published: b.published !== false,
    };

    db.products.unshift(product);
    await persistStore(db);
    res.status(201).json(product);
  });

  app.patch('/api/pro/products/:id', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const product = db.products.find((p) => p.id === req.params.id && pro && p.professionalId === pro.id);
    if (!product) return res.status(404).json({ error: 'Producto no encontrado.' });

    const b = req.body ?? {};
    if (b.name !== undefined) product.name = String(b.name).trim();
    if (b.brand !== undefined) product.brand = String(b.brand).trim();
    if (b.price !== undefined) {
      const p = Number(b.price);
      if (!isValidPrice(p) || p <= 0) return res.status(400).json({ error: 'Precio inválido.' });
      product.price = Math.round(p * 100) / 100;
    }
    if (b.stock !== undefined) {
      const st = Number(b.stock);
      if (!isValidIntRange(st, 0, 100000)) return res.status(400).json({ error: 'Existencias debe ser entero.' });
      product.stock = st;
    }
    if (b.description !== undefined) product.description = String(b.description).trim();
    if (b.presentation !== undefined) product.presentation = String(b.presentation).trim();
    if (b.deliveryMode !== undefined) product.deliveryMode = String(b.deliveryMode).trim();
    if (b.published !== undefined) product.published = Boolean(b.published);
    if (b.category && PRODUCT_CATEGORIES.includes(b.category)) product.category = b.category;
    if (Array.isArray(b.variants)) product.variants = b.variants.map(String).filter(Boolean);
    if (b.photoUrl && isSafeMediaUrl(b.photoUrl)) product.photoUrl = b.photoUrl;

    await persistStore(db);
    res.json(product);
  });

  app.delete('/api/pro/products/:id', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    const before = db.products.length;
    db.products = db.products.filter((p) => !(p.id === req.params.id && pro && p.professionalId === pro.id));
    if (db.products.length === before) return res.status(404).json({ error: 'Producto no encontrado.' });
    await persistStore(db);
    res.json({ ok: true });
  });

  // Professional Calendar Schedule & Blocked Slots
  app.patch('/api/pro/schedule', requireAuth, requireRole('professional'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const pro = db.professionals.find((p) => p.userId === req.session!.userId);
    if (!pro) return res.status(404).json({ error: 'Perfil profesional no encontrado.' });

    const { restDays, blockedSlots, workingHours } = req.body ?? {};
    if (Array.isArray(restDays)) {
      pro.restDays = restDays.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    }
    if (Array.isArray(blockedSlots)) {
      pro.blockedSlots = blockedSlots
        .filter((b) => typeof b?.date === 'string' && typeof b?.time === 'string')
        .map((b) => ({ date: b.date, time: b.time, reason: b.reason ? String(b.reason) : undefined }));
    }
    if (workingHours && typeof workingHours === 'object') {
      pro.workingHours = workingHours;
    }

    await persistStore(db);
    res.json(pro);
  });

  // ---------------- ADMIN PANEL API ----------------
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
    const db = await getStore();
    const isRoot = req.session?.userId === 'admin-root';
    res.json({
      currentCanModify: isRoot || Boolean(req.currentUser?.adminCanModify),
      users: db.users
        .filter((u) => u.role !== 'admin')
        .map((u) => ({
          ...sanitizeUser(u),
          activationCode: u.role === 'professional' ? u.activationCode : undefined,
        })),
      admins: isRoot
        ? db.users
            .filter((u) => u.role === 'admin' && u.status !== 'deleted')
            .map((u) => ({
              ...sanitizeUser(u),
              isRootAdmin: false,
              adminCanModify: Boolean(u.adminCanModify),
            }))
        : [],
      professionals: db.professionals,
      applications: db.applications, // includes private official ID fields for Admin review
      establishments: db.establishments,
      categories: db.categories,
      services: db.services,
      products: db.products,
      portfolio: db.portfolio,
      reviews: db.reviews,
      appointments: db.appointments,
      purchaseRequests: db.purchaseRequests,
      reports: db.reports,
      auditLogs: db.auditLogs,
    });
  });

  // Root Admin (Admin1) exclusive admin account management
  app.post(
    '/api/admin/admins',
    requireAuth,
    requireRole('admin'),
    requireRootAdmin,
    async (req: AuthedRequest, res) => {
      const { fullName, email, phone, password, adminCanModify } = req.body ?? {};
      if (typeof fullName !== 'string' || fullName.trim().length < 2) {
        return res.status(400).json({ error: 'Ingresa el nombre completo del administrador.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      }
      if (!isValidDigitString(phone, 10, 10)) {
        return res.status(400).json({
          error: 'Teléfono inválido: debe contener exactamente 10 dígitos numéricos.',
        });
      }
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({
          error: 'La contraseña debe tener entre 8 y 128 caracteres.',
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail === ROOT_ADMIN_EMAIL) {
        return res.status(409).json({
          error: 'Este correo pertenece al administrador principal (Admin1).',
        });
      }

      const db = await getStore();
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail && u.status !== 'deleted')) {
        return res.status(409).json({
          error: 'Ya existe una cuenta registrada con este correo electrónico.',
        });
      }

      const allowModify = adminCanModify === true;
      const newAdmin: StoredUser = {
        id: `usr-adm-${crypto.randomUUID().slice(0, 8)}`,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role: 'admin',
        adminCanModify: allowModify,
        status: 'active',
        phone: phone.trim(),
        createdAt: new Date().toISOString(),
        passwordHash: hashPassword(password),
      };

      db.users.unshift(newAdmin);
      addAudit(
        db,
        req.session!.userId,
        req.session!.email,
        'Creación de cuenta administrativa',
        `${newAdmin.fullName} (${newAdmin.email})`,
        allowModify
          ? 'Cuenta creada por Admin1 con permiso de modificación.'
          : 'Cuenta creada por Admin1 en modo solo lectura (acceso visual).'
      );
      await persistStore(db);

      res.status(201).json({
        admin: { ...sanitizeUser(newAdmin), isRootAdmin: false, adminCanModify: allowModify },
      });
    }
  );

  app.patch(
    '/api/admin/admins/:id/permissions',
    requireAuth,
    requireRole('admin'),
    requireRootAdmin,
    async (req: AuthedRequest, res) => {
      const { adminCanModify } = req.body ?? {};
      if (typeof adminCanModify !== 'boolean') {
        return res.status(400).json({ error: 'Especifica si la cuenta puede modificar o no.' });
      }
      const db = await getStore();
      const adminUser = db.users.find(
        (u) => u.id === req.params.id && u.role === 'admin' && u.status !== 'deleted'
      );
      if (!adminUser) {
        return res.status(404).json({ error: 'Cuenta administrativa no encontrada.' });
      }
      adminUser.adminCanModify = adminCanModify;
      addAudit(
        db,
        req.session!.userId,
        req.session!.email,
        adminCanModify
          ? 'Autorización de modificación administrativa'
          : 'Restricción a acceso solo visual',
        `${adminUser.fullName} (${adminUser.email})`,
        adminCanModify
          ? 'Admin1 autorizó realizar modificaciones en la plataforma.'
          : 'Admin1 limitó la cuenta a solo consulta visual.'
      );
      await persistStore(db);
      res.json({
        admin: {
          ...sanitizeUser(adminUser),
          isRootAdmin: false,
          adminCanModify: Boolean(adminUser.adminCanModify),
        },
      });
    }
  );

  app.post(
    '/api/admin/admins/:id/reset-password',
    requireAuth,
    requireRole('admin'),
    requireRootAdmin,
    async (req: AuthedRequest, res) => {
      const { newPassword } = req.body ?? {};
      if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
        return res.status(400).json({
          error: 'La nueva contraseña debe tener entre 8 y 128 caracteres.',
        });
      }
      const db = await getStore();
      const adminUser = db.users.find(
        (u) => u.id === req.params.id && u.role === 'admin' && u.status !== 'deleted'
      );
      if (!adminUser) {
        return res.status(404).json({ error: 'Cuenta administrativa no encontrada.' });
      }
      adminUser.passwordHash = hashPassword(newPassword);
      addAudit(
        db,
        req.session!.userId,
        req.session!.email,
        'Cambio de contraseña administrativa',
        `${adminUser.fullName} (${adminUser.email})`,
        'Contraseña actualizada por Admin1.'
      );
      await persistStore(db);
      res.json({ ok: true });
    }
  );

  app.patch(
    '/api/admin/admins/:id/status',
    requireAuth,
    requireRole('admin'),
    requireRootAdmin,
    async (req: AuthedRequest, res) => {
      const { status, reason, confirmDelete } = req.body ?? {};
      if (!['active', 'suspended', 'deleted'].includes(status)) {
        return res.status(400).json({ error: 'Estado inválido.' });
      }
      if (status === 'deleted' && confirmDelete !== true) {
        return res.status(400).json({
          error: 'La eliminación requiere confirmación adicional explícita.',
        });
      }

      const db = await getStore();
      const adminUser = db.users.find((u) => u.id === req.params.id && u.role === 'admin');
      if (!adminUser) {
        return res.status(404).json({ error: 'Cuenta administrativa no encontrada.' });
      }

      adminUser.status = status;
      adminUser.suspensionReason =
        status === 'suspended' ? String(reason || 'Suspendida por Admin1') : undefined;

      addAudit(
        db,
        req.session!.userId,
        req.session!.email,
        status === 'suspended'
          ? 'Suspensión de cuenta administrativa'
          : status === 'deleted'
          ? 'Eliminación de cuenta administrativa'
          : 'Reactivación de cuenta administrativa',
        `${adminUser.fullName} (${adminUser.email})`,
        String(reason || 'Acción administrativa de Admin1')
      );
      await persistStore(db);
      res.json({
        admin: {
          ...sanitizeUser(adminUser),
          isRootAdmin: false,
          adminCanModify: Boolean(adminUser.adminCanModify),
        },
      });
    }
  );

  // Admin issues or refreshes access code strictly for Professionals only
  app.post('/api/admin/users/:id/issue-code', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const user = db.users.find((u) => u.id === req.params.id && u.status !== 'deleted');
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });
    if (user.role !== 'professional') {
      return res.status(403).json({
        error: 'Solo se pueden crear códigos de acceso para profesionales.',
      });
    }
    const code = generateShortCode();
    user.activationCode = code;
    if (user.status !== 'suspended') {
      user.status = 'pending_activation';
    }
    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      'Emisión de código de acceso profesional',
      `${user.fullName} (${user.email})`,
      'Generado exclusivamente para cuenta de profesional.'
    );
    await persistStore(db);
    res.json({ activationCode: code });
  });

  // Admin support password reset (e.g. when a client contacts support on WhatsApp)
  app.post('/api/admin/users/:id/reset-password', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const { newPassword } = req.body ?? {};
    if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener entre 8 y 128 caracteres.' });
    }
    const db = await getStore();
    const user = db.users.find((u) => u.id === req.params.id && u.status !== 'deleted');
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });
    if (user.role === 'admin') {
      return res.status(403).json({
        error: 'Las cuentas administrativas solo pueden gestionarse desde el módulo exclusivo de Admin1.',
      });
    }
    user.passwordHash = hashPassword(newPassword);
    delete user.recoveryCode;
    delete user.recoveryExpiresAt;
    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      'Restablecimiento de contraseña por soporte',
      `${user.fullName} (${user.email})`,
      'Asistencia administrativa por solicitud del usuario.'
    );
    await persistStore(db);
    res.json({ ok: true });
  });

  // Admin suspends, reactivates, or deletes account (reversible suspend, double-confirmed delete)
  app.patch('/api/admin/users/:id/status', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const { status, reason, confirmDelete } = req.body ?? {};
    if (!['active', 'suspended', 'deleted'].includes(status)) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }
    if (status === 'deleted' && confirmDelete !== true) {
      return res.status(400).json({ error: 'La eliminación requiere confirmación adicional explícita.' });
    }

    const db = await getStore();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado.' });
    if (user.role === 'admin') {
      return res.status(403).json({
        error: 'Las cuentas administrativas solo pueden gestionarse desde el módulo exclusivo de Admin1.',
      });
    }

    user.status = status;
    user.suspensionReason = status === 'suspended' ? String(reason || 'Revisión administrativa') : undefined;

    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      status === 'suspended' ? 'Suspensión de cuenta' : status === 'deleted' ? 'Eliminación de cuenta' : 'Reactivación de cuenta',
      `${user.fullName} (${user.email})`,
      String(reason || 'Acción administrativa')
    );
    await persistStore(db);
    res.json({ user: sanitizeUser(user) });
  });

  // Admin reviews Professional Application (Section 5 & 17)
  app.post('/api/admin/applications/:id/review', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const { decision, notes } = req.body ?? {};
    if (!['in_review', 'approved', 'rejected', 'correction_requested', 'suspended'].includes(decision)) {
      return res.status(400).json({ error: 'Decisión inválida.' });
    }

    const db = await getStore();
    const application = db.applications.find((a) => a.id === req.params.id);
    if (!application) return res.status(404).json({ error: 'Solicitud no encontrada.' });

    application.status = decision;
    application.reviewNotes = typeof notes === 'string' ? notes.trim() : application.reviewNotes;
    application.updatedAt = new Date().toISOString();

    let issuedCode: string | undefined;

    if (decision === 'approved') {
      // Create establishment if needed
      let est = db.establishments.find(
        (e) => e.name.toLowerCase() === application.establishmentName.toLowerCase()
      );
      if (!est) {
        const identifiers = generateUniqueEstablishmentIdentifiers(db, application.establishmentName);
        est = {
          id: identifiers.id,
          publicSlug: identifiers.publicSlug,
          name: application.establishmentName,
          description: `${application.commercialName} · ${application.experienceSummary}`,
          address: application.establishmentAddress || application.residence,
          postalCode: application.postalCode,
          latitude: application.latitude,
          longitude: application.longitude,
          hours: application.scheduleSummary,
          photos: application.establishmentPhotos,
          activityType: application.activityType,
          status: 'active',
        };
        db.establishments.unshift(est);
      }

      let user = db.users.find((u) => u.email.toLowerCase() === application.email.toLowerCase());
      issuedCode = generateShortCode();
      if (!user) {
        user = {
          id: `usr-pro-${crypto.randomUUID().slice(0, 8)}`,
          email: application.email,
          fullName: application.fullName,
          role: 'professional',
          status: 'pending_activation',
          phone: application.phone,
          postalCode: application.postalCode,
          city: application.residence,
          avatarUrl: application.profilePhotoUrl,
          age: application.age,
          createdAt: new Date().toISOString(),
          activationCode: issuedCode,
        };
        db.users.unshift(user);
      } else {
        user.activationCode = issuedCode;
        user.status = 'pending_activation';
      }

      if (!db.professionals.some((p) => p.userId === user!.id)) {
        db.professionals.unshift({
          id: `pro-${crypto.randomUUID().slice(0, 8)}`,
          userId: user.id,
          fullName: application.fullName,
          commercialName: application.commercialName,
          avatarUrl: application.profilePhotoUrl,
          bio: application.experienceSummary || 'Profesional verificado en BEAUTY ZONE.',
          specialties: application.specialties.length ? application.specialties : ['General'],
          yearsExperience: application.yearsExperience,
          establishmentId: est.id,
          establishmentName: est.name,
          activityType: application.activityType,
          locationLabel: application.residence || est.address,
          latitude: application.latitude,
          longitude: application.longitude,
          scheduleSummary: application.scheduleSummary,
          workingHours: {
            '1': ['10:00', '12:00', '15:00', '17:00'],
            '2': ['10:00', '12:00', '15:00', '17:00'],
            '3': ['10:00', '12:00', '15:00', '17:00'],
            '4': ['10:00', '12:00', '15:00', '17:00'],
            '5': ['10:00', '12:00', '15:00', '17:00'],
            '6': ['10:00', '12:30', '15:00'],
          },
          restDays: [0],
          blockedSlots: [],
          verified: true,
        });
      }

      // If custom specialty requested, add to "Otros" pending or auto-authorize
      if (application.customSpecialty) {
        const otros = db.categories.find((c) => c.id === 'cat-other');
        if (otros && !otros.subcategories.includes(application.customSpecialty)) {
          otros.subcategories.push(application.customSpecialty);
        }
      }
    }

    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      `Revisión de solicitud profesional: ${decision}`,
      `${application.fullName} (${application.email})`,
      String(notes || 'Actualización administrativa de solicitud.')
    );
    await persistStore(db);

    res.json({ application, activationCode: issuedCode });
  });

  // Admin Categories & Establishments
  app.post('/api/admin/categories', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const { name, subcategories } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Nombre de categoría requerido.' });
    }
    const db = await getStore();
    const cat = {
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim(),
      subcategories: Array.isArray(subcategories) ? subcategories.map(String).filter(Boolean) : [],
      approved: true,
    };
    db.categories.push(cat);
    addAudit(db, req.session!.userId, req.session!.email, 'Creación de categoría', cat.name, 'Gestión de catálogo.');
    await persistStore(db);
    res.status(201).json(cat);
  });

  app.patch('/api/admin/categories/:id', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) return res.status(404).json({ error: 'Categoría o especialidad no encontrada.' });
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      const oldName = cat.name;
      const nextName = req.body.name.trim();
      cat.name = nextName;
      for (const s of db.services) {
        if (s.category === oldName) s.category = nextName;
      }
    }
    if (Array.isArray(req.body?.subcategories)) {
      cat.subcategories = req.body.subcategories
        .map((s: unknown) => String(s).trim())
        .filter(Boolean);
    }
    if (req.body?.approved !== undefined) cat.approved = Boolean(req.body.approved);
    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      'Modificación de especialidad/categoría',
      cat.name,
      `Estado: ${cat.approved ? 'Aceptada' : 'Oculta'}`
    );
    await persistStore(db);
    res.json(cat);
  });

  app.delete('/api/admin/categories/:id', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const target = db.categories.find((c) => c.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Categoría o especialidad no encontrada.' });
    db.categories = db.categories.filter((c) => c.id !== req.params.id);
    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      'Eliminación de especialidad/categoría',
      target.name,
      'Eliminada por administración.'
    );
    await persistStore(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/establishments', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const b = req.body ?? {};
    if (typeof b.name !== 'string' || b.name.trim().length < 2) {
      return res.status(400).json({ error: 'Nombre del establecimiento requerido.' });
    }
    if (!isValidDigitString(b.postalCode || '00000', 4, 10)) {
      return res.status(400).json({ error: 'Código postal inválido (solo dígitos).' });
    }
    const lat = Number(b.latitude ?? 19.4326);
    const lng = Number(b.longitude ?? -99.1332);
    if (!isValidCoordinate(lat, -90, 90) || !isValidCoordinate(lng, -180, 180)) {
      return res.status(400).json({ error: 'Coordenadas inválidas.' });
    }

    const db = await getStore();
    const identifiers = generateUniqueEstablishmentIdentifiers(db, b.name.trim());
    const est: Establishment = {
      id: identifiers.id,
      publicSlug: identifiers.publicSlug,
      name: b.name.trim(),
      description: String(b.description || '').trim(),
      address: String(b.address || '').trim(),
      postalCode: String(b.postalCode || '00000').trim(),
      latitude: lat,
      longitude: lng,
      hours: String(b.hours || 'Martes a Sábado · 10:00 – 19:00').trim(),
      photos: Array.isArray(b.photos) ? b.photos.filter(isSafeMediaUrl).slice(0, 4) : [],
      activityType: b.activityType || 'own_establishment',
      status: 'active',
    };
    db.establishments.unshift(est);
    addAudit(db, req.session!.userId, req.session!.email, 'Alta de establecimiento', est.name, 'Registro administrativo.');
    await persistStore(db);
    res.status(201).json(est);
  });

  app.patch('/api/admin/establishments/:id', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const db = await getStore();
    const est = db.establishments.find((e) => e.id === req.params.id);
    if (!est) return res.status(404).json({ error: 'Establecimiento no encontrado.' });
    if (req.body?.status === 'active' || req.body?.status === 'hidden') {
      est.status = req.body.status;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      est.name = req.body.name.trim();
    }
    if (typeof req.body?.description === 'string') est.description = req.body.description.trim();
    if (typeof req.body?.address === 'string' && req.body.address.trim()) est.address = req.body.address.trim();
    if (req.body?.hours) est.hours = String(req.body.hours).trim();
    if (!est.publicSlug) {
      est.publicSlug = generateUniqueEstablishmentIdentifiers(db, est.name).publicSlug;
    }
    addAudit(db, req.session!.userId, req.session!.email, 'Edición de establecimiento', est.name, `Estado: ${est.status}`);
    await persistStore(db);
    res.json(est);
  });

  // Admin Moderation (services, products, portfolio, reviews)
  app.patch('/api/admin/moderate', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const { entityType, entityId, hidden, reason } = req.body ?? {};
    const db = await getStore();
    let label = String(entityId);

    if (entityType === 'service') {
      const s = db.services.find((x) => x.id === entityId);
      if (!s) return res.status(404).json({ error: 'Servicio no encontrado.' });
      s.published = !hidden;
      label = s.name;
    } else if (entityType === 'product') {
      const p = db.products.find((x) => x.id === entityId);
      if (!p) return res.status(404).json({ error: 'Producto no encontrado.' });
      p.published = !hidden;
      label = p.name;
    } else if (entityType === 'portfolio') {
      const w = db.portfolio.find((x) => x.id === entityId);
      if (!w) return res.status(404).json({ error: 'Publicación no encontrada.' });
      w.hiddenByAdmin = Boolean(hidden);
      label = w.title;
    } else if (entityType === 'review') {
      const r = db.reviews.find((x) => x.id === entityId);
      if (!r) return res.status(404).json({ error: 'Opinión no encontrada.' });
      r.hiddenByAdmin = Boolean(hidden);
      label = `Opinión de ${r.clientName}`;
    } else {
      return res.status(400).json({ error: 'Tipo de contenido inválido.' });
    }

    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      hidden ? `Ocultamiento de ${entityType}` : `Restauración de ${entityType}`,
      label,
      String(reason || 'Moderación de contenido.')
    );
    await persistStore(db);
    res.json({ ok: true });
  });

  // Admin Reports Resolution
  app.patch('/api/admin/reports/:id', requireAuth, requireRole('admin'), requireAdminWritePermission, async (req: AuthedRequest, res) => {
    const { status, resolutionNote } = req.body ?? {};
    if (!['resolved', 'dismissed', 'open'].includes(status)) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }
    const db = await getStore();
    const rep = db.reports.find((r) => r.id === req.params.id);
    if (!rep) return res.status(404).json({ error: 'Reporte no encontrado.' });
    rep.status = status;
    rep.resolutionNote = typeof resolutionNote === 'string' ? resolutionNote.trim() : rep.resolutionNote;
    addAudit(
      db,
      req.session!.userId,
      req.session!.email,
      `Actualización de reporte (${status})`,
      rep.targetLabel,
      rep.resolutionNote || 'Revisión de incidencia.'
    );
    await persistStore(db);
    res.json(rep);
  });

  // Vite or Static Middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BEAUTY ZONE server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  FileCheck,
  Flag,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ACTIVITY_LABELS,
  APPLICATION_STATUS_LABELS,
  APPOINTMENT_STATUS_LABELS,
  apiRequest,
  formatDateES,
  formatMXN,
} from '../lib/api';
import {
  digitsOnly,
  getTenDigitPhoneWarning,
  isExactTenDigits,
  signedDecimalOnly,
} from '../lib/validators';
import type {
  ActivityType,
  AdminAuditEntry,
  Appointment,
  BeautyProduct,
  BeautyService,
  Establishment,
  ModerationReport,
  PortfolioWork,
  ProfessionalApplication,
  ProfessionalProfile,
  PurchaseRequest,
  Review,
  SpecialtyCategory,
  UserAccount,
} from '../types/beautyzone';
import { EstablishmentQRCode } from './EstablishmentQRCode';
import { PWAInstallButton } from './PWAStatus';

type AdminTab =
  | 'resumen'
  | 'usuarios'
  | 'administradores'
  | 'profesionales'
  | 'establecimientos'
  | 'contenido'
  | 'reportes'
  | 'perfil';

interface AdminOverviewPayload {
  currentCanModify?: boolean;
  users: (UserAccount & { activationCode?: string })[];
  admins: UserAccount[];
  professionals: ProfessionalProfile[];
  applications: ProfessionalApplication[];
  establishments: Establishment[];
  categories: SpecialtyCategory[];
  services: BeautyService[];
  products: BeautyProduct[];
  portfolio: PortfolioWork[];
  reviews: Review[];
  appointments: Appointment[];
  purchaseRequests: PurchaseRequest[];
  reports: ModerationReport[];
  auditLogs: AdminAuditEntry[];
}

interface AdminWorkspaceProps {
  token: string;
  user: UserAccount;
  onCatalogMutated: () => void;
  onLogout: () => void;
}

export const AdminWorkspace: React.FC<AdminWorkspaceProps> = ({
  token,
  user,
  onCatalogMutated,
  onLogout,
}) => {
  const isRootAdmin = user.id === 'admin-root' || Boolean(user.isRootAdmin);
  const [tab, setTab] = useState<AdminTab>('resumen');
  const [data, setData] = useState<AdminOverviewPayload | null>(null);
  const canModify = isRootAdmin || (data ? Boolean(data.currentCanModify) : Boolean(user.adminCanModify));
  const [searchUsers, setSearchUsers] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Admin1 exclusive secondary-admin management state
  const [adminForm, setAdminForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    adminCanModify: false,
  });
  const [showNewAdminPwd, setShowNewAdminPwd] = useState(false);
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminPwdTarget, setAdminPwdTarget] = useState<UserAccount | null>(null);
  const [adminPwdVal, setAdminPwdVal] = useState('');
  const [adminDeleteTarget, setAdminDeleteTarget] = useState<UserAccount | null>(null);

  // Password reset target (support for WhatsApp +52 56 1989 8278 requests)
  const [resetTarget, setResetTarget] = useState<UserAccount | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Delete confirmation target
  const [deleteTarget, setDeleteTarget] = useState<UserAccount | null>(null);

  // Application review modal/inline state
  const [reviewingAppId, setReviewingAppId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  // Establishment form
  const [estForm, setEstForm] = useState({
    name: '',
    description: '',
    address: '',
    postalCode: '06700',
    latitude: '19.4326',
    longitude: '-99.1332',
    hours: 'Martes a Sábado · 10:00 – 19:00',
    activityType: 'own_establishment' as ActivityType,
  });
  const [openQrEstId, setOpenQrEstId] = useState<string | null>(null);

  // Category / Specialty form & edit/delete state
  const [catName, setCatName] = useState('');
  const [catSubs, setCatSubs] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatSubs, setEditCatSubs] = useState('');
  const [deleteCatTarget, setDeleteCatTarget] = useState<SpecialtyCategory | null>(null);

  const loadOverview = async () => {
    const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview', { token });
    setData(res);
  };

  useEffect(() => {
    loadOverview().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const filteredUsers = useMemo(() => {
    if (!data) return [];
    const q = searchUsers.trim().toLowerCase();
    return data.users.filter(
      (u) =>
        u.status !== 'deleted' &&
        (!q ||
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.includes(q) ||
          u.role.toLowerCase().includes(q))
    );
  }, [data, searchUsers]);

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        token,
        body: { newPassword: resetPasswordVal },
      });
      setFeedback(`Contraseña restablecida para ${resetTarget.email}.`);
      setResetTarget(null);
      setResetPasswordVal('');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleIssueCode = async (userId: string, email: string) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ activationCode: string }>(
        `/api/admin/users/${userId}/issue-code`,
        { method: 'POST', token }
      );
      setFeedback(`Código de acceso profesional generado para ${email}: ${res.activationCode}`);
      await loadOverview();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleCreateAdminAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isExactTenDigits(adminForm.phone)) {
      setFeedback('El teléfono del administrador debe contener exactamente 10 dígitos numéricos.');
      return;
    }
    if (adminForm.password.length < 8) {
      setFeedback('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setCreatingAdmin(true);
    try {
      const res = await apiRequest<{ admin: UserAccount }>('/api/admin/admins', {
        method: 'POST',
        token,
        body: adminForm,
      });
      setAdminForm({ fullName: '', email: '', phone: '', password: '', adminCanModify: false });
      setShowNewAdminPwd(false);
      setFeedback(
        `Cuenta administrativa creada para ${res.admin.email} (${
          res.admin.adminCanModify ? 'con permiso de modificación' : 'solo acceso visual'
        }).`
      );
      await loadOverview();
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleToggleAdminPermission = async (target: UserAccount) => {
    setFeedback(null);
    const nextAllow = !target.adminCanModify;
    try {
      await apiRequest(`/api/admin/admins/${target.id}/permissions`, {
        method: 'PATCH',
        token,
        body: { adminCanModify: nextAllow },
      });
      setFeedback(
        nextAllow
          ? `Se autorizó a ${target.fullName} realizar modificaciones en el panel.`
          : `Se limitó a ${target.fullName} a acceso únicamente visual (solo lectura).`
      );
      await loadOverview();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleResetAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPwdTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/admins/${adminPwdTarget.id}/reset-password`, {
        method: 'POST',
        token,
        body: { newPassword: adminPwdVal },
      });
      setFeedback(`Contraseña actualizada para el administrador ${adminPwdTarget.email}.`);
      setAdminPwdTarget(null);
      setAdminPwdVal('');
      await loadOverview();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleAdminAccountStatus = async (
    target: UserAccount,
    status: 'active' | 'suspended' | 'deleted'
  ) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/admins/${target.id}/status`, {
        method: 'PATCH',
        token,
        body: {
          status,
          reason:
            status === 'suspended'
              ? 'Suspendida por Admin1'
              : status === 'deleted'
              ? 'Eliminada por Admin1'
              : 'Reactivada por Admin1',
          confirmDelete: status === 'deleted',
        },
      });
      setAdminDeleteTarget(null);
      setFeedback(`Cuenta administrativa de ${target.fullName} actualizada.`);
      await loadOverview();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleUserStatus = async (
    target: UserAccount,
    status: 'active' | 'suspended' | 'deleted'
  ) => {
    const reason =
      status === 'suspended' ? 'Suspensión preventiva por revisión administrativa' : 'Reactivación';
    await apiRequest(`/api/admin/users/${target.id}/status`, {
      method: 'PATCH',
      token,
      body: { status, reason, confirmDelete: status === 'deleted' },
    });
    setDeleteTarget(null);
    setFeedback(`Cuenta de ${target.fullName} actualizada a "${status}".`);
    await loadOverview();
    onCatalogMutated();
  };

  const handleReviewApp = async (
    appId: string,
    decision: 'in_review' | 'approved' | 'rejected' | 'correction_requested' | 'suspended'
  ) => {
    setFeedback(null);
    const res = await apiRequest<{ application: ProfessionalApplication; activationCode?: string }>(
      `/api/admin/applications/${appId}/review`,
      {
        method: 'POST',
        token,
        body: { decision, notes: reviewNotes },
      }
    );
    setReviewingAppId(null);
    setReviewNotes('');
    setFeedback(
      res.activationCode
        ? `Solicitud aprobada. El profesional ya puede activar su cuenta (${res.application.email}) con el código: ${res.activationCode}`
        : `Solicitud actualizada a estado: ${APPLICATION_STATUS_LABELS[decision]}.`
    );
    await loadOverview();
    onCatalogMutated();
  };

  const handleCreateEstablishment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!/^\d{4,10}$/.test(estForm.postalCode.trim())) {
      setFeedback('El código postal debe contener únicamente entre 4 y 10 dígitos.');
      return;
    }
    const lat = Number(estForm.latitude);
    const lng = Number(estForm.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setFeedback('Ingresa coordenadas geográficas numéricas válidas.');
      return;
    }
    try {
      const created = await apiRequest<Establishment>('/api/admin/establishments', {
        method: 'POST',
        token,
        body: {
          ...estForm,
          latitude: lat,
          longitude: lng,
        },
      });
      setEstForm({ ...estForm, name: '', description: '', address: '' });
      setOpenQrEstId(created.id);
      setFeedback('Establecimiento registrado con código QR permanente generado.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleToggleEstStatus = async (est: Establishment) => {
    await apiRequest(`/api/admin/establishments/${est.id}`, {
      method: 'PATCH',
      token,
      body: { status: est.status === 'active' ? 'hidden' : 'active' },
    });
    await loadOverview();
    onCatalogMutated();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        token,
        body: {
          name: catName,
          subcategories: catSubs.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      setCatName('');
      setCatSubs('');
      setFeedback('Nueva categoría y especialidades creadas.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleToggleCategoryApproval = async (cat: SpecialtyCategory) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, {
        method: 'PATCH',
        token,
        body: { approved: !cat.approved },
      });
      setFeedback(
        !cat.approved
          ? `Especialidad "${cat.name}" aceptada y visible.`
          : `Especialidad "${cat.name}" ocultada del catálogo.`
      );
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleSaveCategoryEdit = async (e: React.FormEvent, catId: string) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/categories/${catId}`, {
        method: 'PATCH',
        token,
        body: {
          name: editCatName,
          subcategories: editCatSubs.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      setEditingCatId(null);
      setFeedback('Categoría y especialidades actualizadas.');
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleDeleteCategory = async (cat: SpecialtyCategory) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/categories/${cat.id}`, {
        method: 'DELETE',
        token,
      });
      setDeleteCatTarget(null);
      setFeedback(`Especialidad "${cat.name}" eliminada.`);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleModerate = async (
    entityType: 'service' | 'product' | 'portfolio' | 'review',
    entityId: string,
    hidden: boolean
  ) => {
    await apiRequest('/api/admin/moderate', {
      method: 'PATCH',
      token,
      body: { entityType, entityId, hidden, reason: hidden ? 'Moderación administrativa' : 'Restaurado' },
    });
    await loadOverview();
    onCatalogMutated();
  };

  const handleReportUpdate = async (id: string, status: 'resolved' | 'dismissed') => {
    await apiRequest(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      token,
      body: {
        status,
        resolutionNote: status === 'resolved' ? 'Atendido por administración' : 'Desestimado',
      },
    });
    await loadOverview();
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'resumen', label: 'Resumen', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'usuarios', label: 'Usuarios', icon: <Users className="w-4 h-4" /> },
    ...(isRootAdmin
      ? [
          {
            id: 'administradores' as AdminTab,
            label: 'Administradores',
            icon: <ShieldCheck className="w-4 h-4" />,
          },
        ]
      : []),
    { id: 'profesionales', label: 'Profesionales', icon: <FileCheck className="w-4 h-4" /> },
    { id: 'establecimientos', label: 'Establecimientos', icon: <Building2 className="w-4 h-4" /> },
    { id: 'contenido', label: 'Contenido', icon: <Layers className="w-4 h-4" /> },
    { id: 'reportes', label: 'Reportes', icon: <Flag className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#101114] pb-20 md:pb-8">
      <header className="sticky top-0 z-30 bg-[#101114] text-white border-b border-[#D6B58A]/35">
        <div className="max-w-7xl mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => setTab('resumen')}
            className="font-display text-lg sm:text-2xl font-semibold tracking-wider text-[#F3EEE8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            BEAUTY ZONE
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-[#F3EEE8]/75">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'border-[#D6B58A] text-white font-semibold'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton variant="light" />
            <button
              type="button"
              onClick={() => {
                setTab('perfil');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="Ir a perfil administrativo y cerrar sesión"
              title="Mi perfil y cerrar sesión"
              className={`w-9 h-9 rounded-full border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                tab === 'perfil'
                  ? 'bg-[#D6B58A] text-[#101114] border-[#D6B58A]'
                  : 'bg-white/10 text-[#E6CFA8] border-[#D6B58A]/50 hover:bg-white/20'
              }`}
            >
              <User className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Tablet / Mobile top horizontal subnav for 6 admin tabs */}
      <div className="lg:hidden border-b border-[#101114]/10 bg-[#F3EEE8] px-4 py-2 overflow-x-auto flex gap-2">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id ? 'bg-[#101114] text-white' : 'bg-white text-[#24262B]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {data && !canModify && (
          <div className="rounded-xl bg-[#101114] text-[#FAF8F4] border border-[#D6B58A]/50 px-5 py-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>
              <strong className="text-[#E6CFA8]">Modo solo lectura (acceso visual):</strong> Tu cuenta administrativa fue creada únicamente para consultar información. No puedes crear, editar, aprobar ni eliminar registros a menos que Admin1 te autorice.
            </span>
          </div>
        )}

        {feedback && (
          <div className="rounded-xl bg-[#F3EEE8] border border-[#D6B58A] px-4 py-3 text-xs text-[#101114] font-medium">
            {feedback}
          </div>
        )}

        {tab === 'perfil' ? (
          <div className="max-w-2xl space-y-6">
            <div>
              <p className="text-xs text-[#24262B]/75">Cuenta administrativa</p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#101114] mt-1">
                Mi perfil y sesión
              </h1>
            </div>

            <div className="rounded-2xl border border-[#D6B58A]/45 bg-white p-6 space-y-5 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#101114]/10 pb-5">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#101114] text-[#E6CFA8] flex items-center justify-center shrink-0">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      {user.fullName}
                    </h2>
                    <p className="text-xs text-[#24262B]">{user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#101114]/20 bg-[#FAF8F4] text-xs font-semibold text-[#101114] hover:bg-[#F3EEE8] whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Cerrar sesión
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="rounded-xl bg-[#FAF8F4] border border-[#101114]/10 p-4">
                  <p className="text-[#24262B]/75">Nivel de acceso</p>
                  <p className="font-semibold text-[#101114] mt-1">
                    {isRootAdmin
                      ? 'Administrador 1 · Principal (Control total)'
                      : canModify
                      ? 'Administrador · Modificación autorizada'
                      : 'Administrador · Solo acceso visual'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8F4] border border-[#101114]/10 p-4">
                  <p className="text-[#24262B]/75">Teléfono registrado</p>
                  <p className="font-semibold text-[#101114] mt-1 tabular-nums">
                    {user.phone || 'Cuenta principal'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setTab('resumen')}
                  className="text-xs font-medium text-[#24262B] underline underline-offset-4 hover:text-[#101114] cursor-pointer"
                >
                  Volver al resumen general
                </button>
              </div>
            </div>
          </div>
        ) : !data ? (
          <p className="text-sm text-[#24262B]">Cargando panel administrativo...</p>
        ) : (
          <>
            {tab === 'resumen' && (
              <div className="space-y-8">
                <div>
                  <p className="text-xs text-[#24262B]/75">
                    Sesión administrativa (
                    {isRootAdmin
                      ? 'Administrador 1 · Principal'
                      : canModify
                      ? 'Administrador · Con permiso de modificación'
                      : 'Administrador · Solo acceso visual'}
                    ): {user.email}
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#101114] mt-1">
                    Resumen general de la plataforma
                  </h1>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                    <p className="text-xs text-[#24262B]">Cuentas registradas</p>
                    <p className="font-display text-4xl font-semibold mt-1 tabular-nums">
                      {data.users.filter((u) => u.status !== 'deleted').length}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                    <p className="text-xs text-[#24262B]">Solicitudes por revisar</p>
                    <p className="font-display text-4xl font-semibold mt-1 tabular-nums">
                      {
                        data.applications.filter((a) =>
                          ['pending', 'in_review'].includes(a.status)
                        ).length
                      }
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                    <p className="text-xs text-[#24262B]">Citas totales</p>
                    <p className="font-display text-4xl font-semibold mt-1 tabular-nums">
                      {data.appointments.length}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                    <p className="text-xs text-[#24262B]">Reportes abiertos</p>
                    <p className="font-display text-4xl font-semibold mt-1 tabular-nums">
                      {data.reports.filter((r) => r.status === 'open').length}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <section className="lg:col-span-6 rounded-2xl border border-[#101114]/10 p-6">
                    <h2 className="font-display text-2xl font-semibold mb-4">
                      Últimas citas en la plataforma
                    </h2>
                    <div className="divide-y divide-[#101114]/8 text-xs">
                      {data.appointments.slice(0, 6).map((a) => (
                        <div key={a.id} className="py-3 flex justify-between gap-4">
                          <div>
                            <p className="font-semibold text-[#101114]">
                              {a.clientName} → {a.professionalName}
                            </p>
                            <p className="text-[#24262B] tabular-nums">
                              {a.serviceName} · {a.date} {a.time}
                            </p>
                          </div>
                          <span className="font-medium shrink-0">
                            {APPOINTMENT_STATUS_LABELS[a.status]}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="lg:col-span-6 rounded-2xl border border-[#101114]/10 p-6">
                    <h2 className="font-display text-2xl font-semibold mb-4">
                      Registro reciente de acciones administrativas
                    </h2>
                    <div className="divide-y divide-[#101114]/8 text-xs">
                      {data.auditLogs.slice(0, 6).map((log) => (
                        <div key={log.id} className="py-3">
                          <div className="flex justify-between gap-3">
                            <span className="font-semibold text-[#101114]">{log.action}</span>
                            <span className="text-[#24262B]/70 tabular-nums">
                              {formatDateES(log.createdAt)}
                            </span>
                          </div>
                          <p className="text-[#24262B] mt-0.5">
                            {log.targetAccountOrEntity} · {log.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {tab === 'usuarios' && (
              <div className="space-y-8">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div>
                    <h1 className="font-display text-3xl font-semibold text-[#101114]">
                      Gestión de cuentas y usuarios
                    </h1>
                    <p className="text-sm text-[#24262B] mt-1">
                      Suspende, reactiva o elimina cuentas, restablece contraseñas y crea códigos de acceso únicamente para profesionales.
                    </p>
                  </div>
                  <div className="relative w-full md:w-72">
                    <Search className="w-4 h-4 text-[#24262B]/60 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchUsers}
                      onChange={(e) => setSearchUsers(e.target.value)}
                      placeholder="Buscar por nombre, correo o rol..."
                      className="w-full rounded-lg border border-[#101114]/15 pl-9 pr-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F3EEE8] p-5 border border-[#101114]/10 text-xs text-[#24262B] leading-relaxed">
                  Los clientes crean su cuenta directamente en la pantalla de acceso («Crear cuenta»). Para ingresar como profesional es obligatorio enviar una solicitud de incorporación; los códigos de acceso solo se generan para cuentas profesionales.
                </div>

                {/* Users Table */}
                <div className="rounded-2xl border border-[#101114]/10 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3EEE8] text-[#101114] border-b border-[#101114]/10">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Usuario</th>
                        <th className="py-3 px-4 font-semibold">Rol</th>
                        <th className="py-3 px-4 font-semibold">Estado</th>
                        <th className="py-3 px-4 font-semibold">Código profesional</th>
                        <th className="py-3 px-4 font-semibold text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#101114]/8">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 px-4 text-center text-[#24262B]">
                            No hay usuarios registrados en la plataforma todavía.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-[#101114]">{u.fullName}</p>
                              <p className="text-[#24262B] tabular-nums">
                                {u.email} · {u.phone}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 capitalize">
                              {u.role === 'professional' ? 'Profesional' : 'Cliente'}
                            </td>
                            <td className="py-3.5 px-4">
                              {u.status === 'active'
                                ? 'Activa'
                                : u.status === 'pending_activation'
                                ? 'Pendiente activar'
                                : 'Suspendida'}
                            </td>
                            <td className="py-3.5 px-4 tabular-nums font-semibold">
                              {u.role === 'professional' ? u.activationCode || '—' : 'No aplica'}
                            </td>
                            <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                              {!canModify ? (
                                <span className="text-[#24262B]/60">Solo lectura</span>
                              ) : (
                                <>
                                  {u.role === 'professional' && (
                                    <button
                                      type="button"
                                      onClick={() => handleIssueCode(u.id, u.email)}
                                      className="px-2.5 py-1 rounded border border-[#101114]/20 hover:bg-[#F3EEE8] cursor-pointer"
                                    >
                                      Crear código de acceso
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetTarget(u);
                                      setResetPasswordVal('');
                                    }}
                                    className="px-2.5 py-1 rounded border border-[#101114]/20 hover:bg-[#F3EEE8] cursor-pointer"
                                  >
                                    Restablecer contraseña
                                  </button>
                                  {u.status !== 'suspended' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleUserStatus(u, 'suspended')}
                                      className="px-2.5 py-1 rounded border border-amber-300 text-amber-900 cursor-pointer"
                                    >
                                      Suspender
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleUserStatus(u, 'active')}
                                      className="px-2.5 py-1 rounded bg-[#101114] text-white cursor-pointer"
                                    >
                                      Reactivar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(u)}
                                    className="px-2.5 py-1 rounded border border-red-200 text-red-900 cursor-pointer"
                                  >
                                    Eliminar
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {resetTarget && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <form
                      onSubmit={handleResetUserPassword}
                      className="max-w-sm w-full rounded-2xl bg-white p-6 space-y-4 border border-[#101114]/15 shadow-xl"
                    >
                      <h3 className="font-display text-2xl font-semibold text-[#101114]">
                        Restablecer contraseña
                      </h3>
                      <p className="text-xs text-[#24262B] leading-relaxed">
                        Asigna una nueva contraseña temporal para <strong>{resetTarget.fullName}</strong> ({resetTarget.email}).
                      </p>
                      <input
                        type="text"
                        required
                        minLength={8}
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        placeholder="Nueva contraseña (mín. 8 caracteres)"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setResetTarget(null)}
                          className="px-4 py-2 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                        >
                          Guardar contraseña
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {deleteTarget && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="max-w-sm w-full rounded-2xl bg-white p-6 space-y-4 border border-[#101114]/15 shadow-xl">
                      <h3 className="font-display text-2xl font-semibold text-[#101114]">
                        Confirmar eliminación
                      </h3>
                      <p className="text-xs text-[#24262B] leading-relaxed">
                        ¿Confirmas eliminar permanentemente la cuenta de{' '}
                        <strong>{deleteTarget.fullName}</strong> ({deleteTarget.email})? Esta acción quedará registrada en auditoría.
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(null)}
                          className="px-4 py-2 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUserStatus(deleteTarget, 'deleted')}
                          className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Sí, eliminar cuenta
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'administradores' && isRootAdmin && (
              <div className="space-y-8">
                <div className="bz-luxury-banner rounded-2xl p-6 sm:p-7 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#E6CFA8]">
                      Exclusivo Administrador 1
                    </p>
                    <h1 className="font-display text-3xl font-semibold text-[#FAF8F4] mt-1">
                      Gestión de cuentas administrativas
                    </h1>
                    <p className="text-xs text-[#F3EEE8]/80 mt-1 max-w-2xl leading-relaxed">
                      Solo tú como Administrador 1 puedes crear cuentas adicionales de administrador, definir directamente sus contraseñas y suspender o revocar sus accesos.
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 border border-[#D6B58A]/40 px-4 py-2.5 text-xs shrink-0">
                    <p className="text-[#E6CFA8] font-medium">Cuentas activas</p>
                    <p className="font-display text-2xl font-semibold tabular-nums text-white">
                      {1 + data.admins.filter((a) => a.status === 'active').length}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleCreateAdminAccount}
                  className="rounded-2xl bg-[#F3EEE8] border border-[#D6B58A]/40 p-6 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#101114]" />
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      Crear nueva cuenta de administrador
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">
                        Nombre completo *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={adminForm.fullName}
                        onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
                        placeholder="Nombre del administrador"
                        className="w-full rounded-lg bg-white border border-[#101114]/20 px-3 py-2 text-sm text-[#101114]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">
                        Correo electrónico *
                      </label>
                      <input
                        type="email"
                        required
                        value={adminForm.email}
                        onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                        placeholder="admin2@beautyzone.mx"
                        className="w-full rounded-lg bg-white border border-[#101114]/20 px-3 py-2 text-sm text-[#101114]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">
                        Teléfono (10 dígitos) *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="\d{10}"
                        required
                        value={adminForm.phone}
                        onChange={(e) =>
                          setAdminForm({
                            ...adminForm,
                            phone: digitsOnly(e.target.value, 10),
                          })
                        }
                        placeholder="5512345678"
                        className="w-full rounded-lg bg-white border border-[#101114]/20 px-3 py-2 text-sm tabular-nums text-[#101114]"
                      />
                      {getTenDigitPhoneWarning(adminForm.phone) && (
                        <p className="mt-1 text-[11px] font-medium text-amber-900">
                          {getTenDigitPhoneWarning(adminForm.phone)}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">
                        Contraseña definida por Admin1 (mín. 8 caracteres) *
                      </label>
                      <div className="relative">
                        <input
                          type={showNewAdminPwd ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          value={adminForm.password}
                          onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                          placeholder="Asigna la contraseña de acceso"
                          className="w-full rounded-lg bg-white border border-[#101114]/20 px-3 py-2 pr-10 text-sm text-[#101114]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewAdminPwd(!showNewAdminPwd)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#24262B]/70 hover:text-[#101114] cursor-pointer"
                          aria-label="Mostrar u ocultar contraseña"
                        >
                          {showNewAdminPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="sm:col-span-2 rounded-xl bg-white border border-[#101114]/15 p-3.5">
                      <label className="block text-xs font-medium text-[#101114] mb-1.5">
                        Permisos iniciales de la cuenta *
                      </label>
                      <div className="flex flex-col sm:flex-row gap-3 text-xs text-[#24262B]">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="adminPermissionMode"
                            checked={!adminForm.adminCanModify}
                            onChange={() => setAdminForm({ ...adminForm, adminCanModify: false })}
                          />
                          <span>
                            <strong>Solo acceso visual (predeterminado):</strong> solo puede consultar información sin modificar nada.
                          </span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="adminPermissionMode"
                            checked={adminForm.adminCanModify}
                            onChange={() => setAdminForm({ ...adminForm, adminCanModify: true })}
                          />
                          <span>
                            <strong>Autorizar modificaciones:</strong> puede editar, aprobar y moderar.
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={creatingAdmin}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] disabled:opacity-50 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#D6B58A]" />
                    {creatingAdmin ? 'Creando cuenta...' : 'Crear cuenta de administrador'}
                  </button>
                </form>

                <div className="rounded-2xl border border-[#101114]/10 bg-white overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F3EEE8] text-[#101114] border-b border-[#101114]/10">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Administrador</th>
                        <th className="py-3 px-4 font-semibold">Teléfono</th>
                        <th className="py-3 px-4 font-semibold">Permisos</th>
                        <th className="py-3 px-4 font-semibold">Estado</th>
                        <th className="py-3 px-4 font-semibold text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#101114]/8">
                      <tr className="bg-[#FAF8F4]">
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#101114]">
                            {user.fullName}{' '}
                            <span className="text-[11px] font-medium text-[#8C6A3D]">(Admin1)</span>
                          </p>
                          <p className="text-[#24262B]">{user.email}</p>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">Principal</td>
                        <td className="py-3.5 px-4 font-semibold text-[#101114]">Control total</td>
                        <td className="py-3.5 px-4 font-semibold text-emerald-900">Activa</td>
                        <td className="py-3.5 px-4 text-right text-[#24262B]/65">
                          Cuenta principal protegida
                        </td>
                      </tr>
                      {data.admins.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 px-4 text-center text-[#24262B]">
                            Aún no se han creado cuentas administrativas adicionales. Solo tú (Admin1) tienes acceso actualmente.
                          </td>
                        </tr>
                      ) : (
                        data.admins.map((adm) => (
                          <tr key={adm.id}>
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-[#101114]">{adm.fullName}</p>
                              <p className="text-[#24262B]">{adm.email}</p>
                              <p className="text-[11px] text-[#24262B]/65 tabular-nums">
                                Alta: {formatDateES(adm.createdAt)}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 tabular-nums">{adm.phone}</td>
                            <td className="py-3.5 px-4">
                              {adm.adminCanModify ? (
                                <span className="inline-block px-2 py-0.5 rounded bg-[#101114] text-[#E6CFA8] text-[11px] font-medium">
                                  Modificación autorizada
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded bg-[#F3EEE8] border border-[#101114]/15 text-[#24262B] text-[11px] font-medium">
                                  Solo acceso visual
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              {adm.status === 'active' ? 'Activa' : 'Suspendida'}
                            </td>
                            <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleToggleAdminPermission(adm)}
                                className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                                  adm.adminCanModify
                                    ? 'border border-[#101114]/25 text-[#24262B] hover:bg-[#F3EEE8]'
                                    : 'bg-[#101114] text-[#E6CFA8]'
                                }`}
                              >
                                {adm.adminCanModify ? 'Dejar solo vista' : 'Autorizar modificar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setAdminPwdTarget(adm);
                                  setAdminPwdVal('');
                                }}
                                className="px-2.5 py-1 rounded border border-[#101114]/20 hover:bg-[#F3EEE8] cursor-pointer"
                              >
                                Cambiar contraseña
                              </button>
                              {adm.status !== 'suspended' ? (
                                <button
                                  type="button"
                                  onClick={() => handleAdminAccountStatus(adm, 'suspended')}
                                  className="px-2.5 py-1 rounded border border-amber-300 text-amber-900 cursor-pointer"
                                >
                                  Suspender
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleAdminAccountStatus(adm, 'active')}
                                  className="px-2.5 py-1 rounded bg-[#101114] text-white cursor-pointer"
                                >
                                  Reactivar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setAdminDeleteTarget(adm)}
                                className="px-2.5 py-1 rounded border border-red-200 text-red-900 cursor-pointer"
                              >
                                Eliminar
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {adminPwdTarget && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <form
                      onSubmit={handleResetAdminPassword}
                      className="max-w-sm w-full rounded-2xl bg-white p-6 space-y-4 border border-[#D6B58A]/45 shadow-xl"
                    >
                      <h3 className="font-display text-2xl font-semibold text-[#101114]">
                        Cambiar contraseña administrativa
                      </h3>
                      <p className="text-xs text-[#24262B] leading-relaxed">
                        Define la nueva contraseña de acceso para <strong>{adminPwdTarget.fullName}</strong> ({adminPwdTarget.email}).
                      </p>
                      <input
                        type="text"
                        required
                        minLength={8}
                        maxLength={128}
                        value={adminPwdVal}
                        onChange={(e) => setAdminPwdVal(e.target.value)}
                        placeholder="Nueva contraseña (mín. 8 caracteres)"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAdminPwdTarget(null)}
                          className="px-4 py-2 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                        >
                          Guardar contraseña
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {adminDeleteTarget && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="max-w-sm w-full rounded-2xl bg-white p-6 space-y-4 border border-[#101114]/15 shadow-xl">
                      <h3 className="font-display text-2xl font-semibold text-[#101114]">
                        Eliminar cuenta administrativa
                      </h3>
                      <p className="text-xs text-[#24262B] leading-relaxed">
                        ¿Confirmas revocar y eliminar permanentemente el acceso administrativo de{' '}
                        <strong>{adminDeleteTarget.fullName}</strong> ({adminDeleteTarget.email})?
                      </p>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAdminDeleteTarget(null)}
                          className="px-4 py-2 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAdminAccountStatus(adminDeleteTarget, 'deleted')}
                          className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          Sí, eliminar administrador
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'profesionales' && (
              <div className="space-y-6">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#101114]">
                    Solicitudes de incorporación profesional
                  </h1>
                  <p className="text-sm text-[#24262B] mt-1">
                    Revisa documentos privados de identidad, experiencia y establecimientos antes de aprobar cuentas.
                  </p>
                </div>

                <div className="space-y-5">
                  {data.applications.map((app) => (
                    <div
                      key={app.id}
                      className="rounded-2xl border border-[#101114]/12 p-6 bg-white space-y-4"
                    >
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                        <div>
                          <p className="text-xs text-[#24262B]/75 tabular-nums">
                            Estado: <strong>{APPLICATION_STATUS_LABELS[app.status]}</strong> ·
                            Recibida: {formatDateES(app.createdAt)}
                          </p>
                          <h2 className="font-display text-2xl font-semibold text-[#101114] mt-0.5">
                            {app.fullName} — {app.commercialName}
                          </h2>
                          <p className="text-xs text-[#24262B] mt-1 tabular-nums">
                            {app.email} · Tel: {app.phone} · Edad: {app.age} años · Exp:{' '}
                            {app.yearsExperience} años
                          </p>
                        </div>

                        {canModify && (
                          <div className="flex flex-wrap gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleReviewApp(app.id, 'in_review')}
                              className="px-3 py-1.5 rounded-lg border border-[#101114]/20 text-xs cursor-pointer"
                            >
                              En revisión
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingAppId(app.id);
                                setReviewNotes(app.reviewNotes || '');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#101114]/20 text-xs cursor-pointer"
                            >
                              Solicitar correcciones
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewApp(app.id, 'approved')}
                              className="px-3.5 py-1.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                            >
                              Aprobar y emitir código
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewApp(app.id, 'rejected')}
                              className="px-3 py-1.5 rounded-lg border border-red-200 text-red-900 text-xs cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F3EEE8] text-xs text-[#24262B]">
                        <div>
                          <p className="font-semibold text-[#101114] mb-1">
                            Documentos privados (solo admin)
                          </p>
                          <p>Archivo: {app.officialIdDocName}</p>
                          <p className="tabular-nums">Folio: {app.officialIdDocNumber}</p>
                          {app.professionalLicense && <p>Cédula: {app.professionalLicense}</p>}
                        </div>
                        <div>
                          <p className="font-semibold text-[#101114] mb-1">Perfil y especialidades</p>
                          <p>{app.specialties.join(' · ')}</p>
                          {app.customSpecialty && (
                            <p className="mt-1 font-medium text-[#101114]">
                              Nueva categoría solicitada: {app.customSpecialty}
                            </p>
                          )}
                          <p className="mt-1">{app.offeredServicesSummary}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-[#101114] mb-1">Establecimiento</p>
                          <p>{app.establishmentName}</p>
                          <p>{ACTIVITY_LABELS[app.activityType]}</p>
                          <p>{app.establishmentAddress}</p>
                        </div>
                      </div>

                      {reviewingAppId === app.id && (
                        <div className="p-4 rounded-xl bg-[#F3EEE8] border border-[#D6B58A] space-y-3">
                          <label className="block text-xs font-semibold text-[#101114]">
                            Observaciones o correcciones solicitadas
                          </label>
                          <input
                            type="text"
                            value={reviewNotes}
                            onChange={(e) => setReviewNotes(e.target.value)}
                            placeholder="Ej. Adjuntar constancia legible o precisar horario..."
                            className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setReviewingAppId(null)}
                              className="text-xs underline cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewApp(app.id, 'correction_requested')}
                              className="px-4 py-1.5 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                            >
                              Enviar solicitud de corrección
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'establecimientos' && (
              <div className="space-y-8">
                <h1 className="font-display text-3xl font-semibold text-[#101114]">
                  Administración de establecimientos
                </h1>

                {canModify && (
                  <form
                    onSubmit={handleCreateEstablishment}
                    className="rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-4"
                  >
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      Registrar nuevo establecimiento
                    </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Nombre comercial *"
                      value={estForm.name}
                      onChange={(e) => setEstForm({ ...estForm, name: e.target.value })}
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Dirección *"
                      value={estForm.address}
                      onChange={(e) => setEstForm({ ...estForm, address: e.target.value })}
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      placeholder="CP (dígitos)"
                      value={estForm.postalCode}
                      onChange={(e) =>
                        setEstForm({
                          ...estForm,
                          postalCode: digitsOnly(e.target.value, 10),
                        })
                      }
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                    />
                    <select
                      value={estForm.activityType}
                      onChange={(e) =>
                        setEstForm({
                          ...estForm,
                          activityType: e.target.value as ActivityType,
                        })
                      }
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                    >
                      <option value="own_establishment">Establecimiento propio</option>
                      <option value="third_party_establishment">Establecimiento de terceros</option>
                      <option value="independent">Independiente</option>
                      <option value="home_service">Servicio a domicilio</option>
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Horarios"
                      value={estForm.hours}
                      onChange={(e) => setEstForm({ ...estForm, hours: e.target.value })}
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs sm:col-span-2"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Latitud (ej. 19.4326)"
                      value={estForm.latitude}
                      onChange={(e) =>
                        setEstForm({
                          ...estForm,
                          latitude: signedDecimalOnly(e.target.value, 6),
                        })
                      }
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Longitud (ej. -99.1332)"
                      value={estForm.longitude}
                      onChange={(e) =>
                        setEstForm({
                          ...estForm,
                          longitude: signedDecimalOnly(e.target.value, 6),
                        })
                      }
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="text"
                      placeholder="Descripción"
                      value={estForm.description}
                      onChange={(e) => setEstForm({ ...estForm, description: e.target.value })}
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs sm:col-span-3"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#101114] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Guardar establecimiento
                    </button>
                  </div>
                </form>
                )}

                {data.establishments.length === 0 ? (
                  <div className="rounded-xl border border-[#101114]/10 bg-white p-8 text-center text-sm text-[#24262B]">
                    Aún no hay establecimientos registrados. Al crear uno o aprobar una solicitud profesional se generará automáticamente su código QR permanente.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-5">
                    {data.establishments.map((est) => {
                      const isQrOpen = openQrEstId === est.id;
                      return (
                        <div
                          key={est.id}
                          className="rounded-2xl border border-[#D6B58A]/45 bg-white p-5 space-y-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div>
                              <p className="text-xs text-[#24262B]/75">
                                {ACTIVITY_LABELS[est.activityType]} ·{' '}
                                {est.status === 'active' ? 'Activo' : 'Oculto'} · ID:{' '}
                                <span className="font-mono">{est.publicSlug || est.id}</span>
                              </p>
                              <h3 className="font-display text-2xl font-semibold text-[#101114]">
                                {est.name}
                              </h3>
                              <p className="text-xs text-[#24262B] mt-1">{est.address}</p>
                              <p className="text-xs text-[#24262B]/75 mt-1 tabular-nums">
                                {est.hours} · ({est.latitude.toFixed(4)}, {est.longitude.toFixed(4)})
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => setOpenQrEstId(isQrOpen ? null : est.id)}
                                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                  isQrOpen
                                    ? 'bg-[#D6B58A] text-[#101114]'
                                    : 'bg-[#101114] text-white'
                                }`}
                              >
                                {isQrOpen ? 'Ocultar código QR' : 'Ver y descargar QR'}
                              </button>
                              {canModify && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleEstStatus(est)}
                                  className="px-3 py-1.5 rounded-lg border border-[#101114]/20 text-xs cursor-pointer"
                                >
                                  {est.status === 'active' ? 'Ocultar' : 'Activar'}
                                </button>
                              )}
                            </div>
                          </div>

                          {isQrOpen && <EstablishmentQRCode establishment={est} compact />}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {tab === 'contenido' && (
              <div className="space-y-8">
                <h1 className="font-display text-3xl font-semibold text-[#101114]">
                  Categorías y moderación de contenido
                </h1>

                {/* Categories Management */}
                <div className="rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-4">
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Categorías y especialidades
                  </h2>
                  {canModify && (
                    <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Nueva categoría o especialidad *"
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Subespecialidades separadas por coma"
                        value={catSubs}
                        onChange={(e) => setCatSubs(e.target.value)}
                        className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#101114] text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#D6B58A]" />
                        Crear categoría
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {data.categories.map((c) => (
                      <div key={c.id} className="bg-white rounded-xl p-4 border border-[#101114]/10 space-y-3">
                        {editingCatId === c.id ? (
                          <form
                            onSubmit={(e) => handleSaveCategoryEdit(e, c.id)}
                            className="space-y-3"
                          >
                            <div>
                              <label className="block text-[11px] text-[#24262B] mb-1">
                                Nombre de la categoría *
                              </label>
                              <input
                                type="text"
                                required
                                value={editCatName}
                                onChange={(e) => setEditCatName(e.target.value)}
                                className="w-full rounded-lg border border-[#101114]/20 px-3 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#24262B] mb-1">
                                Especialidades incluidas (separadas por coma)
                              </label>
                              <input
                                type="text"
                                value={editCatSubs}
                                onChange={(e) => setEditCatSubs(e.target.value)}
                                className="w-full rounded-lg border border-[#101114]/20 px-3 py-1.5 text-xs"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingCatId(null)}
                                className="px-3 py-1.5 text-xs underline cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                className="px-3.5 py-1.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                              >
                                Guardar cambios
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-[11px] font-medium text-[#24262B]/75">
                                  {c.approved ? 'Aceptada y visible' : 'Pendiente de aceptar'}
                                </p>
                                <p className="font-semibold text-sm text-[#101114]">{c.name}</p>
                              </div>
                              {canModify && (
                                <div className="flex flex-wrap gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCategoryApproval(c)}
                                    className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                      c.approved
                                        ? 'border border-[#101114]/20 text-[#24262B]'
                                        : 'bg-[#101114] text-white'
                                    }`}
                                  >
                                    {c.approved ? 'Ocultar' : 'Aceptar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCatId(c.id);
                                      setEditCatName(c.name);
                                      setEditCatSubs(c.subcategories.join(', '));
                                    }}
                                    className="px-2.5 py-1 rounded border border-[#101114]/20 text-[11px] text-[#101114] cursor-pointer"
                                  >
                                    Modificar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteCatTarget(c)}
                                    className="px-2.5 py-1 rounded border border-red-200 text-[11px] text-red-900 cursor-pointer"
                                  >
                                    Eliminar
                                  </button>
                                </div>
                              )}
                            </div>
                            <p className="text-xs text-[#24262B]">
                              {c.subcategories.length > 0
                                ? c.subcategories.join(' · ')
                                : 'Sin subespecialidades definidas'}
                            </p>
                          </>
                        )}
                      </div>
                    ))}
                  </div>

                  {deleteCatTarget && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                      <div className="max-w-sm w-full rounded-2xl bg-white p-6 space-y-4 border border-[#101114]/15 shadow-xl">
                        <h3 className="font-display text-2xl font-semibold text-[#101114]">
                          Eliminar especialidad
                        </h3>
                        <p className="text-xs text-[#24262B] leading-relaxed">
                          ¿Confirmas eliminar la categoría <strong>{deleteCatTarget.name}</strong>? Esta acción quedará registrada en auditoría.
                        </p>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setDeleteCatTarget(null)}
                            className="px-4 py-2 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(deleteCatTarget)}
                            className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Sí, eliminar
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Moderate Services, Products, Portfolio, Reviews */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="rounded-2xl border border-[#101114]/10 p-5 space-y-3">
                    <h3 className="font-display text-xl font-semibold">Servicios ({data.services.length})</h3>
                    {data.services.map((s) => (
                      <div key={s.id} className="flex items-center justify-between text-xs py-2 border-b border-[#101114]/8">
                        <span>
                          {s.name} ·{' '}
                          <span className="tabular-nums">
                            {s.requiresValuation ? 'Valoración' : formatMXN(s.price)}
                          </span>
                        </span>
                        {canModify && (
                          <button
                            type="button"
                            onClick={() => handleModerate('service', s.id, s.published)}
                            className="underline cursor-pointer"
                          >
                            {s.published ? 'Ocultar' : 'Restaurar'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-[#101114]/10 p-5 space-y-3">
                    <h3 className="font-display text-xl font-semibold">Productos ({data.products.length})</h3>
                    {data.products.map((p) => (
                      <div key={p.id} className="flex items-center justify-between text-xs py-2 border-b border-[#101114]/8">
                        <span>
                          {p.name} · <span className="tabular-nums">{formatMXN(p.price)}</span>
                        </span>
                        {canModify && (
                          <button
                            type="button"
                            onClick={() => handleModerate('product', p.id, p.published)}
                            className="underline cursor-pointer"
                          >
                            {p.published ? 'Ocultar' : 'Restaurar'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-[#101114]/10 p-5 space-y-3">
                    <h3 className="font-display text-xl font-semibold">Portafolios ({data.portfolio.length})</h3>
                    {data.portfolio.map((w) => (
                      <div key={w.id} className="flex items-center justify-between text-xs py-2 border-b border-[#101114]/8">
                        <span>{w.title}</span>
                        {canModify && (
                          <button
                            type="button"
                            onClick={() => handleModerate('portfolio', w.id, !w.hiddenByAdmin)}
                            className="underline cursor-pointer"
                          >
                            {w.hiddenByAdmin ? 'Restaurar' : 'Ocultar'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-[#101114]/10 p-5 space-y-3">
                    <h3 className="font-display text-xl font-semibold">Opiniones ({data.reviews.length})</h3>
                    {data.reviews.map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs py-2 border-b border-[#101114]/8 gap-3">
                        <span className="truncate">
                          {r.clientName} ({r.rating}★): {r.comment}
                        </span>
                        {canModify && (
                          <button
                            type="button"
                            onClick={() => handleModerate('review', r.id, !r.hiddenByAdmin)}
                            className="underline shrink-0 cursor-pointer"
                          >
                            {r.hiddenByAdmin ? 'Restaurar' : 'Ocultar'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'reportes' && (
              <div className="space-y-8">
                <h1 className="font-display text-3xl font-semibold text-[#101114]">
                  Reportes, incidencias y bitácora administrativa
                </h1>

                <div className="space-y-3">
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Reportes recibidos ({data.reports.length})
                  </h2>
                  {data.reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-xl border border-[#101114]/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs text-[#24262B]/75 tabular-nums">
                          {rep.targetType} · Estado: <strong>{rep.status}</strong> ·{' '}
                          {formatDateES(rep.createdAt)}
                        </p>
                        <p className="text-sm font-semibold text-[#101114] mt-0.5">
                          {rep.targetLabel} (Reportado por {rep.reporterName})
                        </p>
                        <p className="text-xs text-[#24262B] mt-1">{rep.reason}</p>
                      </div>
                      {canModify && rep.status === 'open' && (
                        <div className="flex gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReportUpdate(rep.id, 'resolved')}
                            className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                          >
                            Marcar resuelto
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReportUpdate(rep.id, 'dismissed')}
                            className="px-3.5 py-2 rounded-lg border border-[#101114]/20 text-xs cursor-pointer"
                          >
                            Desestimar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-[#101114]/10 p-6">
                  <h2 className="font-display text-2xl font-semibold text-[#101114] mb-4">
                    Bitácora de auditoría administrativa
                  </h2>
                  <div className="divide-y divide-[#101114]/8 text-xs">
                    {data.auditLogs.map((log) => (
                      <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#101114]">{log.action}</p>
                          <p className="text-[#24262B]">
                            Responsable: {log.adminEmail} · Afectado: {log.targetAccountOrEntity} · Motivo:{' '}
                            {log.reason}
                          </p>
                        </div>
                        <span className="text-[#24262B]/70 tabular-nums shrink-0">
                          {formatDateES(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#101114]/10 bg-white py-5 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#24262B]">
          <span>BEAUTY ZONE — Tu belleza, en un solo lugar.</span>
          <span>
            Aclaraciones, dudas o sugerencias:{' '}
            <a
              href="https://wa.me/525619898278"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#101114] underline underline-offset-4 hover:text-[#24262B] tabular-nums"
            >
              +52 56 1989 8278
            </a>
            {' · '}
            <a
              href="tel:+525619898278"
              className="text-[#24262B] underline underline-offset-4 hover:text-[#101114]"
            >
              Llamar
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
};

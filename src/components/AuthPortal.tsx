import React, { useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound, Lock, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  digitsOnly,
  getTenDigitPhoneWarning,
  isExactTenDigits,
  signedDecimalOnly,
} from '../lib/validators';
import type {
  ActivityType,
  Establishment,
  PublicCatalogPayload,
  ProfessionalProfile,
  UserAccount,
} from '../types/beautyzone';
import { EstablishmentDetailModal } from './ExploreViews';
import { MediaCaptureInput } from './MediaCaptureInput';
import { PWAInstallButton } from './PWAStatus';
import { SafeImage } from './SafeImage';

const SUPPORT_PHONE_DISPLAY = '+52 56 1989 8278';
const SUPPORT_PHONE_DIGITS = '525619898278';
const RECOVERY_MESSAGE =
  'Perdi mi contraseña, porfavor necesito apoyo. \nMi correo es:\nEscriba su correo en la parte de arriba para evitar retardos.';

interface AuthResult {
  token: string;
  user: UserAccount;
  professionalProfile?: ProfessionalProfile;
}

interface AuthPortalProps {
  catalog: PublicCatalogPayload;
  onAuthenticated: (auth: AuthResult) => void;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({ catalog, onAuthenticated }) => {
  const [pageMode, setPageMode] = useState<'auth' | 'directory'>('auth');
  const [authMode, setAuthMode] = useState<'login' | 'register_client' | 'activate' | 'recover'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [clientReg, setClientReg] = useState({
    fullName: '',
    email: '',
    phone: '',
    city: '',
    postalCode: '',
    password: '',
  });
  const [activationCode, setActivationCode] = useState('');
  const [copiedRecoveryMsg, setCopiedRecoveryMsg] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  // Discreet admin modal (login-only; secondary admins are created inside Admin1 panel)
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [selectedDirEst, setSelectedDirEst] = useState<Establishment | null>(null);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState(false);

  // Professional Application Modal
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applyLoading, setApplyLoading] = useState(false);
  const [appForm, setAppForm] = useState({
    fullName: '',
    birthDate: '1994-05-15',
    age: '32',
    email: '',
    phone: '',
    residence: '',
    profilePhotoUrl: '',
    officialIdDocName: '',
    officialIdDocNumber: '',
    commercialName: '',
    experienceSummary: '',
    yearsExperience: '4',
    specialties: [] as string[],
    customSpecialty: '',
    customSpecialtyDescription: '',
    offeredServicesSummary: '',
    certificatesSummary: '',
    professionalLicense: '',
    establishmentName: '',
    establishmentAddress: '',
    postalCode: '',
    latitude: '19.4326',
    longitude: '-99.1332',
    scheduleSummary: 'Martes a Sábado · 10:00 – 19:00',
    activityType: 'own_establishment' as ActivityType,
  });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthResult>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      onAuthenticated(res);
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthResult>('/api/auth/activate', {
        method: 'POST',
        body: { email, activationCode, password },
      });
      onAuthenticated(res);
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!isExactTenDigits(clientReg.phone)) {
      setFeedback({
        type: 'error',
        text: 'El número telefónico debe contener exactamente 10 dígitos numéricos.',
      });
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<AuthResult>('/api/auth/register-client', {
        method: 'POST',
        body: clientReg,
      });
      onAuthenticated(res);
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyRecoveryMessage = async () => {
    try {
      await navigator.clipboard.writeText(RECOVERY_MESSAGE);
      setCopiedRecoveryMsg(true);
      setTimeout(() => setCopiedRecoveryMsg(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminLoading(true);
    try {
      const res = await apiRequest<AuthResult>('/api/auth/login', {
        method: 'POST',
        body: { email: adminEmail, password: adminPassword, asAdmin: true },
      });
      onAuthenticated(res);
    } catch (err) {
      setAdminError((err as Error).message);
    } finally {
      setAdminLoading(false);
    }
  };

  const toggleSpecialty = (sub: string) => {
    setAppForm((prev) => ({
      ...prev,
      specialties: prev.specialties.includes(sub)
        ? prev.specialties.filter((s) => s !== sub)
        : [...prev.specialties, sub],
    }));
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApplyError(null);
    setApplySuccess(null);

    if (!isExactTenDigits(appForm.phone)) {
      setApplyError('El número telefónico debe contener exactamente 10 dígitos numéricos.');
      return;
    }
    const parsedAge = Number.parseInt(appForm.age, 10);
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 99) {
      setApplyError('La edad debe ser un número entero entre 18 y 99 años.');
      return;
    }
    const parsedExp = Number.parseInt(appForm.yearsExperience, 10);
    if (!Number.isInteger(parsedExp) || parsedExp < 0 || parsedExp > 70) {
      setApplyError('Los años de experiencia deben ser un número entero entre 0 y 70.');
      return;
    }
    if (!/^\d{4,10}$/.test(appForm.postalCode.trim())) {
      setApplyError('El código postal debe contener únicamente entre 4 y 10 dígitos.');
      return;
    }
    const parsedLat = Number(appForm.latitude);
    const parsedLng = Number(appForm.longitude);
    if (
      !Number.isFinite(parsedLat) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      !Number.isFinite(parsedLng) ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setApplyError('Ingresa coordenadas numéricas válidas de latitud y longitud.');
      return;
    }

    setApplyLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>('/api/applications', {
        method: 'POST',
        body: {
          ...appForm,
          age: parsedAge,
          yearsExperience: parsedExp,
          latitude: parsedLat,
          longitude: parsedLng,
        },
      });
      setApplySuccess(res.message);
    } catch (err) {
      setApplyError((err as Error).message);
    } finally {
      setApplyLoading(false);
    }
  };

  const clientPhoneWarning = getTenDigitPhoneWarning(clientReg.phone);
  const appPhoneWarning = getTenDigitPhoneWarning(appForm.phone);

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#101114] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D6B58A]/45">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 min-h-16 py-2.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setPageMode('auth')}
            className="font-display text-2xl font-semibold tracking-wider text-[#101114] whitespace-nowrap shrink-0 cursor-pointer"
          >
            BEAUTY ZONE
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#24262B]">
            <button
              type="button"
              onClick={() => setPageMode('auth')}
              className={`hover:text-[#101114] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pageMode === 'auth' ? 'text-[#101114] font-semibold' : ''
              }`}
            >
              Inicio de sesión
            </button>
            <button
              type="button"
              onClick={() => setPageMode('directory')}
              className={`hover:text-[#101114] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pageMode === 'directory' ? 'text-[#101114] font-semibold' : ''
              }`}
            >
              Directorio
            </button>
            {pageMode === 'directory' && (
              <>
                <a href="#especialidades" className="hover:text-[#101114] transition-colors whitespace-nowrap shrink-0">
                  Especialidades
                </a>
                <a href="#profesionales" className="hover:text-[#101114] transition-colors whitespace-nowrap shrink-0">
                  Profesionales
                </a>
                <a href="#establecimientos" className="hover:text-[#101114] transition-colors whitespace-nowrap shrink-0">
                  Establecimientos
                </a>
              </>
            )}
          </nav>

          <div className="flex flex-col items-stretch gap-1.5 shrink-0">
            {pageMode === 'directory' ? (
              <button
                type="button"
                onClick={() => setPageMode('auth')}
                className="px-4 py-1.5 text-xs font-medium bg-[#101114] text-white rounded-lg hover:bg-[#24262B] transition-colors whitespace-nowrap shrink-0 text-center cursor-pointer"
              >
                Iniciar sesión
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setApplySuccess(null);
                  setApplyError(null);
                  setShowApplyModal(true);
                }}
                className="px-4 py-1.5 text-xs font-medium bg-[#101114] text-white rounded-lg hover:bg-[#24262B] transition-colors whitespace-nowrap shrink-0 text-center cursor-pointer"
              >
                Unirme como profesional
              </button>
            )}
            <PWAInstallButton className="w-full justify-center py-1.5" />
          </div>
        </div>
      </header>

      {pageMode === 'auth' ? (
        /* Main Split Editorial Hero + Access Card (Login Screen Only) */
        <main id="inicio" className="flex-1 flex items-center">
          <section className="w-full max-w-7xl mx-auto px-4 sm:px-8 py-8 lg:py-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Editorial Photography Showcase */}
              <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#101114] min-h-[380px] lg:min-h-[560px] flex flex-col justify-end border border-[#D6B58A]/45">
                <SafeImage
                  src="/src/assets/images/hero_beauty_atelier_1796050431660.jpg"
                  alt="Atelier minimalista de belleza BEAUTY ZONE"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#101114]/90 via-[#101114]/40 to-transparent" />
                <div className="relative z-10 p-6 sm:p-10 text-white max-w-2xl">
                  <p className="text-[11px] tracking-[0.22em] text-[#D6B58A] font-semibold mb-2">
                    CUIDADO PERSONAL Y ESTÉTICA PROFESIONAL
                  </p>
                  <h1 className="font-display text-4xl sm:text-5xl font-semibold leading-[1.08] tracking-tight text-balance">
                    Tu belleza, en un solo lugar.
                  </h1>
                  <p className="mt-3 text-sm sm:text-base text-[#F3EEE8]/90 leading-relaxed max-w-xl">
                    Descubre especialistas verificados, consulta trabajos reales, reserva citas según disponibilidad real y solicita productos profesionales.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center gap-5">
                    <button
                      type="button"
                      onClick={() => {
                        setApplySuccess(null);
                        setApplyError(null);
                        setShowApplyModal(true);
                      }}
                      className="px-5 py-2.5 rounded-lg bg-[#D6B58A] text-[#101114] text-xs font-semibold hover:bg-[#E6CFA8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Solicitar incorporación profesional
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPageMode('directory');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-xs font-medium text-[#FAF8F4] underline underline-offset-4 hover:text-[#D6B58A] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Visitar Directorio
                    </button>
                  </div>
                </div>
              </div>

              {/* Authentication Card (Section 4) */}
              <div className="lg:col-span-5 bg-[#F3EEE8]/90 rounded-2xl p-6 sm:p-8 flex flex-col justify-between border border-[#D6B58A]/45 shadow-sm">
                <div>
                  <div className="flex items-center justify-between border-b border-[#101114]/10 pb-4 mb-6">
                    <div>
                      <h2 className="font-display text-3xl font-semibold text-[#101114]">
                        {authMode === 'login'
                          ? 'Iniciar sesión'
                          : authMode === 'register_client'
                          ? 'Crear cuenta de cliente'
                          : authMode === 'activate'
                          ? 'Activar profesional'
                          : 'Recuperar contraseña'}
                      </h2>
                      <p className="text-xs text-[#24262B] mt-1">
                        {authMode === 'login'
                          ? 'Ingresa con tu cuenta de cliente o profesional habilitado.'
                          : authMode === 'register_client'
                          ? 'Registro exclusivo para clientes. Si eres profesional, envía tu solicitud a administración.'
                          : authMode === 'activate'
                          ? 'Exclusivo para profesionales aprobados con código de acceso emitido por administración.'
                          : 'Asistencia directa para clientes que olvidaron su contraseña.'}
                      </p>
                    </div>
                  </div>

                  {/* Mode Switcher */}
                  <div className="grid grid-cols-4 gap-1 p-1 bg-white rounded-lg border border-[#101114]/10 mb-6">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setFeedback(null);
                      }}
                      className={`py-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        authMode === 'login'
                          ? 'bg-[#101114] text-white'
                          : 'text-[#24262B] hover:text-[#101114]'
                      }`}
                    >
                      Acceso
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register_client');
                        setFeedback(null);
                      }}
                      className={`py-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        authMode === 'register_client'
                          ? 'bg-[#101114] text-white'
                          : 'text-[#24262B] hover:text-[#101114]'
                      }`}
                    >
                      Crear cuenta
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('activate');
                        setFeedback(null);
                      }}
                      className={`py-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        authMode === 'activate'
                          ? 'bg-[#101114] text-white'
                          : 'text-[#24262B] hover:text-[#101114]'
                      }`}
                    >
                      Profesional
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('recover');
                        setFeedback(null);
                      }}
                      className={`py-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        authMode === 'recover'
                          ? 'bg-[#101114] text-white'
                          : 'text-[#24262B] hover:text-[#101114]'
                      }`}
                    >
                      Recuperar
                    </button>
                  </div>

                  {feedback && (
                    <div
                      role="alert"
                      className={`mb-4 rounded-lg px-3.5 py-2.5 text-xs leading-relaxed border ${
                        feedback.type === 'error'
                          ? 'bg-red-50 text-red-900 border-red-200'
                          : 'bg-white text-[#101114] border-[#D6B58A]'
                      }`}
                    >
                      <p>{feedback.text}</p>
                    </div>
                  )}

                  {authMode === 'login' && (
                    <form onSubmit={handleLogin} className="space-y-4">
                      <div>
                        <label htmlFor="login-email" className="block text-xs font-medium text-[#24262B] mb-1.5">
                          Correo electrónico
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nombre@correo.com"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3.5 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#101114]"
                        />
                      </div>

                      <div>
                        <label htmlFor="login-password" className="block text-xs font-medium text-[#24262B] mb-1.5">
                          Contraseña
                        </label>
                        <div className="relative">
                          <input
                            id="login-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Ingresa tu contraseña"
                            className="w-full rounded-lg bg-white border border-[#101114]/15 px-3.5 py-2.5 pr-10 text-sm text-[#101114] focus:outline-none focus:border-[#101114]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label="Mostrar u ocultar contraseña"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#24262B]/70 hover:text-[#101114]"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 rounded-lg bg-[#101114] text-white text-sm font-medium hover:bg-[#24262B] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {loading ? 'Verificando...' : 'Iniciar sesión'}
                      </button>

                      <div className="flex items-center justify-between pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('recover');
                            setFeedback(null);
                          }}
                          className="text-[#24262B] hover:text-[#101114] underline underline-offset-4 cursor-pointer"
                        >
                          ¿Olvidaste tu contraseña?
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPageMode('directory');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="font-medium text-[#101114] hover:text-[#24262B] underline underline-offset-4 cursor-pointer"
                        >
                          Visitar Directorio
                        </button>
                      </div>
                    </form>
                  )}

                  {authMode === 'register_client' && (
                    <form onSubmit={handleRegisterClient} className="space-y-3">
                      <div className="rounded-lg bg-white/80 border border-[#D6B58A] px-3 py-2 text-[11px] text-[#101114] flex items-center justify-between gap-2">
                        <span>
                          Solo cuentas de <strong>Cliente</strong>. ¿Eres profesional?
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setApplySuccess(null);
                            setApplyError(null);
                            setShowApplyModal(true);
                          }}
                          className="font-semibold underline underline-offset-2 whitespace-nowrap cursor-pointer"
                        >
                          Enviar solicitud
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-[#24262B] mb-1">
                            Nombre completo *
                          </label>
                          <input
                            type="text"
                            required
                            value={clientReg.fullName}
                            onChange={(e) => setClientReg({ ...clientReg, fullName: e.target.value })}
                            placeholder="Tu nombre completo"
                            className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm text-[#101114]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#24262B] mb-1">
                            Correo electrónico *
                          </label>
                          <input
                            type="email"
                            required
                            value={clientReg.email}
                            onChange={(e) => setClientReg({ ...clientReg, email: e.target.value })}
                            placeholder="tu@correo.com"
                            className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm text-[#101114]"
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
                            value={clientReg.phone}
                            onChange={(e) =>
                              setClientReg({
                                ...clientReg,
                                phone: digitsOnly(e.target.value, 10),
                              })
                            }
                            placeholder="5512345678"
                            className={`w-full rounded-lg bg-white border px-3 py-2 text-sm tabular-nums text-[#101114] focus:outline-none ${
                              clientPhoneWarning
                                ? 'border-amber-600'
                                : 'border-[#101114]/15 focus:border-[#101114]'
                            }`}
                          />
                          {clientPhoneWarning ? (
                            <p role="status" className="mt-1 text-[11px] font-medium text-amber-900">
                              {clientPhoneWarning}
                            </p>
                          ) : clientReg.phone.length === 10 ? (
                            <p className="mt-1 text-[11px] text-emerald-800 tabular-nums">
                              Número válido (10/10 dígitos).
                            </p>
                          ) : null}
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#24262B] mb-1">Ciudad</label>
                          <input
                            type="text"
                            value={clientReg.city}
                            onChange={(e) => setClientReg({ ...clientReg, city: e.target.value })}
                            placeholder="Opcional"
                            className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm text-[#101114]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#24262B] mb-1">
                            Contraseña (mín. 8) *
                          </label>
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={clientReg.password}
                            onChange={(e) => setClientReg({ ...clientReg, password: e.target.value })}
                            placeholder="Mínimo 8 caracteres"
                            className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm text-[#101114]"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 rounded-lg bg-[#101114] text-white text-sm font-medium hover:bg-[#24262B] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {loading ? 'Creando cuenta...' : 'Crear cuenta de cliente'}
                      </button>
                      <div className="text-right pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPageMode('directory');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs font-medium text-[#101114] hover:text-[#24262B] underline underline-offset-4 cursor-pointer"
                        >
                          Visitar Directorio
                        </button>
                      </div>
                    </form>
                  )}

                  {authMode === 'activate' && (
                    <form onSubmit={handleActivate} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-[#24262B] mb-1.5">
                          Correo electrónico de profesional aprobado
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="tu@correo.com"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3.5 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#101114]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#24262B] mb-1.5">
                          Código de acceso emitido por administración
                        </label>
                        <input
                          type="text"
                          required
                          value={activationCode}
                          onChange={(e) => setActivationCode(e.target.value)}
                          placeholder="Código de 8 caracteres"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3.5 py-2.5 text-sm uppercase tracking-wider text-[#101114] focus:outline-none focus:border-[#101114]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#24262B] mb-1.5">
                          Define tu contraseña (mín. 8 caracteres)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Crea una contraseña segura"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3.5 py-2.5 text-sm text-[#101114] focus:outline-none focus:border-[#101114]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 rounded-lg bg-[#101114] text-white text-sm font-medium hover:bg-[#24262B] transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {loading ? 'Activando...' : 'Activar cuenta profesional'}
                      </button>
                      <div className="text-right pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPageMode('directory');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs font-medium text-[#101114] hover:text-[#24262B] underline underline-offset-4 cursor-pointer"
                        >
                          Visitar Directorio
                        </button>
                      </div>
                    </form>
                  )}

                  {authMode === 'recover' && (
                    <div className="space-y-4">
                      <div className="rounded-xl bg-white border border-[#101114]/12 p-4 space-y-3">
                        <p className="text-xs font-semibold text-[#101114]">
                          Soporte directo para recuperación de contraseña ({SUPPORT_PHONE_DISPLAY})
                        </p>
                        <p className="text-xs text-[#24262B] leading-relaxed">
                          Si olvidaste tu contraseña de cliente, envía un mensaje directo al número{' '}
                          <strong className="tabular-nums">{SUPPORT_PHONE_DISPLAY}</strong> con tu correo registrado:
                        </p>
                        <pre className="rounded-lg bg-[#F3EEE8] border border-[#101114]/10 p-3 text-[11px] text-[#101114] whitespace-pre-wrap font-sans leading-relaxed">
                          {RECOVERY_MESSAGE}
                        </pre>
                        <div className="flex flex-col gap-2">
                          <a
                            href={`https://wa.me/${SUPPORT_PHONE_DIGITS}?text=${encodeURIComponent(RECOVERY_MESSAGE)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-3 px-4 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] transition-colors inline-flex items-center justify-center gap-2"
                          >
                            <MessageCircle className="w-4 h-4 text-[#D6B58A]" />
                            Enviar mensaje directo al {SUPPORT_PHONE_DISPLAY}
                          </a>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <a
                              href={`sms:+${SUPPORT_PHONE_DIGITS}?body=${encodeURIComponent(RECOVERY_MESSAGE)}`}
                              className="text-[#24262B] hover:text-[#101114] underline underline-offset-4"
                            >
                              Enviar por SMS
                            </a>
                            <button
                              type="button"
                              onClick={handleCopyRecoveryMessage}
                              className="inline-flex items-center gap-1 text-[#24262B] hover:text-[#101114] underline underline-offset-4 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedRecoveryMsg ? 'Mensaje copiado' : 'Copiar mensaje'}
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="text-right pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPageMode('directory');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="text-xs font-medium text-[#101114] hover:text-[#24262B] underline underline-offset-4 cursor-pointer"
                        >
                          Visitar Directorio
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Discreet Admin Access + Onboarding link */}
                <div className="pt-6 mt-6 border-t border-[#101114]/10 flex items-center justify-between text-xs text-[#24262B]">
                  <button
                    type="button"
                    onClick={() => {
                      setApplySuccess(null);
                      setApplyError(null);
                      setShowApplyModal(true);
                    }}
                    className="hover:text-[#101114] underline underline-offset-4 cursor-pointer"
                  >
                    ¿Eres especialista? Postúlate aquí
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminError(null);
                      setShowAdminModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-[#24262B]/70 hover:text-[#101114] transition-colors cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    Acceso administrativo
                  </button>
                </div>
              </div>
            </div>
          </section>
        </main>
      ) : (
        /* Separated Directory View (Especialidades, Profesionales y Establecimientos) */
        <main id="directorio" className="flex-1">
          <section className="border-b border-[#101114]/10 bg-white py-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setPageMode('auth');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-xs font-medium text-[#24262B] hover:text-[#101114] underline underline-offset-4 cursor-pointer"
                >
                  ← Volver al inicio de sesión
                </button>
                <h1 className="font-display text-4xl font-semibold text-[#101114] mt-3">
                  Directorio BEAUTY ZONE
                </h1>
                <p className="text-sm text-[#24262B] mt-1 max-w-2xl">
                  Explora nuestras especialidades verificadas, profesionales activos y establecimientos asociados. Para reservar citas o escribirles directamente, inicia sesión con tu cuenta habilitada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPageMode('auth');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
              >
                Iniciar sesión para reservar
              </button>
            </div>
          </section>

          {/* Specialties Preview Strip */}
          <section id="especialidades" className="border-b border-[#101114]/10 bg-[#F3EEE8]/45 py-12">
            <div className="max-w-7xl mx-auto px-4 sm:px-8">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-display text-3xl font-semibold text-[#101114]">
                    Especialidades verificadas
                  </h2>
                  <p className="text-sm text-[#24262B] mt-1">
                    Categorías estructuradas para comparar profesionales, servicios y portafolios reales.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {catalog.categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="bg-white rounded-xl p-6 border border-[#101114]/10 flex flex-col justify-between"
                  >
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#101114]">{cat.name}</h3>
                      <p className="mt-2.5 text-xs text-[#24262B] leading-relaxed">
                        {cat.subcategories.join(' · ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Curated Professionals Showcase (Read-only Preview) */}
          <section id="profesionales" className="max-w-7xl mx-auto px-4 sm:px-8 py-14">
            <div className="mb-8">
              <h2 className="font-display text-3xl font-semibold text-[#101114]">
                Profesionales en BEAUTY ZONE
              </h2>
              <p className="text-sm text-[#24262B] mt-1">
                Inicia sesión con tu cuenta habilitada para reservar citas, consultar disponibilidad y conversar directamente.
              </p>
            </div>
            {catalog.professionals.length === 0 ? (
              <div className="rounded-xl border border-[#101114]/10 bg-[#F3EEE8]/45 p-8 text-center text-sm text-[#24262B]">
                Aún no hay profesionales registrados en el directorio.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {catalog.professionals.map((pro) => {
                  const proReviews = catalog.reviews.filter((r) => r.professionalId === pro.id);
                  const avg =
                    proReviews.length > 0
                      ? (proReviews.reduce((s, r) => s + r.rating, 0) / proReviews.length).toFixed(1)
                      : 'Nuevo';
                  return (
                    <article
                      key={pro.id}
                      className="bg-white rounded-xl overflow-hidden border border-[#101114]/10 flex flex-col"
                    >
                      <div className="aspect-[3/4] bg-[#F3EEE8] overflow-hidden">
                        <SafeImage src={pro.avatarUrl} alt={pro.fullName} />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-xs text-[#24262B]/75">
                            {pro.locationLabel} · <span className="tabular-nums">{pro.yearsExperience} años exp.</span>
                          </p>
                          <h3 className="font-display text-xl font-semibold text-[#101114] mt-1">
                            {pro.fullName}
                          </h3>
                          <p className="text-xs text-[#24262B] mt-1 line-clamp-2">{pro.specialties.join(' · ')}</p>
                        </div>
                        <p className="mt-3 pt-3 border-t border-[#101114]/8 text-xs text-[#101114] font-medium tabular-nums">
                          {pro.establishmentName} · ★ {avg}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Establishments Strip */}
          <section id="establecimientos" className="border-t border-[#101114]/10 bg-[#101114] text-white py-14">
            <div className="max-w-7xl mx-auto px-4 sm:px-8">
              <h2 className="font-display text-3xl font-semibold text-[#F3EEE8] mb-8">
                Establecimientos y estudios asociados
              </h2>
              {catalog.establishments.length === 0 ? (
                <div className="rounded-xl border border-white/15 bg-[#24262B] p-8 text-center text-sm text-[#F3EEE8]/80">
                  Aún no hay establecimientos registrados en el directorio.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {catalog.establishments.map((est) => (
                    <button
                      key={est.id}
                      type="button"
                      onClick={() => setSelectedDirEst(est)}
                      className="text-left rounded-xl overflow-hidden bg-[#24262B] border border-[#D6B58A]/35 hover:border-[#D6B58A] transition-colors flex flex-col cursor-pointer"
                    >
                      <div className="aspect-[4/3] overflow-hidden bg-[#101114]">
                        <SafeImage src={est.photos[0]} alt={est.name} />
                      </div>
                      <div className="p-5 flex-1 flex flex-col justify-between w-full">
                        <div>
                          <h3 className="font-display text-2xl font-semibold text-[#F3EEE8]">{est.name}</h3>
                          <p className="mt-2 text-xs text-[#F3EEE8]/80 leading-relaxed">{est.description}</p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-white/10 text-xs text-[#D6B58A] space-y-1">
                          <p>{est.address}</p>
                          <p className="text-[#F3EEE8]/70">{est.hours}</p>
                          <p className="pt-1 font-semibold underline underline-offset-4 text-[#E6CFA8]">
                            Ver perfil completo del establecimiento →
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        </main>
      )}

      <footer className="border-t border-[#101114]/10 bg-white py-6 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#24262B]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-center sm:text-left">
            <span>BEAUTY ZONE — Tu belleza, en un solo lugar.</span>
            <span className="hidden sm:inline text-[#101114]/25">|</span>
            <span>
              Aclaraciones, dudas o sugerencias:{' '}
              <a
                href={`https://wa.me/${SUPPORT_PHONE_DIGITS}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#101114] underline underline-offset-4 hover:text-[#24262B] tabular-nums"
              >
                {SUPPORT_PHONE_DISPLAY}
              </a>
              {' · '}
              <a
                href={`tel:+${SUPPORT_PHONE_DIGITS}`}
                className="text-[#24262B] underline underline-offset-4 hover:text-[#101114]"
              >
                Llamar
              </a>
            </span>
          </div>
          <div className="flex items-center gap-6 shrink-0">
            <button
              type="button"
              onClick={() => {
                setApplySuccess(null);
                setApplyError(null);
                setShowApplyModal(true);
              }}
              className="hover:text-[#101114] cursor-pointer"
            >
              Solicitud profesional
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminError(null);
                setShowAdminModal(true);
              }}
              className="hover:text-[#101114] cursor-pointer"
            >
              Administración
            </button>
          </div>
        </div>
      </footer>

      {/* Discreet Admin Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-[#FAF8F4] p-6 sm:p-8 shadow-2xl border border-[#D6B58A]/45">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#101114]" />
                <h3 className="font-display text-2xl font-semibold text-[#101114]">
                  Acceso administrativo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="p-2 rounded-lg text-[#24262B] hover:bg-[#F3EEE8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#24262B] leading-relaxed mb-5">
              Área restringida para administración y moderación de BEAUTY ZONE. Solo el administrador principal y las cuentas autorizadas desde el panel pueden ingresar.
            </p>

            {adminError && (
              <div className="mb-4 rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-900">
                {adminError}
              </div>
            )}

            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#24262B] mb-1.5">
                  Correo administrativo
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="correo@beautyzone.mx"
                  className="w-full rounded-lg bg-white border border-[#101114]/20 px-3.5 py-2.5 text-sm text-[#101114]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#24262B] mb-1.5">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg bg-white border border-[#101114]/20 px-3.5 py-2.5 pr-10 text-sm text-[#101114]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword(!showAdminPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#24262B]/70 hover:text-[#101114] cursor-pointer"
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={adminLoading}
                className="w-full py-3 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#D6B58A]" />
                {adminLoading ? 'Verificando...' : 'Ingresar al panel'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Professional Incorporation Application Modal (Section 5) */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-[#101114]/10 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#101114]/10 mb-6">
              <div>
                <h3 className="font-display text-3xl font-semibold text-[#101114]">
                  Solicitud de incorporación profesional
                </h3>
                <p className="text-xs text-[#24262B] mt-1">
                  Tu solicitud será revisada por administración antes de activar tu cuenta en BEAUTY ZONE.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="p-2 rounded-lg text-[#24262B] hover:bg-[#F3EEE8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {applySuccess ? (
              <div className="rounded-xl bg-[#F3EEE8] p-6 border border-[#D6B58A] text-center space-y-3">
                <p className="font-display text-2xl font-semibold text-[#101114]">Solicitud recibida</p>
                <p className="text-sm text-[#24262B]">{applySuccess}</p>
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="mt-2 px-6 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                >
                  Volver al inicio
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="space-y-6">
                {applyError && (
                  <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-900">
                    {applyError}
                  </div>
                )}

                {/* 1. Información personal */}
                <div>
                  <h4 className="text-sm font-semibold text-[#101114] mb-3">01. Información personal</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Nombre completo *</label>
                      <input
                        type="text"
                        required
                        value={appForm.fullName}
                        onChange={(e) => setAppForm({ ...appForm, fullName: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Fecha nacimiento *</label>
                        <input
                          type="date"
                          required
                          value={appForm.birthDate}
                          onChange={(e) => setAppForm({ ...appForm, birthDate: e.target.value })}
                          className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Edad (entero) *</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={2}
                          required
                          value={appForm.age}
                          onChange={(e) =>
                            setAppForm({ ...appForm, age: digitsOnly(e.target.value, 2) })
                          }
                          placeholder="18-99"
                          className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Correo electrónico *</label>
                      <input
                        type="email"
                        required
                        value={appForm.email}
                        onChange={(e) => setAppForm({ ...appForm, email: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">
                        Teléfono (10 dígitos) *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="\d{10}"
                        required
                        value={appForm.phone}
                        onChange={(e) =>
                          setAppForm({ ...appForm, phone: digitsOnly(e.target.value, 10) })
                        }
                        placeholder="5512345678"
                        className={`w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                          appPhoneWarning ? 'border-amber-600' : 'border-[#101114]/20'
                        }`}
                      />
                      {appPhoneWarning && (
                        <p role="status" className="mt-1 text-[11px] font-medium text-amber-900">
                          {appPhoneWarning}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Lugar de residencia *</label>
                      <input
                        type="text"
                        required
                        value={appForm.residence}
                        onChange={(e) => setAppForm({ ...appForm, residence: e.target.value })}
                        placeholder="Colonia, Ciudad"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Documento oficial *</label>
                        <input
                          type="text"
                          required
                          value={appForm.officialIdDocName}
                          onChange={(e) => setAppForm({ ...appForm, officialIdDocName: e.target.value })}
                          placeholder="INE / Pasaporte"
                          className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Folio / Número *</label>
                        <input
                          type="text"
                          required
                          value={appForm.officialIdDocNumber}
                          onChange={(e) => setAppForm({ ...appForm, officialIdDocNumber: e.target.value })}
                          placeholder="Uso privado admin"
                          className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <MediaCaptureInput
                        label="Fotografía de perfil"
                        value={appForm.profilePhotoUrl}
                        onChange={(val) => setAppForm({ ...appForm, profilePhotoUrl: val })}
                        facingMode="user"
                        guideType="profile"
                        helperText="Toma una foto o elige de tu galería"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Información profesional */}
                <div className="pt-4 border-t border-[#101114]/10">
                  <h4 className="text-sm font-semibold text-[#101114] mb-3">02. Información profesional</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Nombre comercial *</label>
                      <input
                        type="text"
                        required
                        value={appForm.commercialName}
                        onChange={(e) => setAppForm({ ...appForm, commercialName: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Años de experiencia (entero) *</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        required
                        value={appForm.yearsExperience}
                        onChange={(e) =>
                          setAppForm({
                            ...appForm,
                            yearsExperience: digitsOnly(e.target.value, 2),
                          })
                        }
                        placeholder="0-70"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#24262B] mb-1">Experiencia y trayectoria *</label>
                      <textarea
                        required
                        rows={2}
                        value={appForm.experienceSummary}
                        onChange={(e) => setAppForm({ ...appForm, experienceSummary: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#24262B] mb-1.5">Especialidades</label>
                      <div className="flex flex-wrap gap-1.5">
                        {catalog.categories.flatMap((c) => c.subcategories).map((sub) => {
                          const selected = appForm.specialties.includes(sub);
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => toggleSpecialty(sub)}
                              className={`px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#101114] text-white border-[#101114]'
                                  : 'bg-[#F3EEE8]/60 text-[#24262B] border-[#101114]/10 hover:border-[#101114]/40'
                              }`}
                            >
                              {sub}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Otra especialidad (opcional)</label>
                      <input
                        type="text"
                        value={appForm.customSpecialty}
                        onChange={(e) => setAppForm({ ...appForm, customSpecialty: e.target.value })}
                        placeholder="Sujeta a autorización administrativa"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Certificados o cédula profesional</label>
                      <input
                        type="text"
                        value={appForm.certificatesSummary}
                        onChange={(e) => setAppForm({ ...appForm, certificatesSummary: e.target.value })}
                        placeholder="Constancias o folio cuando aplique"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#24262B] mb-1">Servicios ofrecidos y precios estimados *</label>
                      <input
                        type="text"
                        required
                        value={appForm.offeredServicesSummary}
                        onChange={(e) => setAppForm({ ...appForm, offeredServicesSummary: e.target.value })}
                        placeholder="Ej. Corte $150 MXN, Balayage $1,200 MXN"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Información del establecimiento */}
                <div className="pt-4 border-t border-[#101114]/10">
                  <h4 className="text-sm font-semibold text-[#101114] mb-3">03. Establecimiento y modalidad</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Tipo de actividad *</label>
                      <select
                        value={appForm.activityType}
                        onChange={(e) =>
                          setAppForm({ ...appForm, activityType: e.target.value as ActivityType })
                        }
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm bg-white"
                      >
                        <option value="own_establishment">Establecimiento propio</option>
                        <option value="third_party_establishment">Establecimiento de terceros</option>
                        <option value="independent">Profesional independiente</option>
                        <option value="home_service">Servicio a domicilio</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Nombre del establecimiento *</label>
                      <input
                        type="text"
                        required
                        value={appForm.establishmentName}
                        onChange={(e) => setAppForm({ ...appForm, establishmentName: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Dirección *</label>
                      <input
                        type="text"
                        required
                        value={appForm.establishmentAddress}
                        onChange={(e) => setAppForm({ ...appForm, establishmentAddress: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Código postal (solo dígitos) *</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={10}
                        pattern="\d{4,10}"
                        required
                        value={appForm.postalCode}
                        onChange={(e) =>
                          setAppForm({ ...appForm, postalCode: digitsOnly(e.target.value, 10) })
                        }
                        placeholder="06700"
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Horarios de atención *</label>
                      <input
                        type="text"
                        required
                        value={appForm.scheduleSummary}
                        onChange={(e) => setAppForm({ ...appForm, scheduleSummary: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Latitud</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={appForm.latitude}
                          onChange={(e) =>
                            setAppForm({
                              ...appForm,
                              latitude: signedDecimalOnly(e.target.value, 6),
                            })
                          }
                          className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Longitud</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={appForm.longitude}
                          onChange={(e) =>
                            setAppForm({
                              ...appForm,
                              longitude: signedDecimalOnly(e.target.value, 6),
                            })
                          }
                          className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#101114]/10">
                  <button
                    type="button"
                    onClick={() => setShowApplyModal(false)}
                    className="px-4 py-2.5 rounded-lg border border-[#101114]/20 text-xs font-medium text-[#24262B] hover:bg-[#F3EEE8] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={applyLoading}
                    className="px-6 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] disabled:opacity-50 cursor-pointer"
                  >
                    {applyLoading ? 'Enviando solicitud...' : 'Enviar solicitud de incorporación'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {selectedDirEst && (
        <EstablishmentDetailModal
          isPublicVisitor
          establishment={selectedDirEst}
          catalog={catalog}
          onClose={() => setSelectedDirEst(null)}
          onRequestLogin={() => {
            setSelectedDirEst(null);
            setPageMode('auth');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
    </div>
  );
};

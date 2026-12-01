import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Compass,
  Home,
  LogOut,
  MessageSquare,
  Search,
  Star,
  User,
} from 'lucide-react';
import {
  ACTIVITY_LABELS,
  APPOINTMENT_STATUS_LABELS,
  apiRequest,
  formatDateES,
  formatMXN,
} from '../lib/api';
import {
  digitsOnly,
  getTenDigitPhoneWarning,
  isExactTenDigits,
} from '../lib/validators';
import type {
  AppNotification,
  Appointment,
  Establishment,
  ProfessionalProfile,
  PublicCatalogPayload,
  PurchaseRequest,
  UserAccount,
} from '../types/beautyzone';
import { EstablishmentDetailModal, ProfessionalDetailModal } from './ExploreViews';
import { MessagingView } from './MessagingView';
import { PWAInstallButton } from './PWAStatus';
import { SafeImage } from './SafeImage';

type ClientTab = 'inicio' | 'explorar' | 'citas' | 'mensajes' | 'perfil';

interface ClientWorkspaceProps {
  token: string;
  user: UserAccount;
  catalog: PublicCatalogPayload;
  onUserUpdated: (user: UserAccount) => void;
  onRefreshCatalog: () => void;
  onLogout: () => void;
}

export const ClientWorkspace: React.FC<ClientWorkspaceProps> = ({
  token,
  user,
  catalog,
  onUserUpdated,
  onRefreshCatalog,
  onLogout,
}) => {
  const [tab, setTab] = useState<ClientTab>('inicio');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  // Explore state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [exploreView, setExploreView] = useState<
    'profesionales' | 'especialidades' | 'servicios' | 'establecimientos' | 'productos'
  >('profesionales');

  const [selectedPro, setSelectedPro] = useState<ProfessionalProfile | null>(null);
  const [selectedEst, setSelectedEst] = useState<Establishment | null>(null);
  const [chatPeerId, setChatPeerId] = useState<string | null>(null);

  // Review state
  const [reviewApt, setReviewApt] = useState<Appointment | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  // Profile form
  const [profileForm, setProfileForm] = useState({
    fullName: user.fullName,
    phone: user.phone,
    city: user.city || '',
    postalCode: user.postalCode || '',
  });
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [incidentReason, setIncidentReason] = useState('');
  const [incidentFeedback, setIncidentFeedback] = useState<string | null>(null);

  const loadClientData = async () => {
    try {
      const [apts, prs, notifs] = await Promise.all([
        apiRequest<Appointment[]>('/api/appointments', { token }),
        apiRequest<PurchaseRequest[]>('/api/purchase-requests', { token }),
        apiRequest<AppNotification[]>('/api/notifications', { token }),
      ]);
      setAppointments(apts);
      setPurchaseRequests(prs);
      setNotifications(notifs);
    } catch {
      // ignore transient error
    }
  };

  useEffect(() => {
    loadClientData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredProfessionals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.professionals.filter((p) => {
      const matchesCat =
        selectedCategory === 'Todas' ||
        catalog.services.some(
          (s) => s.professionalId === p.id && s.category === selectedCategory
        );
      const matchesQ =
        !q ||
        p.fullName.toLowerCase().includes(q) ||
        p.commercialName.toLowerCase().includes(q) ||
        p.specialties.some((sp) => sp.toLowerCase().includes(q)) ||
        p.locationLabel.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [catalog, searchQuery, selectedCategory]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.services.filter((s) => {
      const matchesCat = selectedCategory === 'Todas' || s.category === selectedCategory;
      const matchesQ =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.specialty.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [catalog.services, searchQuery, selectedCategory]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [catalog.products, searchQuery]);

  const handleAppointmentAction = async (
    aptId: string,
    action: 'accept_proposal' | 'cancel'
  ) => {
    await apiRequest(`/api/appointments/${aptId}`, {
      method: 'PATCH',
      token,
      body: { action },
    });
    await loadClientData();
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewApt) return;
    setReviewFeedback(null);
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        token,
        body: {
          appointmentId: reviewApt.id,
          rating: reviewRating,
          comment: reviewComment,
        },
      });
      setReviewApt(null);
      setReviewComment('');
      setReviewRating(5);
      onRefreshCatalog();
      setReviewFeedback('¡Gracias! Tu opinión verificada ha sido publicada.');
    } catch (err) {
      setReviewFeedback((err as Error).message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (!isExactTenDigits(profileForm.phone)) {
      setProfileMsg('El número telefónico debe contener exactamente 10 dígitos numéricos.');
      return;
    }
    try {
      const res = await apiRequest<{ user: UserAccount }>('/api/me', {
        method: 'PATCH',
        token,
        body: profileForm,
      });
      onUserUpdated(res.user);
      setProfileMsg('Perfil actualizado correctamente.');
    } catch (err) {
      setProfileMsg((err as Error).message);
    }
  };

  const handleMarkNotificationsRead = async () => {
    await apiRequest('/api/notifications/read', { method: 'PATCH', token });
    await loadClientData();
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setIncidentFeedback(null);
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        token,
        body: {
          targetType: 'incident',
          targetId: 'platform',
          targetLabel: 'Incidencia reportada por cliente',
          reason: incidentReason,
        },
      });
      setIncidentReason('');
      setIncidentFeedback('Reporte enviado al equipo administrativo.');
    } catch (err) {
      setIncidentFeedback((err as Error).message);
    }
  };

  const navItems: { id: ClientTab; label: string; icon: React.ReactNode }[] = [
    { id: 'inicio', label: 'Inicio', icon: <Home className="w-5 h-5" /> },
    { id: 'explorar', label: 'Explorar', icon: <Compass className="w-5 h-5" /> },
    { id: 'citas', label: 'Citas', icon: <Calendar className="w-5 h-5" /> },
    { id: 'mensajes', label: 'Mensajes', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'perfil', label: 'Perfil', icon: <User className="w-5 h-5" /> },
  ];

  const profilePhoneWarning = getTenDigitPhoneWarning(profileForm.phone);

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#101114] pb-20 md:pb-8">
      {/* Top Bar Contract: 3 zones */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D6B58A]/45">
        <div className="max-w-7xl mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => setTab('inicio')}
            className="font-display text-lg sm:text-2xl font-semibold tracking-wider text-[#101114] whitespace-nowrap shrink-0 cursor-pointer"
          >
            BEAUTY ZONE
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#24262B]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? 'border-[#101114] text-[#101114] font-semibold'
                    : 'border-transparent hover:text-[#101114]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => {
                setTab('perfil');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="Ir a perfil y cerrar sesión"
              title="Mi perfil y cerrar sesión"
              className={`w-9 h-9 rounded-full border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                tab === 'perfil'
                  ? 'bg-[#101114] text-[#E6CFA8] border-[#101114]'
                  : 'bg-[#F3EEE8] text-[#101114] border-[#D6B58A]/70 hover:bg-[#eae2d7]'
              }`}
            >
              <User className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {tab === 'inicio' && (
          <>
            <section className="rounded-2xl bg-[#F3EEE8] p-6 sm:p-8 border border-[#D6B58A]/50 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <p className="text-xs text-[#24262B]/75">Bienvenida/o a BEAUTY ZONE</p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#101114] mt-1">
                  Hola, {user.fullName}
                </h1>
                <p className="text-sm text-[#24262B] mt-2 max-w-xl">
                  Consulta tus próximas citas, explora especialistas verificados y gestiona tus solicitudes de compra en un solo lugar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('explorar')}
                className="px-5 py-3 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] whitespace-nowrap shrink-0 self-start md:self-center cursor-pointer"
              >
                Explorar profesionales y servicios
              </button>
            </section>

            {/* Notifications & Next Appointments */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 bg-white rounded-2xl border border-[#101114]/10 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Próximas citas
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('citas')}
                    className="text-xs underline underline-offset-4 text-[#24262B] cursor-pointer"
                  >
                    Ver historial completo
                  </button>
                </div>
                {appointments.length === 0 ? (
                  <p className="text-sm text-[#24262B]">Aún no tienes citas registradas.</p>
                ) : (
                  <div className="divide-y divide-[#101114]/10">
                    {appointments.slice(0, 3).map((apt) => (
                      <div key={apt.id} className="py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-[#101114]">{apt.serviceName}</p>
                          <p className="text-xs text-[#24262B]/80 tabular-nums mt-0.5">
                            {apt.professionalName} · {apt.date} · {apt.time}
                          </p>
                        </div>
                        <span className="text-xs font-medium text-[#101114] whitespace-nowrap">
                          {APPOINTMENT_STATUS_LABELS[apt.status]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 bg-white rounded-2xl border border-[#101114]/10 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#101114]" />
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      Notificaciones ({unreadCount})
                    </h2>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkNotificationsRead}
                      className="text-xs underline text-[#24262B] cursor-pointer"
                    >
                      Marcar leídas
                    </button>
                  )}
                </div>
                <div className="space-y-3 max-h-[240px] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#24262B]">Sin notificaciones recientes.</p>
                  ) : (
                    notifications.slice(0, 5).map((n) => (
                      <div
                        key={n.id}
                        className={`p-3 rounded-xl border text-xs ${
                          n.read ? 'bg-white border-[#101114]/8' : 'bg-[#F3EEE8] border-[#D6B58A]'
                        }`}
                      >
                        <p className="font-semibold text-[#101114]">{n.title}</p>
                        <p className="text-[#24262B] mt-0.5 leading-relaxed">{n.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Featured Professionals */}
            <section>
              <h2 className="font-display text-3xl font-semibold text-[#101114] mb-5">
                Especialistas recomendados
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {catalog.professionals.map((pro) => (
                  <button
                    key={pro.id}
                    type="button"
                    onClick={() => setSelectedPro(pro)}
                    className="text-left bg-white rounded-xl overflow-hidden border border-[#101114]/10 hover:border-[#101114] transition-colors flex flex-col cursor-pointer"
                  >
                    <div className="aspect-[3/4] bg-[#F3EEE8] w-full">
                      <SafeImage src={pro.avatarUrl} alt={pro.fullName} />
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#24262B]/75">{pro.locationLabel}</p>
                      <h3 className="font-display text-xl font-semibold text-[#101114] mt-0.5">
                        {pro.fullName}
                      </h3>
                      <p className="text-xs text-[#24262B] mt-1 line-clamp-2">
                        {pro.specialties.join(' · ')}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {tab === 'explorar' && (
          <section className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#101114]">
                  Explorar BEAUTY ZONE
                </h1>
                <p className="text-sm text-[#24262B] mt-1">
                  Compara profesionales, consulta servicios con precios reales y descubre establecimientos.
                </p>
              </div>
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-[#24262B]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar servicio, especialidad o zona..."
                  className="w-full rounded-lg border border-[#101114]/15 pl-10 pr-4 py-2.5 text-sm bg-white focus:outline-none focus:border-[#101114]"
                />
              </div>
            </div>

            {/* Segmented Mode & Category Filter */}
            <div className="flex flex-col sm:flex-row gap-3 justify-between">
              <div className="inline-flex p-1 rounded-lg bg-[#F3EEE8] gap-1 overflow-x-auto">
                {(
                  [
                    ['profesionales', 'Profesionales'],
                    ['especialidades', 'Especialidades'],
                    ['servicios', 'Servicios'],
                    ['establecimientos', 'Establecimientos'],
                    ['productos', 'Productos'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setExploreView(key)}
                    className={`px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      exploreView === key ? 'bg-[#101114] text-white' : 'text-[#24262B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-lg border border-[#101114]/15 px-3.5 py-2 text-xs font-medium bg-white"
              >
                <option value="Todas">Todas las especialidades</option>
                {catalog.categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {exploreView === 'profesionales' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProfessionals.map((pro) => {
                  const proReviews = catalog.reviews.filter((r) => r.professionalId === pro.id);
                  const avg = proReviews.length
                    ? (proReviews.reduce((a, r) => a + r.rating, 0) / proReviews.length).toFixed(1)
                    : 'Sin reseñas';
                  return (
                    <article
                      key={pro.id}
                      className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-[4/3] bg-[#F3EEE8]">
                          <SafeImage src={pro.avatarUrl} alt={pro.fullName} />
                        </div>
                        <div className="p-5">
                          <p className="text-xs text-[#24262B]/75">
                            {pro.locationLabel} · {ACTIVITY_LABELS[pro.activityType]}
                          </p>
                          <h3 className="font-display text-2xl font-semibold text-[#101114] mt-1">
                            {pro.fullName}
                          </h3>
                          <p className="text-xs text-[#24262B] mt-1">{pro.bio}</p>
                          <p className="text-xs text-[#24262B]/80 mt-2.5">
                            {pro.specialties.join(' · ')}
                          </p>
                        </div>
                      </div>
                      <div className="px-5 py-3.5 border-t border-[#101114]/8 flex items-center justify-between">
                        <span className="text-xs font-medium text-[#101114] tabular-nums">
                          ★ {avg} ({proReviews.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPro(pro)}
                          className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] cursor-pointer"
                        >
                          Ver perfil y citas
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {exploreView === 'especialidades' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {catalog.categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="bg-white rounded-xl p-6 border border-[#101114]/10 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <h3 className="font-display text-2xl font-semibold text-[#101114]">{cat.name}</h3>
                      <p className="mt-2.5 text-xs text-[#24262B] leading-relaxed">
                        {cat.subcategories.join(' · ')}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#101114]/8 flex items-center justify-between">
                      <span className="text-xs text-[#24262B]/75 tabular-nums">
                        {cat.subcategories.length} especialidades
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.name);
                          setExploreView('profesionales');
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
                      >
                        Ver especialistas
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {exploreView === 'servicios' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredServices.map((srv) => {
                  const pro = catalog.professionals.find((p) => p.id === srv.professionalId);
                  return (
                    <div
                      key={srv.id}
                      className="rounded-xl border border-[#101114]/10 p-5 flex gap-4 justify-between items-center bg-white"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F3EEE8] shrink-0">
                          <SafeImage src={srv.photoUrl} alt={srv.name} />
                        </div>
                        <div>
                          <p className="text-xs text-[#24262B]/75 tabular-nums">
                            {srv.category} · {srv.durationMinutes} min
                          </p>
                          <h3 className="font-display text-xl font-semibold text-[#101114]">
                            {srv.name}
                          </h3>
                          <p className="text-xs text-[#24262B] mt-1">{pro?.fullName}</p>
                          <p className="text-sm font-semibold text-[#101114] mt-1.5 tabular-nums">
                            {srv.requiresValuation ? 'Valoración previa' : formatMXN(srv.price)}
                          </p>
                        </div>
                      </div>
                      {pro && (
                        <button
                          type="button"
                          onClick={() => setSelectedPro(pro)}
                          className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Reservar
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {exploreView === 'establecimientos' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {catalog.establishments.map((est) => (
                  <article
                    key={est.id}
                    className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white flex flex-col justify-between"
                  >
                    <div>
                      <div className="aspect-[4/3] bg-[#F3EEE8]">
                        <SafeImage src={est.photos[0]} alt={est.name} />
                      </div>
                      <div className="p-5">
                        <p className="text-xs text-[#24262B]/75">
                          {ACTIVITY_LABELS[est.activityType]}
                        </p>
                        <h3 className="font-display text-2xl font-semibold text-[#101114] mt-1">
                          {est.name}
                        </h3>
                        <p className="text-xs text-[#24262B] mt-2 leading-relaxed">
                          {est.description}
                        </p>
                        <p className="text-xs text-[#24262B]/80 mt-2">{est.address}</p>
                      </div>
                    </div>
                    <div className="px-5 py-3.5 border-t border-[#101114]/8 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedEst(est)}
                        className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                      >
                        Ver establecimiento
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {exploreView === 'productos' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((prod) => {
                  const pro = catalog.professionals.find((p) => p.id === prod.professionalId);
                  return (
                    <article
                      key={prod.id}
                      className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white flex flex-col justify-between"
                    >
                      <div>
                        <div className="aspect-[4/3] bg-[#F3EEE8]">
                          <SafeImage src={prod.photoUrl} alt={prod.name} />
                        </div>
                        <div className="p-5">
                          <p className="text-xs text-[#24262B]/75">
                            {prod.brand} · {prod.category}
                          </p>
                          <h3 className="font-display text-2xl font-semibold text-[#101114] mt-1">
                            {prod.name}
                          </h3>
                          <p className="text-xs text-[#24262B] mt-1">{prod.description}</p>
                          <p className="text-xs text-[#24262B]/80 mt-2 tabular-nums">
                            Existencias: {prod.stock} · {pro?.fullName}
                          </p>
                        </div>
                      </div>
                      <div className="px-5 py-3.5 border-t border-[#101114]/8 flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#101114] tabular-nums">
                          {formatMXN(prod.price)}
                        </span>
                        {pro && (
                          <button
                            type="button"
                            onClick={() => setSelectedPro(pro)}
                            className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                          >
                            Solicitar compra
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'citas' && (
          <section className="space-y-8">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#101114]">
                Mis citas y solicitudes
              </h1>
              <p className="text-sm text-[#24262B] mt-1">
                Consulta el estado de tus citas, responde propuestas de horario y evalúa servicios completados.
              </p>
            </div>

            {reviewFeedback && (
              <div className="rounded-xl bg-[#F3EEE8] border border-[#D6B58A] px-4 py-3 text-xs text-[#101114]">
                {reviewFeedback}
              </div>
            )}

            <div className="space-y-4">
              {appointments.length === 0 ? (
                <div className="rounded-xl border border-[#101114]/10 p-8 text-center text-sm text-[#24262B]">
                  No has solicitado citas todavía.
                </div>
              ) : (
                appointments.map((apt) => {
                  const alreadyReviewed = catalog.reviews.some(
                    (r) => r.appointmentId === apt.id
                  );
                  return (
                    <div
                      key={apt.id}
                      className="rounded-xl border border-[#101114]/10 p-5 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs text-[#24262B]/75 tabular-nums">
                          {APPOINTMENT_STATUS_LABELS[apt.status]} · {apt.date} · {apt.time} ·{' '}
                          {apt.durationMinutes} min
                        </p>
                        <h3 className="font-display text-2xl font-semibold text-[#101114] mt-0.5">
                          {apt.serviceName}
                        </h3>
                        <p className="text-xs text-[#24262B] mt-1">
                          {apt.professionalName} · {apt.establishmentName} ·{' '}
                          <span className="tabular-nums font-medium">
                            {apt.requiresValuation ? 'Valoración previa' : formatMXN(apt.price)}
                          </span>
                        </p>
                        {apt.status === 'proposed' && apt.proposedDate && apt.proposedTime && (
                          <div className="mt-2.5 p-3 rounded-lg bg-[#F3EEE8] text-xs text-[#101114]">
                            Propuesta de nuevo horario:{' '}
                            <strong className="tabular-nums">
                              {apt.proposedDate} a las {apt.proposedTime}
                            </strong>
                            {apt.proposalNote && <span> — {apt.proposalNote}</span>}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {apt.status === 'proposed' && (
                          <button
                            type="button"
                            onClick={() => handleAppointmentAction(apt.id, 'accept_proposal')}
                            className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                          >
                            Aceptar horario propuesto
                          </button>
                        )}
                        {['pending', 'confirmed', 'proposed'].includes(apt.status) && (
                          <button
                            type="button"
                            onClick={() => handleAppointmentAction(apt.id, 'cancel')}
                            className="px-3.5 py-2 rounded-lg border border-[#101114]/20 text-xs text-[#24262B] hover:bg-red-50 hover:text-red-900 cursor-pointer"
                          >
                            Cancelar cita
                          </button>
                        )}
                        {apt.status === 'completed' && !alreadyReviewed && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewApt(apt);
                              setReviewFeedback(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D6B58A] text-[#101114] text-xs font-semibold cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" />
                            Calificar servicio
                          </button>
                        )}
                        {alreadyReviewed && (
                          <span className="text-xs text-[#24262B]/75">Evaluación enviada</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {reviewApt && (
              <form
                onSubmit={handleSubmitReview}
                className="rounded-xl bg-[#F3EEE8] p-6 border border-[#D6B58A] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-semibold text-[#101114]">
                    Evaluar: {reviewApt.serviceName}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setReviewApt(null)}
                    className="text-xs underline cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#24262B] mb-2">
                    Calificación (1 a 5 estrellas)
                  </label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setReviewRating(n)}
                        className={`p-2 rounded-lg border cursor-pointer ${
                          reviewRating >= n
                            ? 'bg-[#101114] border-[#101114] text-[#D6B58A]'
                            : 'bg-white border-[#101114]/15 text-[#24262B]'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${reviewRating >= n ? 'fill-[#D6B58A]' : ''}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#24262B] mb-1">
                    Opinión escrita
                  </label>
                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Comparte tu experiencia real con el servicio..."
                    className="w-full rounded-lg bg-white border border-[#101114]/15 p-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                >
                  Publicar evaluación verificada
                </button>
              </form>
            )}

            {/* Purchase Requests */}
            <div className="pt-6 border-t border-[#101114]/10">
              <h2 className="font-display text-2xl font-semibold text-[#101114] mb-4">
                Solicitudes de compra de productos ({purchaseRequests.length})
              </h2>
              {purchaseRequests.length === 0 ? (
                <p className="text-sm text-[#24262B]">No has enviado solicitudes de compra.</p>
              ) : (
                <div className="space-y-3">
                  {purchaseRequests.map((pr) => {
                    const pro = catalog.professionals.find((p) => p.id === pr.professionalId);
                    return (
                      <div
                        key={pr.id}
                        className="rounded-xl border border-[#101114]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#101114]">
                            {pr.productName} ·{' '}
                            <span className="tabular-nums">Cantidad: {pr.quantity}</span>
                          </p>
                          <p className="text-xs text-[#24262B] tabular-nums mt-0.5">
                            {pr.professionalName} · Total estimado:{' '}
                            {formatMXN(pr.unitPrice * pr.quantity)} · Estado: {pr.status}
                          </p>
                        </div>
                        {pro && (
                          <button
                            type="button"
                            onClick={() => {
                              setChatPeerId(pro.userId);
                              setTab('mensajes');
                            }}
                            className="px-3.5 py-2 rounded-lg border border-[#101114]/15 text-xs font-medium hover:bg-[#F3EEE8] cursor-pointer"
                          >
                            Acordar entrega por mensaje
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

        {tab === 'mensajes' && (
          <MessagingView token={token} currentUser={user} initialPeerId={chatPeerId} />
        )}

        {tab === 'perfil' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 rounded-2xl border border-[#101114]/10 p-6 sm:p-8 space-y-4 bg-white"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="font-display text-3xl font-semibold text-[#101114]">Mi perfil</h1>
                  <p className="text-xs text-[#24262B] mt-0.5">{user.email} · Cuenta Cliente</p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#101114]/20 bg-[#F3EEE8] text-xs font-semibold text-[#101114] hover:bg-[#eae2d7] whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Cerrar sesión
                </button>
              </div>

              {profileMsg && (
                <div className="rounded-lg bg-[#F3EEE8] border border-[#D6B58A] px-4 py-2.5 text-xs">
                  {profileMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-[#24262B] mb-1">Nombre completo</label>
                  <input
                    type="text"
                    required
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#24262B] mb-1">
                    Teléfono (10 dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    pattern="\d{10}"
                    required
                    value={profileForm.phone}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        phone: digitsOnly(e.target.value, 10),
                      })
                    }
                    className={`w-full rounded-lg border px-3 py-2 text-sm tabular-nums ${
                      profilePhoneWarning ? 'border-amber-600' : 'border-[#101114]/20'
                    }`}
                  />
                  {profilePhoneWarning && (
                    <p role="status" className="mt-1 text-[11px] font-medium text-amber-900">
                      {profilePhoneWarning}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs text-[#24262B] mb-1">Ciudad / Residencia</label>
                  <input
                    type="text"
                    value={profileForm.city}
                    onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                    className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#24262B] mb-1">
                    Código postal (solo dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={profileForm.postalCode}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        postalCode: digitsOnly(e.target.value, 10),
                      })
                    }
                    className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
              >
                Guardar cambios
              </button>
            </form>

            <form
              onSubmit={handleReportIncident}
              className="lg:col-span-5 rounded-2xl bg-[#F3EEE8] p-6 sm:p-8 border border-[#101114]/10 space-y-4 h-fit"
            >
              <h2 className="font-display text-2xl font-semibold text-[#101114]">
                Reportar incidencia
              </h2>
              <p className="text-xs text-[#24262B] leading-relaxed">
                Si detectas algún problema con un servicio, publicación o cita, infórmalo directamente al equipo de administración.
              </p>
              {incidentFeedback && (
                <div className="rounded-lg bg-white border border-[#D6B58A] px-3.5 py-2 text-xs">
                  {incidentFeedback}
                </div>
              )}
              <textarea
                required
                minLength={5}
                rows={3}
                value={incidentReason}
                onChange={(e) => setIncidentReason(e.target.value)}
                placeholder="Describe brevemente la incidencia..."
                className="w-full rounded-lg bg-white border border-[#101114]/15 p-3 text-sm"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
              >
                Enviar reporte
              </button>
            </form>
          </section>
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

      {/* Mobile Bottom Tab Bar (5 tabs, <= 15% viewport height) */}
      <nav
        aria-label="Navegación móvil cliente"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#101114]/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#101114] font-semibold' : 'text-[#24262B]/65'
                }`}
              >
                <span className={active ? 'text-[#101114]' : 'text-[#24262B]/65'}>{item.icon}</span>
                <span className="mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {selectedPro && (
        <ProfessionalDetailModal
          professional={selectedPro}
          catalog={catalog}
          token={token}
          userRole="client"
          onClose={() => setSelectedPro(null)}
          onStartChat={(uid) => {
            setSelectedPro(null);
            setChatPeerId(uid);
            setTab('mensajes');
          }}
          onOpenEstablishment={(est) => {
            setSelectedPro(null);
            setSelectedEst(est);
          }}
          onBookingCreated={() => {
            loadClientData();
          }}
          onPurchaseRequested={() => {
            loadClientData();
          }}
        />
      )}

      {selectedEst && (
        <EstablishmentDetailModal
          establishment={selectedEst}
          catalog={catalog}
          onClose={() => setSelectedEst(null)}
          onSelectProfessional={(pro) => {
            setSelectedEst(null);
            setSelectedPro(pro);
          }}
        />
      )}
    </div>
  );
};

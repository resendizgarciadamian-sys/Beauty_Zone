import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Home,
  LogOut,
  MessageSquare,
  Plus,
  Star,
  Trash2,
  User,
} from 'lucide-react';
import {
  ACTIVITY_LABELS,
  APPOINTMENT_STATUS_LABELS,
  apiRequest,
  formatDateES,
  formatMXN,
} from '../lib/api';
import { decimalOnly, digitsOnly } from '../lib/validators';
import type {
  AppNotification,
  Appointment,
  BeautyProduct,
  BeautyService,
  Establishment,
  ProductCategory,
  ProfessionalProfile,
  PublicCatalogPayload,
  PurchaseRequest,
  UserAccount,
} from '../types/beautyzone';
import { PRODUCT_CATEGORIES } from '../types/beautyzone';
import { EstablishmentQRCode } from './EstablishmentQRCode';
import { EstablishmentDetailModal } from './ExploreViews';
import { MediaCaptureInput } from './MediaCaptureInput';
import { MessagingView } from './MessagingView';
import { PWAInstallButton } from './PWAStatus';
import { SafeImage } from './SafeImage';

type ProTab = 'inicio' | 'agenda' | 'mensajes' | 'perfil';
type ProProfileSubTab = 'servicios' | 'trabajos' | 'productos' | 'datos';

const WEEKDAYS = [
  { day: 1, label: 'Lun' },
  { day: 2, label: 'Mar' },
  { day: 3, label: 'Mié' },
  { day: 4, label: 'Jue' },
  { day: 5, label: 'Vie' },
  { day: 6, label: 'Sáb' },
  { day: 0, label: 'Dom' },
];

interface ProfessionalWorkspaceProps {
  token: string;
  user: UserAccount;
  professionalProfile: ProfessionalProfile;
  catalog: PublicCatalogPayload;
  onRefreshCatalog: () => void;
  onUserUpdated?: (user: UserAccount) => void;
  onProfileUpdated: (pro: ProfessionalProfile) => void;
  onLogout: () => void;
}

export const ProfessionalWorkspace: React.FC<ProfessionalWorkspaceProps> = ({
  token,
  user,
  professionalProfile,
  catalog,
  onRefreshCatalog,
  onUserUpdated,
  onProfileUpdated,
  onLogout,
}) => {
  const [tab, setTab] = useState<ProTab>('inicio');
  const [profileSubTab, setProfileSubTab] = useState<ProProfileSubTab>('servicios');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [purchaseRequests, setPurchaseRequests] = useState<PurchaseRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [chatPeerId, setChatPeerId] = useState<string | null>(null);

  // Propose time state
  const [proposingAptId, setProposingAptId] = useState<string | null>(null);
  const [proposedDate, setProposedDate] = useState('');
  const [proposedTime, setProposedTime] = useState('12:00');
  const [proposalNote, setProposalNote] = useState('');

  // Block slot state
  const [blockDate, setBlockDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [blockTime, setBlockTime] = useState('13:00');
  const [blockReason, setBlockReason] = useState('');

  // Service Form
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [srvForm, setSrvForm] = useState({
    name: '',
    category: catalog.categories.find((c) => c.approved !== false)?.name || 'Cabello y peluquería',
    specialty: professionalProfile.specialties[0] || 'Corte',
    price: '',
    requiresValuation: false,
    durationMinutes: '60',
    description: '',
    conditions: '',
    photoUrl: '',
  });

  // Portfolio Form
  const [showWorkForm, setShowWorkForm] = useState(false);
  const [workForm, setWorkForm] = useState({
    title: '',
    description: '',
    mediaType: 'photo' as 'photo' | 'video' | 'before_after',
    mediaUrl: '',
    beforePhotoUrl: '',
    afterPhotoUrl: '',
    clientAuthorized: false,
  });

  // Product Form
  const [showProductForm, setShowProductForm] = useState(false);
  const [prdForm, setPrdForm] = useState({
    name: '',
    brand: '',
    price: '',
    description: '',
    category: 'Productos capilares' as ProductCategory,
    presentation: '',
    stock: '1',
    variants: '',
    deliveryMode: `Entrega en ${professionalProfile.establishmentName}`,
    photoUrl: '',
  });

  // Profile Form
  const [bioForm, setBioForm] = useState({
    fullName: user.fullName,
    avatarUrl: professionalProfile.avatarUrl || user.avatarUrl || '',
    commercialName: professionalProfile.commercialName,
    bio: professionalProfile.bio,
    scheduleSummary: professionalProfile.scheduleSummary,
    locationLabel: professionalProfile.locationLabel,
    yearsExperience: String(professionalProfile.yearsExperience),
    specialties: professionalProfile.specialties,
  });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewPublicEst, setPreviewPublicEst] = useState<Establishment | null>(null);

  const loadProData = async () => {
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
      // silent
    }
  };

  useEffect(() => {
    loadProData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const myServices = useMemo(
    () => catalog.services.filter((s) => s.professionalId === professionalProfile.id),
    [catalog.services, professionalProfile.id]
  );
  const myWorks = useMemo(
    () => catalog.portfolio.filter((w) => w.professionalId === professionalProfile.id),
    [catalog.portfolio, professionalProfile.id]
  );
  const myProducts = useMemo(
    () => catalog.products.filter((p) => p.professionalId === professionalProfile.id),
    [catalog.products, professionalProfile.id]
  );
  const myReviews = useMemo(
    () => catalog.reviews.filter((r) => r.professionalId === professionalProfile.id),
    [catalog.reviews, professionalProfile.id]
  );
  const myEstablishment = useMemo(
    () => catalog.establishments.find((e) => e.id === professionalProfile.establishmentId),
    [catalog.establishments, professionalProfile.establishmentId]
  );

  const avgRating = myReviews.length
    ? (myReviews.reduce((a, r) => a + r.rating, 0) / myReviews.length).toFixed(1)
    : '—';

  const handleAptAction = async (
    aptId: string,
    action: 'confirm' | 'propose' | 'reject' | 'complete' | 'no_show' | 'cancel'
  ) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/appointments/${aptId}`, {
        method: 'PATCH',
        token,
        body:
          action === 'propose'
            ? { action, proposedDate, proposedTime, proposalNote }
            : { action },
      });
      setProposingAptId(null);
      await loadProData();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleToggleRestDay = async (dayNum: number) => {
    const nextRest = professionalProfile.restDays.includes(dayNum)
      ? professionalProfile.restDays.filter((d) => d !== dayNum)
      : [...professionalProfile.restDays, dayNum];
    const updated = await apiRequest<ProfessionalProfile>('/api/pro/schedule', {
      method: 'PATCH',
      token,
      body: { restDays: nextRest },
    });
    onProfileUpdated(updated);
    onRefreshCatalog();
  };

  const handleAddBlockedSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextBlocks = [
      ...professionalProfile.blockedSlots,
      { date: blockDate, time: blockTime, reason: blockReason || 'Bloqueo personal' },
    ];
    const updated = await apiRequest<ProfessionalProfile>('/api/pro/schedule', {
      method: 'PATCH',
      token,
      body: { blockedSlots: nextBlocks },
    });
    onProfileUpdated(updated);
    setBlockReason('');
  };

  const handleRemoveBlockedSlot = async (idx: number) => {
    const nextBlocks = professionalProfile.blockedSlots.filter((_, i) => i !== idx);
    const updated = await apiRequest<ProfessionalProfile>('/api/pro/schedule', {
      method: 'PATCH',
      token,
      body: { blockedSlots: nextBlocks },
    });
    onProfileUpdated(updated);
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedDuration = Number.parseInt(srvForm.durationMinutes, 10);
    if (!Number.isInteger(parsedDuration) || parsedDuration < 10 || parsedDuration > 600) {
      setFeedback('La duración debe ser un número entero entre 10 y 600 minutos.');
      return;
    }
    const parsedPrice = srvForm.requiresValuation ? 0 : Number(srvForm.price);
    if (!srvForm.requiresValuation && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      setFeedback('Ingresa un precio numérico válido mayor a 0.');
      return;
    }
    if (!srvForm.photoUrl) {
      setFeedback('Toma una fotografía o selecciona una imagen de tu galería para el servicio.');
      return;
    }
    try {
      await apiRequest<BeautyService>('/api/pro/services', {
        method: 'POST',
        token,
        body: {
          ...srvForm,
          price: parsedPrice,
          durationMinutes: parsedDuration,
        },
      });
      setShowServiceForm(false);
      setSrvForm({
        ...srvForm,
        name: '',
        price: '',
        description: '',
        conditions: '',
        photoUrl: '',
      });
      onRefreshCatalog();
      setFeedback('Servicio publicado en tu perfil.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleToggleServicePublish = async (srv: BeautyService) => {
    await apiRequest(`/api/pro/services/${srv.id}`, {
      method: 'PATCH',
      token,
      body: { available: !srv.available },
    });
    onRefreshCatalog();
  };

  const handleDeleteService = async (id: string) => {
    await apiRequest(`/api/pro/services/${id}`, { method: 'DELETE', token });
    onRefreshCatalog();
  };

  const handleCreateWork = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (workForm.mediaType === 'before_after') {
      if (!workForm.beforePhotoUrl || !workForm.afterPhotoUrl) {
        setFeedback('Captura o selecciona ambas fotografías (Antes y Después).');
        return;
      }
    } else if (!workForm.mediaUrl) {
      setFeedback('Toma una foto o selecciona un archivo de tu galería para publicar tu trabajo.');
      return;
    }
    try {
      await apiRequest('/api/pro/portfolio', {
        method: 'POST',
        token,
        body: workForm,
      });
      setShowWorkForm(false);
      setWorkForm({
        ...workForm,
        title: '',
        description: '',
        mediaUrl: '',
        beforePhotoUrl: '',
        afterPhotoUrl: '',
        clientAuthorized: false,
      });
      onRefreshCatalog();
      setFeedback('Trabajo añadido al portafolio.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleDeleteWork = async (id: string) => {
    await apiRequest(`/api/pro/portfolio/${id}`, { method: 'DELETE', token });
    onRefreshCatalog();
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!prdForm.photoUrl) {
      setFeedback('Toma una fotografía o selecciona una imagen de tu galería para el producto.');
      return;
    }
    const parsedPrice = Number(prdForm.price);
    if (!prdForm.price.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFeedback('Ingresa un precio numérico válido mayor a 0.');
      return;
    }
    const parsedStock = Number(prdForm.stock);
    if (!prdForm.stock.trim() || !Number.isInteger(parsedStock) || parsedStock < 0) {
      setFeedback('Ingresa un stock entero numérico válido (0 o mayor).');
      return;
    }
    try {
      await apiRequest<BeautyProduct>('/api/pro/products', {
        method: 'POST',
        token,
        body: {
          ...prdForm,
          price: parsedPrice,
          stock: parsedStock,
          variants: prdForm.variants.split(',').map((v) => v.trim()).filter(Boolean),
        },
      });
      setShowProductForm(false);
      setPrdForm({
        ...prdForm,
        name: '',
        brand: '',
        price: '',
        presentation: '',
        variants: '',
        description: '',
        photoUrl: '',
      });
      onRefreshCatalog();
      setFeedback('Producto agregado al catálogo.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    await apiRequest(`/api/pro/products/${id}`, { method: 'DELETE', token });
    onRefreshCatalog();
  };

  const handlePurchaseRequestStatus = async (
    id: string,
    status: 'confirmed' | 'rejected' | 'completed'
  ) => {
    await apiRequest(`/api/purchase-requests/${id}`, {
      method: 'PATCH',
      token,
      body: { status },
    });
    await loadProData();
    onRefreshCatalog();
  };

  const handleSaveBio = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsedYears = Number(bioForm.yearsExperience);
    if (
      bioForm.yearsExperience.trim() === '' ||
      !Number.isInteger(parsedYears) ||
      parsedYears < 0 ||
      parsedYears > 70
    ) {
      setFeedback('Ingresa años de experiencia en números enteros (0 a 70).');
      return;
    }
    try {
      const res = await apiRequest<{ user: UserAccount; professionalProfile: ProfessionalProfile }>(
        '/api/me',
        {
          method: 'PATCH',
          token,
          body: {
            ...bioForm,
            yearsExperience: parsedYears,
          },
        }
      );
      if (res.user) onUserUpdated?.(res.user);
      if (res.professionalProfile) onProfileUpdated(res.professionalProfile);
      onRefreshCatalog();
      setFeedback('Perfil profesional y fotografía actualizados.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const toggleBioSpecialty = (sub: string) => {
    setBioForm((prev) => ({
      ...prev,
      specialties: prev.specialties.includes(sub)
        ? prev.specialties.filter((s) => s !== sub)
        : [...prev.specialties, sub],
    }));
  };

  const navItems: { id: ProTab; label: string; icon: React.ReactNode }[] = [
    { id: 'inicio', label: 'Inicio', icon: <Home className="w-5 h-5" /> },
    { id: 'agenda', label: 'Agenda', icon: <Calendar className="w-5 h-5" /> },
    { id: 'mensajes', label: 'Mensajes', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'perfil', label: 'Perfil', icon: <User className="w-5 h-5" /> },
  ];

  const pendingApts = appointments.filter((a) => a.status === 'pending');

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#101114] pb-20 md:pb-8">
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
              aria-label="Ir a mi perfil y cerrar sesión"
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
        {feedback && (
          <div className="rounded-xl bg-[#F3EEE8] border border-[#D6B58A] px-4 py-3 text-xs text-[#101114]">
            {feedback}
          </div>
        )}

        {tab === 'inicio' && (
          <>
            <section className="rounded-2xl bz-luxury-banner text-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 border border-[#D6B58A]/45">
              <div>
                <p className="text-xs text-[#D6B58A]">Panel Profesional · {professionalProfile.establishmentName}</p>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F3EEE8] mt-1">
                  {professionalProfile.commercialName}
                </h1>
                <p className="text-sm text-[#F3EEE8]/80 mt-2">
                  Administra tus citas, servicios, portafolio de trabajos y catálogo de productos.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setTab('agenda')}
                  className="px-4 py-2.5 rounded-lg bg-[#D6B58A] text-[#101114] text-xs font-semibold cursor-pointer"
                >
                  Gestionar agenda
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('perfil');
                    setProfileSubTab('productos');
                  }}
                  className="px-4 py-2.5 rounded-lg border border-white/25 text-[#F3EEE8] text-xs font-medium cursor-pointer"
                >
                  Ver productos
                </button>
              </div>
            </section>

            {/* 4-column KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                <p className="text-xs text-[#24262B]">Solicitudes pendientes</p>
                <p className="font-display text-4xl font-semibold text-[#101114] mt-1 tabular-nums">
                  {pendingApts.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                <p className="text-xs text-[#24262B]">Citas confirmadas</p>
                <p className="font-display text-4xl font-semibold text-[#101114] mt-1 tabular-nums">
                  {appointments.filter((a) => a.status === 'confirmed').length}
                </p>
              </div>
              <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                <p className="text-xs text-[#24262B]">Calificación promedio</p>
                <p className="font-display text-4xl font-semibold text-[#101114] mt-1 tabular-nums">
                  {avgRating} ★
                </p>
              </div>
              <div className="rounded-xl bg-[#F3EEE8] p-5 border border-[#101114]/8">
                <p className="text-xs text-[#24262B]">Solicitudes de compra</p>
                <p className="font-display text-4xl font-semibold text-[#101114] mt-1 tabular-nums">
                  {purchaseRequests.filter((p) => p.status === 'pending').length}
                </p>
              </div>
            </section>

            {/* Notifications & Pending Queue */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 rounded-2xl border border-[#101114]/10 p-6">
                <h2 className="font-display text-2xl font-semibold text-[#101114] mb-4">
                  Solicitudes de cita por revisar
                </h2>
                {pendingApts.length === 0 ? (
                  <p className="text-sm text-[#24262B]">No tienes solicitudes pendientes en este momento.</p>
                ) : (
                  <div className="space-y-3">
                    {pendingApts.map((apt) => (
                      <div
                        key={apt.id}
                        className="p-4 rounded-xl border border-[#101114]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-[#101114]">
                            {apt.clientName} · {apt.serviceName}
                          </p>
                          <p className="text-xs text-[#24262B] tabular-nums mt-0.5">
                            {apt.date} · {apt.time} · {apt.durationMinutes} min
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleAptAction(apt.id, 'confirm')}
                            className="px-3 py-1.5 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                          >
                            Aceptar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTab('agenda');
                              setProposingAptId(apt.id);
                              setProposedDate(apt.date);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#101114]/20 text-xs text-[#24262B] cursor-pointer"
                          >
                            Proponer horario
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="lg:col-span-5 rounded-2xl border border-[#101114]/10 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <Bell className="w-4 h-4" />
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Notificaciones recientes
                  </h2>
                </div>
                <div className="space-y-3 max-h-[260px] overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-[#24262B]">Sin notificaciones recientes.</p>
                  ) : (
                    notifications.slice(0, 6).map((n) => (
                      <div key={n.id} className="p-3 rounded-xl bg-[#F3EEE8]/60 text-xs">
                        <p className="font-semibold text-[#101114]">{n.title}</p>
                        <p className="text-[#24262B] mt-0.5">{n.body}</p>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          </>
        )}

        {tab === 'agenda' && (
          <section className="space-y-8">
            <div>
              <h1 className="font-display text-3xl font-semibold text-[#101114]">
                Agenda y disponibilidad
              </h1>
              <p className="text-sm text-[#24262B] mt-1">
                Acepta, rechaza o propón horarios alternativos. Configura días de descanso y horarios bloqueados sin reservas duplicadas.
              </p>
            </div>

            {/* Availability & Rest Days */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-5">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Días de descanso
                  </h2>
                  <p className="text-xs text-[#24262B] mt-1">
                    Selecciona los días en los que no recibirás solicitudes de cita.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-3">
                    {WEEKDAYS.map((w) => {
                      const isRest = professionalProfile.restDays.includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() => handleToggleRestDay(w.day)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                            isRest
                              ? 'bg-[#101114] text-white border-[#101114]'
                              : 'bg-white text-[#101114] border-[#101114]/15'
                          }`}
                        >
                          {w.label} {isRest ? '(Descanso)' : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <form onSubmit={handleAddBlockedSlot} className="pt-4 border-t border-[#101114]/10 space-y-3">
                  <h3 className="text-sm font-semibold text-[#101114]">Bloquear horario específico</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="date"
                      required
                      value={blockDate}
                      onChange={(e) => setBlockDate(e.target.value)}
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                    />
                    <input
                      type="time"
                      required
                      value={blockTime}
                      onChange={(e) => setBlockTime(e.target.value)}
                      className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="Motivo (opcional)"
                      className="flex-1 rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                    >
                      Bloquear
                    </button>
                  </div>
                </form>

                {professionalProfile.blockedSlots.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#101114]">Horarios bloqueados:</p>
                    {professionalProfile.blockedSlots.map((b, idx) => (
                      <div
                        key={`${b.date}-${b.time}-${idx}`}
                        className="flex items-center justify-between bg-white px-3 py-2 rounded-lg text-xs tabular-nums"
                      >
                        <span>
                          {b.date} · {b.time} {b.reason ? `(${b.reason})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveBlockedSlot(idx)}
                          className="text-red-800 underline cursor-pointer"
                        >
                          Liberar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Appointments List */}
              <div className="lg:col-span-7 space-y-4">
                {appointments.length === 0 ? (
                  <div className="rounded-xl border border-[#101114]/10 p-8 text-center text-sm text-[#24262B]">
                    Sin citas registradas en tu agenda.
                  </div>
                ) : (
                  appointments.map((apt) => (
                    <div
                      key={apt.id}
                      className="rounded-xl border border-[#101114]/10 p-5 bg-white space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-[#24262B]/75 tabular-nums">
                            {APPOINTMENT_STATUS_LABELS[apt.status]} · {apt.date} · {apt.time} ·{' '}
                            {apt.durationMinutes} min
                          </p>
                          <h3 className="font-display text-2xl font-semibold text-[#101114]">
                            {apt.clientName} — {apt.serviceName}
                          </h3>
                          {apt.notes && (
                            <p className="text-xs text-[#24262B] mt-1">Nota: {apt.notes}</p>
                          )}
                        </div>
                        <span className="text-sm font-semibold text-[#101114] tabular-nums">
                          {apt.requiresValuation ? 'Valoración previa' : formatMXN(apt.price)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2 border-t border-[#101114]/8">
                        {apt.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAptAction(apt.id, 'confirm')}
                              className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                            >
                              Aceptar cita
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setProposingAptId(apt.id);
                                setProposedDate(apt.date);
                              }}
                              className="px-3.5 py-2 rounded-lg border border-[#101114]/20 text-xs font-medium cursor-pointer"
                            >
                              Proponer otro horario
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAptAction(apt.id, 'reject')}
                              className="px-3.5 py-2 rounded-lg border border-red-200 text-red-900 text-xs font-medium cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </>
                        )}
                        {apt.status === 'confirmed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleAptAction(apt.id, 'complete')}
                              className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                            >
                              Marcar completada
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAptAction(apt.id, 'no_show')}
                              className="px-3.5 py-2 rounded-lg border border-[#101114]/20 text-xs cursor-pointer"
                            >
                              No asistió
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAptAction(apt.id, 'cancel')}
                              className="px-3.5 py-2 rounded-lg border border-red-200 text-red-900 text-xs cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setChatPeerId(apt.clientId);
                            setTab('mensajes');
                          }}
                          className="px-3.5 py-2 rounded-lg border border-[#101114]/15 text-xs hover:bg-[#F3EEE8] cursor-pointer"
                        >
                          Mensaje al cliente
                        </button>
                      </div>

                      {proposingAptId === apt.id && (
                        <div className="p-4 rounded-xl bg-[#F3EEE8] space-y-3">
                          <p className="text-xs font-semibold text-[#101114]">
                            Proponer nuevo horario al cliente
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <input
                              type="date"
                              value={proposedDate}
                              onChange={(e) => setProposedDate(e.target.value)}
                              className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                            />
                            <input
                              type="time"
                              value={proposedTime}
                              onChange={(e) => setProposedTime(e.target.value)}
                              className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs tabular-nums"
                            />
                            <input
                              type="text"
                              value={proposalNote}
                              onChange={(e) => setProposalNote(e.target.value)}
                              placeholder="Mensaje breve"
                              className="rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                            />
                          </div>
                          <div className="flex gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setProposingAptId(null)}
                              className="px-3 py-1.5 text-xs underline cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAptAction(apt.id, 'propose')}
                              className="px-4 py-1.5 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                            >
                              Enviar propuesta
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

        {tab === 'mensajes' && (
          <MessagingView token={token} currentUser={user} initialPeerId={chatPeerId} />
        )}

        {tab === 'perfil' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#101114]/10 pb-4">
              <div>
                <h1 className="font-display text-3xl font-semibold text-[#101114]">
                  Mi perfil profesional
                </h1>
                <p className="text-xs text-[#24262B] mt-1">
                  Administra tus servicios, portafolio de trabajos, catálogo de productos y calificaciones.
                </p>
              </div>
              <div className="inline-flex p-1 rounded-lg bg-[#F3EEE8] gap-1 overflow-x-auto">
                {(
                  [
                    ['servicios', `Servicios (${myServices.length})`],
                    ['trabajos', `Trabajos (${myWorks.length})`],
                    ['productos', `Productos (${myProducts.length})`],
                    ['datos', 'Datos y opiniones'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setProfileSubTab(k)}
                    className={`px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                      profileSubTab === k ? 'bg-[#101114] text-white' : 'text-[#24262B]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Essential Profile Summary Card */}
            <div className="rounded-2xl bg-[#F3EEE8] border border-[#101114]/10 p-6 flex flex-col md:flex-row md:items-center gap-6">
              <div className="w-24 h-24 rounded-2xl overflow-hidden bg-white border border-[#101114]/15 shrink-0">
                <SafeImage
                  src={professionalProfile.avatarUrl}
                  alt={professionalProfile.commercialName}
                />
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#24262B]/80">
                      {professionalProfile.fullName} · {ACTIVITY_LABELS[professionalProfile.activityType]} ·{' '}
                      {avgRating} ★
                    </p>
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      {professionalProfile.commercialName}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setProfileSubTab('datos')}
                      className="px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
                    >
                      Editar foto y datos
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#101114]/20 bg-white text-xs font-semibold text-[#101114] hover:bg-[#FAF8F4] whitespace-nowrap cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Cerrar sesión
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[#101114] leading-relaxed">
                  {professionalProfile.bio || 'Agrega una descripción personal para presentarte ante tus clientes.'}
                </p>
                <p className="text-xs text-[#24262B] tabular-nums">
                  {professionalProfile.specialties.length > 0
                    ? `${professionalProfile.specialties.join(' · ')} · `
                    : ''}
                  {professionalProfile.yearsExperience} años de experiencia ·{' '}
                  {professionalProfile.locationLabel} · {professionalProfile.establishmentName} ·{' '}
                  {professionalProfile.scheduleSummary}
                </p>
              </div>
            </div>

            {profileSubTab === 'servicios' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Servicios profesionales
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowServiceForm(!showServiceForm)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#D6B58A]" />
                    Nuevo servicio
                  </button>
                </div>

                {showServiceForm && (
                  <form
                    onSubmit={handleCreateService}
                    className="rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Nombre del servicio *</label>
                        <input
                          type="text"
                          required
                          value={srvForm.name}
                          onChange={(e) => setSrvForm({ ...srvForm, name: e.target.value })}
                          placeholder="Ej. Balayage dimensional"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Categoría *</label>
                        <select
                          value={srvForm.category}
                          onChange={(e) => setSrvForm({ ...srvForm, category: e.target.value })}
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        >
                          {catalog.categories.map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Especialidad *</label>
                        <input
                          type="text"
                          required
                          value={srvForm.specialty}
                          onChange={(e) => setSrvForm({ ...srvForm, specialty: e.target.value })}
                          placeholder="Ej. Colorimetría"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">
                          Precio MXN (decimal) *
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={srvForm.requiresValuation}
                          required={!srvForm.requiresValuation}
                          placeholder="Ej. 450.00"
                          value={srvForm.price}
                          onChange={(e) =>
                            setSrvForm({ ...srvForm, price: decimalOnly(e.target.value, 2, 6) })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm tabular-nums disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">
                          Duración minutos (entero) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          required
                          placeholder="10-600"
                          value={srvForm.durationMinutes}
                          onChange={(e) =>
                            setSrvForm({
                              ...srvForm,
                              durationMinutes: digitsOnly(e.target.value, 3),
                            })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div className="flex items-center gap-2 pt-5">
                        <input
                          id="req-val"
                          type="checkbox"
                          checked={srvForm.requiresValuation}
                          onChange={(e) =>
                            setSrvForm({ ...srvForm, requiresValuation: e.target.checked })
                          }
                        />
                        <label htmlFor="req-val" className="text-xs text-[#101114]">
                          Requiere valoración previa
                        </label>
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-xs text-[#24262B] mb-1">
                          Descripción completa del servicio *
                        </label>
                        <textarea
                          required
                          rows={2}
                          value={srvForm.description}
                          onChange={(e) => setSrvForm({ ...srvForm, description: e.target.value })}
                          placeholder="Explica qué incluye el servicio, técnicas empleadas y recomendaciones..."
                          className="w-full rounded-lg bg-white border border-[#101114]/15 p-3 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-xs text-[#24262B] mb-1">
                          Condiciones o requisitos previos (opcional)
                        </label>
                        <input
                          type="text"
                          value={srvForm.conditions}
                          onChange={(e) => setSrvForm({ ...srvForm, conditions: e.target.value })}
                          placeholder="Ej. Acudir con cabello limpio y seco, sin tintes recientes"
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <MediaCaptureInput
                          label="Fotografía del servicio"
                          required
                          value={srvForm.photoUrl}
                          onChange={(url) => setSrvForm({ ...srvForm, photoUrl: url })}
                          facingMode="environment"
                          guideType="service"
                          helperText="Toma una fotografía con tu cámara o elige una imagen de tu galería"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowServiceForm(false)}
                        className="px-4 py-2 text-xs underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                      >
                        Guardar servicio
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-3">
                  {myServices.length === 0 ? (
                    <p className="text-sm text-[#24262B]">
                      Aún no has publicado servicios. Usa «Nuevo servicio» para mostrar lo que ofreces.
                    </p>
                  ) : (
                    myServices.map((srv) => (
                      <div
                        key={srv.id}
                        className="rounded-xl border border-[#101114]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-4">
                          <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F3EEE8] shrink-0">
                            <SafeImage src={srv.photoUrl} alt={srv.name} />
                          </div>
                          <div>
                            <p className="text-xs text-[#24262B]/75 tabular-nums">
                              {srv.category} · {srv.specialty} · {srv.durationMinutes} min ·{' '}
                              {srv.available ? 'Disponible' : 'Oculto'}
                            </p>
                            <h3 className="font-display text-xl font-semibold text-[#101114]">
                              {srv.name} —{' '}
                              <span className="tabular-nums">
                                {srv.requiresValuation ? 'Valoración previa' : formatMXN(srv.price)}
                              </span>
                            </h3>
                            <p className="text-xs text-[#24262B] mt-1">{srv.description}</p>
                            {srv.conditions && (
                              <p className="text-[11px] text-[#24262B]/75 mt-1">
                                Condiciones: {srv.conditions}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleServicePublish(srv)}
                            className="px-3 py-1.5 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                          >
                            {srv.available ? 'Ocultar' : 'Mostrar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteService(srv.id)}
                            aria-label="Eliminar servicio"
                            className="p-2 rounded-lg border border-red-200 text-red-900 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {profileSubTab === 'trabajos' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Portafolio de trabajos realizados
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowWorkForm(!showWorkForm)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#D6B58A]" />
                    Publicar trabajo
                  </button>
                </div>

                {showWorkForm && (
                  <form
                    onSubmit={handleCreateWork}
                    className="rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Título del trabajo *</label>
                        <input
                          type="text"
                          required
                          placeholder="Ej. Corrección de color y gloss"
                          value={workForm.title}
                          onChange={(e) => setWorkForm({ ...workForm, title: e.target.value })}
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Formato *</label>
                        <select
                          value={workForm.mediaType}
                          onChange={(e) =>
                            setWorkForm({
                              ...workForm,
                              mediaType: e.target.value as 'photo' | 'video' | 'before_after',
                            })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        >
                          <option value="photo">Fotografía</option>
                          <option value="before_after">Comparación Antes y Después</option>
                          <option value="video">Video</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-[#24262B] mb-1">
                          Descripción del procedimiento realizado *
                        </label>
                        <textarea
                          required
                          rows={2}
                          placeholder="Detalla el servicio realizado, productos aplicados y resultado..."
                          value={workForm.description}
                          onChange={(e) =>
                            setWorkForm({ ...workForm, description: e.target.value })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 p-3 text-sm"
                        />
                      </div>

                      {workForm.mediaType === 'before_after' ? (
                        <>
                          <div>
                            <MediaCaptureInput
                              label="Fotografía Antes"
                              required
                              value={workForm.beforePhotoUrl}
                              onChange={(url) =>
                                setWorkForm({ ...workForm, beforePhotoUrl: url })
                              }
                              facingMode="environment"
                              guideType="work"
                            />
                          </div>
                          <div>
                            <MediaCaptureInput
                              label="Fotografía Después"
                              required
                              value={workForm.afterPhotoUrl}
                              onChange={(url) =>
                                setWorkForm({ ...workForm, afterPhotoUrl: url })
                              }
                              facingMode="environment"
                              guideType="work"
                            />
                          </div>
                        </>
                      ) : (
                        <div className="sm:col-span-2">
                          <MediaCaptureInput
                            label={
                              workForm.mediaType === 'video'
                                ? 'Video o fotografía del trabajo'
                                : 'Fotografía del trabajo'
                            }
                            acceptVideo={workForm.mediaType === 'video'}
                            required
                            value={workForm.mediaUrl}
                            onChange={(url) => setWorkForm({ ...workForm, mediaUrl: url })}
                            facingMode="environment"
                            guideType="work"
                            helperText={
                              workForm.mediaType === 'video'
                                ? 'Selecciona video MP4/WEBM (máx. 3.8 MB) o captura una fotografía'
                                : 'Toma una foto con tu cámara o selecciona de tu galería'
                            }
                          />
                        </div>
                      )}

                      <div className="sm:col-span-2 flex items-center gap-2">
                        <input
                          id="client-auth"
                          type="checkbox"
                          required
                          checked={workForm.clientAuthorized}
                          onChange={(e) =>
                            setWorkForm({ ...workForm, clientAuthorized: e.target.checked })
                          }
                        />
                        <label htmlFor="client-auth" className="text-xs text-[#101114]">
                          Confirmo contar con autorización expresa del cliente para publicar este trabajo real.
                        </label>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowWorkForm(false)}
                        className="px-4 py-2 text-xs underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                      >
                        Publicar en portafolio
                      </button>
                    </div>
                  </form>
                )}

                {myWorks.length === 0 ? (
                  <p className="text-sm text-[#24262B]">
                    Aún no has publicado trabajos en tu portafolio.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {myWorks.map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white flex flex-col justify-between"
                      >
                        <div>
                          {w.mediaType === 'before_after' && w.beforePhotoUrl && w.afterPhotoUrl ? (
                            <div className="grid grid-cols-2 aspect-[4/3] bg-[#F3EEE8]">
                              <div className="relative h-full border-r border-white">
                                <SafeImage src={w.beforePhotoUrl} alt={`${w.title} antes`} />
                                <span className="absolute bottom-1.5 left-1.5 bg-[#101114]/80 text-white text-[10px] px-1.5 py-0.5 rounded">
                                  Antes
                                </span>
                              </div>
                              <div className="relative h-full">
                                <SafeImage src={w.afterPhotoUrl} alt={`${w.title} después`} />
                                <span className="absolute bottom-1.5 left-1.5 bg-[#101114]/80 text-[#D6B58A] text-[10px] px-1.5 py-0.5 rounded">
                                  Después
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="aspect-[4/3] bg-[#F3EEE8]">
                              <SafeImage src={w.mediaUrl} alt={w.title} />
                            </div>
                          )}
                          <div className="p-4">
                            <p className="text-xs text-[#24262B]/70 tabular-nums">
                              {formatDateES(w.publishedAt)}
                            </p>
                            <h3 className="font-display text-xl font-semibold text-[#101114] mt-1">
                              {w.title}
                            </h3>
                            <p className="text-xs text-[#24262B] mt-1">{w.description}</p>
                          </div>
                        </div>
                        <div className="px-4 py-3 border-t border-[#101114]/8 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleDeleteWork(w.id)}
                            className="text-xs text-red-900 underline cursor-pointer"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {profileSubTab === 'productos' && (
              <div className="space-y-8">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      Catálogo independiente de productos
                    </h2>
                    <p className="text-xs text-[#24262B]">
                      Los clientes podrán enviarte solicitudes de compra para acordar pago y entrega directamente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowProductForm(!showProductForm)}
                    aria-label="Agregar producto"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#D6B58A]" />+ Agregar producto
                  </button>
                </div>

                {showProductForm && (
                  <form
                    onSubmit={handleCreateProduct}
                    className="rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Nombre del producto *</label>
                        <input
                          type="text"
                          required
                          placeholder="Ej. Sérum reparador de argán"
                          value={prdForm.name}
                          onChange={(e) => setPrdForm({ ...prdForm, name: e.target.value })}
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Marca *</label>
                        <input
                          type="text"
                          required
                          placeholder="Ej. Kérastase / Marca propia"
                          value={prdForm.brand}
                          onChange={(e) => setPrdForm({ ...prdForm, brand: e.target.value })}
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">Categoría *</label>
                        <select
                          value={prdForm.category}
                          onChange={(e) =>
                            setPrdForm({ ...prdForm, category: e.target.value as ProductCategory })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        >
                          {PRODUCT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">
                          Precio MXN (decimal) *
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          placeholder="Ej. 480.00"
                          value={prdForm.price}
                          onChange={(e) =>
                            setPrdForm({ ...prdForm, price: decimalOnly(e.target.value, 2, 6) })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">
                          Existencias disponibles (entero) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          placeholder="0"
                          value={prdForm.stock}
                          onChange={(e) =>
                            setPrdForm({ ...prdForm, stock: digitsOnly(e.target.value, 6) })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">
                          Presentación / Contenido neto *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Ej. Frasco gotero 100 ml"
                          value={prdForm.presentation}
                          onChange={(e) =>
                            setPrdForm({ ...prdForm, presentation: e.target.value })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#24262B] mb-1">
                          Variantes o tonos (separados por coma)
                        </label>
                        <input
                          type="text"
                          placeholder="Ej. 50 ml, 100 ml / Tono cálido"
                          value={prdForm.variants}
                          onChange={(e) => setPrdForm({ ...prdForm, variants: e.target.value })}
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-[#24262B] mb-1">
                          Modalidad de entrega *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Ej. Recolección en estudio o envío local"
                          value={prdForm.deliveryMode}
                          onChange={(e) =>
                            setPrdForm({ ...prdForm, deliveryMode: e.target.value })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-xs text-[#24262B] mb-1">
                          Descripción, beneficios y modo de uso *
                        </label>
                        <textarea
                          required
                          rows={2}
                          placeholder="Indica para qué tipo de cabello o piel es ideal, beneficios y forma de aplicación..."
                          value={prdForm.description}
                          onChange={(e) =>
                            setPrdForm({ ...prdForm, description: e.target.value })
                          }
                          className="w-full rounded-lg bg-white border border-[#101114]/15 p-3 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <MediaCaptureInput
                          label="Fotografía del producto"
                          required
                          value={prdForm.photoUrl}
                          onChange={(url) => setPrdForm({ ...prdForm, photoUrl: url })}
                          facingMode="environment"
                          guideType="product"
                          helperText="Toma una fotografía del producto o selecciona una imagen de tu galería"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowProductForm(false)}
                        className="px-4 py-2 text-xs underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                      >
                        Publicar producto
                      </button>
                    </div>
                  </form>
                )}

                {myProducts.length === 0 ? (
                  <p className="text-sm text-[#24262B]">
                    Tu catálogo está vacío. Usa «+ Agregar producto» si deseas vender artículos.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {myProducts.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white flex flex-col justify-between"
                      >
                        <div>
                          <div className="aspect-[4/3] bg-[#F3EEE8]">
                            <SafeImage src={p.photoUrl} alt={p.name} />
                          </div>
                          <div className="p-4 space-y-1">
                            <p className="text-xs text-[#24262B]/75">
                              {p.brand} · {p.category} · {p.presentation}
                            </p>
                            <h3 className="font-display text-xl font-semibold text-[#101114]">
                              {p.name}
                            </h3>
                            <p className="text-xs text-[#101114] font-medium tabular-nums">
                              {formatMXN(p.price)} · Existencias: {p.stock}
                            </p>
                            <p className="text-xs text-[#24262B] line-clamp-2">{p.description}</p>
                            <p className="text-[11px] text-[#24262B]/75">
                              {p.deliveryMode}
                              {p.variants.length > 0 ? ` · Variantes: ${p.variants.join(', ')}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="px-4 py-3 border-t border-[#101114]/8 flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="text-xs text-red-900 underline cursor-pointer"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Received Purchase Requests */}
                <div className="pt-6 border-t border-[#101114]/10 space-y-3">
                  <h3 className="font-display text-2xl font-semibold text-[#101114]">
                    Solicitudes de compra recibidas ({purchaseRequests.length})
                  </h3>
                  {purchaseRequests.map((pr) => (
                    <div
                      key={pr.id}
                      className="rounded-xl border border-[#101114]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#101114]">
                          {pr.clientName} · {pr.productName} (×{pr.quantity})
                        </p>
                        <p className="text-xs text-[#24262B] tabular-nums">
                          {formatMXN(pr.unitPrice * pr.quantity)} · Estado: {pr.status}
                          {pr.note ? ` · "${pr.note}"` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {pr.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePurchaseRequestStatus(pr.id, 'confirmed')}
                              className="px-3 py-1.5 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                            >
                              Confirmar disponibilidad
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePurchaseRequestStatus(pr.id, 'rejected')}
                              className="px-3 py-1.5 rounded-lg border border-red-200 text-red-900 text-xs cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </>
                        )}
                        {pr.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handlePurchaseRequestStatus(pr.id, 'completed')}
                            className="px-3 py-1.5 rounded-lg bg-[#D6B58A] text-[#101114] text-xs font-semibold cursor-pointer"
                          >
                            Marcar entregada
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setChatPeerId(pr.clientId);
                            setTab('mensajes');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#101114]/15 text-xs cursor-pointer"
                        >
                          Acordar pago y entrega
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profileSubTab === 'datos' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <form
                  onSubmit={handleSaveBio}
                  className="lg:col-span-7 rounded-2xl border border-[#101114]/10 p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl font-semibold text-[#101114]">
                    Información esencial y descripción personal
                  </h2>

                  <MediaCaptureInput
                    label="Fotografía de perfil"
                    value={bioForm.avatarUrl}
                    onChange={(url) => setBioForm({ ...bioForm, avatarUrl: url })}
                    facingMode="user"
                    guideType="profile"
                    helperText="Toma una fotografía con tu cámara o elige una imagen de tu galería"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Nombre completo *</label>
                      <input
                        type="text"
                        required
                        value={bioForm.fullName}
                        onChange={(e) => setBioForm({ ...bioForm, fullName: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Nombre comercial *</label>
                      <input
                        type="text"
                        required
                        value={bioForm.commercialName}
                        onChange={(e) =>
                          setBioForm({ ...bioForm, commercialName: e.target.value })
                        }
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#24262B] mb-1">
                      Descripción personal *
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Cuéntale a tus clientes quién eres, tu estilo de trabajo, formación y qué hace única tu atención..."
                      value={bioForm.bio}
                      onChange={(e) => setBioForm({ ...bioForm, bio: e.target.value })}
                      className="w-full rounded-lg border border-[#101114]/20 p-3 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">Ubicación *</label>
                      <input
                        type="text"
                        required
                        value={bioForm.locationLabel}
                        onChange={(e) => setBioForm({ ...bioForm, locationLabel: e.target.value })}
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#24262B] mb-1">
                        Años experiencia (entero) *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        required
                        placeholder="0-70"
                        value={bioForm.yearsExperience}
                        onChange={(e) =>
                          setBioForm({
                            ...bioForm,
                            yearsExperience: digitsOnly(e.target.value, 2),
                          })
                        }
                        className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#24262B] mb-1">Horario mostrado *</label>
                    <input
                      type="text"
                      required
                      value={bioForm.scheduleSummary}
                      onChange={(e) =>
                        setBioForm({ ...bioForm, scheduleSummary: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#101114]/20 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-[#24262B] mb-2">Especialidades</label>
                    <div className="flex flex-wrap gap-2">
                      {catalog.categories
                        .filter((c) => c.approved !== false)
                        .flatMap((c) => c.subcategories)
                        .map((sub) => {
                          const selected = bioForm.specialties.includes(sub);
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => toggleBioSpecialty(sub)}
                              className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                                selected
                                  ? 'bg-[#101114] text-white border-[#101114]'
                                  : 'bg-white text-[#24262B] border-[#101114]/15'
                              }`}
                            >
                              {sub}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                  >
                    Guardar perfil
                  </button>
                </form>

                <div className="lg:col-span-5 space-y-6">
                  {myEstablishment && (
                    <EstablishmentQRCode
                      establishment={myEstablishment}
                      onOpenPublicProfile={(est) => setPreviewPublicEst(est)}
                    />
                  )}

                  <div className="rounded-2xl bg-[#F3EEE8] p-6 border border-[#101114]/10 space-y-4">
                    <h2 className="font-display text-2xl font-semibold text-[#101114]">
                      Calificaciones y opiniones ({myReviews.length})
                    </h2>
                    {myReviews.length === 0 ? (
                      <p className="text-xs text-[#24262B]">Aún no tienes evaluaciones.</p>
                    ) : (
                      myReviews.map((r) => (
                        <div key={r.id} className="bg-white rounded-xl p-4 border border-[#101114]/8">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#101114]">
                              {r.clientName} · {r.serviceName}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-[#D6B58A] text-[#D6B58A]" />
                              {r.rating}/5
                            </span>
                          </div>
                          <p className="text-xs text-[#24262B] mt-1.5 leading-relaxed">{r.comment}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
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

      {/* Mobile Bottom Tab Bar (4 tabs for Professional) */}
      <nav
        aria-label="Navegación móvil profesional"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#101114]/10 pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-medium cursor-pointer ${
                  active ? 'text-[#101114] font-semibold' : 'text-[#24262B]/65'
                }`}
              >
                {item.icon}
                <span className="mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {previewPublicEst && (
        <EstablishmentDetailModal
          establishment={previewPublicEst}
          catalog={catalog}
          onClose={() => setPreviewPublicEst(null)}
        />
      )}
    </div>
  );
};

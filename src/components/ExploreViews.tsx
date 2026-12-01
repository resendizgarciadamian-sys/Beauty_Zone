import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  MapPin,
  MessageSquare,
  Share2,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import { ACTIVITY_LABELS, apiRequest, formatDateES, formatMXN } from '../lib/api';
import { digitsOnly } from '../lib/validators';
import type {
  Appointment,
  BeautyProduct,
  BeautyService,
  Establishment,
  ProfessionalProfile,
  PublicCatalogPayload,
} from '../types/beautyzone';
import { buildEstablishmentPublicUrl } from './EstablishmentQRCode';
import { SafeImage } from './SafeImage';

interface ProfessionalDetailModalProps {
  professional: ProfessionalProfile;
  catalog: PublicCatalogPayload;
  token: string;
  userRole: 'client' | 'professional' | 'admin';
  onClose: () => void;
  onStartChat: (targetUserId: string) => void;
  onOpenEstablishment: (est: Establishment) => void;
  onBookingCreated: (apt: Appointment) => void;
  onPurchaseRequested: () => void;
}

export const ProfessionalDetailModal: React.FC<ProfessionalDetailModalProps> = ({
  professional,
  catalog,
  token,
  userRole,
  onClose,
  onStartChat,
  onOpenEstablishment,
  onBookingCreated,
  onPurchaseRequested,
}) => {
  const [activeTab, setActiveTab] = useState<'servicios' | 'trabajos' | 'productos' | 'opiniones'>('servicios');
  const [bookingService, setBookingService] = useState<BeautyService | null>(null);
  const [bookingDate, setBookingDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [bookingTime, setBookingTime] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingMsg, setBookingMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Purchase request state
  const [buyingProduct, setBuyingProduct] = useState<BeautyProduct | null>(null);
  const [buyQty, setBuyQty] = useState('1');
  const [buyVariant, setBuyVariant] = useState('');
  const [buyNote, setBuyNote] = useState('');
  const [buyMsg, setBuyMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Before/After toggle state per work item
  const [beforeModeMap, setBeforeModeMap] = useState<Record<string, boolean>>({});

  const services = catalog.services.filter((s) => s.professionalId === professional.id);
  const works = catalog.portfolio.filter((w) => w.professionalId === professional.id);
  const products = catalog.products.filter((p) => p.professionalId === professional.id);
  const reviews = catalog.reviews.filter((r) => r.professionalId === professional.id);
  const establishment = catalog.establishments.find((e) => e.id === professional.establishmentId);

  const avgRating = useMemo(() => {
    if (!reviews.length) return 0;
    return reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length;
  }, [reviews]);

  const ratingDistribution = useMemo(() => {
    return [5, 4, 3, 2, 1].map((stars) => {
      const count = reviews.filter((r) => r.rating === stars).length;
      const pct = reviews.length ? Math.round((count / reviews.length) * 100) : 0;
      return { stars, count, pct };
    });
  }, [reviews]);

  const availableSlotsForDate = useMemo(() => {
    if (!bookingDate) return [];
    const weekday = String(new Date(`${bookingDate}T12:00:00Z`).getUTCDay());
    if (professional.restDays.includes(Number(weekday))) return [];
    const baseSlots = professional.workingHours[weekday] || ['10:00', '12:00', '15:00', '17:00'];
    const blockedSet = new Set(
      professional.blockedSlots.filter((b) => b.date === bookingDate).map((b) => b.time)
    );
    return baseSlots.filter((slot) => !blockedSet.has(slot));
  }, [bookingDate, professional]);

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingService || !bookingTime) return;
    setSubmitting(true);
    setBookingMsg(null);
    try {
      const apt = await apiRequest<Appointment>('/api/appointments', {
        method: 'POST',
        token,
        body: {
          professionalId: professional.id,
          serviceId: bookingService.id,
          date: bookingDate,
          time: bookingTime,
          notes: bookingNotes,
        },
      });
      setBookingMsg({
        type: 'success',
        text: `Solicitud enviada para ${apt.date} a las ${apt.time}. Recibirás notificación cuando ${professional.fullName} responda.`,
      });
      onBookingCreated(apt);
    } catch (err) {
      setBookingMsg({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyingProduct) return;
    const qty = Number.parseInt(buyQty, 10);
    if (!Number.isInteger(qty) || qty < 1 || qty > buyingProduct.stock) {
      setBuyMsg({
        type: 'error',
        text: `Ingresa una cantidad entera válida entre 1 y ${buyingProduct.stock}.`,
      });
      return;
    }
    setBuyMsg(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/purchase-requests', {
        method: 'POST',
        token,
        body: {
          productId: buyingProduct.id,
          quantity: qty,
          selectedVariant: buyVariant || buyingProduct.variants[0],
          note: buyNote,
        },
      });
      setBuyMsg({
        type: 'success',
        text: 'Solicitud de compra enviada. El profesional confirmará disponibilidad para acordar pago y entrega por mensajería.',
      });
      onPurchaseRequested();
    } catch (err) {
      setBuyMsg({ type: 'error', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-[#101114]/10 overflow-hidden my-4 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-6 sm:p-8 bg-[#F3EEE8] border-b border-[#101114]/10 flex flex-col sm:flex-row gap-6 items-start justify-between">
          <div className="flex items-start gap-5">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-white shrink-0 border border-[#101114]/10">
              <SafeImage src={professional.avatarUrl} alt={professional.fullName} />
            </div>
            <div>
              <p className="text-xs text-[#24262B]">
                {ACTIVITY_LABELS[professional.activityType]} ·{' '}
                <span className="tabular-nums">{professional.yearsExperience} años de experiencia</span>
              </p>
              <h2 className="font-display text-3xl font-semibold text-[#101114] mt-0.5">
                {professional.fullName}
              </h2>
              <p className="text-sm font-medium text-[#24262B]">{professional.commercialName}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#24262B]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#101114]" />
                  {professional.locationLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#101114]" />
                  {professional.scheduleSummary}
                </span>
                {establishment && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onOpenEstablishment(establishment)}
                      className="underline underline-offset-4 hover:text-[#101114] font-medium cursor-pointer"
                    >
                      {establishment.name}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-start">
            <button
              type="button"
              onClick={() => onStartChat(professional.userId)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#D6B58A]" />
              Enviar mensaje
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar perfil"
              className="p-2 rounded-lg bg-white border border-[#101114]/15 text-[#101114] hover:bg-white/70 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bio & Tabs */}
        <div className="px-6 sm:px-8 pt-4 border-b border-[#101114]/10 bg-white">
          <p className="text-sm text-[#24262B] leading-relaxed mb-3">{professional.bio}</p>
          <p className="text-xs text-[#24262B]/80 mb-4">
            Especialidades: {professional.specialties.join(' · ')}
          </p>
          <div className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                ['servicios', `Servicios (${services.length})`],
                ['trabajos', `Portafolio (${works.length})`],
                ['productos', `Productos (${products.length})`],
                ['opiniones', `Opiniones (${reviews.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`pb-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === key
                    ? 'border-[#101114] text-[#101114]'
                    : 'border-transparent text-[#24262B]/70 hover:text-[#101114]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
          {activeTab === 'servicios' && (
            <div className="space-y-4">
              {services.length === 0 ? (
                <p className="text-sm text-[#24262B]">Aún no hay servicios publicados.</p>
              ) : (
                services.map((srv) => (
                  <div
                    key={srv.id}
                    className="rounded-xl border border-[#101114]/10 p-4 sm:p-5 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center"
                  >
                    <div className="flex items-start gap-4">
                      <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#F3EEE8] shrink-0">
                        <SafeImage src={srv.photoUrl} alt={srv.name} />
                      </div>
                      <div>
                        <p className="text-xs text-[#24262B]/75">
                          {srv.category} · {srv.specialty} ·{' '}
                          <span className="tabular-nums">{srv.durationMinutes} min</span>
                        </p>
                        <h4 className="font-display text-xl font-semibold text-[#101114] mt-0.5">
                          {srv.name}
                        </h4>
                        <p className="text-xs text-[#24262B] mt-1 leading-relaxed max-w-xl">
                          {srv.description}
                        </p>
                        {srv.conditions && (
                          <p className="text-xs text-[#24262B]/75 mt-1">Condiciones: {srv.conditions}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-3 shrink-0">
                      <span className="text-sm font-semibold text-[#101114] tabular-nums">
                        {srv.requiresValuation ? 'Valoración previa' : formatMXN(srv.price)}
                      </span>
                      {userRole === 'client' && srv.available && (
                        <button
                          type="button"
                          onClick={() => {
                            setBookingService(srv);
                            setBookingTime(availableSlotsForDate[0] || '11:00');
                            setBookingMsg(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
                        >
                          <Calendar className="w-3.5 h-3.5 text-[#D6B58A]" />
                          Solicitar cita
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              {/* Inline Booking Drawer when service selected */}
              {bookingService && (
                <form
                  onSubmit={handleCreateBooking}
                  className="mt-6 rounded-xl bg-[#F3EEE8] p-5 sm:p-6 border border-[#D6B58A]/60 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-2xl font-semibold text-[#101114]">
                      Solicitar cita: {bookingService.name}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setBookingService(null)}
                      className="text-xs text-[#24262B] underline cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>

                  {bookingMsg && (
                    <div
                      className={`rounded-lg px-4 py-2.5 text-xs ${
                        bookingMsg.type === 'error'
                          ? 'bg-red-50 text-red-900 border border-red-200'
                          : 'bg-white text-[#101114] border border-[#D6B58A]'
                      }`}
                    >
                      {bookingMsg.text}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">Fecha</label>
                      <input
                        type="date"
                        required
                        value={bookingDate}
                        onChange={(e) => {
                          setBookingDate(e.target.value);
                          setBookingTime('');
                        }}
                        className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">
                        Horarios disponibles
                      </label>
                      {availableSlotsForDate.length === 0 ? (
                        <p className="text-xs text-red-800 py-2">
                          Día de descanso o sin horarios disponibles. Elige otra fecha.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {availableSlotsForDate.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => setBookingTime(slot)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums border cursor-pointer ${
                                bookingTime === slot
                                  ? 'bg-[#101114] text-white border-[#101114]'
                                  : 'bg-white text-[#101114] border-[#101114]/15 hover:border-[#101114]'
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#24262B] mb-1">
                      Notas o detalles para el profesional (opcional)
                    </label>
                    <input
                      type="text"
                      value={bookingNotes}
                      onChange={(e) => setBookingNotes(e.target.value)}
                      placeholder="Preferencias, alergias o referencias..."
                      className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submitting || !bookingTime}
                      className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? 'Enviando...' : 'Confirmar solicitud de cita'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'trabajos' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {works.length === 0 ? (
                <p className="text-sm text-[#24262B]">Sin trabajos publicados aún.</p>
              ) : (
                works.map((work) => {
                  const showBefore = Boolean(beforeModeMap[work.id]);
                  const displayedUrl =
                    work.mediaType === 'before_after' && showBefore && work.beforePhotoUrl
                      ? work.beforePhotoUrl
                      : work.afterPhotoUrl || work.mediaUrl;
                  return (
                    <div key={work.id} className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white">
                      <div className="aspect-[4/3] bg-[#F3EEE8] relative">
                        <SafeImage src={displayedUrl} alt={work.title} />
                        {work.mediaType === 'before_after' && work.beforePhotoUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setBeforeModeMap((prev) => ({ ...prev, [work.id]: !prev[work.id] }))
                            }
                            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-[#101114]/85 text-white text-xs font-medium backdrop-blur-xs cursor-pointer"
                          >
                            {showBefore ? 'Viendo: Antes · Ver Después' : 'Viendo: Después · Ver Antes'}
                          </button>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="text-xs text-[#24262B]/70 tabular-nums">
                          {formatDateES(work.publishedAt)} · Autorizado por cliente
                        </p>
                        <h4 className="font-display text-xl font-semibold text-[#101114] mt-1">
                          {work.title}
                        </h4>
                        <p className="text-xs text-[#24262B] mt-1 leading-relaxed">{work.description}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'productos' && (
            <div className="space-y-4">
              {products.length === 0 ? (
                <p className="text-sm text-[#24262B]">Este profesional no vende productos en este momento.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {products.map((prod) => (
                    <div
                      key={prod.id}
                      className="rounded-xl border border-[#101114]/10 overflow-hidden bg-white flex flex-col"
                    >
                      <div className="aspect-[4/3] bg-[#F3EEE8]">
                        <SafeImage src={prod.photoUrl} alt={prod.name} />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between">
                        <div>
                          <p className="text-xs text-[#24262B]/75">
                            {prod.brand} · {prod.category}
                          </p>
                          <h4 className="font-display text-xl font-semibold text-[#101114] mt-1">
                            {prod.name}
                          </h4>
                          <p className="text-xs text-[#24262B] mt-1">{prod.description}</p>
                          <p className="text-xs text-[#24262B]/80 mt-2 tabular-nums">
                            {prod.presentation} · Existencias: {prod.stock} · {prod.deliveryMode}
                          </p>
                        </div>
                        <div className="mt-4 pt-3 border-t border-[#101114]/8 flex items-center justify-between">
                          <span className="text-sm font-semibold text-[#101114] tabular-nums">
                            {formatMXN(prod.price)}
                          </span>
                          {userRole === 'client' && prod.stock > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setBuyingProduct(prod);
                                setBuyQty('1');
                                setBuyVariant(prod.variants[0] || '');
                                setBuyMsg(null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] cursor-pointer"
                            >
                              <ShoppingBag className="w-3.5 h-3.5 text-[#D6B58A]" />
                              Solicitar compra
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {buyingProduct && (
                <form
                  onSubmit={handlePurchaseSubmit}
                  className="rounded-xl bg-[#F3EEE8] p-5 border border-[#D6B58A]/60 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-2xl font-semibold text-[#101114]">
                      Solicitud de compra: {buyingProduct.name}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setBuyingProduct(null)}
                      className="text-xs underline cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                  {buyMsg && (
                    <div
                      className={`rounded-lg px-4 py-2.5 text-xs ${
                        buyMsg.type === 'error'
                          ? 'bg-red-50 text-red-900 border border-red-200'
                          : 'bg-white text-[#101114] border border-[#D6B58A]'
                      }`}
                    >
                      {buyMsg.text}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">
                        Cantidad (entero)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        value={buyQty}
                        onChange={(e) => setBuyQty(digitsOnly(e.target.value, 4))}
                        placeholder="1"
                        className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm tabular-nums"
                      />
                    </div>
                    {buyingProduct.variants.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-[#24262B] mb-1">Variante</label>
                        <select
                          value={buyVariant}
                          onChange={(e) => setBuyVariant(e.target.value)}
                          className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                        >
                          {buyingProduct.variants.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-[#24262B] mb-1">Nota de entrega</label>
                      <input
                        type="text"
                        value={buyNote}
                        onChange={(e) => setBuyNote(e.target.value)}
                        placeholder="Recolección o envío..."
                        className="w-full rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-semibold text-[#101114] tabular-nums">
                      Total estimado: {formatMXN(buyingProduct.price * (Number(buyQty) || 1))}
                    </span>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                    >
                      Enviar solicitud de compra
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {activeTab === 'opiniones' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 p-5 rounded-xl bg-[#F3EEE8]">
                <div className="sm:col-span-4 flex flex-col justify-center">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display text-5xl font-semibold text-[#101114] tabular-nums">
                      {reviews.length ? avgRating.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs text-[#24262B]">de 5 estrellas</span>
                  </div>
                  <p className="text-xs text-[#24262B] mt-1 tabular-nums">
                    {reviews.length} evaluaciones verificadas por cita completada
                  </p>
                </div>
                <div className="sm:col-span-8 space-y-2">
                  {ratingDistribution.map((row) => (
                    <div key={row.stars} className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="w-10 text-[#24262B]">{row.stars} ★</span>
                      <div className="flex-1 h-2 bg-white rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#D6B58A]"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-[#24262B]">{row.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {reviews.length === 0 ? (
                  <p className="text-sm text-[#24262B]">Aún no hay evaluaciones registradas.</p>
                ) : (
                  reviews.map((rev) => (
                    <div key={rev.id} className="border-b border-[#101114]/10 pb-4">
                      <div className="flex items-center justify-between text-xs text-[#24262B]">
                        <span className="font-semibold text-[#101114]">
                          {rev.clientName} · {rev.serviceName}
                        </span>
                        <span className="tabular-nums">{formatDateES(rev.createdAt)}</span>
                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < rev.rating ? 'fill-[#D6B58A] text-[#D6B58A]' : 'text-[#101114]/20'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="mt-2 text-sm text-[#24262B] leading-relaxed">{rev.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface EstablishmentModalProps {
  establishment: Establishment;
  catalog: PublicCatalogPayload;
  onClose: () => void;
  onSelectProfessional?: (pro: ProfessionalProfile) => void;
  isPublicVisitor?: boolean;
  onRequestLogin?: () => void;
  standalone?: boolean;
}

export const EstablishmentDetailModal: React.FC<EstablishmentModalProps> = ({
  establishment,
  catalog,
  onClose,
  onSelectProfessional,
  isPublicVisitor = false,
  onRequestLogin,
  standalone = false,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const linkedPros = catalog.professionals.filter((p) => p.establishmentId === establishment.id);
  const linkedProIds = new Set(linkedPros.map((p) => p.id));
  const linkedServices = catalog.services.filter(
    (s) => s.establishmentId === establishment.id || linkedProIds.has(s.professionalId)
  );
  const linkedWorks = catalog.portfolio.filter((w) => linkedProIds.has(w.professionalId));
  const linkedProducts = catalog.products.filter((p) => linkedProIds.has(p.professionalId));
  const linkedReviews = catalog.reviews.filter((r) => linkedProIds.has(r.professionalId));

  const publicUrl = buildEstablishmentPublicUrl(establishment);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // silent
    }
  };

  const handleShareProfile = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${establishment.name} · BEAUTY ZONE`,
          text: `Consulta los servicios, profesionales y horarios de ${establishment.name}.`,
          url: publicUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyUrl();
  };

  const cardContent = (
    <div
      className={`w-full ${
        standalone
          ? 'max-w-4xl mx-auto my-6 rounded-2xl bg-white border border-[#D6B58A]/45 overflow-hidden'
          : 'max-w-4xl rounded-2xl bg-white shadow-2xl border border-[#D6B58A]/40 overflow-hidden my-6 max-h-[92vh] flex flex-col'
      }`}
    >
      {/* Header Banner */}
      <div className="relative h-56 sm:h-64 bz-luxury-banner">
        {establishment.photos.length > 0 && (
          <SafeImage src={establishment.photos[0]} alt={establishment.name} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#101114]/90 via-[#101114]/45 to-black/20" />

        <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
          <button
            type="button"
            onClick={handleShareProfile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/95 text-[#101114] text-xs font-medium hover:bg-white cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Share2 className="w-3.5 h-3.5 text-[#8C6E42]" />}
            {copiedLink ? 'Enlace copiado' : 'Compartir'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar establecimiento"
            className="p-2 rounded-lg bg-white/95 text-[#101114] hover:bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="absolute bottom-5 left-6 right-6 text-white">
          <p className="text-[11px] uppercase tracking-widest text-[#D6B58A] font-semibold">
            Perfil oficial · {ACTIVITY_LABELS[establishment.activityType]}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold mt-1 text-[#FAF8F4]">
            {establishment.name}
          </h2>
          <p className="text-xs text-[#F3EEE8]/80 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#D6B58A]" />
              {establishment.address || 'Ubicación verificada en BEAUTY ZONE'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#D6B58A]" />
              {establishment.hours}
            </span>
          </p>
        </div>
      </div>

      {/* Body */}
      <div className={`p-6 sm:p-8 space-y-7 ${standalone ? '' : 'overflow-y-auto'}`}>
        {/* Additional photos gallery if uploaded */}
        {establishment.photos.length > 1 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {establishment.photos.slice(1).map((photo, idx) => (
              <div
                key={`${establishment.id}-photo-${idx}`}
                className="aspect-[4/3] rounded-xl overflow-hidden bg-[#F3EEE8] border border-[#101114]/10"
              >
                <SafeImage src={photo} alt={`${establishment.name} vista ${idx + 2}`} />
              </div>
            ))}
          </div>
        )}

        {/* Description & Location/Hours */}
        <div className="space-y-4">
          {establishment.description && (
            <p className="text-sm text-[#24262B] leading-relaxed">{establishment.description}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#FAF8F4] border border-[#D6B58A]/40 text-xs text-[#24262B]">
            <div>
              <p className="font-semibold text-[#101114] mb-1">Dirección y ubicación</p>
              <p>{establishment.address || 'Por confirmar con el especialista'}</p>
              <p className="mt-1 tabular-nums text-[#24262B]/75">
                CP {establishment.postalCode} · ({establishment.latitude.toFixed(4)},{' '}
                {establishment.longitude.toFixed(4)})
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#101114] mb-1">Horarios de atención</p>
              <p>{establishment.hours}</p>
            </div>
            <div>
              <p className="font-semibold text-[#101114] mb-1">Enlace permanente</p>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1.5 text-left font-mono text-[11px] text-[#8C6E42] hover:text-[#101114] underline underline-offset-4 cursor-pointer break-all"
              >
                <Copy className="w-3 h-3 shrink-0" />
                {copiedLink ? 'Enlace copiado al portapapeles' : 'Copiar enlace del establecimiento'}
              </button>
            </div>
          </div>
        </div>

        {/* Linked Professionals */}
        <div>
          <h3 className="font-display text-2xl font-semibold text-[#101114] mb-3">
            Profesionales vinculados ({linkedPros.length})
          </h3>
          {linkedPros.length === 0 ? (
            <p className="text-xs text-[#24262B]">
              Aún no hay profesionales publicados en este establecimiento.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {linkedPros.map((pro) => (
                <button
                  key={pro.id}
                  type="button"
                  onClick={() => onSelectProfessional?.(pro)}
                  disabled={!onSelectProfessional}
                  className="text-left p-3.5 rounded-xl border border-[#101114]/12 hover:border-[#D6B58A] bg-white transition-colors flex items-center gap-3.5 cursor-pointer disabled:cursor-default"
                >
                  <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-[#F3EEE8] border border-[#101114]/10">
                    <SafeImage src={pro.avatarUrl} alt={pro.fullName} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#101114] truncate">{pro.fullName}</p>
                    <p className="text-xs text-[#24262B] line-clamp-1">
                      {pro.specialties.join(' · ')}
                    </p>
                    <p className="text-[11px] text-[#8C6E42] mt-0.5 tabular-nums">
                      {pro.yearsExperience} años exp. · {pro.scheduleSummary}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Available Services */}
        <div>
          <h3 className="font-display text-2xl font-semibold text-[#101114] mb-3">
            Servicios disponibles ({linkedServices.length})
          </h3>
          {linkedServices.length === 0 ? (
            <p className="text-xs text-[#24262B]">Aún no hay servicios publicados.</p>
          ) : (
            <div className="divide-y divide-[#101114]/10">
              {linkedServices.map((srv) => (
                <div key={srv.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    {srv.photoUrl && (
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F3EEE8] shrink-0">
                        <SafeImage src={srv.photoUrl} alt={srv.name} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[#101114] truncate">{srv.name}</p>
                      <p className="text-xs text-[#24262B]/75 tabular-nums">
                        {srv.specialty} · {srv.durationMinutes} min
                      </p>
                    </div>
                  </div>
                  <span className="font-semibold text-[#101114] tabular-nums shrink-0">
                    {srv.requiresValuation ? 'Valoración previa' : formatMXN(srv.price)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Portfolio Works */}
        {linkedWorks.length > 0 && (
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#101114] mb-3">
              Trabajos realizados ({linkedWorks.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {linkedWorks.slice(0, 4).map((work) => (
                <div
                  key={work.id}
                  className="rounded-xl border border-[#101114]/10 overflow-hidden bg-[#FAF8F4]"
                >
                  <div className="aspect-[4/3] bg-[#F3EEE8]">
                    <SafeImage src={work.afterPhotoUrl || work.mediaUrl} alt={work.title} />
                  </div>
                  <div className="p-3.5">
                    <p className="text-xs font-semibold text-[#101114]">{work.title}</p>
                    <p className="text-[11px] text-[#24262B] mt-0.5 line-clamp-2">
                      {work.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Products */}
        {linkedProducts.length > 0 && (
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#101114] mb-3">
              Productos disponibles ({linkedProducts.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {linkedProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="rounded-xl border border-[#101114]/10 p-3.5 flex items-center gap-3.5 bg-white"
                >
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F3EEE8] shrink-0">
                    <SafeImage src={prod.photoUrl} alt={prod.name} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] text-[#24262B]/75 truncate">
                      {prod.brand} · {prod.presentation}
                    </p>
                    <p className="text-sm font-semibold text-[#101114] truncate">{prod.name}</p>
                    <p className="text-xs font-semibold text-[#8C6E42] tabular-nums mt-0.5">
                      {formatMXN(prod.price)} · Stock: {prod.stock}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Verified Reviews Summary */}
        {linkedReviews.length > 0 && (
          <div>
            <h3 className="font-display text-2xl font-semibold text-[#101114] mb-3">
              Opiniones verificadas ({linkedReviews.length})
            </h3>
            <div className="space-y-3">
              {linkedReviews.slice(0, 3).map((rev) => (
                <div key={rev.id} className="rounded-xl bg-[#FAF8F4] p-4 border border-[#101114]/8">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#101114]">
                      {rev.clientName} · {rev.serviceName}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums text-[#8C6E42]">
                      <Star className="w-3.5 h-3.5 fill-[#D6B58A] text-[#D6B58A]" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="text-xs text-[#24262B] mt-1.5">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Public Visitor CTA */}
        {isPublicVisitor && (
          <div className="rounded-xl bz-luxury-banner text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#D6B58A]/45">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#D6B58A] font-semibold">
                Reserva y contacto directo
              </p>
              <p className="text-sm text-[#FAF8F4] mt-0.5">
                Inicia sesión con tu cuenta de cliente para agendar cita, enviar mensajes o solicitar productos.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onRequestLogin && (
                <button
                  type="button"
                  onClick={onRequestLogin}
                  className="px-4 py-2.5 rounded-lg bg-[#D6B58A] text-[#101114] text-xs font-semibold hover:bg-[#E6CFA8] whitespace-nowrap cursor-pointer"
                >
                  Iniciar sesión para reservar
                </button>
              )}
              <a
                href="https://wa.me/525619898278"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-lg border border-white/25 text-[#FAF8F4] text-xs font-medium hover:bg-white/10 whitespace-nowrap"
              >
                Atención: +52 56 1989 8278
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (standalone) {
    return cardContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs overflow-y-auto">
      {cardContent}
    </div>
  );
};

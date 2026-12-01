import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Check, CheckCheck, Flag, Image as ImageIcon, Send, ShieldAlert } from 'lucide-react';
import { apiRequest, formatDateES } from '../lib/api';
import type { Message, UserAccount, UserRole } from '../types/beautyzone';
import { SafeImage } from './SafeImage';

export interface DirectoryPeer {
  id: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string;
  blocked: boolean;
}

interface MessagingViewProps {
  token: string;
  currentUser: UserAccount;
  initialPeerId?: string | null;
}

export const MessagingView: React.FC<MessagingViewProps> = ({
  token,
  currentUser,
  initialPeerId,
}) => {
  const [peers, setPeers] = useState<DirectoryPeer[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(initialPeerId || null);
  const [roleFilter, setRoleFilter] = useState<'all' | 'professional' | 'client'>('all');
  const [draftText, setDraftText] = useState('');
  const [draftPhotoUrl, setDraftPhotoUrl] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const loadMessaging = async () => {
    try {
      const [dir, msgs] = await Promise.all([
        apiRequest<DirectoryPeer[]>('/api/directory', { token }),
        apiRequest<Message[]>('/api/messages', { token }),
      ]);
      setPeers(dir);
      setMessages(msgs);
      if (!selectedPeerId && dir.length > 0) {
        setSelectedPeerId(initialPeerId || dir[0].id);
      }
    } catch {
      // handled silently
    }
  };

  useEffect(() => {
    loadMessaging();
    const timer = setInterval(loadMessaging, 8000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (initialPeerId) setSelectedPeerId(initialPeerId);
  }, [initialPeerId]);

  const selectedPeer = peers.find((p) => p.id === selectedPeerId) || null;
  const activeConversationId = selectedPeer
    ? [currentUser.id, selectedPeer.id].sort().join('__')
    : null;

  const threadMessages = useMemo(() => {
    if (!activeConversationId) return [];
    return messages.filter((m) => m.conversationId === activeConversationId);
  }, [messages, activeConversationId]);

  useEffect(() => {
    if (!activeConversationId) return;
    const hasUnread = threadMessages.some(
      (m) => m.recipientId === currentUser.id && !m.readAt
    );
    if (hasUnread) {
      apiRequest('/api/messages/read', {
        method: 'PATCH',
        token,
        body: { conversationId: activeConversationId },
      })
        .then(loadMessaging)
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId, threadMessages.length]);

  const filteredPeers = useMemo(() => {
    return peers.filter((p) => {
      if (p.role === 'admin') return false;
      if (roleFilter === 'all') return true;
      return p.role === roleFilter;
    });
  }, [peers, roleFilter]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFeedback('Solo se admiten imágenes PNG, JPG o WEBP.');
      return;
    }
    if (file.size > 1_500_000) {
      setFeedback('La fotografía no debe superar 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeer || (!draftText.trim() && !draftPhotoUrl)) return;
    setSending(true);
    setFeedback(null);
    try {
      const msg = await apiRequest<Message>('/api/messages', {
        method: 'POST',
        token,
        body: {
          recipientId: selectedPeer.id,
          text: draftText,
          photoUrl: draftPhotoUrl || undefined,
        },
      });
      setMessages((prev) => [...prev, msg]);
      setDraftText('');
      setDraftPhotoUrl('');
    } catch (err) {
      setFeedback((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!selectedPeer) return;
    if (selectedPeer.blocked) {
      await apiRequest(`/api/blocks/${selectedPeer.id}`, { method: 'DELETE', token });
    } else {
      await apiRequest('/api/blocks', {
        method: 'POST',
        token,
        body: { targetUserId: selectedPeer.id },
      });
    }
    await loadMessaging();
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPeer || !activeConversationId) return;
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        token,
        body: {
          targetType: 'conversation',
          targetId: activeConversationId,
          targetLabel: `Conversación con ${selectedPeer.fullName}`,
          reason: reportReason,
        },
      });
      setReportOpen(false);
      setReportReason('');
      setFeedback('Conversación reportada para revisión administrativa.');
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#101114]/10 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[560px]">
      {/* Conversation List */}
      <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#101114]/10 flex flex-col bg-[#F3EEE8]/40">
        <div className="p-4 border-b border-[#101114]/10 space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#101114]">Mensajería</h2>
          <div className="grid grid-cols-3 gap-1 p-1 bg-white rounded-lg border border-[#101114]/10">
            {(
              [
                ['all', 'Todos'],
                ['professional', 'Profesionales'],
                ['client', 'Clientes'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRoleFilter(k)}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  roleFilter === k ? 'bg-[#101114] text-white' : 'text-[#24262B]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#101114]/8 max-h-[340px] lg:max-h-[540px]">
          {filteredPeers.map((peer) => {
            const convId = [currentUser.id, peer.id].sort().join('__');
            const convMsgs = messages.filter((m) => m.conversationId === convId);
            const lastMsg = convMsgs[convMsgs.length - 1];
            const unread = convMsgs.filter(
              (m) => m.recipientId === currentUser.id && !m.readAt
            ).length;
            const active = selectedPeer?.id === peer.id;

            return (
              <button
                key={peer.id}
                type="button"
                onClick={() => setSelectedPeerId(peer.id)}
                className={`w-full text-left p-4 flex items-center gap-3 transition-colors cursor-pointer ${
                  active ? 'bg-white' : 'hover:bg-white/60'
                }`}
              >
                <div className="w-11 h-11 rounded-full overflow-hidden bg-[#F3EEE8] shrink-0 border border-[#101114]/10">
                  <SafeImage src={peer.avatarUrl} alt={peer.fullName} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#101114] truncate">
                      {peer.fullName}
                    </p>
                    {unread > 0 && (
                      <span className="text-xs font-semibold text-[#101114] bg-[#D6B58A] px-1.5 py-0.5 rounded tabular-nums">
                        {unread}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#24262B]/75 truncate">
                    {peer.role === 'professional' ? 'Profesional' : 'Cliente'}
                    {peer.blocked ? ' · Bloqueado' : ''}
                    {lastMsg ? ` · ${lastMsg.text || 'Fotografía'}` : ''}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Thread */}
      <div className="lg:col-span-8 flex flex-col bg-white">
        {!selectedPeer ? (
          <div className="flex-1 flex items-center justify-center p-8 text-sm text-[#24262B]">
            Selecciona un usuario para iniciar o continuar una conversación.
          </div>
        ) : (
          <>
            <div className="p-4 border-b border-[#101114]/10 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#101114]">{selectedPeer.fullName}</p>
                <p className="text-xs text-[#24262B]/75">
                  {selectedPeer.role === 'professional' ? 'Profesional' : 'Cliente'} ·{' '}
                  {currentUser.role === 'client' && selectedPeer.role === 'professional'
                    ? 'Cliente con Profesional'
                    : currentUser.role === 'client' && selectedPeer.role === 'client'
                    ? 'Cliente con Cliente'
                    : 'Profesional con Profesional / Cliente'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setReportOpen(!reportOpen)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#101114]/15 text-xs text-[#24262B] hover:bg-[#F3EEE8] cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Reportar
                </button>
                <button
                  type="button"
                  onClick={handleToggleBlock}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                    selectedPeer.blocked
                      ? 'bg-[#101114] text-white border-[#101114]'
                      : 'border-[#101114]/15 text-[#24262B] hover:bg-red-50 hover:text-red-900'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  {selectedPeer.blocked ? 'Desbloquear' : 'Bloquear'}
                </button>
              </div>
            </div>

            {reportOpen && (
              <form
                onSubmit={handleReportSubmit}
                className="p-4 bg-[#F3EEE8] border-b border-[#101114]/10 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
              >
                <ShieldAlert className="w-4 h-4 text-[#101114] shrink-0" />
                <input
                  type="text"
                  required
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Describe el motivo del reporte de esta conversación..."
                  className="flex-1 rounded-lg bg-white border border-[#101114]/15 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium cursor-pointer"
                >
                  Enviar reporte
                </button>
              </form>
            )}

            {feedback && (
              <div className="mx-4 mt-3 rounded-lg bg-[#F3EEE8] border border-[#D6B58A] px-3.5 py-2 text-xs text-[#101114]">
                {feedback}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-h-[420px]">
              {threadMessages.length === 0 ? (
                <p className="text-xs text-[#24262B]/70 text-center py-12">
                  No hay mensajes en esta conversación todavía. Envía un texto o fotografía.
                </p>
              ) : (
                threadMessages.map((msg) => {
                  const mine = msg.senderId === currentUser.id;
                  return (
                    <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm ${
                          mine
                            ? 'bg-[#101114] text-white'
                            : 'bg-[#F3EEE8] text-[#101114]'
                        }`}
                      >
                        {msg.photoUrl && (
                          <div className="mb-2 rounded-lg overflow-hidden max-w-[240px]">
                            <SafeImage src={msg.photoUrl} alt="Adjunto en conversación" />
                          </div>
                        )}
                        {msg.text && <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>}
                        <div
                          className={`mt-1.5 flex items-center justify-end gap-1.5 text-[11px] tabular-nums ${
                            mine ? 'text-[#F3EEE8]/70' : 'text-[#24262B]/70'
                          }`}
                        >
                          <span>
                            {formatDateES(msg.createdAt)} ·{' '}
                            {new Date(msg.createdAt).toLocaleTimeString('es-MX', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {mine &&
                            (msg.readAt ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#D6B58A]" aria-label="Leído" />
                            ) : (
                              <Check className="w-3.5 h-3.5" aria-label="Enviado" />
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-[#101114]/10 bg-white space-y-2"
            >
              {draftPhotoUrl && (
                <div className="flex items-center gap-3 p-2 rounded-lg bg-[#F3EEE8] text-xs">
                  <div className="w-12 h-12 rounded overflow-hidden">
                    <SafeImage src={draftPhotoUrl} alt="Vista previa" />
                  </div>
                  <span className="flex-1 text-[#101114]">Fotografía lista para enviar</span>
                  <button
                    type="button"
                    onClick={() => setDraftPhotoUrl('')}
                    className="underline text-[#24262B] cursor-pointer"
                  >
                    Quitar
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-[#101114]/15 text-[#24262B] hover:bg-[#F3EEE8] cursor-pointer">
                  <ImageIcon className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  disabled={selectedPeer.blocked}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={
                    selectedPeer.blocked
                      ? 'Has bloqueado a este usuario'
                      : 'Escribe un mensaje o consulta...'
                  }
                  className="flex-1 min-h-[42px] rounded-lg border border-[#101114]/15 px-3.5 text-sm focus:outline-none focus:border-[#101114]"
                />
                <button
                  type="submit"
                  disabled={sending || selectedPeer.blocked}
                  className="min-h-[42px] px-4 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[#D6B58A]" />
                  Enviar
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

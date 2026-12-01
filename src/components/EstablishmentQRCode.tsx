import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode, Share2 } from 'lucide-react';
import type { Establishment } from '../types/beautyzone';

interface EstablishmentQRCodeProps {
  establishment: Establishment;
  onOpenPublicProfile?: (est: Establishment) => void;
  compact?: boolean;
}

export function buildEstablishmentPublicUrl(establishment: Establishment): string {
  const key = establishment.publicSlug || establishment.id;
  if (typeof window === 'undefined') {
    return `/?establecimiento=${encodeURIComponent(key)}`;
  }
  return `${window.location.origin}/?establecimiento=${encodeURIComponent(key)}`;
}

export const EstablishmentQRCode: React.FC<EstablishmentQRCodeProps> = ({
  establishment,
  onOpenPublicProfile,
  compact = false,
}) => {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [pngDataUrl, setPngDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const publicUrl = buildEstablishmentPublicUrl(establishment);
  const permanentCode = establishment.publicSlug || establishment.id;

  useEffect(() => {
    let active = true;
    const renderCodes = async () => {
      try {
        const [svg, png] = await Promise.all([
          QRCode.toString(publicUrl, {
            type: 'svg',
            width: 320,
            margin: 2,
            color: { dark: '#101114', light: '#FFFFFF' },
            errorCorrectionLevel: 'M',
          }),
          QRCode.toDataURL(publicUrl, {
            width: 1024,
            margin: 2,
            color: { dark: '#101114', light: '#FFFFFF' },
            errorCorrectionLevel: 'M',
          }),
        ]);
        if (!active) return;
        setSvgMarkup(svg);
        setPngDataUrl(png);
      } catch {
        // silent fallback
      }
    };
    renderCodes();
    return () => {
      active = false;
    };
  }, [publicUrl]);

  const safeFileSlug = (establishment.publicSlug || establishment.id).replace(/[^a-zA-Z0-9_-]/g, '_');

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const img = new Image();
    img.onload = () => {
      // Compose luxury printable QR card PNG
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1320;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const link = document.createElement('a');
        link.href = pngDataUrl;
        link.download = `BEAUTY_ZONE_QR_${safeFileSlug}.png`;
        link.click();
        return;
      }

      // Ivory background + obsidian header + gold border
      ctx.fillStyle = '#FAF8F4';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#D6B58A';
      ctx.lineWidth = 6;
      ctx.strokeRect(36, 36, canvas.width - 72, canvas.height - 72);

      ctx.fillStyle = '#101114';
      ctx.fillRect(36, 36, canvas.width - 72, 190);

      ctx.fillStyle = '#D6B58A';
      ctx.font = '600 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BEAUTY ZONE · PERFIL OFICIAL', canvas.width / 2, 108);

      ctx.fillStyle = '#FAF8F4';
      ctx.font = '600 44px serif';
      ctx.fillText(establishment.name.slice(0, 34), canvas.width / 2, 174);

      // White QR container
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(190, 290, 700, 700);
      ctx.strokeStyle = '#E6CFA8';
      ctx.lineWidth = 4;
      ctx.strokeRect(190, 290, 700, 700);

      ctx.drawImage(img, 220, 320, 640, 640);

      ctx.fillStyle = '#101114';
      ctx.font = '600 30px sans-serif';
      ctx.fillText('Escanea para ver servicios, horarios y reservar', canvas.width / 2, 1070);

      ctx.fillStyle = '#24262B';
      ctx.font = '400 22px sans-serif';
      ctx.fillText(establishment.address.slice(0, 64), canvas.width / 2, 1126);

      ctx.fillStyle = '#8C6E42';
      ctx.font = '600 20px monospace';
      ctx.fillText(`ID permanente: ${permanentCode}`, canvas.width / 2, 1210);

      const composedUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = composedUrl;
      link.download = `BEAUTY_ZONE_QR_${safeFileSlug}.png`;
      link.click();
    };
    img.src = pngDataUrl;
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `BEAUTY_ZONE_QR_${safeFileSlug}.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setShareNote('No se pudo copiar automáticamente.');
    }
  };

  const handleShare = async () => {
    setShareNote(null);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${establishment.name} · BEAUTY ZONE`,
          text: `Consulta servicios, horarios y reseñas de ${establishment.name} en BEAUTY ZONE.`,
          url: publicUrl,
        });
        return;
      } catch {
        // user cancelled or fallback
      }
    }
    await handleCopyLink();
    setShareNote('Enlace público copiado para compartir.');
    setTimeout(() => setShareNote(null), 2500);
  };

  return (
    <div
      className={`rounded-2xl border border-[#D6B58A]/50 bg-[#FAF8F4] ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-4`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-5">
        <div className="bg-white rounded-xl p-3 border border-[#101114]/12 shadow-xs shrink-0 self-start">
          {svgMarkup ? (
            <div
              className={`${compact ? 'w-28 h-28' : 'w-36 h-36'} [&>svg]:w-full [&>svg]:h-full`}
              // svgMarkup is generated locally by the `qrcode` library from our canonical origin + alphanumeric id
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <div
              className={`${
                compact ? 'w-28 h-28' : 'w-36 h-36'
              } flex items-center justify-center bg-[#F3EEE8] rounded-lg`}
            >
              <QrCode className="w-8 h-8 text-[#101114]/40" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-[#8C6E42]">
              Código QR único y permanente
            </span>
            <span className="text-[11px] font-mono text-[#24262B]/80 tabular-nums">
              ID: {permanentCode}
            </span>
          </div>

          <h3 className="font-display text-2xl font-semibold text-[#101114] leading-tight">
            {establishment.name}
          </h3>
          <p className="text-xs text-[#24262B] leading-relaxed">
            Este enlace público permanece activo sin importar si cambias tu nombre, descripción u horarios, y funciona incluso sin sesión iniciada.
          </p>

          <div className="rounded-lg bg-white border border-[#101114]/10 px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-[#24262B] truncate">{publicUrl}</span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#101114] hover:text-[#8C6E42] shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>

          {shareNote && <p className="text-[11px] text-[#8C6E42] font-medium">{shareNote}</p>}

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!pngDataUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D6B58A]" />
              Descargar PNG
            </button>
            <button
              type="button"
              onClick={handleDownloadSvg}
              disabled={!svgMarkup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#101114]/20 bg-white text-[#101114] text-xs font-medium hover:bg-[#F3EEE8] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar SVG
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D6B58A] bg-white text-[#101114] text-xs font-medium hover:bg-[#F3EEE8] whitespace-nowrap cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#8C6E42]" />
              Compartir
            </button>
            {onOpenPublicProfile && (
              <button
                type="button"
                onClick={() => onOpenPublicProfile(establishment)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#101114]/15 bg-white text-[#24262B] text-xs font-medium hover:text-[#101114] whitespace-nowrap cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Ver perfil público
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

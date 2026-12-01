import React, { useEffect, useRef, useState } from 'react';
import { Camera, HelpCircle, Image as ImageIcon, RefreshCw, Trash2, X } from 'lucide-react';
import { SafeImage } from './SafeImage';

export type MediaGuideType = 'product' | 'service' | 'work' | 'profile';

interface MediaCaptureInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  acceptVideo?: boolean;
  facingMode?: 'user' | 'environment';
  helperText?: string;
  guideType?: MediaGuideType;
}

const GUIDE_META: Record<
  MediaGuideType,
  {
    badge: string;
    title: string;
    tips: string[];
  }
> = {
  product: {
    badge: 'Guía de producto',
    title: 'Presentación nítida en fondo neutro',
    tips: [
      'Centra el envase con etiqueta legible',
      'Usa luz natural suave sin reflejos duros',
      'Fondo limpio en tono claro o piedra',
    ],
  },
  service: {
    badge: 'Guía de servicio',
    title: 'Muestra el espacio o la técnica en acción',
    tips: [
      'Encuadra la estación ordenada y herramientas limpias',
      'Buena iluminación frontal sobre el procedimiento',
      'Evita elementos distractores en el fondo',
    ],
  },
  work: {
    badge: 'Guía de portafolio',
    title: 'Resultado real con encuadre consistente',
    tips: [
      'Mismo ángulo e iluminación si subes Antes y Después',
      'Enfoca textura, brillo y acabado final',
      'Cuenta con autorización previa del cliente',
    ],
  },
  profile: {
    badge: 'Guía de perfil',
    title: 'Retrato profesional con luz frontal',
    tips: [
      'Rostro centrado de hombros hacia arriba',
      'Luz suave de frente y fondo sobrio',
      'Presentación cuidada acorde a tu marca',
    ],
  },
};

const GuideIllustration: React.FC<{ type: MediaGuideType }> = ({ type }) => {
  if (type === 'product') {
    return (
      <svg viewBox="0 0 120 90" className="w-24 h-[72px] shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="116" height="86" rx="10" fill="#FAF8F4" stroke="#D6B58A" strokeOpacity="0.65" />
        <ellipse cx="60" cy="72" rx="30" ry="6" fill="#E6CFA8" fillOpacity="0.45" />
        <rect x="46" y="34" width="28" height="36" rx="6" fill="#101114" />
        <rect x="52" y="24" width="16" height="10" rx="2" fill="#D6B58A" />
        <rect x="56" y="16" width="8" height="8" rx="2" fill="#24262B" />
        <rect x="51" y="44" width="18" height="16" rx="2" fill="#FAF8F4" fillOpacity="0.92" />
        <line x1="54" y1="50" x2="66" y2="50" stroke="#101114" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="56" y1="54" x2="64" y2="54" stroke="#D6B58A" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M18 22 L28 22 M18 22 L18 32" stroke="#D6B58A" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M102 22 L92 22 M102 22 L102 32" stroke="#D6B58A" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="95" cy="18" r="3" fill="#D6B58A" />
      </svg>
    );
  }
  if (type === 'service') {
    return (
      <svg viewBox="0 0 120 90" className="w-24 h-[72px] shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="116" height="86" rx="10" fill="#FAF8F4" stroke="#D6B58A" strokeOpacity="0.65" />
        <rect x="24" y="14" width="44" height="54" rx="22" fill="#F3EEE8" stroke="#D6B58A" strokeWidth="1.5" />
        <line x1="35" y1="30" x2="48" y2="20" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="35" y1="38" x2="54" y2="23" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="18" y="68" width="84" height="7" rx="3.5" fill="#101114" />
        <rect x="78" y="42" width="16" height="26" rx="4" fill="#24262B" />
        <path d="M82 42 L80 28 M86 42 L86 25 M90 42 L92 29" stroke="#D6B58A" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'work') {
    return (
      <svg viewBox="0 0 120 90" className="w-24 h-[72px] shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="116" height="86" rx="10" fill="#FAF8F4" stroke="#D6B58A" strokeOpacity="0.65" />
        <rect x="12" y="16" width="45" height="58" rx="6" fill="#E9E2D8" />
        <rect x="63" y="16" width="45" height="58" rx="6" fill="#101114" />
        <circle cx="34.5" cy="36" r="10" fill="#24262B" fillOpacity="0.3" />
        <path d="M21 63 C21 53 48 53 48 63" fill="#24262B" fillOpacity="0.3" />
        <circle cx="85.5" cy="36" r="10" fill="#D6B58A" />
        <path d="M72 63 C72 53 99 53 99 63" fill="#D6B58A" fillOpacity="0.85" />
        <path d="M55 45 L65 45" stroke="#D6B58A" strokeWidth="2" strokeLinecap="round" />
        <circle cx="96" cy="24" r="2.2" fill="#FAF8F4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 90" className="w-24 h-[72px] shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="116" height="86" rx="10" fill="#FAF8F4" stroke="#D6B58A" strokeOpacity="0.65" />
      <circle cx="60" cy="45" r="30" fill="#F3EEE8" stroke="#D6B58A" strokeWidth="1.5" strokeDasharray="3 3" />
      <circle cx="60" cy="37" r="11" fill="#101114" />
      <path d="M40 67 C42 54 78 54 80 67" fill="#101114" />
      <circle cx="92" cy="24" r="6" fill="#D6B58A" fillOpacity="0.45" />
      <circle cx="92" cy="24" r="2.5" fill="#D6B58A" />
    </svg>
  );
};

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') {
        reject(new Error('Archivo de imagen inválido.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        const maxDim = 1080;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const MediaCaptureInput: React.FC<MediaCaptureInputProps> = ({
  label,
  value,
  onChange,
  required = false,
  acceptVideo = false,
  facingMode = 'environment',
  helperText,
  guideType,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [activeFacing, setActiveFacing] = useState<'user' | 'environment'>(facingMode);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuideWhenFilled, setShowGuideWhenFilled] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    if (!cameraOpen) {
      stopStream();
      return;
    }
    let cancelled = false;

    const startCamera = async () => {
      setError(null);
      setCameraReady(false);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError('Tu navegador no admite cámara en vivo aquí. Usa «Cámara del dispositivo» o «Elegir de galería».');
        return;
      }
      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: activeFacing, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch {
        setError('No se pudo activar la cámara en vivo. Puedes usar «Cámara del dispositivo» o «Elegir de galería».');
      }
    };

    startCamera();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [cameraOpen, activeFacing]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (file.type.startsWith('video/')) {
      if (!acceptVideo) {
        setError('Selecciona una imagen PNG, JPG o WEBP.');
        return;
      }
      if (file.size > 3_800_000) {
        setError('El video no debe superar 3.8 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onChange(reader.result);
          setCameraOpen(false);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setError('Formato no admitido. Usa imágenes JPG, PNG o WEBP.');
      return;
    }
    if (file.size > 12_000_000) {
      setError('La imagen supera el máximo permitido (12 MB).');
      return;
    }

    try {
      const compressed = await compressImageFile(file);
      onChange(compressed);
      setCameraOpen(false);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCaptureSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 1080;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    onChange(dataUrl);
    setCameraOpen(false);
  };

  const guide = guideType ? GUIDE_META[guideType] : null;
  const shouldShowGuide = Boolean(guide && (!value || showGuideWhenFilled));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-medium text-[#24262B]">
          {label} {required ? '*' : ''}
        </label>
        <div className="flex items-center gap-3">
          {helperText && <span className="text-[11px] text-[#24262B]/70">{helperText}</span>}
          {guide && value && (
            <button
              type="button"
              onClick={() => setShowGuideWhenFilled((prev) => !prev)}
              className="inline-flex items-center gap-1 text-[11px] text-[#24262B]/80 hover:text-[#101114] underline underline-offset-4 cursor-pointer"
            >
              <HelpCircle className="w-3 h-3 text-[#D6B58A]" />
              {showGuideWhenFilled ? 'Ocultar referencia' : 'Ver referencia'}
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#101114]/15 bg-white p-3.5 space-y-3">
        {shouldShowGuide && guide && guideType && (
          <div className="rounded-xl bg-[#FAF8F4] border border-[#D6B58A]/45 p-3 flex flex-col sm:flex-row sm:items-center gap-3.5">
            <GuideIllustration type={guideType} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-[#8C6E42]">
                Ejemplo de referencia · {guide.badge}
              </p>
              <p className="text-xs font-semibold text-[#101114] mt-0.5">{guide.title}</p>
              <ul className="mt-1 space-y-0.5 text-[11px] text-[#24262B]/85">
                {guide.tips.map((tip) => (
                  <li key={tip}>· {tip}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {value ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-24 h-24 rounded-lg overflow-hidden bg-[#F3EEE8] border border-[#101114]/10 shrink-0">
              <SafeImage src={value} alt={label} />
            </div>
            <div className="flex-1 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setCameraOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#D6B58A]" />
                Tomar nueva foto
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#101114]/20 text-xs font-medium text-[#101114] hover:bg-[#F3EEE8] whitespace-nowrap cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Cambiar desde galería
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-red-200 text-xs text-red-900 hover:bg-red-50 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Quitar
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setCameraOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-medium hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#D6B58A]" />
              Tomar foto con cámara
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#101114]/20 text-xs font-medium text-[#101114] hover:bg-[#F3EEE8] whitespace-nowrap cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {acceptVideo ? 'Elegir foto o video de galería' : 'Elegir de galería'}
            </button>
          </div>
        )}

        <input
          ref={galleryInputRef}
          type="file"
          accept={
            acceptVideo
              ? 'image/png,image/jpeg,image/webp,video/mp4,video/webm'
              : 'image/png,image/jpeg,image/webp'
          }
          onChange={handleFileSelected}
          className="hidden"
        />

        <input
          ref={nativeCameraRef}
          type="file"
          accept="image/*"
          capture={facingMode}
          onChange={handleFileSelected}
          className="hidden"
        />

        {error && !cameraOpen && (
          <p className="text-xs text-red-800">{error}</p>
        )}
      </div>

      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-2xl border border-[#101114]/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-2xl font-semibold text-[#101114]">
                Capturar fotografía
              </h3>
              <button
                type="button"
                onClick={() => setCameraOpen(false)}
                aria-label="Cerrar cámara"
                className="p-2 rounded-lg hover:bg-[#F3EEE8] text-[#101114] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-900">
                {error}
              </div>
            )}

            <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#101114] relative flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {!cameraReady && !error && (
                <span className="absolute text-xs text-[#F3EEE8]/80">Iniciando cámara...</span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveFacing((prev) => (prev === 'user' ? 'environment' : 'user'))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#101114]/20 text-xs font-medium text-[#101114] hover:bg-[#F3EEE8] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Cambiar cámara
                </button>
                <button
                  type="button"
                  onClick={() => nativeCameraRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#101114]/20 text-xs font-medium text-[#101114] hover:bg-[#F3EEE8] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Cámara del dispositivo
                </button>
              </div>

              <button
                type="button"
                disabled={!cameraReady}
                onClick={handleCaptureSnapshot}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] disabled:opacity-50 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#D6B58A]" />
                Capturar foto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

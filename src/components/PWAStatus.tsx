import React, { useState } from 'react';
import { Download, ExternalLink, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'light' | 'dark'; className?: string }> = ({
  variant = 'dark',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 rounded-lg cursor-pointer ${
          variant === 'dark'
            ? 'bg-[#D6B58A] text-[#101114] hover:bg-[#e1c6a0]'
            : 'bg-[#D6B58A] text-[#101114] hover:bg-[#c9a576]'
        } ${className}`}
      >
        {isIOS && !isInstallable ? (
          <Share className="w-3.5 h-3.5" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        )}
        <span>Instalar app</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#101114]/15 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#101114]" />
                <h3 className="font-display text-2xl font-semibold text-[#101114]">
                  Instalar BEAUTY ZONE
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar"
                className="p-2 rounded-lg text-[#24262B] hover:bg-[#F3EEE8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2 text-xs text-[#24262B] leading-relaxed">
                <li>1. Abre BEAUTY ZONE en <strong>Safari</strong>.</li>
                <li>2. Toca el botón <strong>Compartir</strong> en la barra inferior o superior.</li>
                <li>3. Selecciona <strong>Agregar a inicio</strong> y confirma con <strong>Agregar</strong>.</li>
              </ol>
            ) : (
              <div className="space-y-3 text-xs text-[#24262B] leading-relaxed">
                {isInIframe && (
                  <div className="rounded-xl bg-[#F3EEE8] border border-[#D6B58A] p-3.5 space-y-2.5 text-[#101114]">
                    <p>
                      Estás viendo la aplicación dentro de una vista previa integrada. Para instalarla directamente en tu teléfono o computadora, ábrela primero en una pestaña independiente:
                    </p>
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B]"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#D6B58A]" />
                      Abrir en pestaña independiente
                    </a>
                  </div>
                )}
                <ol className="space-y-1.5">
                  <li>1. En Chrome o Edge (Android o computadora), pulsa el botón <strong>Instalar app</strong> o el ícono de instalación en la barra de direcciones.</li>
                  <li>2. También puedes abrir el menú del navegador (<strong>⋮</strong>) y elegir <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.</li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#101114] text-[#F3EEE8] border border-[#D6B58A]/40 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#D6B58A]" />
      <span>Modo sin conexión — Mostrando información en caché</span>
    </div>
  );
};

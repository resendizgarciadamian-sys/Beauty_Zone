/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { AdminWorkspace } from './components/AdminWorkspace';
import { AuthPortal } from './components/AuthPortal';
import { ClientWorkspace } from './components/ClientWorkspace';
import { EstablishmentDetailModal } from './components/ExploreViews';
import { OfflineIndicator } from './components/PWAStatus';
import { ProfessionalWorkspace } from './components/ProfessionalWorkspace';
import { apiRequest } from './lib/api';
import type {
  BeautyProduct,
  BeautyService,
  Establishment,
  PortfolioWork,
  ProfessionalProfile,
  PublicCatalogPayload,
  Review,
  UserAccount,
} from './types/beautyzone';

interface SessionState {
  token: string;
  user: UserAccount;
  professionalProfile?: ProfessionalProfile;
}

interface PublicEstablishmentPayload {
  establishment: Establishment;
  professionals: ProfessionalProfile[];
  services: BeautyService[];
  portfolio: PortfolioWork[];
  products: BeautyProduct[];
  reviews: Review[];
}

const EMPTY_CATALOG: PublicCatalogPayload = {
  categories: [],
  establishments: [],
  professionals: [],
  services: [],
  portfolio: [],
  products: [],
  reviews: [],
};

function readEstablishmentIdentifierFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryId = params.get('establecimiento');
  if (queryId && queryId.trim()) return queryId.trim();
  const pathMatch = window.location.pathname.match(/^\/establecimiento\/([^/]+)\/?$/);
  return pathMatch ? decodeURIComponent(pathMatch[1]) : null;
}

export default function App() {
  const [catalog, setCatalog] = useState<PublicCatalogPayload>(EMPTY_CATALOG);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [session, setSession] = useState<SessionState | null>(null);

  // Public QR / Direct Link Establishment Profile state
  const [qrEstId, setQrEstId] = useState<string | null>(() => readEstablishmentIdentifierFromUrl());
  const [publicEstPayload, setPublicEstPayload] = useState<PublicEstablishmentPayload | null>(null);
  const [publicEstLoading, setPublicEstLoading] = useState(false);
  const [publicEstError, setPublicEstError] = useState<string | null>(null);

  const fetchCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<PublicCatalogPayload>('/api/catalog');
      setCatalog(data);
    } catch {
      // keep existing cached catalog when offline
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  useEffect(() => {
    const onPopState = () => {
      setQrEstId(readEstablishmentIdentifierFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!qrEstId) {
      setPublicEstPayload(null);
      setPublicEstError(null);
      return;
    }
    let active = true;
    setPublicEstLoading(true);
    setPublicEstError(null);
    apiRequest<PublicEstablishmentPayload>(
      `/api/public/establishments/${encodeURIComponent(qrEstId)}`
    )
      .then((res) => {
        if (!active) return;
        setPublicEstPayload(res);
      })
      .catch((err) => {
        if (!active) return;
        setPublicEstError((err as Error).message || 'Establecimiento no encontrado.');
      })
      .finally(() => {
        if (active) setPublicEstLoading(false);
      });
    return () => {
      active = false;
    };
  }, [qrEstId]);

  const clearEstablishmentQuery = () => {
    setQrEstId(null);
    setPublicEstPayload(null);
    setPublicEstError(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('establecimiento');
      if (url.pathname.startsWith('/establecimiento/')) {
        url.pathname = '/';
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleLogout = () => {
    setSession(null);
    fetchCatalog();
  };

  if (loadingCatalog && catalog.categories.length === 0) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-3xl font-semibold tracking-wider text-[#101114]">
            BEAUTY ZONE
          </p>
          <p className="text-xs text-[#24262B]">Tu belleza, en un solo lugar.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Public Establishment Profile triggered via QR URL */}
      {qrEstId && (
        <div className="min-h-screen bg-[#FAF8F4] text-[#101114] flex flex-col">
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#D6B58A]/45">
            <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={clearEstablishmentQuery}
                className="font-display text-2xl font-semibold tracking-wider text-[#101114] whitespace-nowrap cursor-pointer"
              >
                BEAUTY ZONE
              </button>
              <button
                type="button"
                onClick={clearEstablishmentQuery}
                className="px-4 py-2 rounded-lg bg-[#101114] text-white text-xs font-semibold hover:bg-[#24262B] whitespace-nowrap cursor-pointer"
              >
                {session ? 'Volver a mi panel' : 'Ir a inicio de sesión'}
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 sm:px-8 py-4">
            {publicEstLoading ? (
              <div className="max-w-4xl mx-auto my-12 rounded-2xl bg-white border border-[#D6B58A]/40 p-10 text-center text-sm text-[#24262B]">
                Cargando perfil público del establecimiento...
              </div>
            ) : publicEstError || !publicEstPayload ? (
              <div className="max-w-xl mx-auto my-12 rounded-2xl bg-white border border-[#D6B58A]/40 p-8 text-center space-y-4">
                <h1 className="font-display text-3xl font-semibold text-[#101114]">
                  Establecimiento no disponible
                </h1>
                <p className="text-sm text-[#24262B]">
                  {publicEstError ||
                    'Este enlace no corresponde a un establecimiento activo en BEAUTY ZONE.'}
                </p>
                <button
                  type="button"
                  onClick={clearEstablishmentQuery}
                  className="px-5 py-2.5 rounded-lg bg-[#101114] text-white text-xs font-semibold cursor-pointer"
                >
                  Ir a BEAUTY ZONE
                </button>
              </div>
            ) : (
              <EstablishmentDetailModal
                standalone
                isPublicVisitor={!session}
                establishment={publicEstPayload.establishment}
                catalog={{
                  categories: catalog.categories,
                  establishments: [publicEstPayload.establishment],
                  professionals: publicEstPayload.professionals,
                  services: publicEstPayload.services,
                  portfolio: publicEstPayload.portfolio,
                  products: publicEstPayload.products,
                  reviews: publicEstPayload.reviews,
                }}
                onClose={clearEstablishmentQuery}
                onRequestLogin={clearEstablishmentQuery}
              />
            )}
          </main>
          <OfflineIndicator />
        </div>
      )}

      {!qrEstId && (
        <>
          {!session ? (
            <AuthPortal
              catalog={catalog}
              onAuthenticated={(auth) => {
                setSession(auth);
                fetchCatalog();
              }}
            />
          ) : session.user.role === 'admin' ? (
            <AdminWorkspace
              token={session.token}
              user={session.user}
              onCatalogMutated={fetchCatalog}
              onLogout={handleLogout}
            />
          ) : session.user.role === 'professional' && session.professionalProfile ? (
            <ProfessionalWorkspace
              token={session.token}
              user={session.user}
              professionalProfile={session.professionalProfile}
              catalog={catalog}
              onRefreshCatalog={fetchCatalog}
              onUserUpdated={(updatedUser) =>
                setSession((prev) => (prev ? { ...prev, user: updatedUser } : prev))
              }
              onProfileUpdated={(pro) =>
                setSession((prev) => (prev ? { ...prev, professionalProfile: pro } : prev))
              }
              onLogout={handleLogout}
            />
          ) : (
            <ClientWorkspace
              token={session.token}
              user={session.user}
              catalog={catalog}
              onUserUpdated={(updatedUser) =>
                setSession((prev) => (prev ? { ...prev, user: updatedUser } : prev))
              }
              onRefreshCatalog={fetchCatalog}
              onLogout={handleLogout}
            />
          )}
          <OfflineIndicator />
        </>
      )}
    </>
  );
}

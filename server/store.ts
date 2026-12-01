import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AdminAuditEntry,
  AppNotification,
  Appointment,
  BeautyProduct,
  BeautyService,
  Establishment,
  Message,
  ModerationReport,
  PortfolioWork,
  ProfessionalApplication,
  ProfessionalProfile,
  PurchaseRequest,
  Review,
  SpecialtyCategory,
  UserAccount,
} from '../src/types/beautyzone.ts';

export interface StoredUser extends UserAccount {
  passwordHash?: string;
  activationCode?: string;
  recoveryCode?: string;
  recoveryExpiresAt?: number;
}

export interface UserBlockRecord {
  id: string;
  blockerId: string;
  blockedUserId: string;
  createdAt: string;
}

export interface AdminCredentials {
  email: string;
  passwordHash: string;
  claimedAt: string;
}

export interface DatabaseState {
  adminCredentials?: AdminCredentials;
  categories: SpecialtyCategory[];
  users: StoredUser[];
  applications: ProfessionalApplication[];
  establishments: Establishment[];
  professionals: ProfessionalProfile[];
  services: BeautyService[];
  portfolio: PortfolioWork[];
  products: BeautyProduct[];
  appointments: Appointment[];
  reviews: Review[];
  purchaseRequests: PurchaseRequest[];
  messages: Message[];
  notifications: AppNotification[];
  reports: ModerationReport[];
  blocks: UserBlockRecord[];
  auditLogs: AdminAuditEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'beautyzone-store.json');

function buildInitialState(): DatabaseState {
  return {
    categories: [
      {
        id: 'cat-hair',
        name: 'Cabello y peluquería',
        subcategories: [
          'Corte',
          'Estilismo',
          'Peinados',
          'Colorimetría',
          'Balayage',
          'Babylights',
          'Decoloración',
          'Tratamientos capilares',
          'Alisados',
          'Extensiones',
          'Barbería',
        ],
        approved: true,
      },
      {
        id: 'cat-makeup',
        name: 'Maquillaje',
        subcategories: [
          'Maquillaje social',
          'Maquillaje para novias',
          'Maquillaje artístico',
          'Maquillaje editorial',
          'Maquillaje natural',
          'Maquillaje para eventos',
        ],
        approved: true,
      },
      {
        id: 'cat-nails',
        name: 'Uñas',
        subcategories: ['Manicura', 'Pedicura', 'Uñas acrílicas', 'Gel', 'Nail art'],
        approved: true,
      },
      {
        id: 'cat-brows',
        name: 'Cejas y pestañas',
        subcategories: [
          'Diseño de cejas',
          'Laminado',
          'Micropigmentación',
          'Extensiones de pestañas',
          'Lifting',
        ],
        approved: true,
      },
      {
        id: 'cat-facial',
        name: 'Estética y cuidado facial',
        subcategories: [
          'Limpieza facial',
          'Tratamientos estéticos',
          'Cuidado de la piel',
          'Depilación',
        ],
        approved: true,
      },
      {
        id: 'cat-other',
        name: 'Otros',
        subcategories: ['Asesoría de imagen integral'],
        approved: true,
      },
    ],
    establishments: [],
    users: [],
    professionals: [],
    services: [],
    portfolio: [],
    products: [],
    appointments: [],
    reviews: [],
    purchaseRequests: [],
    messages: [],
    notifications: [],
    applications: [],
    reports: [],
    blocks: [],
    auditLogs: [],
  };
}

let cachedState: DatabaseState | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export async function getStore(): Promise<DatabaseState> {
  if (cachedState) return cachedState;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf8');
    cachedState = JSON.parse(raw) as DatabaseState;
    return cachedState;
  } catch {
    cachedState = buildInitialState();
    await persistStore(cachedState);
    return cachedState;
  }
}

export async function persistStore(state: DatabaseState): Promise<void> {
  cachedState = state;
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tempPath = `${STORE_PATH}.tmp`;
    await fs.writeFile(tempPath, JSON.stringify(state, null, 2), 'utf8');
    await fs.rename(tempPath, STORE_PATH);
  });
  await writeQueue;
}

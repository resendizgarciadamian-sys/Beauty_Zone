export type UserRole = 'client' | 'professional' | 'admin';

export type AccountStatus = 'active' | 'pending_activation' | 'suspended' | 'deleted';

export type ApplicationStatus =
  | 'pending'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'suspended'
  | 'correction_requested';

export type ActivityType =
  | 'own_establishment'
  | 'third_party_establishment'
  | 'independent'
  | 'home_service';

export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'proposed'
  | 'rejected'
  | 'cancelled'
  | 'completed'
  | 'no_show';

export type PurchaseRequestStatus = 'pending' | 'confirmed' | 'rejected' | 'completed';

export type ProductCategory =
  | 'Productos capilares'
  | 'Tratamientos'
  | 'Maquillaje'
  | 'Cuidado facial'
  | 'Cuidado corporal'
  | 'Productos para uñas'
  | 'Cejas y pestañas'
  | 'Herramientas y accesorios'
  | 'Otros';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Productos capilares',
  'Tratamientos',
  'Maquillaje',
  'Cuidado facial',
  'Cuidado corporal',
  'Productos para uñas',
  'Cejas y pestañas',
  'Herramientas y accesorios',
  'Otros',
];

export interface SpecialtyCategory {
  id: string;
  name: string;
  subcategories: string[];
  approved: boolean;
  requestedByProId?: string;
}

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isRootAdmin?: boolean;
  adminCanModify?: boolean;
  status: AccountStatus;
  phone: string;
  postalCode?: string;
  city?: string;
  avatarUrl?: string;
  birthDate?: string;
  age?: number;
  createdAt: string;
  suspensionReason?: string;
}

export interface ProfessionalApplication {
  id: string;
  status: ApplicationStatus;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
  // Personal
  fullName: string;
  birthDate: string;
  age: number;
  email: string;
  phone: string;
  residence: string;
  profilePhotoUrl: string;
  officialIdDocName: string;
  officialIdDocNumber: string; // Stored privately; visible only to Admin
  // Professional
  commercialName: string;
  experienceSummary: string;
  yearsExperience: number;
  specialties: string[];
  customSpecialty?: string;
  customSpecialtyDescription?: string;
  offeredServicesSummary: string;
  certificatesSummary?: string;
  professionalLicense?: string;
  previousWorkPhotos: string[];
  // Establishment
  establishmentName: string;
  establishmentAddress: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  establishmentPhotos: string[];
  scheduleSummary: string;
  activityType: ActivityType;
}

export interface Establishment {
  id: string;
  publicSlug?: string;
  name: string;
  description: string;
  address: string;
  postalCode: string;
  latitude: number;
  longitude: number;
  hours: string;
  photos: string[];
  activityType: ActivityType;
  status: 'active' | 'hidden';
}

export interface ProfessionalProfile {
  id: string;
  userId: string;
  fullName: string;
  commercialName: string;
  avatarUrl: string;
  bio: string;
  specialties: string[];
  yearsExperience: number;
  establishmentId?: string;
  establishmentName: string;
  activityType: ActivityType;
  locationLabel: string;
  latitude: number;
  longitude: number;
  scheduleSummary: string;
  workingHours: Record<string, string[]>; // e.g. { "1": ["09:00","10:30"...], ... } weekday 0-6
  restDays: number[]; // 0=Sunday..6=Saturday
  blockedSlots: { date: string; time: string; reason?: string }[];
  verified: boolean;
}

export interface BeautyService {
  id: string;
  professionalId: string;
  establishmentId?: string;
  name: string;
  category: string;
  specialty: string;
  price: number;
  requiresValuation: boolean;
  durationMinutes: number;
  description: string;
  conditions?: string;
  photoUrl: string;
  available: boolean;
  published: boolean;
}

export interface PortfolioWork {
  id: string;
  professionalId: string;
  title: string;
  description: string;
  mediaType: 'photo' | 'video' | 'before_after';
  mediaUrl: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
  clientAuthorized: boolean;
  publishedAt: string;
  hiddenByAdmin?: boolean;
}

export interface BeautyProduct {
  id: string;
  professionalId: string;
  name: string;
  brand: string;
  price: number;
  description: string;
  category: ProductCategory;
  presentation: string;
  stock: number;
  variants: string[];
  deliveryMode: string;
  photoUrl: string;
  published: boolean;
}

export interface Appointment {
  id: string;
  clientId: string;
  clientName: string;
  professionalId: string;
  professionalName: string;
  establishmentId?: string;
  establishmentName: string;
  serviceId: string;
  serviceName: string;
  price: number;
  requiresValuation: boolean;
  durationMinutes: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  proposedDate?: string;
  proposedTime?: string;
  proposalNote?: string;
  status: AppointmentStatus;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  appointmentId: string;
  clientId: string;
  clientName: string;
  professionalId: string;
  serviceName: string;
  rating: number; // integer 1..5
  comment: string;
  createdAt: string;
  hiddenByAdmin?: boolean;
}

export interface PurchaseRequest {
  id: string;
  clientId: string;
  clientName: string;
  professionalId: string;
  professionalName: string;
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number; // integer >= 1
  selectedVariant?: string;
  note?: string;
  status: PurchaseRequestStatus;
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  recipientId: string;
  recipientName: string;
  recipientRole: UserRole;
  text: string;
  photoUrl?: string;
  createdAt: string;
  readAt?: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  category: 'appointment' | 'message' | 'review' | 'purchase' | 'admin' | 'system';
  read: boolean;
  createdAt: string;
}

export interface ModerationReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'conversation' | 'user' | 'portfolio' | 'service' | 'product' | 'review' | 'incident';
  targetId: string;
  targetLabel: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetAccountOrEntity: string;
  reason: string;
  createdAt: string;
}

export interface PublicCatalogPayload {
  categories: SpecialtyCategory[];
  establishments: Establishment[];
  professionals: ProfessionalProfile[];
  services: BeautyService[];
  portfolio: PortfolioWork[];
  products: BeautyProduct[];
  reviews: Review[];
}

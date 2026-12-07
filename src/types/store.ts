export type Franchise = string;

export type ConditionTag =
  | ''
  | 'Nuevo'
  | 'Últimas piezas'
  | 'Preventa'
  | 'Edición limitada';

export type ProductVariant = 'estandar' | 'protector';

export type ShippingMethod = 'estandar' | 'express' | 'recoleccion';

export type ShippingZone = 'cdmx' | 'centro' | 'norte_sur' | 'extendida';

export type PaymentMethod = 'contra_entrega' | 'transferencia' | 'tarjeta';

export type OrderStatus =
  | 'pending'
  | 'packing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface Product {
  id: string;
  sku: string;
  name: string;
  franchise: Franchise;
  line: string;
  scale: string;
  heightCm: number;
  material: string;
  priceMxn: number;
  originalPriceMxn: number;
  stock: number;
  imageUrl: string;
  conditionTag: ConditionTag;
  description: string;
  featured: boolean;
  active: boolean;
  isLocalFallback?: boolean;
}

export interface CartItem {
  id: string; // `${productId}__${variant}`
  productId: string;
  name: string;
  variant: ProductVariant;
  quantity: number;
  unitPriceMxn: number;
  imageUrl: string;
}

export interface ShippingAddress {
  recipientName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  locked?: boolean;
}

export interface CustomerRecord {
  userId: string;
  active: boolean;
  displayName: string;
  photoUrl: string;
  email: string;
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  locked: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminRecord {
  userId: string;
  email: string;
  grantedBy: string;
  createdAtMs: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  userId: string;
  productId: string;
  name: string;
  variant: ProductVariant;
  quantity: number;
  unitPriceMxn: number;
  lineTotalMxn: number;
  imageUrl: string;
}

export interface Order {
  id: string;
  orderCode: string;
  userId: string;
  status: OrderStatus;
  subtotalMxn: number;
  shippingCostMxn: number;
  discountMxn: number;
  totalMxn: number;
  couponCode: string;
  itemCount: number;
  itemsSummary: string;
  shippingMethod: ShippingMethod;
  shippingZone: ShippingZone;
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  paymentMethod: PaymentMethod;
  trackingCode: string;
  notes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type CustomRequestStatus =
  | 'reviewing'
  | 'quoted'
  | 'approved'
  | 'ordered'
  | 'arrived'
  | 'cancelled';

export type EditionPreference = 'original_jp' | 'licenciada' | 'cualquiera';

export interface CustomRequest {
  id: string;
  requestCode: string;
  userId: string;
  status: CustomRequestStatus;
  characterName: string;
  animeSeries: string;
  brandLine: string;
  scaleOrSize: string;
  editionPreference: EditionPreference;
  wantProtector: boolean;
  maxBudgetUsd: number;
  quantity: number;
  referenceUrl: string;
  notes: string;
  contactName: string;
  phone: string;
  city: string;
  province: string;
  quotedPriceUsd: number;
  estimatedWeeks: string;
  adminNotes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StoreSettings {
  ownerName: string;
  whatsappPhone: string; // digits only (e.g. "593991234567"), empty until configured
  contactEmail: string;
  reservationNote: string;
  demoMode: boolean;
  updatedAtMs: number;
}

export type AdminNotificationType =
  | 'order'
  | 'custom_request'
  | 'reservation'
  | 'order_cancelled'
  | 'request_approved'
  | 'request_cancelled';

export interface AdminNotification {
  id: string;
  type: AdminNotificationType;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  referenceCode: string;
  title: string;
  message: string;
  productName: string;
  amountUsd: number;
  read: boolean;
  readBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ActiveTab =
  | 'tienda'
  | 'catalogo'
  | 'encargos'
  | 'envios'
  | 'pedidos'
  | 'cuenta'
  | 'admin';

export const BLUEPRINT_LIMITS = {
  skuMax: 32,
  nameMin: 2,
  nameMax: 120,
  franchiseMin: 2,
  franchiseMax: 80,
  lineMax: 60,
  scaleMax: 24,
  materialMax: 60,
  imageUrlMax: 500,
  descriptionMin: 10,
  descriptionMax: 800,
  recipientNameMin: 2,
  recipientNameMax: 120,
  phoneMin: 7,
  phoneMax: 25,
  addressMin: 5,
  addressMax: 200,
  cityMin: 2,
  cityMax: 80,
  stateMin: 2,
  stateMax: 80,
  postalCodePattern: /^[0-9]{4,10}$/,
  postalCodeOptionalPattern: /^[0-9]{0,10}$/,
  skuPattern: /^[A-Z0-9-]+$/,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  referenceUrlPattern: /^(|https?:\/\/.+)$/,
  couponMax: 24,
  trackingMax: 48,
  notesMax: 300,
  requestCharacterMin: 2,
  requestCharacterMax: 120,
  requestSeriesMin: 2,
  requestSeriesMax: 100,
  requestBrandMax: 80,
  requestScaleMax: 40,
  requestUrlMax: 500,
  requestNotesMax: 500,
  requestEtaMax: 60,
  requestAdminNotesMax: 400,
  requestMaxQty: 10,
  itemsSummaryMax: 400,
  maxCartQty: 20,
  ownerNameMin: 2,
  ownerNameMax: 80,
  whatsappPhoneMax: 20,
  reservationNoteMax: 300,
  notifTitleMax: 140,
  notifMessageMax: 500,
  notifProductMax: 140,
  notifRefMax: 32,
} as const;

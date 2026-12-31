import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ADMIN_BOOTSTRAP_EMAILS,
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  DEFAULT_STORE_SETTINGS,
  normalizeEcuadorWhatsAppDigits,
  normalizeSocialUrl,
} from './whatsapp';
import { DEFAULT_CATALOG } from '../data/catalog';
import {
  BLUEPRINT_LIMITS,
  type AccountAuthProvider,
  type AccountRegistryRecord,
  type AccountStatus,
  type AdminNotification,
  type AdminNotificationType,
  type AdminEmailRecord,
  type AdminRecord,
  type BankAccountEntry,
  type CartItem,
  type ConditionTag,
  type ConsoleVaultRecord,
  type CustomerRecord,
  type CustomRequest,
  type CustomRequestStatus,
  type EditionPreference,
  type Franchise,
  type Order,
  type OrderItem,
  type OrderPaymentRecord,
  type OrderPaymentStatus,
  type OrderStatus,
  type PaymentConfig,
  type PaymentMethod,
  type Product,
  type ProductVariant,
  type SecurityEventType,
  type SecurityLog,
  type SecuritySeverity,
  type ShippingAddress,
  type ShippingMethod,
  type ShippingZone,
  type StoreSettings,
} from '../types/store';
import {
  DEFAULT_PAYMENT_CONFIG,
  normalizePaymentHttpsUrl,
  normalizePaymentQrUrl,
} from './payments';

function tsToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'seconds' in value) {
    const secs = (value as { seconds?: number }).seconds;
    if (typeof secs === 'number') return secs * 1000;
  }
  return 0;
}

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
  const time = Date.now().toString(36).toUpperCase();
  return `${prefix}-${time}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function generateOrderCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DT-${suffix}`;
}

export function isBootstrappedDeveloper(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  const normalized = user.email.trim().toLowerCase();
  return (ADMIN_BOOTSTRAP_EMAILS as readonly string[]).some(
    (entry) => entry.toLowerCase() === normalized,
  );
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (isBootstrappedDeveloper(user)) return true;

  if (user.email) {
    const normalizedEmail = user.email.trim().toLowerCase();
    if (
      normalizedEmail.length >= BLUEPRINT_LIMITS.adminEmailMin &&
      normalizedEmail.length <= BLUEPRINT_LIMITS.adminEmailMax &&
      BLUEPRINT_LIMITS.adminEmailPattern.test(normalizedEmail)
    ) {
      try {
        const emailSnap = await getDoc(doc(db, 'adminEmails', normalizedEmail));
        if (emailSnap.exists()) return true;
      } catch {
        // Fallback to UID-based admin check below
      }
    }
  }

  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserDocuments(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const uid = user.uid;
  const rootRef = doc(db, 'users', uid);
  const profileRef = doc(db, 'users', uid, 'profile', 'public');
  const privateRef = doc(db, 'users', uid, 'private', 'info');

  try {
    const rootSnap = await getDoc(rootRef);
    const batch = writeBatch(db);
    let hasWrites = false;

    if (!rootSnap.exists()) {
      batch.set(rootRef, {
        userId: uid,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      hasWrites = true;
    }

    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Coleccionista', 100) || 'Coleccionista';
    const photoUrl = clampStr(user.photoURL || '', 500);

    if (!rootSnap.exists()) {
      batch.set(profileRef, {
        userId: uid,
        displayName,
        photoUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privateRef, {
        userId: uid,
        email: clampStr(user.email || '', 200),
        recipientName: displayName,
        phone: '',
        address: '',
        city: '',
        state: '',
        postalCode: '',
        locked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      hasWrites = true;
    }

    if (hasWrites) {
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function fetchPublicProducts(): Promise<{ products: Product[]; fromFirestore: boolean }> {
  const path = 'products';
  try {
    const q = query(
      collection(db, path),
      where('active', '==', true),
      limit(200),
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return { products: DEFAULT_CATALOG, fromFirestore: false };
    }
    const items: Product[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sku: String(data.sku ?? ''),
        name: String(data.name ?? ''),
        franchise: (data.franchise as Franchise) ?? 'Dragon Ball',
        line: String(data.line ?? ''),
        scale: String(data.scale ?? ''),
        heightCm: Number(data.heightCm ?? 20),
        material: String(data.material ?? 'PVC / ABS'),
        priceMxn: Number(data.priceMxn ?? 0),
        originalPriceMxn: Number(data.originalPriceMxn ?? 0),
        stock: Number(data.stock ?? 0),
        imageUrl: String(data.imageUrl ?? ''),
        conditionTag: (data.conditionTag as ConditionTag) ?? '',
        description: String(data.description ?? ''),
        featured: Boolean(data.featured),
        active: Boolean(data.active),
        isLocalFallback: false,
      };
    });
    return {
      products: items.sort((a, b) => Number(b.featured) - Number(a.featured) || a.sku.localeCompare(b.sku)),
      fromFirestore: true,
    };
  } catch (error) {
    console.warn('No se pudo leer el catálogo desde Firestore, mostrando catálogo base:', error);
    return { products: DEFAULT_CATALOG, fromFirestore: false };
  }
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  const path = 'products';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        sku: String(data.sku ?? ''),
        name: String(data.name ?? ''),
        franchise: (data.franchise as Franchise) ?? 'Dragon Ball',
        line: String(data.line ?? ''),
        scale: String(data.scale ?? ''),
        heightCm: Number(data.heightCm ?? 20),
        material: String(data.material ?? 'PVC / ABS'),
        priceMxn: Number(data.priceMxn ?? 0),
        originalPriceMxn: Number(data.originalPriceMxn ?? 0),
        stock: Number(data.stock ?? 0),
        imageUrl: String(data.imageUrl ?? ''),
        conditionTag: (data.conditionTag as ConditionTag) ?? '',
        description: String(data.description ?? ''),
        featured: Boolean(data.featured),
        active: Boolean(data.active),
        isLocalFallback: false,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedInitialCatalogAdmin(): Promise<number> {
  const path = 'products';
  try {
    const existing = await getDocs(query(collection(db, path), limit(1)));
    if (!existing.empty) {
      return 0;
    }
    const batch = writeBatch(db);
    for (const item of DEFAULT_CATALOG) {
      const ref = doc(db, path, item.id);
      batch.set(ref, {
        sku: item.sku,
        name: item.name,
        franchise: item.franchise,
        line: item.line,
        scale: item.scale,
        heightCm: item.heightCm,
        material: item.material,
        priceMxn: item.priceMxn,
        originalPriceMxn: item.originalPriceMxn,
        stock: Math.round(item.stock),
        imageUrl: item.imageUrl,
        conditionTag: item.conditionTag,
        description: item.description,
        featured: item.featured,
        active: item.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return DEFAULT_CATALOG.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface ProductInput {
  id?: string;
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
}

export async function saveProductAdmin(input: ProductInput, isEdit: boolean): Promise<string> {
  const normalizedSku = clampStr(input.sku.toUpperCase().replace(/[^A-Z0-9-]/g, ''), BLUEPRINT_LIMITS.skuMax);
  if (normalizedSku.length < 3 || !BLUEPRINT_LIMITS.skuPattern.test(normalizedSku)) {
    throw new Error('El SKU debe tener al menos 3 caracteres (mayúsculas, números y guiones).');
  }
  const name = clampStr(input.name, BLUEPRINT_LIMITS.nameMax);
  if (name.length < BLUEPRINT_LIMITS.nameMin) {
    throw new Error('Escribe un nombre de figura válido.');
  }
  const franchise = clampStr(input.franchise.replace(/\s+/g, ' '), BLUEPRINT_LIMITS.franchiseMax);
  if (franchise.length < BLUEPRINT_LIMITS.franchiseMin) {
    throw new Error('Escribe el nombre del anime o franquicia (mínimo 2 caracteres).');
  }
  const description = clampStr(input.description, BLUEPRINT_LIMITS.descriptionMax);
  if (description.length < BLUEPRINT_LIMITS.descriptionMin) {
    throw new Error('La descripción debe tener al menos 10 caracteres.');
  }
  const imageUrl = clampStr(input.imageUrl, BLUEPRINT_LIMITS.imageUrlMax);
  if (
    !imageUrl ||
    (!imageUrl.startsWith('https://') && !imageUrl.startsWith('http://') && !imageUrl.startsWith('/'))
  ) {
    throw new Error('La URL de imagen debe iniciar con https:// o /.');
  }

  const parsedPrice = Number(input.priceMxn);
  if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 100000) {
    throw new Error('El precio USD debe ser mayor a 0 y menor o igual a 100,000.');
  }
  const parsedOriginalPrice = Number(input.originalPriceMxn);
  const safeOriginalPrice =
    Number.isFinite(parsedOriginalPrice) && parsedOriginalPrice > 0
      ? Math.min(100000, Math.round(parsedOriginalPrice * 100) / 100)
      : 0;
  const parsedHeight = Number(input.heightCm);
  const safeHeight =
    Number.isFinite(parsedHeight) && parsedHeight > 0
      ? Math.min(150, Math.max(0.1, Math.round(parsedHeight * 100) / 100))
      : 20;
  const parsedStock = Number(input.stock);
  const safeStock =
    Number.isFinite(parsedStock) && parsedStock >= 0
      ? Math.min(5000, Math.floor(parsedStock))
      : 0;

  const rawLine = clampStr(input.line, BLUEPRINT_LIMITS.lineMax);
  const rawScale = clampStr(input.scale, BLUEPRINT_LIMITS.scaleMax);
  const rawMaterial = clampStr(input.material, BLUEPRINT_LIMITS.materialMax);

  const productId = isEdit && input.id ? input.id : generateSafeId('dt-fig').toLowerCase();
  const ref = doc(db, 'products', productId);

  const payload = {
    sku: normalizedSku,
    name,
    franchise,
    line: rawLine.length >= 2 ? rawLine : 'Collector Series',
    scale: rawScale.length >= 2 ? rawScale : 'NON-SCALE',
    heightCm: safeHeight,
    material: rawMaterial.length >= 2 ? rawMaterial : 'PVC y ABS',
    priceMxn: Math.min(100000, Math.max(0.01, Math.round(parsedPrice * 100) / 100)),
    originalPriceMxn: safeOriginalPrice,
    stock: safeStock,
    imageUrl,
    conditionTag: input.conditionTag,
    description,
    featured: Boolean(input.featured),
    active: Boolean(input.active),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isEdit) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return productId;
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, `products/${productId}`);
  }
}

export async function bulkUpsertProductsAdmin(
  items: ProductInput[],
  existingProducts: Product[],
): Promise<{ created: number; updated: number }> {
  if (items.length === 0) return { created: 0, updated: 0 };
  const bySku = new Map<string, Product>();
  existingProducts.forEach((p) => {
    bySku.set(p.sku.trim().toUpperCase(), p);
  });

  let created = 0;
  let updated = 0;
  const CHUNK_SIZE = 200;

  try {
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const slice = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of slice) {
        const normalizedSku = clampStr(
          item.sku.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
          BLUEPRINT_LIMITS.skuMax,
        );
        const existing = bySku.get(normalizedSku);
        const payload = {
          sku: normalizedSku,
          name: clampStr(item.name, BLUEPRINT_LIMITS.nameMax),
          franchise: clampStr(
            item.franchise.replace(/\s+/g, ' '),
            BLUEPRINT_LIMITS.franchiseMax,
          ),
          line: clampStr(item.line || 'Collector Series', BLUEPRINT_LIMITS.lineMax),
          scale: clampStr(item.scale || 'Escala 1/8', BLUEPRINT_LIMITS.scaleMax),
          heightCm: Math.min(150, Math.max(0.1, Number(item.heightCm) || 20)),
          material: clampStr(item.material || 'PVC y ABS', BLUEPRINT_LIMITS.materialMax),
          priceMxn: Math.min(
            100000,
            Math.max(0.01, Math.round((Number(item.priceMxn) || 1) * 100) / 100),
          ),
          originalPriceMxn: Math.min(
            100000,
            Math.max(0, Math.round((Number(item.originalPriceMxn) || 0) * 100) / 100),
          ),
          stock: Math.min(5000, Math.max(0, Math.floor(Number(item.stock) || 0))),
          imageUrl: clampStr(item.imageUrl, BLUEPRINT_LIMITS.imageUrlMax),
          conditionTag: item.conditionTag,
          description: clampStr(item.description, BLUEPRINT_LIMITS.descriptionMax),
          featured: Boolean(item.featured),
          active: Boolean(item.active),
          updatedAt: serverTimestamp(),
        };

        if (existing) {
          batch.update(doc(db, 'products', existing.id), payload);
          updated++;
        } else {
          const safeId = `dt-${normalizedSku.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 64);
          batch.set(doc(db, 'products', safeId), {
            ...payload,
            createdAt: serverTimestamp(),
          });
          created++;
        }
      }
      await batch.commit();
    }
    return { created, updated };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products');
  }
}

export async function bulkUpdateProductImagesAdmin(
  updates: { id: string; imageUrl: string }[],
): Promise<number> {
  if (updates.length === 0) return 0;
  let updated = 0;
  const CHUNK_SIZE = 200;
  try {
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const slice = updates.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const entry of slice) {
        const cleanUrl = clampStr(entry.imageUrl, BLUEPRINT_LIMITS.imageUrlMax);
        if (!cleanUrl) continue;
        batch.update(doc(db, 'products', entry.id), {
          imageUrl: cleanUrl,
          updatedAt: serverTimestamp(),
        });
        updated++;
      }
      await batch.commit();
    }
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'products');
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const FB_IMG_RE = /^\/fb-img\/([a-zA-Z0-9_-]{3,128})$/;
const MAX_PRODUCT_IMAGE_DATAURL_LEN = 240000; // firestore.rules limit is 250000 bytes
const productImageCache = new Map<string, string | null>();
const productImageInflight = new Map<string, Promise<string | null>>();

export function extractFirebaseImageId(url: string): string | null {
  const match = FB_IMG_RE.exec((url || '').trim());
  return match ? match[1] : null;
}

export async function fetchProductImageDataUrl(imageId: string): Promise<string | null> {
  if (!imageId || !/^[a-zA-Z0-9_-]{3,128}$/.test(imageId)) return null;
  if (productImageCache.has(imageId)) {
    return productImageCache.get(imageId) ?? null;
  }
  const existing = productImageInflight.get(imageId);
  if (existing) return existing;

  const task = (async () => {
    try {
      const snap = await getDoc(doc(db, 'productImages', imageId));
      if (!snap.exists()) {
        productImageCache.set(imageId, null);
        return null;
      }
      const data = snap.data() as { dataUrl?: unknown };
      const dataUrl =
        typeof data.dataUrl === 'string' &&
        (data.dataUrl.startsWith('data:image/webp;base64,') ||
          data.dataUrl.startsWith('data:image/jpeg;base64,') ||
          data.dataUrl.startsWith('data:image/png;base64,'))
          ? data.dataUrl
          : null;
      productImageCache.set(imageId, dataUrl);
      return dataUrl;
    } catch {
      return null;
    } finally {
      productImageInflight.delete(imageId);
    }
  })();

  productImageInflight.set(imageId, task);
  return task;
}

function loadImageElementFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

async function compressImageForFirestore(
  file: File,
): Promise<{ mimeType: 'image/webp' | 'image/jpeg'; dataUrl: string }> {
  const img = await loadImageElementFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('La imagen seleccionada no tiene dimensiones válidas.');
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tu navegador no pudo procesar la imagen.');
  }

  const maxDims = [1100, 900, 760, 640, 520, 420];
  const qualities = [0.84, 0.74, 0.64, 0.54, 0.44];
  const mimeCandidates: ('image/webp' | 'image/jpeg')[] = ['image/webp', 'image/jpeg'];

  for (const maxDim of maxDims) {
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    for (const mimeType of mimeCandidates) {
      for (const quality of qualities) {
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const expectedPrefix = `data:${mimeType};base64,`;
        if (
          dataUrl.startsWith(expectedPrefix) &&
          dataUrl.length >= 30 &&
          dataUrl.length <= MAX_PRODUCT_IMAGE_DATAURL_LEN
        ) {
          return { mimeType, dataUrl };
        }
      }
    }
  }

  throw new Error('La imagen es demasiado pesada incluso comprimida. Prueba con otra foto más ligera.');
}

export async function uploadProductImageFileAdmin(file: File, sku: string): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen (JPG, PNG o WebP).');
  }
  const { mimeType, dataUrl } = await compressImageForFirestore(file);
  const rawSku = clampStr((sku || '').toUpperCase().replace(/[^A-Z0-9-]/g, ''), BLUEPRINT_LIMITS.skuMax);
  const safeSku = rawSku.length >= 3 ? rawSku : 'DT-FIG-IMG';
  const imageId = generateSafeId('img').toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  try {
    await setDoc(doc(db, 'productImages', imageId), {
      productSku: safeSku,
      mimeType,
      dataUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    productImageCache.set(imageId, dataUrl);
    return `/fb-img/${imageId}`;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `productImages/${imageId}`);
  }
}

export async function fetchUserPrivateInfo(uid: string): Promise<ShippingAddress | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      email: String(d.email ?? ''),
      recipientName: String(d.recipientName ?? ''),
      phone: String(d.phone ?? ''),
      address: String(d.address ?? ''),
      city: String(d.city ?? ''),
      state: String(d.state ?? ''),
      postalCode: String(d.postalCode ?? ''),
      locked: Boolean(d.locked),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPrivateInfo(uid: string, info: ShippingAddress): Promise<ShippingAddress> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('Debes iniciar sesión para guardar tus datos.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Tu cuenta de correo debe estar verificada.');
  }

  const recipientName = clampStr(info.recipientName, BLUEPRINT_LIMITS.recipientNameMax);
  const phone = clampStr(info.phone, BLUEPRINT_LIMITS.phoneMax);
  const address = clampStr(info.address, BLUEPRINT_LIMITS.addressMax);
  const city = clampStr(info.city, BLUEPRINT_LIMITS.cityMax);
  const state = clampStr(info.state, BLUEPRINT_LIMITS.stateMax);
  const postalCode = info.postalCode.replace(/\D/g, '').slice(0, 10);

  if (recipientName.length < BLUEPRINT_LIMITS.recipientNameMin) {
    throw new Error('Ingresa el nombre completo de quien recibe.');
  }
  if (phone.length < BLUEPRINT_LIMITS.phoneMin) {
    throw new Error('Ingresa un teléfono válido (mínimo 7 dígitos).');
  }
  if (address.length < BLUEPRINT_LIMITS.addressMin) {
    throw new Error('Ingresa calle principal, secundaria y sector.');
  }
  if (city.length < BLUEPRINT_LIMITS.cityMin || state.length < BLUEPRINT_LIMITS.stateMin) {
    throw new Error('Indica ciudad y provincia.');
  }
  if (!BLUEPRINT_LIMITS.postalCodePattern.test(postalCode)) {
    throw new Error('Ingresa un código postal numérico válido (ej. 170150).');
  }

  await ensureUserDocuments(currentUser);

  const path = `users/${uid}/private/info`;
  const ref = doc(db, 'users', uid, 'private', 'info');

  try {
    const existing = await getDoc(ref);
    if (existing.exists() && existing.data().locked === true) {
      throw new Error(
        'Tus datos personales ya están protegidos. Solo un desarrollador autorizado puede modificarlos.',
      );
    }

    if (!existing.exists()) {
      await setDoc(ref, {
        userId: uid,
        email: clampStr(currentUser.email || '', 200),
        recipientName,
        phone: '',
        address: '',
        city: '',
        state: '',
        postalCode: '',
        locked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(ref, {
      recipientName,
      phone,
      address,
      city,
      state,
      postalCode,
      locked: true,
      updatedAt: serverTimestamp(),
    });

    return {
      email: clampStr(currentUser.email || '', 200),
      recipientName,
      phone,
      address,
      city,
      state,
      postalCode,
      locked: true,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('desarrollador autorizado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserCart(uid: string): Promise<CartItem[]> {
  const path = `users/${uid}/cart`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        productId: String(data.productId ?? ''),
        name: String(data.name ?? ''),
        variant: (data.variant as ProductVariant) === 'protector' ? 'protector' : 'estandar',
        quantity: Math.min(BLUEPRINT_LIMITS.maxCartQty, Math.max(1, Math.floor(Number(data.quantity) || 1))),
        unitPriceMxn: Number(data.unitPriceMxn ?? 0),
        imageUrl: String(data.imageUrl ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCartItemRemote(uid: string, item: CartItem): Promise<void> {
  const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/cart/${safeId}`;
  const ref = doc(db, 'users', uid, 'cart', safeId);
  try {
    await setDoc(ref, {
      userId: uid,
      productId: item.productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
      variant: item.variant,
      quantity: Math.min(BLUEPRINT_LIMITS.maxCartQty, Math.max(1, Math.floor(item.quantity))),
      unitPriceMxn: Math.min(100000, Math.max(1, Number(item.unitPriceMxn))),
      name: clampStr(item.name, BLUEPRINT_LIMITS.nameMax),
      imageUrl: clampStr(item.imageUrl, BLUEPRINT_LIMITS.imageUrlMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeCartItemRemote(uid: string, itemId: string): Promise<void> {
  const safeId = itemId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/cart/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cart', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserWishlist(uid: string): Promise<string[]> {
  const path = `users/${uid}/wishlist`;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleWishlistRemote(uid: string, productId: string, shouldAdd: boolean): Promise<void> {
  const safeId = productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${uid}/wishlist/${safeId}`;
  const ref = doc(db, 'users', uid, 'wishlist', safeId);
  try {
    if (shouldAdd) {
      await setDoc(ref, {
        userId: uid,
        productId: safeId,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, shouldAdd ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export interface CreateOrderInput {
  items: CartItem[];
  subtotalMxn: number;
  shippingCostMxn: number;
  discountMxn: number;
  totalMxn: number;
  couponCode: string;
  shippingMethod: ShippingMethod;
  shippingZone: ShippingZone;
  paymentMethod: PaymentMethod;
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  notes: string;
  saveAddress: boolean;
}

export async function createOrderAtomic(user: User, input: CreateOrderInput): Promise<Order> {
  if (!user.emailVerified) {
    throw new Error('Tu cuenta de correo debe estar verificada para confirmar pedidos.');
  }
  if (input.items.length === 0) {
    throw new Error('Tu carrito está vacío.');
  }

  const recipientName = clampStr(input.recipientName, BLUEPRINT_LIMITS.recipientNameMax);
  const phone = clampStr(input.phone, BLUEPRINT_LIMITS.phoneMax);
  const address = clampStr(input.address, BLUEPRINT_LIMITS.addressMax);
  const city = clampStr(input.city, BLUEPRINT_LIMITS.cityMax);
  const state = clampStr(input.state, BLUEPRINT_LIMITS.stateMax);
  const postalCode = input.postalCode.replace(/\D/g, '').slice(0, 10);
  const notes = clampStr(input.notes, BLUEPRINT_LIMITS.notesMax);
  const couponCode = clampStr(input.couponCode.toUpperCase(), BLUEPRINT_LIMITS.couponMax);

  if (recipientName.length < BLUEPRINT_LIMITS.recipientNameMin) {
    throw new Error('Ingresa el nombre completo de quien recibe.');
  }
  if (phone.length < BLUEPRINT_LIMITS.phoneMin) {
    throw new Error('Ingresa un teléfono de contacto válido (mínimo 7 dígitos).');
  }
  if (address.length < BLUEPRINT_LIMITS.addressMin) {
    throw new Error('Ingresa la calle principal, secundaria y sector para el envío.');
  }
  if (city.length < BLUEPRINT_LIMITS.cityMin || state.length < BLUEPRINT_LIMITS.stateMin) {
    throw new Error('Indica ciudad y provincia de destino.');
  }
  if (!BLUEPRINT_LIMITS.postalCodePattern.test(postalCode)) {
    throw new Error('Ingresa un código postal numérico válido (ej. 170150).');
  }

  await ensureUserDocuments(user);

  const orderId = generateSafeId('ord');
  const orderCode = generateOrderCode();
  const uid = user.uid;
  const itemCount = Math.min(100, input.items.reduce((acc, it) => acc + Math.floor(it.quantity), 0));
  const rawSummary = input.items
    .map((it) => `${it.quantity}× ${it.name}${it.variant === 'protector' ? ' (c/ protector)' : ''}`)
    .join(', ');
  const itemsSummary = clampStr(rawSummary, BLUEPRINT_LIMITS.itemsSummaryMax);

  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', orderId);

  const subtotalUsd = Math.round(input.subtotalMxn * 100) / 100;
  const shippingUsd = Math.round(input.shippingCostMxn * 100) / 100;
  const discountUsd = Math.min(subtotalUsd, Math.max(0, Math.round(input.discountMxn * 100) / 100));
  const totalUsd = Math.max(1, Math.round(input.totalMxn * 100) / 100);

  batch.set(orderRef, {
    orderCode,
    userId: uid,
    status: 'pending',
    subtotalMxn: subtotalUsd,
    shippingCostMxn: shippingUsd,
    discountMxn: discountUsd,
    totalMxn: totalUsd,
    couponCode,
    itemCount,
    itemsSummary,
    shippingMethod: input.shippingMethod,
    shippingZone: input.shippingZone,
    recipientName,
    phone,
    address,
    city,
    state,
    postalCode,
    paymentMethod: input.paymentMethod,
    trackingCode: '',
    notes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  input.items.forEach((it, idx) => {
    const safeItemId = `item-${idx + 1}-${it.productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)}`;
    const qty = Math.min(BLUEPRINT_LIMITS.maxCartQty, Math.max(1, Math.floor(it.quantity)));
    const unitPrice = Math.min(100000, Math.max(1, Math.round(it.unitPriceMxn * 100) / 100));
    const itemRef = doc(db, 'orders', orderId, 'items', safeItemId);
    batch.set(itemRef, {
      orderId,
      userId: uid,
      productId: it.productId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
      name: clampStr(it.name, BLUEPRINT_LIMITS.nameMax),
      variant: it.variant,
      quantity: qty,
      unitPriceMxn: unitPrice,
      lineTotalMxn: Math.round(qty * unitPrice * 100) / 100,
      imageUrl: clampStr(it.imageUrl, BLUEPRINT_LIMITS.imageUrlMax),
    });

    const cartSafeId = it.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    batch.delete(doc(db, 'users', uid, 'cart', cartSafeId));
  });

  // Notify all authorized developers atomically with the order
  const notifId = generateSafeId('ntf');
  const firstProductName = input.items[0]?.name || 'Pedido de figuras';
  batch.set(doc(db, 'adminNotifications', notifId), {
    type: 'order',
    userId: uid,
    customerName: clampStr(recipientName || user.displayName || 'Cliente', BLUEPRINT_LIMITS.recipientNameMax),
    customerEmail: clampStr(user.email || '', 200),
    customerPhone: clampStr(phone, BLUEPRINT_LIMITS.phoneMax),
    referenceCode: clampStr(orderCode, BLUEPRINT_LIMITS.notifRefMax),
    title: clampStr(`Nuevo pedido #${orderCode} · $${totalUsd.toFixed(2)}`, BLUEPRINT_LIMITS.notifTitleMax),
    message: clampStr(
      `${recipientName} pidió: ${itemsSummary}. Envío a ${city}, ${state}. Tel: ${phone}.`,
      BLUEPRINT_LIMITS.notifMessageMax,
    ),
    productName: clampStr(firstProductName, BLUEPRINT_LIMITS.notifProductMax),
    amountUsd: Math.min(100000, Math.max(0, totalUsd)),
    read: false,
    readBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }

  if (input.saveAddress) {
    try {
      await saveUserPrivateInfo(uid, {
        email: user.email || '',
        recipientName,
        phone,
        address,
        city,
        state,
        postalCode,
      });
    } catch {
      // Non-blocking: order already persisted atomically.
    }
  }

  const now = Date.now();
  return {
    id: orderId,
    orderCode,
    userId: uid,
    status: 'pending',
    subtotalMxn: subtotalUsd,
    shippingCostMxn: shippingUsd,
    discountMxn: discountUsd,
    totalMxn: totalUsd,
    couponCode,
    itemCount,
    itemsSummary,
    shippingMethod: input.shippingMethod,
    shippingZone: input.shippingZone,
    recipientName,
    phone,
    address,
    city,
    state,
    postalCode,
    paymentMethod: input.paymentMethod,
    trackingCode: '',
    notes,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

function mapOrderDoc(id: string, data: Record<string, unknown>): Order {
  return {
    id,
    orderCode: String(data.orderCode ?? ''),
    userId: String(data.userId ?? ''),
    status: (data.status as OrderStatus) ?? 'pending',
    subtotalMxn: Number(data.subtotalMxn ?? 0),
    shippingCostMxn: Number(data.shippingCostMxn ?? 0),
    discountMxn: Number(data.discountMxn ?? 0),
    totalMxn: Number(data.totalMxn ?? 0),
    couponCode: String(data.couponCode ?? ''),
    itemCount: Number(data.itemCount ?? 1),
    itemsSummary: String(data.itemsSummary ?? ''),
    shippingMethod: (data.shippingMethod as ShippingMethod) ?? 'estandar',
    shippingZone: (data.shippingZone as ShippingZone) ?? 'cdmx',
    recipientName: String(data.recipientName ?? ''),
    phone: String(data.phone ?? ''),
    address: String(data.address ?? ''),
    city: String(data.city ?? ''),
    state: String(data.state ?? ''),
    postalCode: String(data.postalCode ?? ''),
    paymentMethod: (data.paymentMethod as PaymentMethod) ?? 'contra_entrega',
    trackingCode: String(data.trackingCode ?? ''),
    notes: String(data.notes ?? ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export async function fetchUserOrders(uid: string): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapOrderDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersAdmin(): Promise<Order[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapOrderDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrderItems(orderId: string, ownerUid: string, isAdminView: boolean): Promise<OrderItem[]> {
  const path = `orders/${orderId}/items`;
  try {
    const q = isAdminView
      ? query(collection(db, path), limit(50))
      : query(collection(db, path), where('userId', '==', ownerUid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orderId: String(data.orderId ?? orderId),
        userId: String(data.userId ?? ''),
        productId: String(data.productId ?? ''),
        name: String(data.name ?? ''),
        variant: (data.variant as ProductVariant) === 'protector' ? 'protector' : 'estandar',
        quantity: Number(data.quantity ?? 1),
        unitPriceMxn: Number(data.unitPriceMxn ?? 0),
        lineTotalMxn: Number(data.lineTotalMxn ?? 0),
        imageUrl: String(data.imageUrl ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function cancelUserOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderAdmin(
  orderId: string,
  status: OrderStatus,
  trackingCode: string,
  notes: string,
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      trackingCode: clampStr(trackingCode.toUpperCase(), BLUEPRINT_LIMITS.trackingMax),
      notes: clampStr(notes, BLUEPRINT_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Custom Figure Requests (Bajo Pedido) — /customRequests/{requestId}
// ---------------------------------------------------------------------------
function generateRequestCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `BP-${suffix}`;
}

function mapCustomRequestDoc(id: string, data: Record<string, unknown>): CustomRequest {
  const rawEdition = String(data.editionPreference ?? 'cualquiera');
  const editionPreference: EditionPreference =
    rawEdition === 'original_jp' || rawEdition === 'licenciada' ? rawEdition : 'cualquiera';
  const rawStatus = String(data.status ?? 'reviewing');
  const validStatuses: CustomRequestStatus[] = [
    'reviewing',
    'quoted',
    'approved',
    'ordered',
    'arrived',
    'cancelled',
  ];
  const status: CustomRequestStatus = validStatuses.includes(rawStatus as CustomRequestStatus)
    ? (rawStatus as CustomRequestStatus)
    : 'reviewing';

  return {
    id,
    requestCode: String(data.requestCode ?? ''),
    userId: String(data.userId ?? ''),
    status,
    characterName: String(data.characterName ?? ''),
    animeSeries: String(data.animeSeries ?? ''),
    brandLine: String(data.brandLine ?? ''),
    scaleOrSize: String(data.scaleOrSize ?? ''),
    editionPreference,
    wantProtector: Boolean(data.wantProtector),
    maxBudgetUsd: Number(data.maxBudgetUsd ?? 0),
    quantity: Number(data.quantity ?? 1),
    referenceUrl: String(data.referenceUrl ?? ''),
    notes: String(data.notes ?? ''),
    contactName: String(data.contactName ?? ''),
    phone: String(data.phone ?? ''),
    city: String(data.city ?? ''),
    province: String(data.province ?? ''),
    quotedPriceUsd: Number(data.quotedPriceUsd ?? 0),
    estimatedWeeks: String(data.estimatedWeeks ?? ''),
    adminNotes: String(data.adminNotes ?? ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export interface CreateCustomRequestInput {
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
}

export async function createCustomRequest(
  user: User,
  input: CreateCustomRequestInput,
): Promise<CustomRequest> {
  const characterName = clampStr(input.characterName, BLUEPRINT_LIMITS.requestCharacterMax);
  const animeSeries = clampStr(input.animeSeries, BLUEPRINT_LIMITS.requestSeriesMax);
  const brandLine = clampStr(input.brandLine, BLUEPRINT_LIMITS.requestBrandMax);
  const scaleOrSize = clampStr(input.scaleOrSize, BLUEPRINT_LIMITS.requestScaleMax);
  const referenceUrl = clampStr(input.referenceUrl, BLUEPRINT_LIMITS.requestUrlMax);
  const notes = clampStr(input.notes, BLUEPRINT_LIMITS.requestNotesMax);
  const contactName = clampStr(input.contactName, BLUEPRINT_LIMITS.recipientNameMax);
  const phone = clampStr(input.phone, BLUEPRINT_LIMITS.phoneMax);
  const city = clampStr(input.city, BLUEPRINT_LIMITS.cityMax);
  const province = clampStr(input.province, BLUEPRINT_LIMITS.stateMax);

  if (characterName.length < BLUEPRINT_LIMITS.requestCharacterMin) {
    throw new Error('Escribe el nombre del personaje o figura que buscas.');
  }
  if (animeSeries.length < BLUEPRINT_LIMITS.requestSeriesMin) {
    throw new Error('Indica el anime, manga o videojuego de la figura.');
  }
  if (referenceUrl && (!BLUEPRINT_LIMITS.referenceUrlPattern.test(referenceUrl) || /\s/.test(referenceUrl))) {
    throw new Error('El enlace de referencia debe empezar con https:// o http:// y no tener espacios.');
  }
  if (contactName.length < BLUEPRINT_LIMITS.recipientNameMin) {
    throw new Error('Ingresa tu nombre completo para la cotización.');
  }
  if (phone.length < BLUEPRINT_LIMITS.phoneMin) {
    throw new Error('Ingresa un número de teléfono o WhatsApp válido (mínimo 7 dígitos).');
  }
  if (city.length < BLUEPRINT_LIMITS.cityMin || province.length < BLUEPRINT_LIMITS.stateMin) {
    throw new Error('Indica tu ciudad y provincia en Ecuador.');
  }

  const quantity = Math.min(
    BLUEPRINT_LIMITS.requestMaxQty,
    Math.max(1, Math.floor(Number(input.quantity) || 1)),
  );
  const maxBudgetUsd = Math.min(
    50000,
    Math.max(0, Math.round((Number(input.maxBudgetUsd) || 0) * 100) / 100),
  );

  await ensureUserDocuments(user);

  const requestId = generateSafeId('req');
  const requestCode = generateRequestCode();
  const path = `customRequests/${requestId}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'customRequests', requestId), {
      requestCode,
      userId: user.uid,
      status: 'reviewing',
      characterName,
      animeSeries,
      brandLine,
      scaleOrSize,
      editionPreference: input.editionPreference,
      wantProtector: Boolean(input.wantProtector),
      maxBudgetUsd,
      quantity,
      referenceUrl,
      notes,
      contactName,
      phone,
      city,
      province,
      quotedPriceUsd: 0,
      estimatedWeeks: '',
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const notifId = generateSafeId('ntf');
    batch.set(doc(db, 'adminNotifications', notifId), {
      type: 'custom_request',
      userId: user.uid,
      customerName: clampStr(contactName || user.displayName || 'Cliente', BLUEPRINT_LIMITS.recipientNameMax),
      customerEmail: clampStr(user.email || '', 200),
      customerPhone: clampStr(phone, BLUEPRINT_LIMITS.phoneMax),
      referenceCode: clampStr(requestCode, BLUEPRINT_LIMITS.notifRefMax),
      title: clampStr(`Solicitud bajo pedido #${requestCode}`, BLUEPRINT_LIMITS.notifTitleMax),
      message: clampStr(
        `${contactName} busca ${quantity}× ${characterName} (${animeSeries})${maxBudgetUsd > 0 ? ` · Presupuesto máx. $${maxBudgetUsd.toFixed(2)}` : ''}. ${city}, ${province}. Tel: ${phone}.`,
        BLUEPRINT_LIMITS.notifMessageMax,
      ),
      productName: clampStr(`${characterName} (${animeSeries})`, BLUEPRINT_LIMITS.notifProductMax),
      amountUsd: Math.min(100000, Math.max(0, maxBudgetUsd)),
      read: false,
      readBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const now = Date.now();
  return {
    id: requestId,
    requestCode,
    userId: user.uid,
    status: 'reviewing',
    characterName,
    animeSeries,
    brandLine,
    scaleOrSize,
    editionPreference: input.editionPreference,
    wantProtector: Boolean(input.wantProtector),
    maxBudgetUsd,
    quantity,
    referenceUrl,
    notes,
    contactName,
    phone,
    city,
    province,
    quotedPriceUsd: 0,
    estimatedWeeks: '',
    adminNotes: '',
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function fetchUserCustomRequests(uid: string): Promise<CustomRequest[]> {
  const path = 'customRequests';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCustomRequestDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllCustomRequestsAdmin(): Promise<CustomRequest[]> {
  const path = 'customRequests';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCustomRequestDoc(d.id, d.data()))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveCustomRequestUser(requestId: string): Promise<void> {
  const path = `customRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'customRequests', requestId), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelCustomRequestUser(requestId: string): Promise<void> {
  const path = `customRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'customRequests', requestId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCustomRequestAdmin(
  requestId: string,
  status: CustomRequestStatus,
  quotedPriceUsd: number,
  estimatedWeeks: string,
  adminNotes: string,
): Promise<void> {
  const path = `customRequests/${requestId}`;
  const cleanQuote = Math.min(
    100000,
    Math.max(0, Math.round((Number(quotedPriceUsd) || 0) * 100) / 100),
  );
  try {
    await updateDoc(doc(db, 'customRequests', requestId), {
      status,
      quotedPriceUsd: cleanQuote,
      estimatedWeeks: clampStr(estimatedWeeks, BLUEPRINT_LIMITS.requestEtaMax),
      adminNotes: clampStr(adminNotes, BLUEPRINT_LIMITS.requestAdminNotesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Developer-Only Customer & Access Management
// ---------------------------------------------------------------------------
export async function fetchAllCustomersAdmin(): Promise<CustomerRecord[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    const results = await Promise.all(
      snap.docs.map(async (uDoc) => {
        const uData = uDoc.data();
        const uid = uDoc.id;
        let displayName = '';
        let photoUrl = '';
        let email = '';
        let recipientName = '';
        let phone = '';
        let address = '';
        let city = '';
        let state = '';
        let postalCode = '';
        let locked = false;
        let updatedAtMs = tsToMs(uData.updatedAt);

        if (uData.active === true) {
          const [pubSnap, privSnap] = await Promise.all([
            getDoc(doc(db, 'users', uid, 'profile', 'public')).catch(() => null),
            getDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => null),
          ]);
          if (pubSnap?.exists()) {
            const pd = pubSnap.data();
            displayName = String(pd.displayName ?? '');
            photoUrl = String(pd.photoUrl ?? '');
          }
          if (privSnap?.exists()) {
            const vd = privSnap.data();
            email = String(vd.email ?? '');
            recipientName = String(vd.recipientName ?? '');
            phone = String(vd.phone ?? '');
            address = String(vd.address ?? '');
            city = String(vd.city ?? '');
            state = String(vd.state ?? '');
            postalCode = String(vd.postalCode ?? '');
            locked = Boolean(vd.locked);
            const privUpd = tsToMs(vd.updatedAt);
            if (privUpd > updatedAtMs) updatedAtMs = privUpd;
          }
        }

        return {
          userId: uid,
          active: Boolean(uData.active),
          displayName: displayName || recipientName || 'Coleccionista',
          photoUrl,
          email,
          recipientName,
          phone,
          address,
          city,
          state,
          postalCode,
          locked,
          createdAtMs: tsToMs(uData.createdAt),
          updatedAtMs,
        };
      }),
    );
    return results.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserPrivateInfoAdmin(
  userId: string,
  payload: {
    recipientName: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    locked: boolean;
  },
): Promise<void> {
  const path = `users/${userId}/private/info`;
  try {
    await updateDoc(doc(db, 'users', userId, 'private', 'info'), {
      recipientName: clampStr(payload.recipientName, BLUEPRINT_LIMITS.recipientNameMax),
      phone: clampStr(payload.phone, BLUEPRINT_LIMITS.phoneMax),
      address: clampStr(payload.address, BLUEPRINT_LIMITS.addressMax),
      city: clampStr(payload.city, BLUEPRINT_LIMITS.cityMax),
      state: clampStr(payload.state, BLUEPRINT_LIMITS.stateMax),
      postalCode: payload.postalCode.replace(/\D/g, '').slice(0, 10),
      locked: Boolean(payload.locked),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminRecords(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: d.id,
        email: String(data.email ?? ''),
        grantedBy: String(data.grantedBy ?? ''),
        createdAtMs: tsToMs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminByUid(targetUid: string, email: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Sesión no activa.');
  const cleanUid = targetUid.trim();
  const cleanEmail = clampStr(email.toLowerCase(), 200);
  if (!BLUEPRINT_LIMITS.idPattern.test(cleanUid) || cleanUid.length > 128) {
    throw new Error('UID de usuario inválido.');
  }
  if (cleanEmail.length < 3 || !cleanEmail.includes('@')) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: cleanEmail,
      grantedBy: currentUser.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminByUid(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAdminEmailRecords(): Promise<AdminEmailRecord[]> {
  const path = 'adminEmails';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          email: String(data.email ?? d.id),
          label: String(data.label ?? ''),
          grantedBy: String(data.grantedBy ?? ''),
          createdAtMs: tsToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminByEmail(
  rawEmail: string,
  rawLabel = '',
): Promise<AdminEmailRecord> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Sesión no activa.');
  if (!isBootstrappedDeveloper(currentUser)) {
    throw new Error('Solo las cuentas de soporte técnico y mantenimiento pueden agregar administradores.');
  }
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (
    cleanEmail.length < BLUEPRINT_LIMITS.adminEmailMin ||
    cleanEmail.length > BLUEPRINT_LIMITS.adminEmailMax ||
    !BLUEPRINT_LIMITS.adminEmailPattern.test(cleanEmail)
  ) {
    throw new Error('Ingresa un correo electrónico válido (ejemplo: socio@gmail.com).');
  }
  if (
    (ADMIN_BOOTSTRAP_EMAILS as readonly string[]).some(
      (owner) => owner.toLowerCase() === cleanEmail,
    )
  ) {
    throw new Error('Ese correo ya está registrado como soporte técnico y mantenimiento permanente.');
  }
  const cleanLabel = clampStr(rawLabel, BLUEPRINT_LIMITS.adminEmailLabelMax);
  const path = `adminEmails/${cleanEmail}`;
  try {
    await setDoc(doc(db, 'adminEmails', cleanEmail), {
      email: cleanEmail,
      label: cleanLabel,
      grantedBy: currentUser.uid,
      createdAt: serverTimestamp(),
    });
    void logSecurityEvent(currentUser, {
      eventType: 'admin_role_changed',
      severity: 'critical',
      targetUid: cleanEmail.slice(0, 128),
      detail: `Acceso total otorgado por correo a ${cleanEmail}${cleanLabel ? ` (${cleanLabel})` : ''}.`,
    });
    return {
      email: cleanEmail,
      label: cleanLabel,
      grantedBy: currentUser.uid,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminByEmail(rawEmail: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Sesión no activa.');
  if (!isBootstrappedDeveloper(currentUser)) {
    throw new Error('Solo las cuentas de soporte técnico y mantenimiento pueden quitar administradores.');
  }
  const cleanEmail = rawEmail.trim().toLowerCase();
  if (
    (ADMIN_BOOTSTRAP_EMAILS as readonly string[]).some(
      (owner) => owner.toLowerCase() === cleanEmail,
    )
  ) {
    throw new Error('No se puede quitar una cuenta de soporte técnico y mantenimiento.');
  }
  const path = `adminEmails/${cleanEmail}`;
  try {
    await deleteDoc(doc(db, 'adminEmails', cleanEmail));
    void logSecurityEvent(currentUser, {
      eventType: 'admin_role_changed',
      severity: 'critical',
      targetUid: cleanEmail.slice(0, 128),
      detail: `Acceso total revocado para el correo ${cleanEmail}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Public Store Contact Settings (/storeSettings/public)
// ---------------------------------------------------------------------------
export async function fetchPublicStoreSettings(): Promise<StoreSettings> {
  try {
    const snap = await getDoc(doc(db, 'storeSettings', 'public'));
    if (!snap.exists()) return DEFAULT_STORE_SETTINGS;
    const data = snap.data() as Record<string, unknown>;
    const safeStr = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    const safeHttps = (v: unknown) => {
      const s = safeStr(v);
      return s.startsWith('https://') ? s.slice(0, BLUEPRINT_LIMITS.socialUrlMax) : '';
    };
    return {
      ownerName:
        safeStr(data.ownerName).length >= 2
          ? safeStr(data.ownerName)
          : DEFAULT_STORE_SETTINGS.ownerName,
      whatsappPhone:
        typeof data.whatsappPhone === 'string'
          ? normalizeEcuadorWhatsAppDigits(data.whatsappPhone)
          : '',
      contactEmail:
        typeof data.contactEmail === 'string'
          ? data.contactEmail.trim()
          : DEFAULT_STORE_SETTINGS.contactEmail,
      reservationNote:
        safeStr(data.reservationNote) || DEFAULT_STORE_SETTINGS.reservationNote,
      demoMode: typeof data.demoMode === 'boolean' ? data.demoMode : true,
      secondaryPhone: safeStr(data.secondaryPhone).slice(0, BLUEPRINT_LIMITS.secondaryPhoneMax),
      instagramUrl: safeHttps(data.instagramUrl),
      tiktokUrl: safeHttps(data.tiktokUrl),
      facebookUrl: safeHttps(data.facebookUrl),
      youtubeUrl: safeHttps(data.youtubeUrl),
      xUrl: safeHttps(data.xUrl),
      telegramUrl: safeHttps(data.telegramUrl),
      locationText: safeStr(data.locationText).slice(0, BLUEPRINT_LIMITS.locationTextMax),
      scheduleText: safeStr(data.scheduleText).slice(0, BLUEPRINT_LIMITS.scheduleTextMax),
      updatedAtMs: tsToMs(data.updatedAt),
    };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export async function saveStoreSettingsAdmin(
  input: Omit<StoreSettings, 'updatedAtMs'>,
): Promise<StoreSettings> {
  const ownerName = clampStr(input.ownerName || 'Daniels Toys', BLUEPRINT_LIMITS.ownerNameMax);
  if (ownerName.length < BLUEPRINT_LIMITS.ownerNameMin) {
    throw new Error('Escribe el nombre del dueño o tienda (mínimo 2 caracteres).');
  }
  const whatsappPhone = normalizeEcuadorWhatsAppDigits(input.whatsappPhone).slice(
    0,
    BLUEPRINT_LIMITS.whatsappPhoneMax,
  );
  if (whatsappPhone && whatsappPhone.length < 8) {
    throw new Error('Ingresa un número de celular/WhatsApp válido (ej. 0991234567 o 593991234567) o déjalo vacío.');
  }
  const contactEmail = clampStr(input.contactEmail, 200);
  const reservationNote = clampStr(
    input.reservationNote || DEFAULT_STORE_SETTINGS.reservationNote,
    BLUEPRINT_LIMITS.reservationNoteMax,
  );
  const secondaryPhone = clampStr(input.secondaryPhone, BLUEPRINT_LIMITS.secondaryPhoneMax);
  if (secondaryPhone && !/^[0-9+\-\s()]{0,25}$/.test(secondaryPhone)) {
    throw new Error('El teléfono secundario solo puede contener números, +, -, paréntesis y espacios.');
  }
  const instagramUrl = normalizeSocialUrl('instagram', input.instagramUrl);
  const tiktokUrl = normalizeSocialUrl('tiktok', input.tiktokUrl);
  const facebookUrl = normalizeSocialUrl('facebook', input.facebookUrl);
  const youtubeUrl = normalizeSocialUrl('youtube', input.youtubeUrl);
  const xUrl = normalizeSocialUrl('x', input.xUrl);
  const telegramUrl = normalizeSocialUrl('telegram', input.telegramUrl);
  const locationText = clampStr(input.locationText, BLUEPRINT_LIMITS.locationTextMax);
  const scheduleText = clampStr(input.scheduleText, BLUEPRINT_LIMITS.scheduleTextMax);

  const path = 'storeSettings/public';
  try {
    await setDoc(doc(db, 'storeSettings', 'public'), {
      ownerName,
      whatsappPhone,
      contactEmail,
      reservationNote,
      demoMode: Boolean(input.demoMode),
      secondaryPhone,
      instagramUrl,
      tiktokUrl,
      facebookUrl,
      youtubeUrl,
      xUrl,
      telegramUrl,
      locationText,
      scheduleText,
      updatedAt: serverTimestamp(),
    });
    return {
      ownerName,
      whatsappPhone,
      contactEmail,
      reservationNote,
      demoMode: Boolean(input.demoMode),
      secondaryPhone,
      instagramUrl,
      tiktokUrl,
      facebookUrl,
      youtubeUrl,
      xUrl,
      telegramUrl,
      locationText,
      scheduleText,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Public Digital Payment Config (/paymentConfig/public)
// ---------------------------------------------------------------------------
export async function fetchPublicPaymentConfig(): Promise<PaymentConfig> {
  try {
    const snap = await getDoc(doc(db, 'paymentConfig', 'public'));
    if (!snap.exists()) return DEFAULT_PAYMENT_CONFIG;
    const data = snap.data() as Record<string, unknown>;
    const safeStr = (v: unknown, max: number) =>
      typeof v === 'string' ? v.trim().slice(0, max) : '';
    const safeHttps = (v: unknown) => {
      const s = safeStr(v, BLUEPRINT_LIMITS.paymentUrlMax);
      return s.startsWith('https://') ? s : '';
    };
    const rawQr = safeStr(data.deunaQrUrl, 500);
    const safeQr =
      rawQr.startsWith('https://') || /^\/fb-img\/[a-zA-Z0-9_-]+$/.test(rawQr)
        ? rawQr
        : '';

    return {
      cashOnDeliveryEnabled:
        typeof data.cashOnDeliveryEnabled === 'boolean' ? data.cashOnDeliveryEnabled : true,
      deunaEnabled: Boolean(data.deunaEnabled),
      deunaHolder: safeStr(data.deunaHolder, BLUEPRINT_LIMITS.paymentTextMax),
      deunaPhone: safeStr(data.deunaPhone, BLUEPRINT_LIMITS.phoneMax),
      deunaLink: safeHttps(data.deunaLink),
      deunaQrUrl: safeQr,
      bankTransferEnabled:
        typeof data.bankTransferEnabled === 'boolean' ? data.bankTransferEnabled : true,
      bankName: safeStr(data.bankName, 80),
      bankAccountType: data.bankAccountType === 'corriente' ? 'corriente' : 'ahorros',
      bankAccountNumber: safeStr(data.bankAccountNumber, BLUEPRINT_LIMITS.bankAccountNumberMax),
      bankAccountHolder: safeStr(data.bankAccountHolder, BLUEPRINT_LIMITS.paymentTextMax),
      bankHolderId: safeStr(data.bankHolderId, BLUEPRINT_LIMITS.bankHolderIdMax),
      bankEmail: safeStr(data.bankEmail, 200),
      payphoneEnabled: Boolean(data.payphoneEnabled),
      payphoneLink: safeHttps(data.payphoneLink),
      payphoneNote:
        safeStr(data.payphoneNote, 160) || DEFAULT_PAYMENT_CONFIG.payphoneNote,
      paypalEnabled: Boolean(data.paypalEnabled),
      paypalLink: safeHttps(data.paypalLink),
      paypalNote: safeStr(data.paypalNote, 160) || DEFAULT_PAYMENT_CONFIG.paypalNote,
      cardLinkEnabled:
        typeof data.cardLinkEnabled === 'boolean' ? data.cardLinkEnabled : true,
      cardLinkUrl: safeHttps(data.cardLinkUrl),
      cardLinkLabel:
        safeStr(data.cardLinkLabel, 80) || DEFAULT_PAYMENT_CONFIG.cardLinkLabel,
      digitalInstructions:
        safeStr(data.digitalInstructions, BLUEPRINT_LIMITS.paymentInstructionsMax) ||
        DEFAULT_PAYMENT_CONFIG.digitalInstructions,
      updatedAtMs: tsToMs(data.updatedAt),
    };
  } catch {
    return DEFAULT_PAYMENT_CONFIG;
  }
}

export async function savePaymentConfigAdmin(
  input: Omit<PaymentConfig, 'updatedAtMs'>,
  actorUser?: User | null,
  activeExtraBanksCount = 0,
): Promise<PaymentConfig> {
  const payload = {
    cashOnDeliveryEnabled: Boolean(input.cashOnDeliveryEnabled),
    deunaEnabled: Boolean(input.deunaEnabled),
    deunaHolder: clampStr(input.deunaHolder, BLUEPRINT_LIMITS.paymentTextMax),
    deunaPhone: clampStr(input.deunaPhone, BLUEPRINT_LIMITS.phoneMax),
    deunaLink: normalizePaymentHttpsUrl(input.deunaLink),
    deunaQrUrl: normalizePaymentQrUrl(input.deunaQrUrl),
    bankTransferEnabled: Boolean(input.bankTransferEnabled),
    bankName: clampStr(input.bankName, 80),
    bankAccountType: (input.bankAccountType === 'corriente' ? 'corriente' : 'ahorros') as
      | 'ahorros'
      | 'corriente',
    bankAccountNumber: clampStr(input.bankAccountNumber, BLUEPRINT_LIMITS.bankAccountNumberMax),
    bankAccountHolder: clampStr(input.bankAccountHolder, BLUEPRINT_LIMITS.paymentTextMax),
    bankHolderId: clampStr(input.bankHolderId, BLUEPRINT_LIMITS.bankHolderIdMax),
    bankEmail: clampStr(input.bankEmail, 200),
    payphoneEnabled: Boolean(input.payphoneEnabled),
    payphoneLink: normalizePaymentHttpsUrl(input.payphoneLink),
    payphoneNote: clampStr(
      input.payphoneNote || DEFAULT_PAYMENT_CONFIG.payphoneNote,
      160,
    ),
    paypalEnabled: Boolean(input.paypalEnabled),
    paypalLink: normalizePaymentHttpsUrl(input.paypalLink),
    paypalNote: clampStr(input.paypalNote || DEFAULT_PAYMENT_CONFIG.paypalNote, 160),
    cardLinkEnabled: Boolean(input.cardLinkEnabled),
    cardLinkUrl: normalizePaymentHttpsUrl(input.cardLinkUrl),
    cardLinkLabel: clampStr(
      input.cardLinkLabel || DEFAULT_PAYMENT_CONFIG.cardLinkLabel,
      80,
    ),
    digitalInstructions: clampStr(
      input.digitalInstructions || DEFAULT_PAYMENT_CONFIG.digitalInstructions,
      BLUEPRINT_LIMITS.paymentInstructionsMax,
    ),
  };

  if (
    !payload.cashOnDeliveryEnabled &&
    !payload.deunaEnabled &&
    !payload.bankTransferEnabled &&
    !payload.payphoneEnabled &&
    !payload.paypalEnabled &&
    !payload.cardLinkEnabled
  ) {
    throw new Error('Activa al menos una forma de pago para que los clientes puedan completar pedidos.');
  }

  // Enforce complete details for every enabled digital payment method so checkout never has broken options
  if (
    payload.deunaEnabled &&
    payload.deunaPhone.replace(/\D/g, '').length < 7 &&
    !payload.deunaLink &&
    !payload.deunaQrUrl
  ) {
    throw new Error(
      'Para activar Deuna!, agrega al menos tu celular/ID (mín. 7 dígitos), un código QR o un enlace https://.',
    );
  }
  if (payload.bankTransferEnabled) {
    const anyPrimaryFilled = Boolean(
      payload.bankName ||
        payload.bankAccountNumber ||
        payload.bankAccountHolder ||
        payload.bankHolderId,
    );
    const primaryComplete = Boolean(
      payload.bankName &&
        payload.bankAccountNumber.replace(/\D/g, '').length >= 6 &&
        payload.bankAccountHolder &&
        payload.bankHolderId.replace(/\D/g, '').length >= 10,
    );
    if (anyPrimaryFilled && !primaryComplete) {
      if (!payload.bankName || payload.bankAccountNumber.replace(/\D/g, '').length < 6) {
        throw new Error(
          'Completa el banco y el número de cuenta principal (mín. 6 dígitos), o déjalos vacíos si usarás otras cuentas.',
        );
      }
      throw new Error(
        'Completa el nombre del titular y la cédula (10 dígitos) o RUC (13 dígitos) de la cuenta principal.',
      );
    }
    if (!primaryComplete && activeExtraBanksCount <= 0) {
      throw new Error(
        'Para activar Transferencia bancaria, completa la cuenta principal o agrega al menos un banco activo (Guayaquil, Pichincha, Produbanco, etc.).',
      );
    }
  }
  if (payload.bankEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.bankEmail)) {
    throw new Error('El correo para comprobantes bancarios no tiene un formato válido.');
  }
  if (payload.payphoneEnabled && !payload.payphoneLink) {
    throw new Error('Para activar PayPhone, pega tu enlace de cobro oficial https://.');
  }
  if (payload.paypalEnabled && !payload.paypalLink) {
    throw new Error('Para activar PayPal, pega tu enlace oficial https://paypal.me/...');
  }
  if (payload.cardLinkEnabled && !payload.cardLinkUrl) {
    throw new Error('Para activar Link de tarjeta, pega un enlace seguro https://.');
  }

  const path = 'paymentConfig/public';
  try {
    await setDoc(doc(db, 'paymentConfig', 'public'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    const activeNames = [
      payload.deunaEnabled ? 'Deuna!' : '',
      payload.bankTransferEnabled ? 'Transferencia' : '',
      payload.payphoneEnabled ? 'PayPhone' : '',
      payload.paypalEnabled ? 'PayPal' : '',
      payload.cardLinkEnabled ? 'Tarjeta' : '',
      payload.cashOnDeliveryEnabled ? 'Contra entrega' : '',
    ].filter(Boolean);
    await logSecurityEvent(actorUser ?? null, {
      eventType: 'payment_config_updated',
      severity: 'warning',
      targetUid: actorUser?.uid || '',
      detail: `Métodos de pago guardados: ${activeNames.join(', ')}.`,
    });
    return { ...payload, updatedAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Additional Bank Accounts (/paymentConfig/public/bankAccounts/{bankId})
// ---------------------------------------------------------------------------
function mapBankAccountDoc(id: string, data: Record<string, unknown>): BankAccountEntry {
  return {
    id,
    bankName: String(data.bankName ?? '').trim().slice(0, 80),
    accountType: data.accountType === 'corriente' ? 'corriente' : 'ahorros',
    accountNumber: String(data.accountNumber ?? '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.bankAccountNumberMax),
    accountHolder: String(data.accountHolder ?? '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.paymentTextMax),
    holderId: String(data.holderId ?? '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.bankHolderIdMax),
    email: String(data.email ?? '').trim().slice(0, 200),
    transferNote: String(data.transferNote ?? '')
      .trim()
      .slice(0, BLUEPRINT_LIMITS.bankTransferNoteMax),
    active: Boolean(data.active),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export async function fetchPublicBankAccounts(): Promise<BankAccountEntry[]> {
  try {
    const q = query(collection(db, 'paymentConfig', 'public', 'bankAccounts'), limit(15));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapBankAccountDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch {
    return [];
  }
}

export interface SaveBankAccountInput {
  id?: string;
  bankName: string;
  accountType: 'ahorros' | 'corriente';
  accountNumber: string;
  accountHolder: string;
  holderId: string;
  email: string;
  transferNote: string;
  active: boolean;
}

export async function saveBankAccountAdmin(
  input: SaveBankAccountInput,
  actorUser?: User | null,
): Promise<BankAccountEntry> {
  const bankName = clampStr(input.bankName, 80);
  const accountType: 'ahorros' | 'corriente' =
    input.accountType === 'corriente' ? 'corriente' : 'ahorros';
  const accountNumber = clampStr(input.accountNumber, BLUEPRINT_LIMITS.bankAccountNumberMax);
  const accountHolder = clampStr(input.accountHolder, BLUEPRINT_LIMITS.paymentTextMax);
  const holderId = clampStr(input.holderId, BLUEPRINT_LIMITS.bankHolderIdMax);
  const email = clampStr(input.email, 200);
  const transferNote = clampStr(input.transferNote, BLUEPRINT_LIMITS.bankTransferNoteMax);
  const active = Boolean(input.active);

  if (bankName.length < 2) {
    throw new Error('Selecciona o escribe el nombre del banco o cooperativa.');
  }
  if (accountNumber.replace(/\D/g, '').length < 6) {
    throw new Error('Ingresa un número de cuenta válido (mínimo 6 dígitos).');
  }
  if (accountHolder.length < 2) {
    throw new Error('Ingresa el nombre completo del titular de la cuenta.');
  }
  if (holderId.replace(/\D/g, '').length < 10) {
    throw new Error('Ingresa una cédula (10 dígitos) o RUC (13 dígitos) válido.');
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('El correo para comprobantes no tiene un formato válido.');
  }

  const isEdit = Boolean(input.id);
  const bankId = isEdit
    ? String(input.id).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
    : generateSafeId('bank');
  const path = `paymentConfig/public/bankAccounts/${bankId}`;
  const ref = doc(db, 'paymentConfig', 'public', 'bankAccounts', bankId);

  try {
    if (isEdit) {
      await updateDoc(ref, {
        bankName,
        accountType,
        accountNumber,
        accountHolder,
        holderId,
        email,
        transferNote,
        active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        bankName,
        accountType,
        accountNumber,
        accountHolder,
        holderId,
        email,
        transferNote,
        active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await logSecurityEvent(actorUser ?? null, {
      eventType: 'payment_config_updated',
      severity: 'warning',
      targetUid: actorUser?.uid || '',
      detail: `${isEdit ? 'Cuenta bancaria actualizada' : 'Cuenta bancaria agregada'}: ${bankName} (${accountType}, ${active ? 'activa' : 'oculta'}).`,
    });
    const now = Date.now();
    return {
      id: bankId,
      bankName,
      accountType,
      accountNumber,
      accountHolder,
      holderId,
      email,
      transferNote,
      active,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteBankAccountAdmin(
  bankId: string,
  bankName: string,
  actorUser?: User | null,
): Promise<void> {
  const safeId = bankId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `paymentConfig/public/bankAccounts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'paymentConfig', 'public', 'bankAccounts', safeId));
    await logSecurityEvent(actorUser ?? null, {
      eventType: 'payment_config_updated',
      severity: 'warning',
      targetUid: actorUser?.uid || '',
      detail: `Cuenta bancaria eliminada: ${clampStr(bankName, 80)}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Order Payment Proofs (/orderPayments/{orderId})
// ---------------------------------------------------------------------------
function mapOrderPaymentDoc(id: string, data: Record<string, unknown>): OrderPaymentRecord {
  const rawStatus = String(data.status ?? 'pending_payment');
  const status: OrderPaymentStatus =
    rawStatus === 'submitted' || rawStatus === 'verified' || rawStatus === 'rejected'
      ? rawStatus
      : 'pending_payment';
  return {
    orderId: String(data.orderId ?? id),
    orderCode: String(data.orderCode ?? ''),
    userId: String(data.userId ?? ''),
    method: (data.method as PaymentMethod) ?? 'transferencia',
    status,
    amountUsd: Number(data.amountUsd ?? 0),
    referenceCode: String(data.referenceCode ?? ''),
    payerName: String(data.payerName ?? ''),
    receiptNote: String(data.receiptNote ?? ''),
    reviewedBy: String(data.reviewedBy ?? ''),
    reviewNote: String(data.reviewNote ?? ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export async function fetchUserOrderPayments(
  uid: string,
): Promise<Record<string, OrderPaymentRecord>> {
  const path = 'orderPayments';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const map: Record<string, OrderPaymentRecord> = {};
    snap.docs.forEach((d) => {
      map[d.id] = mapOrderPaymentDoc(d.id, d.data());
    });
    return map;
  } catch {
    return {};
  }
}

export async function fetchAllOrderPaymentsAdmin(): Promise<Record<string, OrderPaymentRecord>> {
  const path = 'orderPayments';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const map: Record<string, OrderPaymentRecord> = {};
    snap.docs.forEach((d) => {
      map[d.id] = mapOrderPaymentDoc(d.id, d.data());
    });
    return map;
  } catch {
    return {};
  }
}

export async function submitOrderPaymentProof(
  user: User,
  input: {
    order: Order;
    method: PaymentMethod;
    referenceCode: string;
    payerName: string;
    receiptNote: string;
  },
): Promise<OrderPaymentRecord> {
  if (!user.emailVerified) {
    throw new Error('Verifica tu correo antes de registrar un comprobante de pago.');
  }
  const referenceCode = clampStr(input.referenceCode, BLUEPRINT_LIMITS.paymentRefMax);
  const payerName = clampStr(input.payerName, BLUEPRINT_LIMITS.paymentTextMax);
  const receiptNote = clampStr(input.receiptNote, BLUEPRINT_LIMITS.paymentReviewNoteMax);

  if (referenceCode.length < 3) {
    throw new Error('Escribe el número o código de comprobante (mínimo 3 caracteres).');
  }

  const ref = doc(db, 'orderPayments', input.order.id);
  const path = `orderPayments/${input.order.id}`;

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'verified') {
        throw new Error('Este pago ya fue verificado y no necesita cambios.');
      }
      await updateDoc(ref, {
        method: input.method,
        status: 'submitted',
        referenceCode,
        payerName,
        receiptNote,
        reviewedBy: '',
        reviewNote: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        orderId: input.order.id,
        orderCode: input.order.orderCode,
        userId: user.uid,
        method: input.method,
        status: 'submitted',
        amountUsd: Math.round(input.order.totalMxn * 100) / 100,
        referenceCode,
        payerName,
        receiptNote,
        reviewedBy: '',
        reviewNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    void emitAdminNotificationNonBlocking(user, {
      type: 'order',
      customerName: payerName || input.order.recipientName || user.displayName || 'Cliente',
      customerPhone: input.order.phone,
      referenceCode: input.order.orderCode,
      title: `Comprobante enviado #${input.order.orderCode}`,
      message: `Pago reportado (${input.method}) por $${input.order.totalMxn.toFixed(2)}. Ref: ${referenceCode}.${receiptNote ? ` Nota: ${receiptNote}` : ''}`,
      productName: input.order.itemsSummary.slice(0, 120),
      amountUsd: input.order.totalMxn,
    });

    const now = Date.now();
    return {
      orderId: input.order.id,
      orderCode: input.order.orderCode,
      userId: user.uid,
      method: input.method,
      status: 'submitted',
      amountUsd: input.order.totalMxn,
      referenceCode,
      payerName,
      receiptNote,
      reviewedBy: '',
      reviewNote: '',
      createdAtMs: existingSnap.exists() ? tsToMs(existingSnap.data().createdAt) : now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewOrderPaymentAdmin(
  adminUser: User,
  orderId: string,
  status: 'verified' | 'rejected',
  reviewNote: string,
): Promise<OrderPaymentRecord> {
  const path = `orderPayments/${orderId}`;
  const ref = doc(db, 'orderPayments', orderId);
  const cleanNote = clampStr(reviewNote, BLUEPRINT_LIMITS.paymentReviewNoteMax);
  const reviewer = clampStr(adminUser.email || '', 200);
  try {
    await updateDoc(ref, {
      status,
      reviewedBy: reviewer,
      reviewNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(ref);
    if (!updatedSnap.exists()) {
      throw new Error('No se encontró el registro de pago.');
    }
    const mapped = mapOrderPaymentDoc(orderId, updatedSnap.data());
    await logSecurityEvent(adminUser, {
      eventType: 'payment_reviewed',
      severity: status === 'verified' ? 'info' : 'warning',
      targetUid: mapped.userId,
      detail: `Pago #${mapped.orderCode} (${mapped.method}) marcado como ${
        status === 'verified' ? 'verificado' : 'rechazado'
      }. Ref: ${mapped.referenceCode}.`,
    });
    return mapped;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Developer Notifications (/adminNotifications/{notifId})
// ---------------------------------------------------------------------------
function mapAdminNotificationDoc(id: string, data: Record<string, unknown>): AdminNotification {
  return {
    id,
    type: (data.type as AdminNotificationType) ?? 'order',
    userId: String(data.userId ?? ''),
    customerName: String(data.customerName ?? 'Cliente'),
    customerEmail: String(data.customerEmail ?? ''),
    customerPhone: String(data.customerPhone ?? ''),
    referenceCode: String(data.referenceCode ?? ''),
    title: String(data.title ?? ''),
    message: String(data.message ?? ''),
    productName: String(data.productName ?? ''),
    amountUsd: Number(data.amountUsd ?? 0),
    read: Boolean(data.read),
    readBy: String(data.readBy ?? ''),
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

export interface CreateAdminNotificationInput {
  type: AdminNotificationType;
  customerName: string;
  customerPhone: string;
  referenceCode: string;
  title: string;
  message: string;
  productName?: string;
  amountUsd?: number;
}

export async function createAdminNotification(
  user: User,
  input: CreateAdminNotificationInput,
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Tu cuenta de correo debe estar verificada para enviar una reserva.');
  }
  await ensureUserDocuments(user);

  const notifId = generateSafeId('ntf');
  const path = `adminNotifications/${notifId}`;
  const safeName = clampStr(
    input.customerName || user.displayName || user.email || 'Cliente',
    BLUEPRINT_LIMITS.recipientNameMax,
  );
  const safeRef = clampStr(input.referenceCode || 'RESERVA', BLUEPRINT_LIMITS.notifRefMax);
  const safeTitle = clampStr(input.title, BLUEPRINT_LIMITS.notifTitleMax);
  const safeMessage = clampStr(input.message, BLUEPRINT_LIMITS.notifMessageMax);
  const safeAmount = Math.min(
    100000,
    Math.max(0, Math.round((Number(input.amountUsd) || 0) * 100) / 100),
  );

  try {
    await setDoc(doc(db, 'adminNotifications', notifId), {
      type: input.type,
      userId: user.uid,
      customerName: safeName.length >= 1 ? safeName : 'Cliente',
      customerEmail: clampStr(user.email || '', 200),
      customerPhone: clampStr(input.customerPhone || '', BLUEPRINT_LIMITS.phoneMax),
      referenceCode: safeRef.length >= 1 ? safeRef : 'AVISO',
      title: safeTitle.length >= 2 ? safeTitle : 'Nueva notificación',
      message: safeMessage.length >= 2 ? safeMessage : safeTitle,
      productName: clampStr(input.productName || '', BLUEPRINT_LIMITS.notifProductMax),
      amountUsd: safeAmount,
      read: false,
      readBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function emitAdminNotificationNonBlocking(
  user: User | null,
  input: CreateAdminNotificationInput,
): Promise<void> {
  if (!user || !user.emailVerified) return;
  try {
    await createAdminNotification(user, input);
  } catch {
    // Non-blocking secondary notification after primary status change succeeded
  }
}

export function subscribeAdminNotifications(
  onUpdate: (items: AdminNotification[]) => void,
  onError?: (err: unknown) => void,
): Unsubscribe {
  const q = query(collection(db, 'adminNotifications'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapAdminNotificationDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (err) => {
      onError?.(err);
    },
  );
}

export async function setAdminNotificationRead(
  notifId: string,
  read: boolean,
  readerEmail: string,
): Promise<void> {
  const path = `adminNotifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'adminNotifications', notifId), {
      read: Boolean(read),
      readBy: read ? clampStr(readerEmail, 200) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllAdminNotificationsRead(
  unreadIds: string[],
  readerEmail: string,
): Promise<void> {
  if (unreadIds.length === 0) return;
  const cleanReader = clampStr(readerEmail, 200);
  try {
    const batch = writeBatch(db);
    unreadIds.slice(0, 200).forEach((id) => {
      batch.update(doc(db, 'adminNotifications', id), {
        read: true,
        readBy: cleanReader,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'adminNotifications');
  }
}

export async function deleteAdminNotification(notifId: string): Promise<void> {
  const path = `adminNotifications/${notifId}`;
  try {
    await deleteDoc(doc(db, 'adminNotifications', notifId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Security Console — /accountRegistry/{uid} & Immutable /securityLogs/{logId}
// ---------------------------------------------------------------------------
function resolveAuthProvider(user: User): AccountAuthProvider {
  const hasPassword = user.providerData?.some((p) => p.providerId === 'password');
  return hasPassword ? 'password' : 'google.com';
}

export interface LogSecurityEventInput {
  eventType: SecurityEventType;
  severity?: SecuritySeverity;
  targetUid?: string;
  detail: string;
}

export async function logSecurityEvent(
  user: User | null,
  input: LogSecurityEventInput,
): Promise<void> {
  if (!user || !user.emailVerified || !user.email) return;
  const logId = generateSafeId('sec');
  const safeDetail = clampStr(input.detail, BLUEPRINT_LIMITS.securityDetailMax);
  const safeTarget = clampStr(input.targetUid || user.uid, 128);
  try {
    await setDoc(doc(db, 'securityLogs', logId), {
      userId: user.uid,
      actorEmail: clampStr(user.email, 200),
      eventType: input.eventType,
      severity: input.severity ?? 'info',
      targetUid: safeTarget,
      detail: safeDetail.length >= 2 ? safeDetail : 'Evento registrado',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }
}

export interface AccountRegistryExtra {
  displayName?: string;
  phone?: string;
  city?: string;
  state?: string;
}

export async function syncAccountRegistry(
  user: User,
  extra?: AccountRegistryExtra,
): Promise<void> {
  if (!user.emailVerified || !user.email) return;
  const uid = user.uid;
  const ref = doc(db, 'accountRegistry', uid);
  const provider = resolveAuthProvider(user);

  const safeName = clampStr(
    extra?.displayName || user.displayName || user.email.split('@')[0] || 'Coleccionista',
    BLUEPRINT_LIMITS.displayNameMax,
  ) || 'Coleccionista';
  const safePhone = clampStr(extra?.phone || '', BLUEPRINT_LIMITS.phoneMax);
  const safeCity = clampStr(extra?.city || '', BLUEPRINT_LIMITS.cityMax);
  const safeState = clampStr(extra?.state || '', BLUEPRINT_LIMITS.stateMax);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        email: clampStr(user.email, 200),
        displayName: safeName,
        authProvider: provider,
        emailVerified: true,
        phone: safePhone,
        city: safeCity,
        state: safeState,
        accountStatus: 'active',
        loginCount: 1,
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await logSecurityEvent(user, {
        eventType: 'signup_verified',
        severity: 'info',
        targetUid: uid,
        detail: `Nueva cuenta verificada (${provider === 'password' ? 'Correo y contraseña' : 'Google'}).`,
      });

      await emitAdminNotificationNonBlocking(user, {
        type: 'account_created',
        customerName: safeName,
        customerPhone: safePhone,
        referenceCode: `ACC-${uid.slice(0, 6).toUpperCase()}`,
        title: `Nueva cuenta registrada: ${safeName}`,
        message: `${safeName} creó y verificó su cuenta con ${provider === 'password' ? 'correo y contraseña' : 'Google'}.${safeCity ? ` Ciudad: ${safeCity}${safeState ? `, ${safeState}` : ''}.` : ''}`,
        productName: provider === 'password' ? 'Correo + contraseña' : 'Google',
        amountUsd: 0,
      });
      return;
    }

    const existing = snap.data();
    const prevCount = Math.max(1, Math.floor(Number(existing.loginCount) || 1));
    await updateDoc(ref, {
      displayName: safeName || String(existing.displayName ?? 'Coleccionista'),
      emailVerified: true,
      phone: safePhone || String(existing.phone ?? ''),
      city: safeCity || String(existing.city ?? ''),
      state: safeState || String(existing.state ?? ''),
      loginCount: prevCount + 1,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logSecurityEvent(user, {
      eventType: 'login_success',
      severity: 'info',
      targetUid: uid,
      detail: `Inicio de sesión verificado (${provider === 'password' ? 'Correo y contraseña' : 'Google'}).`,
    });
  } catch {
    // Non-blocking sync so user auth UX never breaks on transient network issues
  }
}

export async function fetchAccountRegistryAdmin(): Promise<AccountRegistryRecord[]> {
  const path = 'accountRegistry';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const authProvider: AccountAuthProvider =
          data.authProvider === 'password' ? 'password' : 'google.com';
        const accountStatus: AccountStatus =
          data.accountStatus === 'restricted' ? 'restricted' : 'active';
        return {
          userId: String(data.userId ?? d.id),
          email: String(data.email ?? ''),
          displayName: String(data.displayName ?? 'Coleccionista'),
          authProvider,
          emailVerified: Boolean(data.emailVerified),
          phone: String(data.phone ?? ''),
          city: String(data.city ?? ''),
          state: String(data.state ?? ''),
          accountStatus,
          loginCount: Math.max(1, Math.floor(Number(data.loginCount) || 1)),
          lastLoginAtMs: tsToMs(data.lastLoginAt),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateAccountStatusAdmin(
  targetUid: string,
  nextStatus: AccountStatus,
  actorUser: User | null,
): Promise<void> {
  const path = `accountRegistry/${targetUid}`;
  try {
    await updateDoc(doc(db, 'accountRegistry', targetUid), {
      accountStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await logSecurityEvent(actorUser, {
      eventType: 'account_status_changed',
      severity: nextStatus === 'restricted' ? 'warning' : 'info',
      targetUid,
      detail: `Estado de cuenta actualizado a: ${nextStatus === 'restricted' ? 'Restringida' : 'Activa'}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchSecurityLogsAdmin(): Promise<SecurityLog[]> {
  const path = 'securityLogs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const rawSev = String(data.severity ?? 'info');
        const severity: SecuritySeverity =
          rawSev === 'critical' || rawSev === 'warning' ? rawSev : 'info';
        return {
          id: d.id,
          userId: String(data.userId ?? ''),
          actorEmail: String(data.actorEmail ?? ''),
          eventType: (data.eventType as SecurityEventType) ?? 'login_success',
          severity,
          targetUid: String(data.targetUid ?? ''),
          detail: String(data.detail ?? ''),
          createdAtMs: tsToMs(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchConsoleVaultAdmin(): Promise<ConsoleVaultRecord | null> {
  const path = 'securityConfig/consoleVault';
  try {
    const snap = await getDoc(doc(db, 'securityConfig', 'consoleVault'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const saltHex = typeof data.saltHex === 'string' ? data.saltHex : '';
    const hashHex = typeof data.hashHex === 'string' ? data.hashHex : '';
    const iterations = Number(data.iterations ?? 250000);
    if (!/^[a-f0-9]{64}$/.test(saltHex) || !/^[a-f0-9]{64}$/.test(hashHex)) {
      return null;
    }
    return {
      saltHex,
      hashHex,
      iterations: Math.min(600000, Math.max(100000, Math.floor(iterations))),
      createdBy: String(data.createdBy ?? ''),
      updatedBy: String(data.updatedBy ?? ''),
      createdAtMs: tsToMs(data.createdAt),
      updatedAtMs: tsToMs(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveConsoleVaultAdmin(
  actorUser: User,
  payload: { saltHex: string; hashHex: string; iterations: number },
  isRotation: boolean,
): Promise<ConsoleVaultRecord> {
  if (!actorUser.emailVerified) {
    throw new Error('Tu correo debe estar verificado para configurar la clave maestra.');
  }
  const path = 'securityConfig/consoleVault';
  const ref = doc(db, 'securityConfig', 'consoleVault');
  const safeIterations = Math.min(600000, Math.max(100000, Math.floor(payload.iterations)));

  try {
    if (isRotation) {
      await updateDoc(ref, {
        saltHex: payload.saltHex,
        hashHex: payload.hashHex,
        iterations: safeIterations,
        updatedBy: actorUser.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        saltHex: payload.saltHex,
        hashHex: payload.hashHex,
        iterations: safeIterations,
        createdBy: actorUser.uid,
        updatedBy: actorUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logSecurityEvent(actorUser, {
      eventType: isRotation ? 'console_password_rotated' : 'console_password_set',
      severity: 'warning',
      targetUid: actorUser.uid,
      detail: isRotation
        ? 'Contraseña maestra de la consola rotada con PBKDF2-SHA256.'
        : 'Contraseña maestra de la consola activada con PBKDF2-SHA256.',
    });

    const now = Date.now();
    return {
      saltHex: payload.saltHex,
      hashHex: payload.hashHex,
      iterations: safeIterations,
      createdBy: actorUser.uid,
      updatedBy: actorUser.uid,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, isRotation ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

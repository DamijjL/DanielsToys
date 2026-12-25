import type { StoreSettings } from '../types/store';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  ownerName: 'Daniels Toys',
  whatsappPhone: '',
  contactEmail: 'miku.galactic@gmail.com',
  reservationNote:
    'Para reservar y confirmar cualquier figura, contáctate directamente con el dueño. Todo pedido o reserva también notifica al instante a nuestro equipo.',
  demoMode: true,
  secondaryPhone: '',
  instagramUrl: '',
  tiktokUrl: '',
  facebookUrl: '',
  youtubeUrl: '',
  xUrl: '',
  telegramUrl: '',
  locationText: '',
  scheduleText: '',
  updatedAtMs: 0,
};

export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'facebook'
  | 'youtube'
  | 'x'
  | 'telegram';

const SOCIAL_BASE_URL: Record<SocialPlatform, string> = {
  instagram: 'https://www.instagram.com/',
  tiktok: 'https://www.tiktok.com/@',
  facebook: 'https://www.facebook.com/',
  youtube: 'https://www.youtube.com/@',
  x: 'https://x.com/',
  telegram: 'https://t.me/',
};

export function normalizeSocialUrl(platform: SocialPlatform, raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  // Reject unsafe schemes explicitly
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    throw new Error('El enlace ingresado no es seguro. Usa una URL https:// o un @usuario.');
  }

  let candidate = trimmed;
  if (/^http:\/\//i.test(candidate)) {
    candidate = `https://${candidate.slice(7)}`;
  } else if (!/^https:\/\//i.test(candidate)) {
    // Allow shorthand domain like "instagram.com/daniels_toys" or "@daniels_toys"
    if (
      /^(www\.)?(instagram\.com|tiktok\.com|facebook\.com|fb\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|t\.me)\//i.test(
        candidate,
      )
    ) {
      candidate = `https://${candidate}`;
    } else {
      const handle = candidate.replace(/^@+/, '').replace(/\s+/g, '');
      if (!handle) return '';
      if (!/^[a-zA-Z0-9._\-/]+$/.test(handle)) {
        throw new Error('Usuario o enlace inválido. Usa solo letras, números, puntos, guiones o una URL https://.');
      }
      candidate = `${SOCIAL_BASE_URL[platform]}${handle}`;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('El enlace no tiene un formato válido.');
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
    throw new Error('El enlace debe comenzar con https:// y tener un dominio válido.');
  }
  return parsed.toString().slice(0, 200);
}

export function isSafeHttpsUrl(raw: string): boolean {
  if (!raw || !raw.startsWith('https://')) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizePhoneForHref(raw: string): string {
  return (raw || '').replace(/[^\d+]/g, '').slice(0, 20);
}

export function extractSocialDisplay(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!path) return parsed.hostname.replace(/^www\./, '');
    if (path.startsWith('@')) return path;
    const first = path.split('/')[0];
    return first ? `@${first}` : parsed.hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

export function countConfiguredContactsAndSocials(settings: StoreSettings): number {
  let count = 0;
  if (normalizeEcuadorWhatsAppDigits(settings.whatsappPhone).length >= 8) count++;
  if (sanitizePhoneForHref(settings.secondaryPhone).length >= 7) count++;
  if (settings.contactEmail.trim()) count++;
  if (isSafeHttpsUrl(settings.instagramUrl)) count++;
  if (isSafeHttpsUrl(settings.tiktokUrl)) count++;
  if (isSafeHttpsUrl(settings.facebookUrl)) count++;
  if (isSafeHttpsUrl(settings.youtubeUrl)) count++;
  if (isSafeHttpsUrl(settings.xUrl)) count++;
  if (isSafeHttpsUrl(settings.telegramUrl)) count++;
  return count;
}

/**
 * Normalizes a phone string to international WhatsApp digits (defaults local Ecuador 09XXXXXXXX -> 5939XXXXXXXX).
 */
export function normalizeEcuadorWhatsAppDigits(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 20);
  if (!digits) return '';
  if (digits.startsWith('09') && digits.length === 10) {
    return `593${digits.slice(1)}`;
  }
  if (digits.startsWith('9') && digits.length === 9) {
    return `593${digits}`;
  }
  return digits;
}

export function formatWhatsAppDisplay(rawDigits: string): string {
  const d = normalizeEcuadorWhatsAppDigits(rawDigits);
  if (!d) return '';
  if (d.startsWith('593') && d.length === 12) {
    return `+593 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8)}`;
  }
  return `+${d}`;
}

export function buildWhatsAppUrl(phoneDigits: string, message: string): string | null {
  const clean = normalizeEcuadorWhatsAppDigits(phoneDigits);
  if (clean.length < 8) return null;
  return `https://wa.me/${clean}?text=${encodeURIComponent(message)}`;
}

export function buildReservationWhatsAppMessage(params: {
  productName: string;
  sku: string;
  quantity: number;
  variantLabel: string;
  totalFormatted: string;
  customerName?: string;
  note?: string;
}): string {
  const lines = [
    `Hola, quiero reservar una figura en Daniels Toys:`,
    `• Figura: ${params.productName} (${params.sku})`,
    `• Cantidad: ${params.quantity} · ${params.variantLabel}`,
    `• Total estimado: ${params.totalFormatted}`,
  ];
  if (params.customerName?.trim()) {
    lines.push(`• Nombre: ${params.customerName.trim()}`);
  }
  if (params.note?.trim()) {
    lines.push(`• Nota: ${params.note.trim()}`);
  }
  return lines.join('\n');
}

export function buildOrderWhatsAppMessage(params: {
  orderCode: string;
  itemsSummary: string;
  totalFormatted: string;
  recipientName: string;
  city: string;
  state: string;
}): string {
  return [
    `Hola, acabo de registrar mi pedido #${params.orderCode} en Daniels Toys y quiero confirmar la reserva:`,
    `• Figuras: ${params.itemsSummary}`,
    `• Total: ${params.totalFormatted}`,
    `• Cliente: ${params.recipientName} (${params.city}, ${params.state})`,
  ].join('\n');
}

export function buildCustomRequestWhatsAppMessage(params: {
  requestCode: string;
  characterName: string;
  animeSeries: string;
  quantity: number;
  contactName: string;
}): string {
  return [
    `Hola, envié la solicitud bajo pedido #${params.requestCode} en Daniels Toys:`,
    `• Figura: ${params.characterName} (${params.animeSeries})`,
    `• Cantidad: ${params.quantity}`,
    `• Cliente: ${params.contactName}`,
  ].join('\n');
}

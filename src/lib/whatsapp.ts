import type { StoreSettings } from '../types/store';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  ownerName: 'Daniels Toys',
  whatsappPhone: '',
  contactEmail: 'miku.galactic@gmail.com',
  reservationNote:
    'Para reservar y confirmar cualquier figura, contáctate directamente con el dueño. Todo pedido o reserva también notifica al instante a nuestro equipo.',
  demoMode: true,
  updatedAtMs: 0,
};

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

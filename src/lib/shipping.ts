import type {
  CustomRequestStatus,
  EditionPreference,
  OrderStatus,
  PaymentMethod,
  ShippingMethod,
  ShippingZone,
} from '../types/store';

export const SHIPPING_ZONES: Record<
  ShippingZone,
  { label: string; statesHint: string; baseStandard: number; baseExpress: number; daysStandard: string; daysExpress: string }
> = {
  cdmx: {
    label: 'Sierra Norte y Centro (Quito)',
    statesHint: 'Pichincha, Imbabura, Cotopaxi, Tungurahua, Chimborazo, Carchi, Bolívar',
    baseStandard: 5,
    baseExpress: 9,
    daysStandard: '1–2 días hábiles',
    daysExpress: 'Mismo día o 24 h',
  },
  centro: {
    label: 'Costa (Guayaquil y Manabí)',
    statesHint: 'Guayas, Manabí, Santa Elena, Los Ríos, El Oro, Esmeraldas, Santo Domingo',
    baseStandard: 6,
    baseExpress: 10,
    daysStandard: '1–2 días hábiles',
    daysExpress: '24 h hábiles',
  },
  norte_sur: {
    label: 'Sierra Sur y Amazonía',
    statesHint: 'Azuay (Cuenca), Cañar, Loja, Napo, Pastaza, Morona Santiago, Orellana, Sucumbíos, Zamora',
    baseStandard: 7,
    baseExpress: 12,
    daysStandard: '2–3 días hábiles',
    daysExpress: '1–2 días hábiles',
  },
  extendida: {
    label: 'Región Insular (Galápagos)',
    statesHint: 'Santa Cruz, San Cristóbal e Isabela · envío aéreo asegurado',
    baseStandard: 15,
    baseExpress: 22,
    daysStandard: '3–5 días hábiles',
    daysExpress: '2–3 días hábiles',
  },
};

export const SHIPPING_METHODS: Record<
  ShippingMethod,
  { label: string; subtitle: string; carrier: string }
> = {
  estandar: {
    label: 'Envío estándar asegurado',
    subtitle: 'Doble corrugado + burbuja de alta densidad y guía rastreable.',
    carrier: 'Servientrega / Urbano',
  },
  express: {
    label: 'Envío express prioritario',
    subtitle: 'Despacho preferente en menos de 24 h con seguro total de caja.',
    carrier: 'Servientrega Express / Tramaco',
  },
  recoleccion: {
    label: 'Retiro en punto de entrega',
    subtitle: 'Sin costo. Revisa tu figura antes de llevártela (previa cita).',
    carrier: 'Punto Daniels Toys Ecuador',
  },
};

export const PAYMENT_METHODS: Record<
  PaymentMethod,
  { label: string; detail: string }
> = {
  deuna: {
    label: 'Deuna! (Banco Pichincha / QR)',
    detail: 'Pago inmediato desde tu app Deuna! con código QR, celular o enlace directo.',
  },
  transferencia: {
    label: 'Transferencia bancaria Ecuador',
    detail:
      'Banco Guayaquil, Pichincha, Produbanco, Pacífico, cooperativas y transferencias interbancarias.',
  },
  payphone: {
    label: 'PayPhone (tarjeta o saldo)',
    detail: 'Abre el enlace oficial de PayPhone para pagar al instante con tarjeta o saldo.',
  },
  paypal: {
    label: 'PayPal (USD internacional)',
    detail: 'Ideal si pagas con saldo PayPal o tarjeta desde el exterior.',
  },
  tarjeta: {
    label: 'Link de pago con tarjeta',
    detail: 'Paga con tu tarjeta de crédito o débito mediante enlace seguro.',
  },
  contra_entrega: {
    label: 'Pago contra entrega (efectivo)',
    detail: 'Pagas el total al recibir tu paquete verificado.',
  },
};

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; stepIndex: number; textClass: string }
> = {
  pending: {
    label: 'Confirmado',
    description: 'Recibimos tu pedido y reservamos tus figuras.',
    stepIndex: 0,
    textClass: 'text-[#7dd8ff]',
  },
  packing: {
    label: 'Empacando',
    description: 'Protegiendo cada caja con esquineros y burbuja.',
    stepIndex: 1,
    textClass: 'text-[#67e8f9]',
  },
  shipped: {
    label: 'En tránsito',
    description: 'Tu paquete ya fue entregado a la courier.',
    stepIndex: 2,
    textClass: 'text-[#6be6c1]',
  },
  delivered: {
    label: 'Entregado',
    description: 'Paquete recibido. ¡Disfruta tus nuevas figuras!',
    stepIndex: 3,
    textClass: 'text-[#7ef0a6]',
  },
  cancelled: {
    label: 'Cancelado',
    description: 'Este pedido fue cancelado antes del despacho.',
    stepIndex: -1,
    textClass: 'text-[#ff8f8f]',
  },
};

export const ORDER_TIMELINE_STEPS: { key: OrderStatus; label: string }[] = [
  { key: 'pending', label: 'Confirmado' },
  { key: 'packing', label: 'Empacando' },
  { key: 'shipped', label: 'En tránsito' },
  { key: 'delivered', label: 'Entregado' },
];

export const EDITION_PREFERENCE_META: Record<
  EditionPreference,
  { label: string; detail: string }
> = {
  original_jp: {
    label: 'Original Japón (sello JP)',
    detail: 'Importación directa de distribuidor japonés con caja sellada.',
  },
  licenciada: {
    label: 'Original licenciada (distribución oficial)',
    detail: 'Bandai, Banpresto, Good Smile, Sega, Furyu o Kotobukiya.',
  },
  cualquiera: {
    label: 'Mejor opción disponible',
    detail: 'Te cotizamos las versiones originales disponibles y tú eliges.',
  },
};

export const CUSTOM_REQUEST_STATUS_META: Record<
  CustomRequestStatus,
  { label: string; description: string; stepIndex: number; textClass: string }
> = {
  reviewing: {
    label: 'En revisión',
    description: 'Buscando disponibilidad y costo con nuestros proveedores.',
    stepIndex: 0,
    textClass: 'text-[#7dd8ff]',
  },
  quoted: {
    label: 'Cotizada',
    description: 'Ya tienes precio estimado en USD. Revisa y aprueba si deseas importarla.',
    stepIndex: 1,
    textClass: 'text-[#ffe082]',
  },
  approved: {
    label: 'Aprobada',
    description: 'Confirmaste la cotización. Coordinaremos el anticipo para reservarla.',
    stepIndex: 2,
    textClass: 'text-[#67e8f9]',
  },
  ordered: {
    label: 'En importación',
    description: 'Figura comprada y en camino hacia nuestro centro en Ecuador.',
    stepIndex: 3,
    textClass: 'text-[#6be6c1]',
  },
  arrived: {
    label: 'Recibida en Ecuador',
    description: 'Lista para envío nacional o retiro coordinado.',
    stepIndex: 4,
    textClass: 'text-[#7ef0a6]',
  },
  cancelled: {
    label: 'Cancelada',
    description: 'Esta solicitud fue cancelada.',
    stepIndex: -1,
    textClass: 'text-[#ff8f8f]',
  },
};

export const CUSTOM_REQUEST_TIMELINE_STEPS: { key: CustomRequestStatus; label: string }[] = [
  { key: 'reviewing', label: 'Revisión' },
  { key: 'quoted', label: 'Cotizada' },
  { key: 'approved', label: 'Aprobada' },
  { key: 'ordered', label: 'Importando' },
  { key: 'arrived', label: 'En Ecuador' },
];

export function calculateShippingCost(
  zone: ShippingZone,
  method: ShippingMethod,
  _subtotalAfterDiscount?: number,
): number {
  if (method === 'recoleccion') return 0;
  const zoneInfo = SHIPPING_ZONES[zone];
  return method === 'express' ? zoneInfo.baseExpress : zoneInfo.baseStandard;
}

export function getEtaLabel(zone: ShippingZone, method: ShippingMethod): string {
  if (method === 'recoleccion') return 'Disponible en 24 h hábiles';
  const z = SHIPPING_ZONES[zone];
  return method === 'express' ? z.daysExpress : z.daysStandard;
}

/**
 * Detecta la región de Ecuador según los dos primeros dígitos del código postal (6 dígitos, 01–24).
 */
export function inferZoneFromPostalCode(cp: string): ShippingZone | null {
  const digits = cp.replace(/\D/g, '');
  if (digits.length < 2) return null;
  const province = parseInt(digits.slice(0, 2), 10);
  if (Number.isNaN(province) || province < 1 || province > 24) return null;
  if (province === 20) return 'extendida'; // Galápagos
  if ([2, 4, 5, 6, 10, 17, 18].includes(province)) return 'cdmx'; // Sierra Norte y Centro
  if ([7, 8, 9, 12, 13, 23, 24].includes(province)) return 'centro'; // Costa
  return 'norte_sur'; // Sierra Sur y Amazonía
}

export function formatMxn(amount: number): string {
  return new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTimeEs(ms: number): string {
  if (!ms) return 'Hace un momento';
  return new Intl.DateTimeFormat('es-EC', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function evaluateCoupon(
  rawCode: string,
  subtotal: number,
): { code: string; discount: number; message: string; valid: boolean } {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { code: '', discount: 0, message: '', valid: false };
  }
  if (normalized === 'DANIELS10') {
    const discount = Math.round(subtotal * 0.1 * 100) / 100;
    return {
      code: 'DANIELS10',
      discount,
      message: '10% de descuento aplicado en figuras.',
      valid: true,
    };
  }
  if (normalized === 'COLECCION10') {
    if (subtotal >= 60) {
      return {
        code: 'COLECCION10',
        discount: 10,
        message: '$10 USD de descuento aplicado.',
        valid: true,
      };
    }
    return {
      code: '',
      discount: 0,
      message: 'Requiere un subtotal mínimo de $60 USD.',
      valid: false,
    };
  }
  return {
    code: '',
    discount: 0,
    message: 'Cupón no válido. Prueba DANIELS10.',
    valid: false,
  };
}

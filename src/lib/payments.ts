import type {
  BankAccountEntry,
  OrderPaymentRecord,
  OrderPaymentStatus,
  PaymentConfig,
  PaymentMethod,
} from '../types/store';

export const OTHER_BANK_OPTION = 'Otro banco o cooperativa';

export const ECUADOR_BANKS: readonly string[] = [
  'Banco Guayaquil',
  'Banco Pichincha',
  'Produbanco',
  'Banco del Pacífico',
  'Banco Bolivariano',
  'Banco Internacional',
  'Banco del Austro',
  'Banco Solidario',
  'Banco Machala',
  'Cooperativa JEP',
  'Cooperativa Policía Nacional',
  'Cooperativa Jardín Azuayo',
  'BanEcuador',
  'Peigo',
  OTHER_BANK_OPTION,
];

/**
 * Fase de desarrollo: únicamente los pagos por transferencia bancaria se muestran
 * y aceptan en la tienda. Cambia a `false` cuando quieras reactivar los demás métodos.
 */
export const ONLY_BANK_TRANSFER_LIVE = true;

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  cashOnDeliveryEnabled: false,
  deunaEnabled: false,
  deunaHolder: '',
  deunaPhone: '',
  deunaLink: '',
  deunaQrUrl: '',
  bankTransferEnabled: true,
  bankName: '',
  bankAccountType: 'ahorros',
  bankAccountNumber: '',
  bankAccountHolder: '',
  bankHolderId: '',
  bankEmail: '',
  payphoneEnabled: false,
  payphoneLink: '',
  payphoneNote: 'Paga con tarjeta de crédito o débito desde la app o navegador con PayPhone.',
  paypalEnabled: false,
  paypalLink: '',
  paypalNote: 'Pago internacional en USD mediante PayPal.',
  cardLinkEnabled: false,
  cardLinkUrl: '',
  cardLinkLabel: 'Pagar con tarjeta',
  digitalInstructions:
    'Después de pagar, guarda captura de pantalla e ingresa el número de comprobante para validar tu pedido.',
  updatedAtMs: 0,
};

export const ORDER_PAYMENT_STATUS_META: Record<
  OrderPaymentStatus,
  { label: string; badgeClass: string; detail: string }
> = {
  pending_payment: {
    label: 'Pago pendiente',
    badgeClass: 'bg-[#2c2508] border-[#b8921c]/70 text-[#ffe082]',
    detail: 'Completa el pago digital y registra tu comprobante para agilizar el despacho.',
  },
  submitted: {
    label: 'Comprobante en revisión',
    badgeClass: 'bg-[#082c4d] border-[#38bdf8]/70 text-[#7dd8ff]',
    detail: 'Recibimos tu referencia de pago. El equipo la verificará muy pronto.',
  },
  verified: {
    label: 'Pago verificado',
    badgeClass: 'bg-[#0b3a36] border-[#1f8a73] text-[#7ef0a6]',
    detail: 'Pago confirmado por Daniels Toys. Tu pedido sigue su proceso de empaque y envío.',
  },
  rejected: {
    label: 'Revisar comprobante',
    badgeClass: 'bg-[#3b171c] border-[#a63a3a] text-[#ffa3a3]',
    detail: 'No pudimos confirmar ese comprobante. Revisa el código o vuelve a enviarlo.',
  },
};

export function isDigitalPaymentMethod(method: PaymentMethod): boolean {
  return method !== 'contra_entrega';
}

function isDisallowedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!h || !h.includes('.')) return true;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  // Block bare IPv4 literals and IPv6 literals to keep payment links on public domains
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;
  if (h.startsWith('[') && h.endsWith(']')) return true;
  return false;
}

export function normalizePaymentHttpsUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    throw new Error('El enlace de pago no es seguro. Usa un enlace que empiece con https://.');
  }
  const candidate = /^http:\/\//i.test(trimmed)
    ? `https://${trimmed.slice(7)}`
    : /^https:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('El enlace de pago no tiene un formato válido.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('El enlace de pago debe comenzar con https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('El enlace de pago no debe incluir usuario ni contraseña.');
  }
  if (isDisallowedHostname(parsed.hostname)) {
    throw new Error('El enlace de pago debe apuntar a un dominio público válido (ej. https://paypal.me/...).');
  }
  return parsed.toString().slice(0, 300);
}

export function normalizePaymentQrUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^\/fb-img\/[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return normalizePaymentHttpsUrl(trimmed);
}

export function isSafePaymentHref(raw: string): boolean {
  if (!raw || !raw.startsWith('https://')) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return !isDisallowedHostname(parsed.hostname);
  } catch {
    return false;
  }
}

export function isSafePaymentQrSrc(raw: string): boolean {
  if (!raw) return false;
  if (/^\/fb-img\/[a-zA-Z0-9_-]+$/.test(raw)) return true;
  return isSafePaymentHref(raw);
}

export function hasPrimaryBankDetails(config: PaymentConfig): boolean {
  return Boolean(config.bankName.trim() && config.bankAccountNumber.trim().length >= 6);
}

export interface DisplayBankAccount {
  id: string;
  bankName: string;
  accountType: 'ahorros' | 'corriente';
  accountNumber: string;
  accountHolder: string;
  holderId: string;
  email: string;
  transferNote: string;
  isPrimary?: boolean;
}

export function buildAllBankAccounts(
  config: PaymentConfig,
  extraBanks: BankAccountEntry[] = [],
): DisplayBankAccount[] {
  const list: DisplayBankAccount[] = [];
  if (hasPrimaryBankDetails(config)) {
    list.push({
      id: '__primary__',
      bankName: config.bankName.trim(),
      accountType: config.bankAccountType,
      accountNumber: config.bankAccountNumber.trim(),
      accountHolder: config.bankAccountHolder.trim(),
      holderId: config.bankHolderId.trim(),
      email: config.bankEmail.trim(),
      transferNote: 'Transferencia directa o interbancaria.',
      isPrimary: true,
    });
  }
  for (const bank of extraBanks) {
    if (!bank.active) continue;
    if (!bank.bankName.trim() || bank.accountNumber.trim().length < 6) continue;
    list.push({
      id: bank.id,
      bankName: bank.bankName.trim(),
      accountType: bank.accountType,
      accountNumber: bank.accountNumber.trim(),
      accountHolder: bank.accountHolder.trim(),
      holderId: bank.holderId.trim(),
      email: bank.email.trim(),
      transferNote: bank.transferNote.trim(),
    });
  }
  return list;
}

export function hasConfiguredBankDetails(
  config: PaymentConfig,
  extraBanks: BankAccountEntry[] = [],
): boolean {
  return buildAllBankAccounts(config, extraBanks).length > 0;
}

export function hasConfiguredDeunaDetails(config: PaymentConfig): boolean {
  return Boolean(
    config.deunaPhone.trim().length >= 7 ||
      isSafePaymentHref(config.deunaLink) ||
      isSafePaymentQrSrc(config.deunaQrUrl),
  );
}

export function getEnabledPaymentMethods(
  config: PaymentConfig,
  extraBanks: BankAccountEntry[] = [],
): PaymentMethod[] {
  if (ONLY_BANK_TRANSFER_LIVE) {
    return ['transferencia'];
  }
  const list: PaymentMethod[] = [];
  if (config.deunaEnabled && hasConfiguredDeunaDetails(config)) {
    list.push('deuna');
  }
  if (config.bankTransferEnabled && hasConfiguredBankDetails(config, extraBanks)) {
    list.push('transferencia');
  }
  if (config.payphoneEnabled && isSafePaymentHref(config.payphoneLink)) {
    list.push('payphone');
  }
  if (config.paypalEnabled && isSafePaymentHref(config.paypalLink)) {
    list.push('paypal');
  }
  if (config.cardLinkEnabled && isSafePaymentHref(config.cardLinkUrl)) {
    list.push('tarjeta');
  }
  if (config.cashOnDeliveryEnabled) {
    list.push('contra_entrega');
  }
  // Safe fallback so checkout never shows an empty list
  if (list.length === 0) {
    return ['transferencia'];
  }
  return list;
}

export function countActiveDigitalMethods(
  config: PaymentConfig,
  extraBanks: BankAccountEntry[] = [],
): number {
  if (ONLY_BANK_TRANSFER_LIVE) {
    return config.bankTransferEnabled && hasConfiguredBankDetails(config, extraBanks) ? 1 : 0;
  }
  let count = 0;
  if (config.deunaEnabled && hasConfiguredDeunaDetails(config)) count++;
  if (config.bankTransferEnabled && hasConfiguredBankDetails(config, extraBanks)) count++;
  if (config.payphoneEnabled && isSafePaymentHref(config.payphoneLink)) count++;
  if (config.paypalEnabled && isSafePaymentHref(config.paypalLink)) count++;
  if (config.cardLinkEnabled && isSafePaymentHref(config.cardLinkUrl)) count++;
  return count;
}

export function findDuplicatePaymentReferences(
  orderPayments: Record<string, OrderPaymentRecord>,
): Set<string> {
  const refToOrderIds = new Map<string, string[]>();
  Object.values(orderPayments).forEach((rec) => {
    const normalized = rec.referenceCode.trim().toUpperCase();
    if (!normalized) return;
    const prev = refToOrderIds.get(normalized) ?? [];
    prev.push(rec.orderId);
    refToOrderIds.set(normalized, prev);
  });

  const duplicateOrderIds = new Set<string>();
  refToOrderIds.forEach((ids) => {
    if (ids.length > 1) {
      ids.forEach((id) => duplicateOrderIds.add(id));
    }
  });
  return duplicateOrderIds;
}

export function getPaymentDomainWarning(
  kind: 'deuna' | 'payphone' | 'paypal',
  rawUrl: string,
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();
    if (kind === 'paypal' && !host.endsWith('paypal.com') && !host.endsWith('paypal.me')) {
      return 'Aviso: este enlace no pertenece a paypal.com ni paypal.me. Verifica que sea tuyo.';
    }
    if (
      kind === 'payphone' &&
      !host.endsWith('ppls.me') &&
      !host.endsWith('payphone.app') &&
      !host.endsWith('payphonetodoesposible.com')
    ) {
      return 'Aviso: normalmente los links PayPhone usan ppls.me o payphone.app. Verifica el dominio.';
    }
    if (
      kind === 'deuna' &&
      !host.endsWith('deuna.app') &&
      !host.endsWith('pichincha.com') &&
      !host.endsWith('deuna.com.ec')
    ) {
      return 'Aviso: verifica que el enlace Deuna! pertenezca al dominio oficial de tu cuenta.';
    }
  } catch {
    return '';
  }
  return '';
}

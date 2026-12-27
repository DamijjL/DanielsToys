import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  LogIn,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  calculateShippingCost,
  evaluateCoupon,
  formatMxn,
  getEtaLabel,
  inferZoneFromPostalCode,
  PAYMENT_METHODS,
  SHIPPING_METHODS,
  SHIPPING_ZONES,
} from '../lib/shipping';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  formatWhatsAppDisplay,
} from '../lib/whatsapp';
import {
  getEnabledPaymentMethods,
  isDigitalPaymentMethod,
} from '../lib/payments';
import {
  BLUEPRINT_LIMITS,
  type BankAccountEntry,
  type CartItem,
  type Order,
  type OrderPaymentRecord,
  type PaymentConfig,
  type PaymentMethod,
  type ShippingAddress,
  type ShippingMethod,
  type ShippingZone,
  type StoreSettings,
} from '../types/store';
import { DigitalPaymentInstructions } from './DigitalPaymentInstructions';
import { ResilientImage } from './ResilientImage';
import { TermsModal } from './TermsModal';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  onUpdateQuantity: (itemId: string, quantity: number) => void;
  onRemoveItem: (itemId: string) => void;
  shippingZone: ShippingZone;
  shippingMethod: ShippingMethod;
  onChangeZone: (zone: ShippingZone) => void;
  onChangeMethod: (method: ShippingMethod) => void;
  user: User | null;
  savedAddress: ShippingAddress | null;
  onSignIn: () => Promise<void>;
  onSubmitOrder: (payload: {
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
  }) => Promise<Order>;
  onViewOrders: () => void;
  storeSettings: StoreSettings;
  paymentConfig: PaymentConfig;
  bankAccounts?: BankAccountEntry[];
  onSubmitPaymentProof: (payload: {
    order: Order;
    method: PaymentMethod;
    referenceCode: string;
    payerName: string;
    receiptNote: string;
  }) => Promise<OrderPaymentRecord>;
}

type DrawerStep = 'cart' | 'checkout' | 'receipt';

export function CartDrawer({
  open,
  onClose,
  items,
  onUpdateQuantity,
  onRemoveItem,
  shippingZone,
  shippingMethod,
  onChangeZone,
  onChangeMethod,
  user,
  savedAddress,
  onSignIn,
  onSubmitOrder,
  onViewOrders,
  storeSettings,
  paymentConfig,
  bankAccounts = [],
  onSubmitPaymentProof,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('cart');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ text: string; valid: boolean } | null>(null);

  const enabledPaymentMethods = getEnabledPaymentMethods(paymentConfig, bankAccounts);
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    () => enabledPaymentMethods[0] ?? 'contra_entrega',
  );
  const [saveAddress, setSaveAddress] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [confirmedPayment, setConfirmedPayment] = useState<OrderPaymentRecord | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    if (!enabledPaymentMethods.includes(paymentMethod)) {
      setPaymentMethod(enabledPaymentMethods[0] ?? 'contra_entrega');
    }
  }, [enabledPaymentMethods, paymentMethod]);

  useEffect(() => {
    if (!savedAddress) return;
    setRecipientName((prev) => prev || savedAddress.recipientName || user?.displayName || '');
    setPhone((prev) => prev || savedAddress.phone);
    setAddress((prev) => prev || savedAddress.address);
    setCity((prev) => prev || savedAddress.city);
    setStateName((prev) => prev || savedAddress.state);
    setPostalCode((prev) => prev || savedAddress.postalCode);
  }, [savedAddress, user?.displayName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open && items.length === 0 && step === 'checkout') {
      setStep('cart');
    }
  }, [open, items.length, step]);

  if (!open) return null;

  const subtotal = items.reduce((sum, it) => sum + it.unitPriceMxn * it.quantity, 0);
  const couponEval = appliedCoupon
    ? evaluateCoupon(appliedCoupon, subtotal)
    : { code: '', discount: 0, message: '', valid: false };
  const discount = couponEval.valid ? couponEval.discount : 0;
  const netSubtotal = Math.max(0, subtotal - discount);
  const shippingCost = items.length > 0 ? calculateShippingCost(shippingZone, shippingMethod, netSubtotal) : 0;
  const total = Math.max(0, netSubtotal + shippingCost);

  const handleApplyCoupon = () => {
    const res = evaluateCoupon(couponInput, subtotal);
    if (!couponInput.trim()) {
      setAppliedCoupon('');
      setCouponFeedback(null);
      return;
    }
    if (res.valid) {
      setAppliedCoupon(res.code);
      setCouponFeedback({ text: res.message, valid: true });
    } else {
      setAppliedCoupon('');
      setCouponFeedback({ text: res.message, valid: false });
    }
  };

  const handleClose = () => {
    if (step === 'receipt') {
      setStep('cart');
      setConfirmedOrder(null);
      setConfirmedPayment(null);
      setAcceptedTerms(false);
    }
    setTermsOpen(false);
    setErrorMsg('');
    onClose();
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSigningIn(true);
    try {
      await onSignIn();
    } catch {
      setErrorMsg('No se pudo iniciar sesión con Google. Intenta de nuevo.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!user) {
      setErrorMsg('Inicia sesión con Google para guardar y rastrear tu pedido.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg(
        'Lee el aviso sobre comprobantes y acepta los Términos y Condiciones para confirmar tu pedido.',
      );
      return;
    }
    setSubmitting(true);
    try {
      const order = await onSubmitOrder({
        subtotalMxn: subtotal,
        shippingCostMxn: shippingCost,
        discountMxn: discount,
        totalMxn: total,
        couponCode: couponEval.valid ? couponEval.code : '',
        shippingMethod,
        shippingZone,
        paymentMethod,
        recipientName,
        phone,
        address,
        city,
        state: stateName,
        postalCode,
        notes,
        saveAddress: savedAddress?.locked ? false : saveAddress,
      });
      setConfirmedOrder(order);
      setAppliedCoupon('');
      setCouponInput('');
      setCouponFeedback(null);
      setNotes('');
      setAcceptedTerms(false);
      setStep('receipt');
    } catch (err) {
      setErrorMsg(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No pudimos registrar el pedido. Revisa los datos e intenta de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#020c21]/70 backdrop-blur-xs"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Carrito de compras y envío"
    >
      <div
        className="w-full max-w-full sm:max-w-lg xl:max-w-xl h-full bg-[#0a275e] text-[#eef7ff] border-l border-[#245ebd] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1e50ab] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('cart');
                }}
                aria-label="Volver al carrito"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#b0d9ff] hover:bg-[#133c87] hover:text-[#eef7ff] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-lg font-bold text-[#eef7ff] truncate">
              {step === 'cart'
                ? `Tu carrito (${items.reduce((a, b) => a + b.quantity, 0)})`
                : step === 'checkout'
                  ? 'Datos de envío y pago'
                  : 'Pedido confirmado'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar panel de carrito"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#b0d9ff] hover:bg-[#133c87] hover:text-[#eef7ff] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: CART */}
        {step === 'cart' && (
          <>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <ShoppingBag className="w-11 h-11 text-[#45a4f0] mb-3" strokeWidth={1.5} />
                  <p className="font-display text-lg font-semibold text-[#eef7ff] mb-1">
                    Tu carrito está vacío
                  </p>
                  <p className="text-sm text-[#a1d0f8] max-w-xs mb-6">
                    Explora el catálogo y agrega tus figuras favoritas para calcular tu envío.
                  </p>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-5 py-2.5 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-sm font-semibold cursor-pointer"
                  >
                    Ver figuras
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#1d4da6]">
                  {items.map((item) => (
                    <li key={item.id} className="py-4 flex gap-3.5">
                      <div className="figure-stage w-20 h-16 rounded-lg overflow-hidden border border-[#2864c4] shrink-0">
                        <ResilientImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover brightness-[1.04]"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#eef7ff] leading-snug line-clamp-2">
                            {item.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label={`Quitar ${item.name}`}
                            className="p-1 text-[#96c9f7] hover:text-[#ff8f8f] transition-colors shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-xs text-[#96c9f7] mt-0.5">
                          {item.variant === 'protector'
                            ? 'Con protector acrílico'
                            : 'Caja sellada estándar'}
                        </p>

                        <div className="mt-2.5 flex items-center justify-between gap-3">
                          <div className="inline-flex items-center border border-[#2660bd] bg-[#08204f] rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                              aria-label="Restar uno"
                              className="w-8 h-8 flex items-center justify-center text-[#d4efff] hover:bg-[#123a85] cursor-pointer rounded-l-lg"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold tabular-nums text-[#eef7ff]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={item.quantity >= BLUEPRINT_LIMITS.maxCartQty}
                              onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                              aria-label="Sumar uno"
                              className="w-8 h-8 flex items-center justify-center text-[#d4efff] hover:bg-[#123a85] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed rounded-r-lg"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="text-sm font-bold text-[#5cd1ff] tabular-nums">
                            {formatMxn(item.unitPriceMxn * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-[#1e50ab] bg-[#08204f] px-5 py-4 space-y-4 shrink-0">
                {/* Coupon Input */}
                <div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Código de cupón (ej. DANIELS10)"
                      maxLength={BLUEPRINT_LIMITS.couponMax}
                      aria-label="Código de cupón"
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-[#2660bd] bg-[#0c2d6e] text-xs font-mono uppercase text-[#eef7ff] placeholder:normal-case placeholder:font-sans placeholder:text-[#82b9eb]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="px-3.5 h-10 rounded-lg border border-[#2b6ad1] bg-[#113882] hover:bg-[#174ba8] text-xs font-semibold text-[#eef7ff] cursor-pointer whitespace-nowrap"
                    >
                      Aplicar
                    </button>
                  </div>
                  {couponFeedback && (
                    <p
                      className={`text-[11px] mt-1 ${
                        couponFeedback.valid ? 'text-[#7ef0a6]' : 'text-[#ff8f8f]'
                      }`}
                    >
                      {couponFeedback.text}
                    </p>
                  )}
                </div>

                {/* Totals */}
                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-[#b0d9ff]">
                    <dt>Subtotal</dt>
                    <dd className="tabular-nums font-medium text-[#eef7ff]">
                      {formatMxn(subtotal)}
                    </dd>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#7ef0a6]">
                      <dt>Descuento ({appliedCoupon})</dt>
                      <dd className="tabular-nums font-medium">−{formatMxn(discount)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between text-[#b0d9ff]">
                    <dt>
                      Envío ({SHIPPING_METHODS[shippingMethod].label.replace('Envío ', '')})
                    </dt>
                    <dd className="tabular-nums font-medium text-[#eef7ff]">
                      {shippingCost === 0 ? 'Sin costo' : formatMxn(shippingCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#1d4da6] text-base font-bold text-[#ff5cae]">
                    <dt className="text-[#eef7ff]">Total estimado</dt>
                    <dd className="tabular-nums">{formatMxn(total)}</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="w-full h-12 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-bold transition-colors cursor-pointer shadow-md shadow-[#d90b74]/30"
                >
                  Continuar al envío · {formatMxn(total)}
                </button>
              </div>
            )}
          </>
        )}

        {/* STEP 2: CHECKOUT */}
        {step === 'checkout' && (
          <form onSubmit={handlePlaceOrder} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {!user && (
                <div className="p-4 rounded-xl bg-[#103882] border border-[#2c6cd1] space-y-3">
                  <p className="text-sm font-semibold text-[#eef7ff]">
                    Inicia sesión para registrar tu pedido en Firebase
                  </p>
                  <p className="text-xs text-[#c7e7ff] leading-relaxed">
                    Tu carrito y tus datos quedan guardados para que puedas rastrear tu envío en cualquier dispositivo.
                  </p>
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleGoogleSignIn}
                    className="inline-flex items-center justify-center gap-2 w-full h-10 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    <span>Continuar con Google</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-[#3b171c] border border-[#a63a3a] text-xs text-[#ffa3a3]"
                >
                  {errorMsg}
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[#5cd1ff] uppercase tracking-wider">
                  1. Destinatario y dirección
                </h3>

                <div>
                  <label htmlFor="co-name" className="block text-xs font-medium text-[#d4efff] mb-1">
                    Nombre completo *
                  </label>
                  <input
                    id="co-name"
                    type="text"
                    required
                    minLength={BLUEPRINT_LIMITS.recipientNameMin}
                    maxLength={BLUEPRINT_LIMITS.recipientNameMax}
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Ej. Daniel Ramírez López"
                    className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="co-phone" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Teléfono / WhatsApp *
                    </label>
                    <input
                      id="co-phone"
                      type="tel"
                      required
                      minLength={BLUEPRINT_LIMITS.phoneMin}
                      maxLength={BLUEPRINT_LIMITS.phoneMax}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="099 123 4567"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div>
                    <label htmlFor="co-cp" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Código postal *
                    </label>
                    <input
                      id="co-cp"
                      type="text"
                      inputMode="numeric"
                      required
                      pattern="[0-9]{4,10}"
                      maxLength={10}
                      value={postalCode}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 10);
                        setPostalCode(clean);
                        if (clean.length >= 2) {
                          const inferred = inferZoneFromPostalCode(clean);
                          if (inferred) onChangeZone(inferred);
                        }
                      }}
                      placeholder="170150"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="co-addr" className="block text-xs font-medium text-[#d4efff] mb-1">
                    Calle principal, secundaria y sector *
                  </label>
                  <input
                    id="co-addr"
                    type="text"
                    required
                    minLength={BLUEPRINT_LIMITS.addressMin}
                    maxLength={BLUEPRINT_LIMITS.addressMax}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Av. Amazonas N24-120 y Colón, La Mariscal"
                    className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="co-city" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Ciudad *
                    </label>
                    <input
                      id="co-city"
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.cityMin}
                      maxLength={BLUEPRINT_LIMITS.cityMax}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Quito"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div>
                    <label htmlFor="co-state" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Provincia *
                    </label>
                    <input
                      id="co-state"
                      type="text"
                      required
                      minLength={BLUEPRINT_LIMITS.stateMin}
                      maxLength={BLUEPRINT_LIMITS.stateMax}
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="Pichincha"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                </div>

                {savedAddress?.locked ? (
                  <p className="text-xs text-[#96c9f7] pt-1">
                    Tu dirección guardada en la cuenta está protegida (solo desarrolladores pueden cambiarla). Este pedido usará los datos de arriba.
                  </p>
                ) : (
                  <label className="flex items-center gap-2 text-xs text-[#b0d9ff] pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(e) => setSaveAddress(e.target.checked)}
                      className="accent-[#38bdf8]"
                    />
                    <span>Guardar y proteger esta dirección en mi cuenta</span>
                  </label>
                )}
              </div>

              {/* Shipping Option */}
              <div className="space-y-2.5 pt-2 border-t border-[#1d4da6]">
                <h3 className="text-xs font-bold text-[#5cd1ff] uppercase tracking-wider">
                  2. Zona y método de envío
                </h3>
                <select
                  value={shippingZone}
                  onChange={(e) => onChangeZone(e.target.value as ShippingZone)}
                  aria-label="Zona de envío"
                  className="w-full h-10 px-3 rounded-lg border border-[#2660bd] text-sm bg-[#061c45] text-[#eef7ff]"
                >
                  {(Object.keys(SHIPPING_ZONES) as ShippingZone[]).map((z) => (
                    <option key={z} value={z}>
                      {SHIPPING_ZONES[z].label}
                    </option>
                  ))}
                </select>
                <div className="space-y-2">
                  {(Object.keys(SHIPPING_METHODS) as ShippingMethod[]).map((mKey) => {
                    const cost = calculateShippingCost(shippingZone, mKey, netSubtotal);
                    return (
                      <label
                        key={mKey}
                        className={`flex items-start justify-between gap-3 p-3 rounded-lg border text-xs cursor-pointer ${
                          shippingMethod === mKey
                            ? 'border-[#5cd1ff] bg-[#144091]'
                            : 'border-[#2359b3] bg-[#08204f]'
                        }`}
                      >
                        <span className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="shippingMethod"
                            checked={shippingMethod === mKey}
                            onChange={() => onChangeMethod(mKey)}
                            className="mt-0.5 accent-[#38bdf8]"
                          />
                          <span>
                            <strong className="block text-[#eef7ff]">
                              {SHIPPING_METHODS[mKey].label}
                            </strong>
                            <span className="text-[#a1d0f8]">
                              {getEtaLabel(shippingZone, mKey)}
                            </span>
                          </span>
                        </span>
                        <span className="font-bold text-[#5cd1ff] tabular-nums whitespace-nowrap">
                          {cost === 0 ? 'Sin costo' : formatMxn(cost)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2.5 pt-2 border-t border-[#1d4da6]">
                <h3 className="text-xs font-bold text-[#5cd1ff] uppercase tracking-wider">
                  3. Forma de pago
                </h3>
                {enabledPaymentMethods.map((pKey) => (
                  <label
                    key={pKey}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs cursor-pointer ${
                      paymentMethod === pKey
                        ? 'border-[#5cd1ff] bg-[#144091]'
                        : 'border-[#2359b3] bg-[#08204f]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === pKey}
                      onChange={() => setPaymentMethod(pKey)}
                      className="mt-0.5 accent-[#38bdf8]"
                    />
                    <span>
                      <strong className="block text-[#eef7ff]">
                        {PAYMENT_METHODS[pKey].label}
                      </strong>
                      <span className="text-[#a1d0f8]">{PAYMENT_METHODS[pKey].detail}</span>
                    </span>
                  </label>
                ))}
              </div>

              <div>
                <label htmlFor="co-notes" className="block text-xs font-medium text-[#d4efff] mb-1">
                  Referencias o notas de entrega (opcional)
                </label>
                <textarea
                  id="co-notes"
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.notesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Portón azul, horario preferido, etc."
                  className="w-full p-2.5 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] resize-none"
                />
              </div>

              {/* Aviso obligatorio previo a Términos y Condiciones */}
              <div className="rounded-xl border border-[#f59e0b]/75 bg-[#2b1d05] p-3.5 flex items-start gap-2.5 text-xs text-[#ffe6a7]">
                <Camera className="w-4 h-4 text-[#fbbf24] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-[#fde68a]">
                    Aviso importante antes de comprar
                  </p>
                  <p className="leading-relaxed">
                    <strong>Guarda capturas de pantalla de tus comprobantes de pago</strong>{' '}
                    (Deuna!, transferencia, PayPhone, PayPal o recibo de tarjeta), el{' '}
                    <strong>número de referencia / transacción</strong> y tu{' '}
                    <strong>código de pedido</strong>. Verifica tus datos de envío antes de
                    confirmar y, al recibir tu paquete, graba un video corto abriendo la caja para
                    respaldar cualquier reclamo.
                  </p>
                </div>
              </div>

              {/* Aceptación obligatoria de Términos y Condiciones */}
              <div className="rounded-xl border border-[#2864c4] bg-[#08204f] p-3.5 space-y-2">
                <label className="flex items-start gap-2.5 text-xs text-[#e0f2fe] cursor-pointer leading-relaxed">
                  <input
                    id="co-terms"
                    type="checkbox"
                    required
                    checked={acceptedTerms}
                    onChange={(e) => {
                      setAcceptedTerms(e.target.checked);
                      if (e.target.checked && errorMsg) setErrorMsg('');
                    }}
                    className="mt-0.5 w-4 h-4 accent-[#d90b74] shrink-0 cursor-pointer"
                  />
                  <span>
                    Confirmo que leí el aviso para guardar mis comprobantes y{' '}
                    <strong className="text-white">acepto los Términos y Condiciones</strong> de
                    compra y envío.
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#5cd1ff] hover:text-white underline underline-offset-2 pl-6 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Leer Términos y Condiciones completos</span>
                </button>
              </div>
            </div>

            <div className="border-t border-[#1e50ab] bg-[#08204f] px-5 py-4 space-y-3 shrink-0">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#b0d9ff]">
                  Total a pagar ({items.reduce((a, b) => a + b.quantity, 0)} pzas.)
                </span>
                <span className="text-lg font-bold text-[#5cd1ff] tabular-nums">
                  {formatMxn(total)}
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting || !user || !acceptedTerms}
                className="w-full h-12 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] disabled:bg-[#0e3170] disabled:text-[#6ea0d4] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed shadow-md shadow-[#d90b74]/30"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting ? 'Registrando pedido...' : `Confirmar pedido · ${formatMxn(total)}`}
                </span>
              </button>
              {user && !acceptedTerms && (
                <p className="text-[11px] text-center text-[#fbbf24]">
                  Marca la casilla de Términos y Condiciones para habilitar tu compra.
                </p>
              )}
            </div>
          </form>
        )}

        {/* STEP 3: RECEIPT */}
        {step === 'receipt' && confirmedOrder && (
          <div className="flex-1 overflow-y-auto px-6 py-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="text-center">
                <div className="w-12 h-12 rounded-full bg-[#0b3a36] border border-[#1f7a68] text-[#7ef0a6] flex items-center justify-center mx-auto mb-3">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <p className="font-mono text-xs font-semibold text-[#5cd1ff] mb-1">
                  Pedido #{confirmedOrder.orderCode}
                </p>
                <h3 className="font-display text-2xl font-bold text-[#eef7ff] mb-1.5">
                  Confirmado — Preparando envío
                </h3>
                <p className="text-sm text-[#b0d9ff]">
                  Tu pedido fue notificado al equipo de {storeSettings.ownerName}. Para asegurar la reserva, coordina directamente con el dueño.
                </p>
              </div>

              <div className="bg-[#08204f] border border-[#2256b0] rounded-xl p-4 text-xs space-y-2.5">
                <div>
                  <span className="text-[#8bc3f5] block">Figuras</span>
                  <span className="font-medium text-[#eef7ff]">{confirmedOrder.itemsSummary}</span>
                </div>
                <div>
                  <span className="text-[#8bc3f5] block">Dirección de entrega</span>
                  <span className="font-medium text-[#eef7ff]">
                    {confirmedOrder.recipientName} · {confirmedOrder.address}, {confirmedOrder.city},{' '}
                    {confirmedOrder.state} C.P. {confirmedOrder.postalCode}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#1d4da6]">
                  <span className="text-[#8bc3f5]">Forma de pago</span>
                  <span className="font-medium text-[#eef7ff]">
                    {PAYMENT_METHODS[confirmedOrder.paymentMethod].label}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8bc3f5]">Envío</span>
                  <span className="font-medium text-[#eef7ff] tabular-nums">
                    {confirmedOrder.shippingCostMxn === 0
                      ? 'Sin costo'
                      : formatMxn(confirmedOrder.shippingCostMxn)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#1d4da6] text-sm font-bold text-[#5cd1ff]">
                  <span className="text-[#eef7ff]">Total</span>
                  <span className="tabular-nums">{formatMxn(confirmedOrder.totalMxn)}</span>
                </div>
              </div>

              {isDigitalPaymentMethod(confirmedOrder.paymentMethod) && (
                <DigitalPaymentInstructions
                  order={confirmedOrder}
                  paymentConfig={paymentConfig}
                  bankAccounts={bankAccounts}
                  paymentRecord={confirmedPayment}
                  onSubmitProof={async (payload) => {
                    const saved = await onSubmitPaymentProof(payload);
                    setConfirmedPayment(saved);
                    return saved;
                  }}
                />
              )}

              {(() => {
                const summaryText = buildOrderWhatsAppMessage({
                  orderCode: confirmedOrder.orderCode,
                  itemsSummary: confirmedOrder.itemsSummary,
                  totalFormatted: formatMxn(confirmedOrder.totalMxn),
                  recipientName: confirmedOrder.recipientName,
                  city: confirmedOrder.city,
                  state: confirmedOrder.state,
                });
                const ownerWaUrl = buildWhatsAppUrl(storeSettings.whatsappPhone, summaryText);
                const formattedPhone = formatWhatsAppDisplay(storeSettings.whatsappPhone);
                return (
                  <div className="bg-[#08204f] border border-[#2864c4] rounded-xl p-4 text-xs space-y-2.5">
                    <p className="font-semibold text-[#eef7ff] flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4 text-[#5cd1ff]" />
                      <span>Confirmar reserva con el dueño</span>
                    </p>
                    <p className="text-[#a1d0f8] leading-relaxed">
                      {ownerWaUrl
                        ? `Envía tu código #${confirmedOrder.orderCode} por WhatsApp a ${storeSettings.ownerName} (${formattedPhone}) para separar tus figuras.`
                        : `El WhatsApp directo del dueño se publicará muy pronto. Tu pedido #${confirmedOrder.orderCode} ya llegó en alerta a los desarrolladores y te contactaremos al ${confirmedOrder.phone}.`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {ownerWaUrl && (
                        <a
                          href={ownerWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-lg bg-[#0b4a3f] hover:bg-[#106354] border border-[#1f8a73] text-[#9bf5d1] font-semibold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Enviar por WhatsApp</span>
                          <ExternalLink className="w-3 h-3 opacity-80" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(summaryText);
                          setCopiedSummary(true);
                          window.setTimeout(() => setCopiedSummary(false), 1800);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 h-9 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-[#d4efff] font-semibold cursor-pointer"
                      >
                        {copiedSummary ? (
                          <Check className="w-3.5 h-3.5 text-[#7ef0a6]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#5cd1ff]" />
                        )}
                        <span>{copiedSummary ? 'Copiado' : 'Copiar resumen'}</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="pt-6 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onViewOrders();
                }}
                className="w-full h-11 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-sm font-semibold cursor-pointer"
              >
                Rastrear en Mis pedidos
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="w-full h-11 rounded-lg border border-[#2864c4] bg-[#08204f] hover:bg-[#113882] text-[#eef7ff] text-sm font-semibold cursor-pointer"
              >
                Seguir explorando
              </button>
            </div>
          </div>
        )}
      </div>

      <TermsModal
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        onAccept={() => setAcceptedTerms(true)}
        ownerName={storeSettings.ownerName}
      />
    </div>
  );
}

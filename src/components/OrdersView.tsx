import { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  LogIn,
  Package,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { fetchOrderItems } from '../lib/firestoreService';
import {
  formatDateTimeEs,
  formatMxn,
  ORDER_STATUS_META,
  ORDER_TIMELINE_STEPS,
  PAYMENT_METHODS,
  SHIPPING_METHODS,
} from '../lib/shipping';
import {
  isDigitalPaymentMethod,
  ORDER_PAYMENT_STATUS_META,
} from '../lib/payments';
import type {
  BankAccountEntry,
  Order,
  OrderItem,
  OrderPaymentRecord,
  PaymentConfig,
  PaymentMethod,
} from '../types/store';
import { DigitalPaymentInstructions } from './DigitalPaymentInstructions';
import { ResilientImage } from './ResilientImage';

interface OrdersViewProps {
  user: User | null;
  orders: Order[];
  orderPayments: Record<string, OrderPaymentRecord>;
  paymentConfig: PaymentConfig;
  bankAccounts?: BankAccountEntry[];
  loading: boolean;
  onRefresh: () => void;
  onSignIn: () => Promise<void>;
  onCancelOrder: (orderId: string) => Promise<void>;
  onSubmitPaymentProof: (payload: {
    order: Order;
    method: PaymentMethod;
    referenceCode: string;
    payerName: string;
    receiptNote: string;
  }) => Promise<OrderPaymentRecord>;
  onExploreCatalog: () => void;
}

export function OrdersView({
  user,
  orders,
  orderPayments,
  paymentConfig,
  bankAccounts = [],
  loading,
  onRefresh,
  onSignIn,
  onCancelOrder,
  onSubmitPaymentProof,
  onExploreCatalog,
}: OrdersViewProps) {
  const [searchCode, setSearchCode] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [itemsCache, setItemsCache] = useState<Record<string, OrderItem[]>>({});
  const [loadingItemsId, setLoadingItemsId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const toggleExpand = async (order: Order) => {
    if (expandedId === order.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(order.id);
    if (!itemsCache[order.id] && user) {
      setLoadingItemsId(order.id);
      try {
        const list = await fetchOrderItems(order.id, user.uid, false);
        setItemsCache((prev) => ({ ...prev, [order.id]: list }));
      } finally {
        setLoadingItemsId(null);
      }
    }
  };

  const handleCopy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedCode(text);
    window.setTimeout(() => setCopiedCode(null), 1500);
  };

  const handleConfirmCancel = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      await onCancelOrder(orderId);
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  };

  const filtered = orders.filter((o) => {
    const q = searchCode.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderCode.toLowerCase().includes(q) ||
      o.trackingCode.toLowerCase().includes(q) ||
      o.itemsSummary.toLowerCase().includes(q)
    );
  });

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1e4fa8]">
        <div>
          <p className="text-xs font-semibold text-[#5cd1ff] tracking-wide mb-1.5">
            Rastreo en tiempo real
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#eef7ff] tracking-tight">
            Mis pedidos y envíos
          </h1>
        </div>

        {user && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-xs font-semibold text-[#eef7ff] cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
        )}
      </div>

      {!user ? (
        <div className="mt-10 bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-8 sm:p-12 text-center">
          <Package className="w-10 h-10 text-[#5cd1ff] mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-bold text-[#eef7ff] mb-2">
            Inicia sesión para consultar tus pedidos
          </h2>
          <p className="text-sm text-[#b0d9ff] max-w-md mx-auto mb-6">
            Por seguridad, tus comprobantes, direcciones y números de guía solo son visibles desde tu cuenta verificada.
          </p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-sm font-bold cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Iniciar sesión con Google</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {orders.length > 0 && (
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#85bbed]" />
              <input
                type="search"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Filtrar por código DT-XXXX, guía o figura..."
                aria-label="Filtrar pedidos"
                className="w-full h-11 pl-10 pr-4 rounded-lg border border-[#245ebd] bg-[#0c2d6e] text-sm text-[#eef7ff] placeholder:text-[#85bbed]"
              />
            </div>
          )}

          {loading ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-[#a1d0f8]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Cargando historial de pedidos...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#eef7ff] mb-1">
                {orders.length === 0 ? 'Aún no tienes pedidos registrados' : 'Sin coincidencias'}
              </p>
              <p className="text-sm text-[#a1d0f8] mb-5">
                {orders.length === 0
                  ? 'Cuando confirmes una compra en el carrito aparecerá aquí con su guía y progreso.'
                  : 'Revisa el código ingresado o borra el filtro.'}
              </p>
              {orders.length === 0 && (
                <button
                  type="button"
                  onClick={onExploreCatalog}
                  className="px-5 py-2.5 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-sm font-semibold cursor-pointer"
                >
                  Explorar catálogo
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((order) => {
                const meta = ORDER_STATUS_META[order.status];
                const isExpanded = expandedId === order.id;
                const loadedItems = itemsCache[order.id];

                return (
                  <article
                    key={order.id}
                    className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl overflow-hidden"
                  >
                    <div className="p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span className="font-mono font-semibold text-[#eef7ff]">
                              #{order.orderCode}
                            </span>
                            <span aria-hidden="true" className="text-[#4285cf]">·</span>
                            <span className={`font-semibold ${meta.textClass}`}>
                              {meta.label}
                            </span>
                            <span aria-hidden="true" className="text-[#4285cf]">·</span>
                            <span className="text-[#96c9f7]">
                              {formatDateTimeEs(order.createdAtMs)}
                            </span>
                            {isDigitalPaymentMethod(order.paymentMethod) && (() => {
                              const rec = orderPayments[order.id];
                              const pMeta = rec
                                ? ORDER_PAYMENT_STATUS_META[rec.status]
                                : ORDER_PAYMENT_STATUS_META.pending_payment;
                              return (
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${pMeta.badgeClass}`}
                                >
                                  {pMeta.label}
                                </span>
                              );
                            })()}
                          </div>
                          <p className="text-sm font-medium text-[#eef7ff] line-clamp-2">
                            {order.itemsSummary}
                          </p>
                          <p className="text-xs text-[#a1d0f8]">{meta.description}</p>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-lg font-bold text-[#5cd1ff] tabular-nums">
                            {formatMxn(order.totalMxn)}
                          </p>
                          <p className="text-xs text-[#96c9f7] tabular-nums">
                            {order.itemCount} {order.itemCount === 1 ? 'pieza' : 'piezas'}
                          </p>
                        </div>
                      </div>

                      {/* Shipment Progress Bar */}
                      {order.status !== 'cancelled' && (
                        <div className="mt-5 pt-4 border-t border-[#1d4da6]">
                          <div className="grid grid-cols-4 gap-2">
                            {ORDER_TIMELINE_STEPS.map((st, idx) => {
                              const done = idx <= meta.stepIndex;
                              return (
                                <div key={st.key} className="space-y-1.5">
                                  <div
                                    className={`h-1.5 rounded-full ${
                                      done ? 'bg-[#5cd1ff]' : 'bg-[#153f8a]'
                                    }`}
                                  />
                                  <span
                                    className={`block text-[11px] truncate ${
                                      done
                                        ? 'font-semibold text-[#eef7ff]'
                                        : 'text-[#77acde]'
                                    }`}
                                  >
                                    {st.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Footer Row Actions */}
                      <div className="mt-4 pt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-3 text-[#b0d9ff]">
                          <span>{SHIPPING_METHODS[order.shippingMethod].label}</span>
                          {order.trackingCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(order.trackingCode)}
                                className="inline-flex items-center gap-1 font-mono font-semibold text-[#5cd1ff] hover:underline cursor-pointer"
                              >
                                <span>Guía: {order.trackingCode}</span>
                                {copiedCode === order.trackingCode ? (
                                  <Check className="w-3.5 h-3.5 text-[#7ef0a6]" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          {order.status === 'pending' && confirmCancelId !== order.id && (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(order.id)}
                              className="text-[#ff8f8f] hover:underline font-medium cursor-pointer"
                            >
                              Cancelar pedido
                            </button>
                          )}
                          {confirmCancelId === order.id && (
                            <span className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={cancellingId === order.id}
                                onClick={() => void handleConfirmCancel(order.id)}
                                className="px-2.5 py-1 rounded bg-[#b53636] text-[#eef7ff] font-semibold cursor-pointer"
                              >
                                {cancellingId === order.id ? 'Cancelando...' : 'Sí, cancelar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="text-[#b0d9ff] hover:text-[#eef7ff] cursor-pointer"
                              >
                                No
                              </button>
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => void toggleExpand(order)}
                            className="inline-flex items-center gap-1 font-semibold text-[#d4efff] hover:text-[#5cd1ff] cursor-pointer"
                          >
                            <span>{isExpanded ? 'Ocultar detalle' : 'Ver detalle'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="bg-[#08204f] border-t border-[#1d4da6] px-5 sm:px-6 py-5 space-y-4">
                        {loadingItemsId === order.id ? (
                          <div className="flex items-center gap-2 text-xs text-[#a1d0f8]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Cargando artículos del pedido...</span>
                          </div>
                        ) : loadedItems && loadedItems.length > 0 ? (
                          <ul className="divide-y divide-[#164391]">
                            {loadedItems.map((it) => (
                              <li key={it.id} className="py-2.5 flex items-center gap-3">
                                <div className="figure-stage w-14 h-11 rounded overflow-hidden shrink-0">
                                  <ResilientImage
                                    src={it.imageUrl}
                                    alt={it.name}
                                    className="w-full h-full object-cover brightness-[1.04]"
                                  />
                                </div>
                                <div className="flex-1 min-w-0 text-xs">
                                  <p className="font-semibold text-[#eef7ff] truncate">{it.name}</p>
                                  <p className="text-[#96c9f7]">
                                    {it.quantity} × {formatMxn(it.unitPriceMxn)} ·{' '}
                                    {it.variant === 'protector'
                                      ? 'Con protector acrílico'
                                      : 'Caja estándar'}
                                  </p>
                                </div>
                                <span className="text-xs font-bold text-[#5cd1ff] tabular-nums">
                                  {formatMxn(it.lineTotalMxn)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#164391] text-xs text-[#c7e7ff]">
                          <div>
                            <p className="font-semibold text-[#5cd1ff] mb-1">Entrega</p>
                            <p>{order.recipientName}</p>
                            <p>{order.address}</p>
                            <p>
                              {order.city}, {order.state} · C.P.{' '}
                              <span className="font-mono">{order.postalCode}</span>
                            </p>
                            <p>Tel: {order.phone}</p>
                          </div>
                          <div className="space-y-1">
                            <p className="font-semibold text-[#5cd1ff] mb-1">Resumen de pago</p>
                            <p>{PAYMENT_METHODS[order.paymentMethod].label}</p>
                            <p className="tabular-nums">
                              Subtotal: {formatMxn(order.subtotalMxn)}
                            </p>
                            {order.discountMxn > 0 && (
                              <p className="text-[#7ef0a6] tabular-nums">
                                Descuento ({order.couponCode}): −{formatMxn(order.discountMxn)}
                              </p>
                            )}
                            <p className="tabular-nums">
                              Envío:{' '}
                              {order.shippingCostMxn === 0
                                ? 'Gratis'
                                : formatMxn(order.shippingCostMxn)}
                            </p>
                            {order.notes && (
                              <p className="pt-1 text-[#96c9f7]">Nota: {order.notes}</p>
                            )}
                          </div>
                        </div>

                        {isDigitalPaymentMethod(order.paymentMethod) && order.status !== 'cancelled' && (
                          <DigitalPaymentInstructions
                            order={order}
                            paymentConfig={paymentConfig}
                            bankAccounts={bankAccounts}
                            paymentRecord={orderPayments[order.id] ?? null}
                            onSubmitProof={onSubmitPaymentProof}
                            compact
                          />
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

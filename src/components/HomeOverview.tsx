import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  LayoutGrid,
  Loader2,
  LogIn,
  MessageCircle,
  Package,
  ShieldCheck,
  Truck,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { formatMxn } from '../lib/shipping';
import {
  buildReservationWhatsAppMessage,
  buildWhatsAppUrl,
  formatWhatsAppDisplay,
} from '../lib/whatsapp';
import {
  BLUEPRINT_LIMITS,
  type ActiveTab,
  type Product,
  type ProductVariant,
  type ShippingAddress,
  type StoreSettings,
} from '../types/store';

interface HomeOverviewProps {
  products: Product[];
  catalogCount: number;
  ordersCount: number;
  wishlistCount: number;
  isSignedIn: boolean;
  onNavigate: (tab: ActiveTab) => void;
  storeSettings: StoreSettings;
  user: User | null;
  savedAddress: ShippingAddress | null;
  onSignIn: () => Promise<void>;
  onReserveProduct: (payload: {
    product: Product;
    variant: ProductVariant;
    quantity: number;
    totalUsd: number;
    customerName: string;
    customerPhone: string;
    note: string;
  }) => Promise<void>;
}

export function HomeOverview({
  products,
  catalogCount,
  ordersCount,
  wishlistCount,
  isSignedIn,
  onNavigate,
  storeSettings,
  user,
  savedAddress,
  onSignIn,
  onReserveProduct,
}: HomeOverviewProps) {
  const [reserveOpen, setReserveOpen] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reserveName, setReserveName] = useState('');
  const [reservePhone, setReservePhone] = useState('');
  const [reserveNote, setReserveNote] = useState('');
  const [reserving, setReserving] = useState(false);
  const [reserveSent, setReserveSent] = useState(false);
  const [reserveError, setReserveError] = useState('');

  useEffect(() => {
    if (!selectedId && products.length > 0) {
      setSelectedId(products[0].id);
    }
  }, [products, selectedId]);

  useEffect(() => {
    if (!user) return;
    setReserveName((prev) => prev || savedAddress?.recipientName || user.displayName || '');
    setReservePhone((prev) => prev || savedAddress?.phone || '');
  }, [user, savedAddress]);

  const selectedProduct = products.find((p) => p.id === selectedId) ?? products[0] ?? null;
  const totalUsd = selectedProduct ? selectedProduct.priceMxn * quantity : 0;
  const waMessage = selectedProduct
    ? buildReservationWhatsAppMessage({
        productName: selectedProduct.name,
        sku: selectedProduct.sku,
        quantity,
        variantLabel: 'Caja sellada estándar',
        totalFormatted: formatMxn(totalUsd),
        customerName: reserveName || user?.displayName || undefined,
        note: reserveNote || undefined,
      })
    : `Hola ${storeSettings.ownerName}, quiero reservar una figura del catálogo.`;
  const ownerWaUrl = buildWhatsAppUrl(storeSettings.whatsappPhone, waMessage);
  const formattedOwnerPhone = formatWhatsAppDisplay(storeSettings.whatsappPhone);

  const handleReserveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setReserveError('');
    if (!user) {
      setReserveError('Inicia sesión con Google para enviar tu aviso de reserva.');
      return;
    }
    if (!selectedProduct) {
      setReserveError('Selecciona una figura del catálogo.');
      return;
    }
    const cleanName = reserveName.trim();
    const cleanPhone = reservePhone.trim();
    if (cleanName.length < 2) {
      setReserveError('Escribe tu nombre para registrar la reserva.');
      return;
    }
    if (cleanPhone.length < 7) {
      setReserveError('Escribe tu número de celular o WhatsApp (mín. 7 dígitos).');
      return;
    }
    setReserving(true);
    try {
      await onReserveProduct({
        product: selectedProduct,
        variant: 'estandar',
        quantity,
        totalUsd,
        customerName: cleanName,
        customerPhone: cleanPhone,
        note: reserveNote.trim(),
      });
      setReserveSent(true);
      setReserveNote('');
    } catch (err) {
      setReserveError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'No se pudo enviar tu solicitud de reserva. Intenta de nuevo.',
      );
    } finally {
      setReserving(false);
    }
  };

  const sections: {
    id: ActiveTab;
    title: string;
    meta: string;
    description: string;
    action: string;
    icon: typeof LayoutGrid;
  }[] = [
    {
      id: 'catalogo',
      title: 'Catálogo',
      meta: `${catalogCount} ${catalogCount === 1 ? 'figura activa' : 'figuras activas'}`,
      description: 'Busca por nombre, filtra por franquicia y revisa tus figuras favoritas.',
      action: 'Ver figuras',
      icon: LayoutGrid,
    },
    {
      id: 'envios',
      title: 'Envíos',
      meta: '24 provincias · Tarifas claras',
      description: 'Calcula costo y tiempo por código postal para Sierra, Costa, Amazonía y Galápagos.',
      action: 'Calcular envío',
      icon: Truck,
    },
    {
      id: 'pedidos',
      title: 'Pedidos',
      meta:
        isSignedIn && ordersCount > 0
          ? `${ordersCount} ${ordersCount === 1 ? 'pedido registrado' : 'pedidos registrados'}`
          : 'Rastreo y guías',
      description: 'Consulta el estado de empaque, copia tu número de guía y revisa el detalle de compra.',
      action: 'Ver pedidos',
      icon: Package,
    },
    {
      id: 'cuenta',
      title: 'Cuenta',
      meta: isSignedIn
        ? `${wishlistCount} en favoritos`
        : 'Acceso con Google',
      description: 'Guarda tu dirección en Ecuador y sincroniza carrito y favoritos entre celular y PC.',
      action: isSignedIn ? 'Abrir perfil' : 'Iniciar sesión',
      icon: UserIcon,
    },
  ];

  return (
    <section className="max-w-[var(--app-max-width,1280px)] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20 space-y-12 sm:space-y-14">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#1e4fa8]">
          <div>
            <p className="text-xs font-semibold text-[#ff5cae] tracking-wide mb-1.5">
              Accesos directos
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-[#ffffff] via-[#7dd8ff] to-[#ff5cae] bg-clip-text text-transparent">
              Secciones de la tienda
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#a1d0f8] max-w-md">
            Cada área abre en su propia vista para navegar más rápido desde celular o computador.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onNavigate(sec.id)}
                className="group text-left bg-[#0c2d6e] hover:bg-[#103780] border border-[#2157b3] hover:border-[#ff45a2] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#082152] border border-[#2660bd] flex items-center justify-center text-[#5cd1ff] group-hover:text-[#ff5cae] group-hover:border-[#ff45a2]/80 transition-colors">
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#80bcf0] group-hover:text-[#ff5cae] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold text-[#eef7ff]">
                      {sec.title}
                    </h3>
                    <p className="text-xs font-medium text-[#5cd1ff] tabular-nums mt-0.5">
                      {sec.meta}
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-[#b5dcff] leading-relaxed">
                    {sec.description}
                  </p>
                </div>

                <span className="text-xs font-semibold text-[#eef7ff] group-hover:text-[#ff5cae] transition-colors">
                  {sec.action} →
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-[#1e4fa8]">
        <div className="flex items-start gap-3.5">
          <ShieldCheck className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="font-display text-sm font-bold text-[#eef7ff]">
              Empaque para coleccionistas
            </h3>
            <p className="text-xs text-[#a6d2fa] leading-relaxed mt-1">
              Doble caja, burbuja de alta densidad y esquineros rígidos para proteger cada sello.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <Truck className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="font-display text-sm font-bold text-[#eef7ff]">
              Cobertura en las 24 provincias
            </h3>
            <p className="text-xs text-[#a6d2fa] leading-relaxed mt-1">
              Despachos por Servientrega, Urbano y Tramaco con número de guía en tu historial.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <Wallet className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="font-display text-sm font-bold text-[#eef7ff]">
              Pagos flexibles en USD
            </h3>
            <p className="text-xs text-[#a6d2fa] leading-relaxed mt-1">
              Transferencia bancaria, Deuna!, tarjeta o contra entrega según tu ciudad.
            </p>
          </div>
        </div>
      </div>

      {/* Owner Reservation Section — Placed at the very end of Inicio */}
      <div className="pt-8 border-t border-[#1e4fa8]">
        <div className="bg-[#0c2d6e] border border-[#ff45a2]/50 rounded-xl p-6 sm:p-7 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-lg bg-[#08204f] border border-[#ff45a2]/70 flex items-center justify-center text-[#ff5cae] shrink-0">
                <MessageCircle className="w-5 h-5" strokeWidth={1.75} />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#ff5cae] tracking-wide">
                  Atención directa · {storeSettings.ownerName}
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight bg-gradient-to-r from-[#ff5cae] via-[#d4f3ff] to-[#38bdf8] bg-clip-text text-transparent mt-0.5">
                  Reservar una figura con el dueño
                </h2>
                <p className="text-xs sm:text-sm text-[#b5dcff] mt-1 max-w-2xl leading-relaxed">
                  {storeSettings.reservationNote}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {ownerWaUrl && (
                <a
                  href={ownerWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0b4a3f] hover:bg-[#106354] border border-[#1f8a73] text-[#9bf5d1] text-xs sm:text-sm font-semibold whitespace-nowrap min-h-[42px]"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp ({formattedOwnerPhone})</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setReserveOpen((v) => !v);
                  setReserveSent(false);
                  setReserveError('');
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer min-h-[42px] shadow-sm shadow-[#d90b74]/35"
              >
                <MessageCircle className="w-4 h-4 text-white" />
                <span>{reserveOpen ? 'Ocultar formulario' : 'Reservar figura'}</span>
              </button>
            </div>
          </div>

          {!ownerWaUrl && !reserveOpen && (
            <p className="text-xs text-[#a1d0f8] border-t border-[#1d4da6] pt-3">
              El número de WhatsApp directo del dueño se publicará muy pronto. Mientras tanto, toca{' '}
              <strong className="text-[#eef7ff]">Reservar figura</strong> para enviar el aviso al dueño y al equipo.
            </p>
          )}

          {reserveOpen && (
            <div className="border-t border-[#1d4da6] pt-5 space-y-4">
              {reserveSent ? (
                <div className="px-4 py-3 rounded-lg bg-[#0b3a36] border border-[#1f7a68] text-xs sm:text-sm text-[#7ef0a6] flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    ¡Aviso de reserva enviado! El dueño y nuestro equipo ya recibieron tu solicitud para{' '}
                    <strong>{selectedProduct?.name}</strong> y te contactarán pronto.
                  </span>
                </div>
              ) : user ? (
                <form onSubmit={(e) => void handleReserveSubmit(e)} className="space-y-3.5">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-6">
                      <label className="block text-xs font-medium text-[#d4efff] mb-1">
                        Figura a reservar *
                      </label>
                      <select
                        value={selectedProduct?.id ?? ''}
                        onChange={(e) => setSelectedId(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-xs sm:text-sm text-[#eef7ff]"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — {formatMxn(p.priceMxn)} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-[#d4efff] mb-1">
                        Cantidad
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={BLUEPRINT_LIMITS.maxCartQty}
                        value={quantity}
                        onChange={(e) =>
                          setQuantity(
                            Math.min(
                              BLUEPRINT_LIMITS.maxCartQty,
                              Math.max(1, Number(e.target.value) || 1),
                            ),
                          )
                        }
                        className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm tabular-nums text-[#eef7ff]"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-xs font-medium text-[#d4efff] mb-1">
                        Total estimado
                      </label>
                      <div className="h-10 px-3 rounded-lg border border-[#1d4da6] bg-[#08204f] flex items-center text-sm font-bold text-[#5cd1ff] tabular-nums">
                        {formatMxn(totalUsd)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#d4efff] mb-1">
                        Tu nombre *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.recipientNameMax}
                        value={reserveName}
                        onChange={(e) => setReserveName(e.target.value)}
                        placeholder="Nombre completo"
                        className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#d4efff] mb-1">
                        Tu celular / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={BLUEPRINT_LIMITS.phoneMax}
                        value={reservePhone}
                        onChange={(e) => setReservePhone(e.target.value)}
                        placeholder="099 123 4567"
                        className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#d4efff] mb-1">
                        Ciudad o nota opcional
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={reserveNote}
                        onChange={(e) => setReserveNote(e.target.value)}
                        placeholder="Ej. Quito, retiro o envío"
                        className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                      />
                    </div>
                  </div>

                  {reserveError && (
                    <p role="alert" className="text-xs text-[#ffa3a3]">
                      {reserveError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={reserving || !selectedProduct}
                      className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {reserving && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{reserving ? 'Enviando reserva...' : 'Enviar aviso de reserva'}</span>
                    </button>
                    {!ownerWaUrl && (
                      <span className="text-[11px] text-[#96c9f7]">
                        WhatsApp del dueño por confirmar · Tu aviso llega en tiempo real al equipo.
                      </span>
                    )}
                  </div>
                </form>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#08204f] border border-[#2157b3] rounded-lg p-4">
                  <p className="text-xs text-[#d4efff]">
                    Inicia sesión con Google para enviar tu aviso de reserva directamente al dueño y al equipo.
                  </p>
                  <button
                    type="button"
                    onClick={() => void onSignIn()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Continuar con Google</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

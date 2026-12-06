import { useEffect, useState } from 'react';
import { Heart, Minus, Plus, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react';
import { FREE_SHIPPING_THRESHOLD_MXN, PROTECTOR_SURCHARGE_MXN } from '../data/catalog';
import { formatMxn } from '../lib/shipping';
import { BLUEPRINT_LIMITS, type Product, type ProductVariant } from '../types/store';
import { ResilientImage } from './ResilientImage';

interface ProductDetailModalProps {
  product: Product | null;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onClose: () => void;
  onAddToCart: (product: Product, variant: ProductVariant, quantity: number) => void;
}

export function ProductDetailModal({
  product,
  isWishlisted,
  onToggleWishlist,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [variant, setVariant] = useState<ProductVariant>('estandar');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setVariant('estandar');
    setQuantity(1);
  }, [product?.id]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const outOfStock = product.stock <= 0;
  const maxQty = Math.max(1, Math.min(product.stock, BLUEPRINT_LIMITS.maxCartQty));
  const unitPrice = product.priceMxn + (variant === 'protector' ? PROTECTOR_SURCHARGE_MXN : 0);
  const totalPrice = unitPrice * quantity;

  const handleConfirm = () => {
    if (outOfStock) return;
    onAddToCart(product, variant, quantity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020a24]/75 backdrop-blur-xs sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] bg-[#0b2559] text-[#e8f4ff] border border-[#2554ab] rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 sm:px-7 py-3.5 border-b border-[#1f4896] shrink-0">
          <div className="text-xs text-[#8eb8e8] flex items-center gap-2 truncate">
            <span className="font-medium text-[#6cc4ff]">{product.franchise}</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono">{product.sku}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha de producto"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#a6c8f0] hover:bg-[#14377c] hover:text-[#e8f4ff] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Contiguous Purchase Layout */}
        <div className="overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 p-5 sm:p-7">
            {/* Gallery — Pure white backdrop ONLY for the figure */}
            <div className="md:col-span-6">
              <div className="figure-stage aspect-[4/3] w-full rounded-xl overflow-hidden border border-[#2a5ab3]">
                <ResilientImage
                  src={product.imageUrl}
                  alt={product.name}
                  fallbackTitle={product.name}
                  loading="eager"
                  className="w-full h-full object-cover brightness-[1.04]"
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-[#bdd8f8]">
                <div className="flex items-start gap-2 bg-[#081d48] border border-[#1d448f] rounded-lg p-3">
                  <ShieldCheck className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                  <span>Empaque rígido doble corrugado con esquineros.</span>
                </div>
                <div className="flex items-start gap-2 bg-[#081d48] border border-[#1d448f] rounded-lg p-3">
                  <Truck className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                  <span>
                    Envío gratis desde{' '}
                    <span className="font-semibold text-[#e8f4ff] tabular-nums">
                      {formatMxn(FREE_SHIPPING_THRESHOLD_MXN)}
                    </span>
                    .
                  </span>
                </div>
              </div>
            </div>

            {/* Purchase Module */}
            <div className="md:col-span-6 flex flex-col">
              <p className="text-xs text-[#8eb8e8] mb-1">
                {product.line}
                {product.conditionTag ? ` · ${product.conditionTag}` : ''}
              </p>

              <h2
                id="pdp-title"
                className="font-display text-2xl sm:text-[1.75rem] font-bold text-[#eef6ff] leading-tight mb-3"
              >
                {product.name}
              </h2>

              <div className="flex items-baseline gap-3 mb-4">
                <span className="text-2xl font-extrabold text-[#6cc4ff] tabular-nums">
                  {formatMxn(unitPrice)}
                </span>
                {product.originalPriceMxn > product.priceMxn && (
                  <span className="text-sm text-[#789fcd] line-through tabular-nums">
                    {formatMxn(
                      product.originalPriceMxn +
                        (variant === 'protector' ? PROTECTOR_SURCHARGE_MXN : 0),
                    )}
                  </span>
                )}
                <span
                  className={`text-xs font-medium ml-auto ${
                    outOfStock ? 'text-[#ff9fb6]' : 'text-[#7ef0a6]'
                  }`}
                >
                  {outOfStock ? 'Agotada' : `${product.stock} disponibles`}
                </span>
              </div>

              <p className="text-sm text-[#c7dffb] leading-relaxed mb-5">
                {product.description}
              </p>

              {/* Variant Selector */}
              <div className="mb-5">
                <span className="block text-xs font-semibold text-[#e8f4ff] mb-2">
                  Presentación de empaque
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVariant('estandar')}
                    className={`text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      variant === 'estandar'
                        ? 'border-[#6cc4ff] bg-[#143a85] text-[#eef6ff]'
                        : 'border-[#2652a3] bg-[#081d48] text-[#a6c8f0] hover:border-[#4b85db]'
                    }`}
                  >
                    <span className="block font-semibold">Caja sellada estándar</span>
                    <span className="text-[11px] opacity-80">Incluido</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVariant('protector')}
                    className={`text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                      variant === 'protector'
                        ? 'border-[#6cc4ff] bg-[#143a85] text-[#eef6ff]'
                        : 'border-[#2652a3] bg-[#081d48] text-[#a6c8f0] hover:border-[#4b85db]'
                    }`}
                  >
                    <span className="block font-semibold">Con protector acrílico</span>
                    <span className="text-[11px] opacity-80 tabular-nums">
                      +{formatMxn(PROTECTOR_SURCHARGE_MXN)}
                    </span>
                  </button>
                </div>
              </div>

              {/* Quantity & Desktop Buy CTA */}
              <div className="hidden sm:flex items-center gap-3 mb-6">
                <div className="inline-flex items-center border border-[#2a5ab3] rounded-lg bg-[#081d48]">
                  <button
                    type="button"
                    disabled={quantity <= 1 || outOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Disminuir cantidad"
                    className="w-10 h-11 flex items-center justify-center text-[#cbe3fc] hover:bg-[#13357a] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed rounded-l-lg"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-9 text-center text-sm font-semibold tabular-nums text-[#e8f4ff]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= maxQty || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Aumentar cantidad"
                    className="w-10 h-11 flex items-center justify-center text-[#cbe3fc] hover:bg-[#13357a] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed rounded-r-lg"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleConfirm}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 h-11 rounded-lg bg-[#1761db] hover:bg-[#2270f0] disabled:bg-[#102d66] disabled:text-[#6d91bf] text-[#e8f4ff] text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>
                    {outOfStock ? 'Sin existencias' : `Agregar · ${formatMxn(totalPrice)}`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  aria-label={isWishlisted ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                  className={`w-11 h-11 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                    isWishlisted
                      ? 'border-[#6cc4ff] bg-[#1761db] text-[#e8f4ff]'
                      : 'border-[#2a5ab3] bg-[#081d48] text-[#a6c8f0] hover:border-[#6cc4ff] hover:text-[#e8f4ff]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Clean Specs Table */}
              <dl className="border-t border-[#1f4896] pt-4 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                <div>
                  <dt className="text-[#85b1e3]">Escala</dt>
                  <dd className="font-medium text-[#e8f4ff] mt-0.5">{product.scale}</dd>
                </div>
                <div>
                  <dt className="text-[#85b1e3]">Altura aproximada</dt>
                  <dd className="font-medium text-[#e8f4ff] mt-0.5 tabular-nums">
                    {product.heightCm} cm
                  </dd>
                </div>
                <div>
                  <dt className="text-[#85b1e3]">Material</dt>
                  <dd className="font-medium text-[#e8f4ff] mt-0.5">{product.material}</dd>
                </div>
                <div>
                  <dt className="text-[#85b1e3]">Código SKU</dt>
                  <dd className="font-mono font-medium text-[#e8f4ff] mt-0.5">{product.sku}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Sticky Mobile Bottom Buy Bar */}
        <div className="sm:hidden border-t border-[#1f4896] bg-[#081d48] px-4 py-3 flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center border border-[#2a5ab3] rounded-lg bg-[#0b2559]">
            <button
              type="button"
              disabled={quantity <= 1 || outOfStock}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Disminuir cantidad"
              className="w-10 h-11 flex items-center justify-center text-[#cbe3fc] disabled:opacity-40"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-7 text-center text-sm font-semibold tabular-nums text-[#e8f4ff]">
              {quantity}
            </span>
            <button
              type="button"
              disabled={quantity >= maxQty || outOfStock}
              onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
              aria-label="Aumentar cantidad"
              className="w-10 h-11 flex items-center justify-center text-[#cbe3fc] disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            disabled={outOfStock}
            onClick={handleConfirm}
            className="flex-1 h-11 rounded-lg bg-[#1761db] text-[#e8f4ff] text-sm font-semibold disabled:bg-[#102d66] disabled:text-[#6d91bf] whitespace-nowrap"
          >
            {outOfStock ? 'Agotada' : `Agregar · ${formatMxn(totalPrice)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

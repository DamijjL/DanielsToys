import { useEffect, useState } from 'react';
import { Heart, Minus, Plus, ShieldCheck, ShoppingBag, Truck, X } from 'lucide-react';
import { normalizeFranchiseName } from '../lib/franchiseNormalize';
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
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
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
  const unitPrice = product.priceMxn;
  const totalPrice = unitPrice * quantity;

  const handleConfirm = () => {
    if (outOfStock) return;
    onAddToCart(product, 'estandar', quantity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#020c21]/75 backdrop-blur-xs sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
    >
      <div
        className="w-full max-w-4xl max-h-[92dvh] bg-[#0a275e] text-[#eef7ff] border border-[#245ebd] rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-5 sm:px-7 py-3.5 border-b border-[#1e50ab] shrink-0">
          <div className="text-xs text-[#96c9f7] flex items-center gap-2 truncate">
            <span className="font-medium text-[#5cd1ff]">
              {normalizeFranchiseName(product.franchise)}
            </span>
            <span aria-hidden="true">/</span>
            <span className="font-mono">{product.sku}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha de producto"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#b0d9ff] hover:bg-[#133c87] hover:text-[#eef7ff] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Contiguous Purchase Layout */}
        <div className="overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 sm:gap-8 p-5 sm:p-7">
            {/* Gallery — Pure white backdrop ONLY for the figure */}
            <div className="md:col-span-6">
              <div className="figure-stage aspect-[4/3] w-full rounded-xl overflow-hidden border border-[#2864c4]">
                <ResilientImage
                  src={product.imageUrl}
                  alt={product.name}
                  fallbackTitle={product.name}
                  loading="eager"
                  className="w-full h-full object-cover brightness-[1.04]"
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-[#c7e7ff]">
                <div className="flex items-start gap-2 bg-[#08204f] border border-[#1b4ba1] rounded-lg p-3">
                  <ShieldCheck className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-0.5" />
                  <span>Empaque rígido doble corrugado con esquineros.</span>
                </div>
                <div className="flex items-start gap-2 bg-[#08204f] border border-[#1b4ba1] rounded-lg p-3">
                  <Truck className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-0.5" />
                  <span>Envíos asegurados a las 24 provincias de Ecuador.</span>
                </div>
              </div>
            </div>

            {/* Purchase Module */}
            <div className="md:col-span-6 flex flex-col">
              <p className="text-xs text-[#96c9f7] mb-1">
                {product.line}
                {product.conditionTag ? ` · ${product.conditionTag}` : ''}
              </p>

              <h2
                id="pdp-title"
                className="font-display italic text-[1.8rem] sm:text-[2.15rem] font-black leading-[1.06] tracking-[-0.015em] mb-3 pr-2 bg-gradient-to-r from-[#ffffff] via-[#7dd8ff] to-[#ff5cae] bg-clip-text text-transparent drop-shadow-[0_4px_18px_rgba(92,209,255,0.28)]"
              >
                {product.name}
              </h2>

              <div className="flex items-baseline gap-3 mb-4">
                <span className="text-2xl font-extrabold text-[#ff5cae] tabular-nums">
                  {formatMxn(unitPrice)}
                </span>
                {product.originalPriceMxn > product.priceMxn && (
                  <span className="text-sm text-[#7ab0e3] line-through tabular-nums">
                    {formatMxn(product.originalPriceMxn)}
                  </span>
                )}
                <span
                  className={`text-xs font-medium ml-auto ${
                    outOfStock ? 'text-[#ff8f8f]' : 'text-[#7ef0a6]'
                  }`}
                >
                  {outOfStock ? 'Agotada' : `${product.stock} disponibles`}
                </span>
              </div>

              <p className="text-sm text-[#d1ecff] leading-relaxed mb-5">
                {product.description}
              </p>

              {/* Quantity & Desktop Buy CTA */}
              <div className="hidden sm:flex items-center gap-3 mb-6">
                <div className="inline-flex items-center border border-[#2864c4] rounded-lg bg-[#08204f]">
                  <button
                    type="button"
                    disabled={quantity <= 1 || outOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Disminuir cantidad"
                    className="w-10 h-11 flex items-center justify-center text-[#d4efff] hover:bg-[#123a85] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed rounded-l-lg"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-9 text-center text-sm font-semibold tabular-nums text-[#eef7ff]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= maxQty || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Aumentar cantidad"
                    className="w-10 h-11 flex items-center justify-center text-[#d4efff] hover:bg-[#123a85] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed rounded-r-lg"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={handleConfirm}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] disabled:bg-[#0e3170] disabled:text-[#6ea0d4] text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shadow-md shadow-[#d90b74]/30"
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
                      ? 'border-[#ff5cae] bg-[#d90b74] text-white'
                      : 'border-[#2864c4] bg-[#08204f] text-[#b0d9ff] hover:border-[#ff45a2] hover:text-[#ff5cae]'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </button>
              </div>

              {/* Clean Specs Table */}
              <dl className="border-t border-[#1e50ab] pt-4 grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                <div>
                  <dt className="text-[#8bc3f5]">Escala</dt>
                  <dd className="font-medium text-[#eef7ff] mt-0.5">{product.scale}</dd>
                </div>
                <div>
                  <dt className="text-[#8bc3f5]">Altura aproximada</dt>
                  <dd className="font-medium text-[#eef7ff] mt-0.5 tabular-nums">
                    {product.heightCm} cm
                  </dd>
                </div>
                <div>
                  <dt className="text-[#8bc3f5]">Material</dt>
                  <dd className="font-medium text-[#eef7ff] mt-0.5">{product.material}</dd>
                </div>
                <div>
                  <dt className="text-[#8bc3f5]">Código SKU</dt>
                  <dd className="font-mono font-medium text-[#eef7ff] mt-0.5">{product.sku}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Sticky Mobile Bottom Buy Bar */}
        <div className="sm:hidden border-t border-[#1e50ab] bg-[#08204f] px-4 py-3 flex items-center gap-2.5 shrink-0">
          <div className="inline-flex items-center border border-[#2864c4] rounded-lg bg-[#0a275e]">
            <button
              type="button"
              disabled={quantity <= 1 || outOfStock}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Disminuir cantidad"
              className="w-10 h-11 flex items-center justify-center text-[#d4efff] disabled:opacity-40"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-7 text-center text-sm font-semibold tabular-nums text-[#eef7ff]">
              {quantity}
            </span>
            <button
              type="button"
              disabled={quantity >= maxQty || outOfStock}
              onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
              aria-label="Aumentar cantidad"
              className="w-10 h-11 flex items-center justify-center text-[#d4efff] disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            disabled={outOfStock}
            onClick={handleConfirm}
            className="flex-1 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-semibold disabled:bg-[#0e3170] disabled:text-[#6ea0d4] whitespace-nowrap"
          >
            {outOfStock ? 'Agotada' : `Agregar · ${formatMxn(totalPrice)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

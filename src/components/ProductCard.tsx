import { Check, Heart, Plus } from 'lucide-react';
import { useState } from 'react';
import { normalizeFranchiseName } from '../lib/franchiseNormalize';
import { formatMxn } from '../lib/shipping';
import type { Product } from '../types/store';
import { ResilientImage } from './ResilientImage';

interface ProductCardProps {
  product: Product;
  isWishlisted: boolean;
  onToggleWishlist: (productId: string) => void;
  onSelect: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
}

export function ProductCard({
  product,
  isWishlisted,
  onToggleWishlist,
  onSelect,
  onQuickAdd,
}: ProductCardProps) {
  const [justAdded, setJustAdded] = useState(false);
  const outOfStock = product.stock <= 0;

  const handleAdd = () => {
    if (outOfStock) return;
    onQuickAdd(product);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1100);
  };

  return (
    <article className="group flex flex-col bg-[#0c2d6e] rounded-xl border border-[#2157b3] hover:border-[#ff45a2] hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#d90b74]/20 transition-[transform,box-shadow,border-color] duration-200 overflow-hidden">
      {/* Figure Photography — Pure white backdrop reserved exclusively for the figure */}
      <div className="figure-stage aspect-[4/3] w-full overflow-hidden">
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="block w-full h-full text-left cursor-pointer focus-visible:outline-offset-[-3px]"
          aria-label={`Ver detalles de ${product.name}`}
        >
          <ResilientImage
            src={product.imageUrl}
            alt={product.name}
            fallbackTitle={product.name}
            className="w-full h-full object-cover brightness-[1.04] group-hover:scale-[1.03] transition-transform duration-300"
          />
        </button>

        {product.conditionTag && (
          <span className="pointer-events-none z-10 absolute top-3 left-3 bg-[#082152]/92 text-[#eef7ff] text-[11px] font-semibold px-2.5 py-1 rounded-sm tracking-tight shadow-xs">
            {product.conditionTag}
          </span>
        )}

        <button
          type="button"
          onClick={() => onToggleWishlist(product.id)}
          aria-label={isWishlisted ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`}
          aria-pressed={isWishlisted}
          className={`z-10 absolute top-2.5 right-2.5 w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            isWishlisted
              ? 'bg-[#d90b74] text-white'
              : 'bg-[#082152]/80 text-[#d4efff] hover:bg-[#082152] hover:text-[#ff5cae]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Card Body — Deep oceanic blue surface, crisp ice-blue text */}
      <div className="flex flex-col flex-1 p-4 sm:p-5 border-t border-[#1d4da6]">
        <div className="flex items-center gap-1.5 text-xs text-[#96c9f7] mb-1.5 min-w-0">
          <span className="font-medium text-[#5cd1ff] truncate">
            {normalizeFranchiseName(product.franchise)}
          </span>
          <span aria-hidden="true" className="shrink-0">·</span>
          <span className="shrink-0">{product.scale}</span>
          <span aria-hidden="true" className="shrink-0">·</span>
          <span className="tabular-nums shrink-0">{product.heightCm} cm</span>
        </div>

        <h3 className="font-display italic text-[18px] sm:text-[19px] font-black leading-[1.12] tracking-[-0.015em] mb-2 line-clamp-2 min-h-[2.85rem] pr-1">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left bg-gradient-to-r from-[#ffffff] via-[#7dd8ff] to-[#ff5cae] group-hover:from-[#ff85c7] group-hover:via-[#ffffff] group-hover:to-[#5cd1ff] bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(92,209,255,0.22)] transition-colors cursor-pointer"
          >
            {product.name}
          </button>
        </h3>

        <p className="text-xs text-[#a1d0f8] mb-4">
          {outOfStock
            ? 'Agotada temporalmente'
            : product.stock <= 4
              ? `Solo ${product.stock} disponibles`
              : `${product.stock} en existencia · ${product.line}`}
        </p>

        {/* Bottom Price + Action pinned evenly */}
        <div className="mt-auto pt-3 border-t border-[#1e4fa8] flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-base sm:text-lg font-bold text-[#ff5cae] tabular-nums">
              {formatMxn(product.priceMxn)}
            </span>
            {product.originalPriceMxn > product.priceMxn && (
              <span className="text-xs text-[#77acde] line-through tabular-nums">
                {formatMxn(product.originalPriceMxn)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={handleAdd}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
              outOfStock
                ? 'bg-[#0e3170] text-[#6ea0d4] cursor-not-allowed'
                : justAdded
                  ? 'bg-[#127a57] text-[#eef7ff] cursor-pointer'
                  : 'bg-[#d90b74] text-white hover:bg-[#f01c88] cursor-pointer'
            }`}
          >
            {outOfStock ? (
              <span>Agotada</span>
            ) : justAdded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Agregada</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

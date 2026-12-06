import { Check, Heart, Plus } from 'lucide-react';
import { useState } from 'react';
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
    <article className="group flex flex-col bg-[#0c2861] rounded-xl border border-[#224e9e] hover:border-[#5aa7f8] hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#020a24]/45 transition-[transform,box-shadow,border-color] duration-200 overflow-hidden">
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
          <span className="pointer-events-none z-10 absolute top-3 left-3 bg-[#082054]/92 text-[#e8f4ff] text-[11px] font-semibold px-2.5 py-1 rounded-sm tracking-tight shadow-xs">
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
              ? 'bg-[#1761db] text-[#e8f4ff]'
              : 'bg-[#082054]/80 text-[#cbe3fc] hover:bg-[#082054] hover:text-[#6cc4ff]'
          }`}
        >
          <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      {/* Card Body — Deep oceanic blue surface, crisp ice-blue text */}
      <div className="flex flex-col flex-1 p-4 sm:p-5 border-t border-[#1e4694]">
        <div className="flex items-center gap-1.5 text-xs text-[#8eb8e8] mb-1.5 truncate">
          <span className="font-medium text-[#6cc4ff]">{product.franchise}</span>
          <span aria-hidden="true">·</span>
          <span>{product.scale}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{product.heightCm} cm</span>
        </div>

        <h3 className="font-display text-base font-semibold text-[#e8f4ff] leading-snug mb-2 line-clamp-2 min-h-[2.75rem]">
          <button
            type="button"
            onClick={() => onSelect(product)}
            className="text-left hover:text-[#6cc4ff] transition-colors cursor-pointer"
          >
            {product.name}
          </button>
        </h3>

        <p className="text-xs text-[#98c0eb] mb-4">
          {outOfStock
            ? 'Agotada temporalmente'
            : product.stock <= 4
              ? `Solo ${product.stock} disponibles`
              : `${product.stock} en existencia · ${product.line}`}
        </p>

        {/* Bottom Price + Action pinned evenly */}
        <div className="mt-auto pt-3 border-t border-[#1f4794] flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-base sm:text-lg font-bold text-[#6cc4ff] tabular-nums">
              {formatMxn(product.priceMxn)}
            </span>
            {product.originalPriceMxn > product.priceMxn && (
              <span className="text-xs text-[#739bc9] line-through tabular-nums">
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
                ? 'bg-[#102d66] text-[#6d91bf] cursor-not-allowed'
                : justAdded
                  ? 'bg-[#127a57] text-[#e8f4ff] cursor-pointer'
                  : 'bg-[#1761db] text-[#e8f4ff] hover:bg-[#2474f5] cursor-pointer'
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

import { useMemo, useState } from 'react';
import { ArrowRight, Heart, PackageSearch, Search, Settings2, SlidersHorizontal, X } from 'lucide-react';
import { normalizeFranchiseName } from '../lib/franchiseNormalize';
import type { Product } from '../types/store';
import { ProductCard } from './ProductCard';

interface CatalogSectionProps {
  products: Product[];
  loading: boolean;
  wishlist: string[];
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onRequestCustom?: (prefillQuery?: string) => void;
  initialOnlyFavorites?: boolean;
  id?: string;
}

type SortKey = 'featured' | 'price_asc' | 'price_desc' | 'height_desc' | 'name_asc';

export function CatalogSection({
  products,
  loading,
  wishlist,
  onToggleWishlist,
  onSelectProduct,
  onQuickAdd,
  isAdmin,
  onOpenAdmin,
  onRequestCustom,
  initialOnlyFavorites = false,
  id = 'catalogo',
}: CatalogSectionProps) {
  const [queryText, setQueryText] = useState('');
  const [selectedFranchise, setSelectedFranchise] = useState<string>('Todas');
  const [sortBy, setSortBy] = useState<SortKey>('featured');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(initialOnlyFavorites);

  const franchiseTabs = useMemo(() => {
    const unique = new Map<string, string>();
    products.forEach((p) => {
      const label = normalizeFranchiseName(p.franchise);
      if (!label) return;
      const key = label.toLowerCase();
      if (!unique.has(key)) unique.set(key, label);
    });
    return Array.from(unique.values()).sort((a, b) =>
      a.localeCompare(b, 'es', { sensitivity: 'base' }),
    );
  }, [products]);

  const activeFranchise =
    selectedFranchise === 'Todas' || franchiseTabs.includes(selectedFranchise)
      ? selectedFranchise
      : 'Todas';

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = products.filter((p) => {
      const canonicalFranchise = normalizeFranchiseName(p.franchise);
      if (
        activeFranchise !== 'Todas' &&
        canonicalFranchise.toLowerCase() !== activeFranchise.toLowerCase()
      ) {
        return false;
      }
      if (onlyInStock && p.stock <= 0) return false;
      if (onlyFavorites && !wishlist.includes(p.id)) return false;
      if (q) {
        const hay = `${p.name} ${p.franchise} ${canonicalFranchise} ${p.line} ${p.sku} ${p.scale}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'price_asc':
        sorted.sort((a, b) => a.priceMxn - b.priceMxn);
        break;
      case 'price_desc':
        sorted.sort((a, b) => b.priceMxn - a.priceMxn);
        break;
      case 'height_desc':
        sorted.sort((a, b) => b.heightCm - a.heightCm);
        break;
      case 'name_asc':
        sorted.sort((a, b) => a.name.localeCompare(b.name, 'es'));
        break;
      default:
        sorted.sort((a, b) => Number(b.featured) - Number(a.featured) || a.sku.localeCompare(b.sku));
        break;
    }
    return sorted;
  }, [products, queryText, activeFranchise, sortBy, onlyInStock, onlyFavorites, wishlist]);

  const hasFilters =
    queryText.trim() !== '' ||
    activeFranchise !== 'Todas' ||
    onlyInStock ||
    onlyFavorites;

  const resetFilters = () => {
    setQueryText('');
    setSelectedFranchise('Todas');
    setOnlyInStock(false);
    setOnlyFavorites(false);
    setSortBy('featured');
  };

  return (
    <section id={id} className="max-w-[var(--app-max-width,1280px)] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#1e4fa8]">
        <div>
          <p className="text-xs font-semibold text-[#5cd1ff] tracking-wide mb-1.5">
            Colección disponible
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#eef7ff] tracking-tight">
            Catálogo de figuras
          </h1>
        </div>

        <div className="flex items-center gap-4 text-sm text-[#a1d0f8]">
          <span className="tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'figura' : 'figuras'}
          </span>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:border-[#5cd1ff] text-xs font-semibold text-[#eef7ff] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Administrar</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="py-6 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#85bbed]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Buscar figura, serie, línea o SKU..."
              aria-label="Buscar figuras en el catálogo"
              className="w-full h-11 pl-10 pr-10 rounded-lg bg-[#0c2d6e] border border-[#245ebd] text-sm text-[#eef7ff] placeholder:text-[#85bbed] focus:border-[#5cd1ff]"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#96c9f7] hover:text-[#eef7ff] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Sort & Stock Controls */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <div className="relative flex items-center flex-1 sm:flex-initial">
              <SlidersHorizontal
                className="pointer-events-none absolute left-3 w-3.5 h-3.5 text-[#85bbed]"
                aria-hidden="true"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                aria-label="Ordenar figuras"
                className="w-full sm:w-auto h-11 pl-9 pr-8 rounded-lg bg-[#0c2d6e] border border-[#245ebd] text-sm text-[#eef7ff] cursor-pointer"
              >
                <option value="featured">Destacadas</option>
                <option value="price_asc">Menor precio</option>
                <option value="price_desc">Mayor precio</option>
                <option value="height_desc">Mayor altura</option>
                <option value="name_asc">Nombre A–Z</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setOnlyInStock((v) => !v)}
              aria-pressed={onlyInStock}
              className={`h-11 px-3.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyInStock
                  ? 'bg-[#1558d6] border-[#5cd1ff] text-[#eef7ff]'
                  : 'bg-[#0c2d6e] border-[#245ebd] text-[#cdeaff] hover:border-[#5cd1ff]'
              }`}
            >
              Solo disponibles
            </button>

            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              aria-pressed={onlyFavorites}
              className={`inline-flex items-center gap-1.5 h-11 px-3.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyFavorites
                  ? 'bg-[#d90b74] border-[#ff5cae] text-white'
                  : 'bg-[#0c2d6e] border-[#245ebd] text-[#cdeaff] hover:border-[#ff45a2]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
              <span>Favoritos</span>
              {wishlist.length > 0 && (
                <span className="tabular-nums opacity-85">({wishlist.length})</span>
              )}
            </button>
          </div>
        </div>

        {/* Interactive Franchise Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Filtrar por franquicia"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
        >
          {['Todas', ...franchiseTabs].map((franchise) => {
            const active = activeFranchise === franchise;
            return (
              <button
                key={franchise}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedFranchise(franchise)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                  active
                    ? 'bg-[#1558d6] text-[#eef7ff] font-semibold ring-1 ring-[#5cd1ff]/60'
                    : 'bg-[#0c3070] text-[#bfe2ff] hover:bg-[#144091] hover:text-[#eef7ff]'
                }`}
              >
                {franchise}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl bg-[#0c2d6e] border border-[#2054b0] overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-white/95" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-1/2 bg-[#15408f] rounded" />
                <div className="h-5 w-4/5 bg-[#1648a1] rounded" />
                <div className="h-3 w-1/3 bg-[#15408f] rounded" />
                <div className="pt-3 border-t border-[#1d4da6] flex justify-between items-center">
                  <div className="h-5 w-20 bg-[#1648a1] rounded" />
                  <div className="h-9 w-24 bg-[#1648a1] rounded-lg" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl px-6 py-14 text-center">
          <h3 className="font-display text-lg font-semibold text-[#eef7ff] mb-1.5">
            No encontramos figuras con esos filtros
          </h3>
          <p className="text-sm text-[#a1d0f8] mb-5 max-w-md mx-auto">
            {onlyFavorites && wishlist.length === 0
              ? 'Todavía no has guardado figuras en favoritos. Toca el corazón en cualquier tarjeta para guardarla.'
              : 'Prueba buscando otro término o limpia los filtros activos para ver todo el catálogo.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2.5 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-sm font-semibold transition-colors cursor-pointer"
              >
                Ver todo el catálogo
              </button>
            )}
            {onRequestCustom && !onlyFavorites && (
              <button
                type="button"
                onClick={() => onRequestCustom(queryText.trim())}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-sm font-bold transition-colors cursor-pointer"
              >
                <PackageSearch className="w-4 h-4" />
                <span>
                  {queryText.trim()
                    ? `Pedir "${queryText.trim()}" bajo pedido`
                    : 'Solicitar figura bajo pedido'}
                </span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlist.includes(product.id)}
              onToggleWishlist={onToggleWishlist}
              onSelect={onSelectProduct}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      )}

      {onRequestCustom && (
        <div className="mt-12 bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <PackageSearch className="w-5 h-5 text-[#5cd1ff] shrink-0 mt-0.5" strokeWidth={1.75} />
            <div>
              <h2 className="font-display text-base font-bold text-[#eef7ff]">
                ¿No ves la figura que buscas?
              </h2>
              <p className="text-xs sm:text-sm text-[#b5dcff] mt-0.5">
                Tráela bajo pedido a cualquier ciudad de Ecuador. Cotizamos gratis en USD.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRequestCustom(queryText.trim())}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#38bdf8] bg-[#082152] hover:bg-[#123c8a] text-[#eef7ff] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Solicitar bajo pedido</span>
            <ArrowRight className="w-4 h-4 text-[#5cd1ff]" />
          </button>
        </div>
      )}
    </section>
  );
}

import { ArrowRight } from 'lucide-react';
import { formatMxn } from '../lib/shipping';
import type { Product } from '../types/store';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  onExploreCatalog: () => void;
  onGoShipping: () => void;
  catalogCount: number;
  featuredProduct?: Product;
  onSelectFeatured?: (product: Product) => void;
}

export function HeroSection({
  onExploreCatalog,
  onGoShipping,
  catalogCount,
  featuredProduct,
  onSelectFeatured,
}: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#05163f] via-[#0a2b78] to-[#114bb8] text-[#e8f4ff] border-b border-[#2456b0]">
      {/* Subtle ambient oceanic light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 w-[520px] h-[520px] rounded-full bg-[#4fb7ff]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-20 w-[420px] h-[420px] rounded-full bg-[#1761db]/28 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Copy Column */}
          <div className="lg:col-span-7 space-y-6">
            <p className="text-sm font-medium text-[#7ec9ff] tracking-wide">
              Tienda oficial de coleccionables · Envíos a todo Ecuador
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.06] text-[#eef6ff] max-w-xl">
              Figuras de anime listas para tu vitrina.
            </h1>

            <p className="text-base sm:text-lg text-[#cbe3fc] leading-relaxed max-w-lg">
              Piezas seleccionadas de Dragon Ball, Demon Slayer y clásicos en caja sellada,
              empacadas con doble protección para que lleguen sin golpes.
            </p>

            <div className="flex flex-wrap items-center gap-5 pt-2">
              <button
                type="button"
                onClick={onExploreCatalog}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] text-[#041438] font-bold text-sm sm:text-base transition-colors cursor-pointer min-h-[48px] whitespace-nowrap shadow-md shadow-[#030e2b]/30"
              >
                <span>Explorar catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onGoShipping}
                className="text-sm sm:text-base font-medium text-[#cbe3fc] hover:text-[#eef6ff] underline underline-offset-4 decoration-[#6cc4ff]/65 hover:decoration-[#6cc4ff] transition-colors py-2 cursor-pointer whitespace-nowrap"
              >
                Calcular envío y tiempos
              </button>
            </div>

            <div className="pt-6 border-t border-[#3b71cc]/40 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#bdd8f8]">
              <span className="tabular-nums">{catalogCount} figuras activas</span>
              <span aria-hidden="true" className="text-[#6cc4ff]/70">·</span>
              <span>Despacho en 24–48 h hábiles</span>
              <span aria-hidden="true" className="text-[#6cc4ff]/70">·</span>
              <span>Protector acrílico opcional</span>
            </div>
          </div>

          {/* Focal Featured Figure Column — white reserved ONLY for figure image backdrop */}
          {featuredProduct && (
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <button
                type="button"
                onClick={() => onSelectFeatured?.(featuredProduct)}
                className="group text-left w-full max-w-[390px] sm:max-w-[430px] rounded-2xl overflow-hidden bg-[#0a235e] ring-1 ring-[#4b85db]/50 hover:ring-[#6cc4ff] shadow-2xl shadow-[#030e2b]/55 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 cursor-pointer"
                aria-label={`Ver figura destacada: ${featuredProduct.name}`}
              >
                <div className="figure-stage aspect-[4/3] w-full overflow-hidden">
                  <ResilientImage
                    src={featuredProduct.imageUrl}
                    alt={featuredProduct.name}
                    loading="eager"
                    className="w-full h-full object-cover brightness-[1.04] group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="px-5 py-3.5 bg-[#082054] border-t border-[#224e9e] flex items-center justify-between gap-3 text-xs text-[#cbe3fc]">
                  <div className="min-w-0">
                    <span className="block font-semibold text-[#eef6ff] truncate">
                      {featuredProduct.name}
                    </span>
                    <span className="block text-[11px] text-[#8eb8e8] mt-0.5">
                      Destacada · {featuredProduct.franchise} · {featuredProduct.scale}
                    </span>
                  </div>
                  <span className="font-display text-sm font-bold text-[#6cc4ff] tabular-nums shrink-0">
                    {formatMxn(featuredProduct.priceMxn)}
                  </span>
                </div>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

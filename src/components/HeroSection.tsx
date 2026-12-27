import { ArrowRight } from 'lucide-react';
import { normalizeFranchiseName } from '../lib/franchiseNormalize';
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
    <section className="relative overflow-hidden bg-gradient-to-br from-[#05173b] via-[#0b3582] to-[#104cc4] text-[#eef7ff] border-b-2 border-[#d90b74]/75">
      {/* Ambient celeste & bold Pulse light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-0 w-[520px] h-[520px] rounded-full bg-[#38bdf8]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-16 w-[480px] h-[480px] rounded-full bg-[#d90b74]/32 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 right-1/3 w-[320px] h-[320px] rounded-full bg-[#f01c88]/16 blur-3xl"
      />

      <div className="relative mobile-compact-hero max-w-[var(--app-max-width,1280px)] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-18 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
          {/* Copy Column */}
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs sm:text-sm font-semibold text-[#ff5cae] tracking-wide">
              Tienda oficial de coleccionables · Envíos a todo Ecuador
            </p>

            <div className="space-y-4">
              <h1 className="font-display font-black leading-[1.02] tracking-[-0.02em] max-w-2xl">
                <span className="block text-[clamp(2.1rem,6.5vw,4.55rem)]">
                  <span className="bg-gradient-to-r from-[#ffffff] via-[#d4f3ff] to-[#7dd8ff] bg-clip-text text-transparent drop-shadow-[0_4px_22px_rgba(92,209,255,0.32)]">
                    Figuras de{' '}
                  </span>
                  <span className="italic inline-block pr-2 bg-gradient-to-r from-[#ff45a2] via-[#ff7cc3] to-[#5cd1ff] bg-clip-text text-transparent drop-shadow-[0_6px_26px_rgba(255,69,162,0.52)]">
                    anime
                  </span>
                </span>
                <span className="block text-[clamp(1.9rem,5.9vw,4.15rem)] mt-1">
                  <span className="bg-gradient-to-r from-[#bae6ff] via-[#5cd1ff] to-[#3a96ff] bg-clip-text text-transparent drop-shadow-[0_4px_24px_rgba(56,189,248,0.38)]">
                    listas para tu{' '}
                  </span>
                  <span className="italic inline-block pr-2 bg-gradient-to-r from-[#ff85c7] via-[#ff45a2] to-[#ff1f8e] bg-clip-text text-transparent drop-shadow-[0_6px_30px_rgba(240,28,136,0.55)]">
                    vitrina.
                  </span>
                </span>
              </h1>
              <div
                aria-hidden="true"
                className="h-1.5 w-36 sm:w-48 rounded-full bg-gradient-to-r from-[#d90b74] via-[#ff5cae] to-[#38bdf8] shadow-[0_0_16px_rgba(255,69,162,0.45)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2">
              <button
                type="button"
                onClick={onExploreCatalog}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white font-bold text-sm sm:text-base transition-colors cursor-pointer min-h-[48px] whitespace-nowrap shadow-lg shadow-[#d90b74]/40"
              >
                <span>Explorar catálogo</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onGoShipping}
                className="text-sm sm:text-base font-medium text-[#d4efff] hover:text-[#ff5cae] underline underline-offset-4 decoration-[#ff45a2]/80 hover:decoration-[#ff5cae] transition-colors py-2 cursor-pointer whitespace-nowrap"
              >
                Calcular envío y tiempos
              </button>
            </div>

            <div className="pt-6 border-t border-[#337be0]/45 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#c7e7ff]">
              <span className="tabular-nums">{catalogCount} figuras activas</span>
              <span aria-hidden="true" className="text-[#ff5cae]">·</span>
              <span>Despacho en 24–48 h hábiles</span>
            </div>
          </div>

          {/* Focal Featured Figure Column — white reserved ONLY for figure image backdrop */}
          {featuredProduct && (
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <button
                type="button"
                onClick={() => onSelectFeatured?.(featuredProduct)}
                className="group text-left w-full max-w-[390px] sm:max-w-[430px] rounded-2xl overflow-hidden bg-[#0a2761] ring-2 ring-[#ff45a2]/70 hover:ring-[#ff5cae] shadow-2xl shadow-[#d90b74]/25 transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 cursor-pointer"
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
                <div className="px-5 py-3.5 bg-[#082152] border-t border-[#ff45a2]/45 flex items-center justify-between gap-3 text-xs text-[#d4efff]">
                  <div className="min-w-0">
                    <span className="block font-display italic text-[17px] font-black tracking-[-0.015em] pr-1 bg-gradient-to-r from-[#ffffff] via-[#7dd8ff] to-[#ff5cae] bg-clip-text text-transparent truncate">
                      {featuredProduct.name}
                    </span>
                    <span className="block text-[11px] text-[#96c9f7] mt-0.5 truncate">
                      Destacada · {normalizeFranchiseName(featuredProduct.franchise)} · {featuredProduct.scale}
                    </span>
                  </div>
                  <span className="font-display text-sm font-bold text-[#ff5cae] tabular-nums shrink-0">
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

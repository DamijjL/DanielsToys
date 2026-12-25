import { useState } from 'react';
import { Box, CheckCircle2, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { COLLECTOR_REVIEWS } from '../data/catalog';
import {
  calculateShippingCost,
  formatMxn,
  getEtaLabel,
  inferZoneFromPostalCode,
  SHIPPING_METHODS,
  SHIPPING_ZONES,
} from '../lib/shipping';
import type { ShippingMethod, ShippingZone } from '../types/store';

interface ShippingSectionProps {
  cartSubtotal: number;
  selectedZone: ShippingZone;
  selectedMethod: ShippingMethod;
  onChangeZone: (zone: ShippingZone) => void;
  onChangeMethod: (method: ShippingMethod) => void;
  onOpenCart: () => void;
  compact?: boolean;
}

export function ShippingSection({
  cartSubtotal,
  selectedZone,
  selectedMethod,
  onChangeZone,
  onChangeMethod,
  onOpenCart,
  compact = false,
}: ShippingSectionProps) {
  const [postalCode, setPostalCode] = useState('');
  const [cpDetected, setCpDetected] = useState(false);

  const estimatedCost = calculateShippingCost(selectedZone, selectedMethod, cartSubtotal);
  const eta = getEtaLabel(selectedZone, selectedMethod);

  const handleCpChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 6);
    setPostalCode(clean);
    if (clean.length >= 2) {
      const zone = inferZoneFromPostalCode(clean);
      if (zone) {
        onChangeZone(zone);
        setCpDetected(true);
        return;
      }
    }
    setCpDetected(false);
  };

  return (
    <section
      id="envios"
      className={compact ? 'bg-[#092459] border-y border-[#1e4fa8]' : 'bg-[#061c45]'}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
        {/* Heading */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#5cd1ff] tracking-wide mb-1.5">
            Cobertura nacional y empaque de colección
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#eef7ff] tracking-tight mb-3">
            Envíos seguros para tus cajas
          </h1>
          <p className="text-sm sm:text-base text-[#b5dcff] leading-relaxed">
            Sabemos que para un coleccionista la caja importa tanto como la figura.
            Calcula tu costo y tiempo de llegada antes de finalizar tu compra.
          </p>
        </div>

        {/* 2-Column Calculator + Guarantee */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Interactive Calculator */}
          <div className="lg:col-span-7 bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="shipping-cp"
                    className="block text-xs font-semibold text-[#eef7ff] mb-1.5"
                  >
                    Código postal (opcional)
                  </label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#85bbed]" />
                    <input
                      id="shipping-cp"
                      type="text"
                      inputMode="numeric"
                      value={postalCode}
                      onChange={(e) => handleCpChange(e.target.value)}
                      placeholder="Ej. 170150"
                      maxLength={6}
                      className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  {cpDetected && (
                    <p className="text-[11px] text-[#7ef0a6] mt-1">
                      Zona detectada: {SHIPPING_ZONES[selectedZone].label}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="shipping-zone"
                    className="block text-xs font-semibold text-[#eef7ff] mb-1.5"
                  >
                    Zona de destino
                  </label>
                  <select
                    id="shipping-zone"
                    value={selectedZone}
                    onChange={(e) => {
                      onChangeZone(e.target.value as ShippingZone);
                      setCpDetected(false);
                    }}
                    className="w-full h-11 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] cursor-pointer"
                  >
                    {(Object.keys(SHIPPING_ZONES) as ShippingZone[]).map((key) => (
                      <option key={key} value={key}>
                        {SHIPPING_ZONES[key].label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#96c9f7] mt-1">
                    {SHIPPING_ZONES[selectedZone].statesHint}
                  </p>
                </div>
              </div>

              {/* Method Options */}
              <div>
                <span className="block text-xs font-semibold text-[#eef7ff] mb-2">
                  Tipo de envío
                </span>
                <div className="space-y-2.5">
                  {(Object.keys(SHIPPING_METHODS) as ShippingMethod[]).map((methodKey) => {
                    const m = SHIPPING_METHODS[methodKey];
                    const cost = calculateShippingCost(selectedZone, methodKey, cartSubtotal);
                    const methodEta = getEtaLabel(selectedZone, methodKey);
                    const active = selectedMethod === methodKey;
                    return (
                      <button
                        key={methodKey}
                        type="button"
                        onClick={() => onChangeMethod(methodKey)}
                        className={`w-full text-left p-3.5 sm:p-4 rounded-lg border flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                          active
                            ? 'border-[#5cd1ff] bg-[#144091]'
                            : 'border-[#2256b0] bg-[#08204f] hover:border-[#3f93f0]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold text-[#eef7ff]">
                            {m.label}
                          </span>
                          <span className="block text-xs text-[#a1d0f8] mt-0.5">
                            {m.carrier} · {methodEta}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-[#5cd1ff] tabular-nums whitespace-nowrap shrink-0">
                          {cost === 0 ? 'Sin costo' : formatMxn(cost)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Result Summary Strip */}
            <div className="mt-6 pt-5 border-t border-[#1e4fa8] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#a1d0f8]">
                  Estimado guardado para tu carrito · {eta}
                </p>
                <p className="text-xl font-bold text-[#5cd1ff] tabular-nums mt-0.5">
                  {estimatedCost === 0 ? 'Retiro sin costo ($0)' : formatMxn(estimatedCost)}
                </p>
              </div>
              {cartSubtotal > 0 && (
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="px-4 py-2.5 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  Ir al carrito ({formatMxn(cartSubtotal)})
                </button>
              )}
            </div>
          </div>

          {/* Packaging Standards */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-6 sm:p-7 flex-1 space-y-5">
              <h3 className="font-display text-lg font-bold text-[#eef7ff]">
                Cómo protegemos tu figura
              </h3>
              <ul className="space-y-4 text-sm text-[#c4e5ff]">
                <li className="flex items-start gap-3">
                  <Box className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#eef7ff]">Caja rígida doble corrugado</strong>{' '}
                    con espacio de amortiguación alrededor del empaque original.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#eef7ff]">Doble capa de burbuja y esquineros</strong>{' '}
                    para evitar abolladuras en el traslado terrestre o aéreo.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Truck className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#eef7ff]">Guía de rastreo en tu cuenta</strong>{' '}
                    en menos de 24–48 horas hábiles tras confirmar tu pedido.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#eef7ff]">Garantía de entrega</strong>{' '}
                    ante extravío o daño severo documentado al abrir el paquete.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Claim-to-Proof Collector Testimonials */}
        <div className="pt-8 border-t border-[#1e4fa8]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#eef7ff]">
              Opiniones de coleccionistas sobre nuestros envíos
            </h3>
            <p className="text-xs text-[#96c9f7] tabular-nums">
              99.2% entregas sin daño de caja en los últimos 120 envíos
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {COLLECTOR_REVIEWS.map((rev) => (
              <figure
                key={rev.id}
                className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-5 flex flex-col justify-between"
              >
                <blockquote className="text-sm text-[#d1ecff] leading-relaxed mb-4">
                  “{rev.quote}”
                </blockquote>
                <figcaption className="pt-3 border-t border-[#1d4da6] text-xs">
                  <span className="block font-semibold text-[#eef7ff]">{rev.name}</span>
                  <span className="text-[#96c9f7]">
                    {rev.role} · {rev.city}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

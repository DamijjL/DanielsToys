import { useState } from 'react';
import { Box, CheckCircle2, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { COLLECTOR_REVIEWS, FREE_SHIPPING_THRESHOLD_MXN } from '../data/catalog';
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
  const missingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD_MXN - cartSubtotal);
  const freeProgress = Math.min(100, Math.round((cartSubtotal / FREE_SHIPPING_THRESHOLD_MXN) * 100));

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
      className={compact ? 'bg-[#092152] border-y border-[#1f4794]' : 'bg-[#071c47]'}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
        {/* Heading */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#6cc4ff] tracking-wide mb-1.5">
            Cobertura nacional y empaque de colección
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#e8f4ff] tracking-tight mb-3">
            Envíos seguros para tus cajas
          </h1>
          <p className="text-sm sm:text-base text-[#a8caf0] leading-relaxed">
            Sabemos que para un coleccionista la caja importa tanto como la figura.
            Calcula tu costo y tiempo de llegada antes de finalizar tu compra.
          </p>
        </div>

        {/* 2-Column Calculator + Guarantee */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Interactive Calculator */}
          <div className="lg:col-span-7 bg-[#0c2861] border border-[#224e9e] rounded-xl p-6 sm:p-8 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="shipping-cp"
                    className="block text-xs font-semibold text-[#e8f4ff] mb-1.5"
                  >
                    Código postal (opcional)
                  </label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7fa9d9]" />
                    <input
                      id="shipping-cp"
                      type="text"
                      inputMode="numeric"
                      value={postalCode}
                      onChange={(e) => handleCpChange(e.target.value)}
                      placeholder="Ej. 170150"
                      maxLength={6}
                      className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm font-mono text-[#e8f4ff] placeholder:text-[#6f96c4]"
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
                    className="block text-xs font-semibold text-[#e8f4ff] mb-1.5"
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
                    className="w-full h-11 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] cursor-pointer"
                  >
                    {(Object.keys(SHIPPING_ZONES) as ShippingZone[]).map((key) => (
                      <option key={key} value={key}>
                        {SHIPPING_ZONES[key].label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#8eb8e8] mt-1">
                    {SHIPPING_ZONES[selectedZone].statesHint}
                  </p>
                </div>
              </div>

              {/* Method Options */}
              <div>
                <span className="block text-xs font-semibold text-[#e8f4ff] mb-2">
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
                            ? 'border-[#6cc4ff] bg-[#143a85]'
                            : 'border-[#234d9c] bg-[#081d48] hover:border-[#4b85db]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold text-[#e8f4ff]">
                            {m.label}
                          </span>
                          <span className="block text-xs text-[#98c0eb] mt-0.5">
                            {m.carrier} · {methodEta}
                          </span>
                        </div>
                        <span className="text-sm font-bold text-[#6cc4ff] tabular-nums whitespace-nowrap shrink-0">
                          {cost === 0 ? 'Gratis' : formatMxn(cost)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Result Summary Strip */}
            <div className="mt-6 pt-5 border-t border-[#1f4794] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#98c0eb]">
                  Estimado guardado para tu carrito · {eta}
                </p>
                <p className="text-xl font-bold text-[#6cc4ff] tabular-nums mt-0.5">
                  {estimatedCost === 0 ? 'Envío gratis ($0)' : formatMxn(estimatedCost)}
                </p>
              </div>
              {cartSubtotal > 0 && (
                <button
                  type="button"
                  onClick={onOpenCart}
                  className="px-4 py-2.5 rounded-lg bg-[#1761db] hover:bg-[#2270f0] text-[#e8f4ff] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[42px]"
                >
                  Ir al carrito ({formatMxn(cartSubtotal)})
                </button>
              )}
            </div>
          </div>

          {/* Packaging Standards + Free Shipping Progress */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div className="bg-gradient-to-br from-[#10388a] to-[#0b2a6b] border border-[#2f63bf] text-[#e8f4ff] rounded-xl p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-xs text-[#bdd8f8] mb-2">
                <span>Beneficio de envío estándar gratis</span>
                <span className="font-semibold tabular-nums text-[#6cc4ff]">
                  {formatMxn(FREE_SHIPPING_THRESHOLD_MXN)}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#06183d] overflow-hidden mb-3">
                <div
                  className="h-full bg-[#6cc4ff] transition-[width] duration-300"
                  style={{ width: `${freeProgress}%` }}
                />
              </div>
              <p className="text-sm text-[#d4e7fc] leading-relaxed">
                {missingForFree === 0
                  ? '¡Tu carrito ya califica para envío estándar asegurado sin costo!'
                  : cartSubtotal === 0
                    ? `Agrega figuras por ${formatMxn(FREE_SHIPPING_THRESHOLD_MXN)} o más y el envío estándar asegurado va por nuestra cuenta.`
                    : `Te faltan ${formatMxn(missingForFree)} en tu carrito para desbloquear envío estándar gratis.`}
              </p>
            </div>

            <div className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-6 sm:p-7 flex-1 space-y-5">
              <h3 className="font-display text-lg font-bold text-[#e8f4ff]">
                Cómo protegemos tu figura
              </h3>
              <ul className="space-y-4 text-sm text-[#b9d6f7]">
                <li className="flex items-start gap-3">
                  <Box className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#e8f4ff]">Caja rígida doble corrugado</strong>{' '}
                    con espacio de amortiguación alrededor del empaque original.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#e8f4ff]">Doble capa de burbuja y esquineros</strong>{' '}
                    para evitar abolladuras en el traslado terrestre o aéreo.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <Truck className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#e8f4ff]">Guía de rastreo en tu cuenta</strong>{' '}
                    en menos de 24–48 horas hábiles tras confirmar tu pedido.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-1" />
                  <span>
                    <strong className="text-[#e8f4ff]">Garantía de entrega</strong>{' '}
                    ante extravío o daño severo documentado al abrir el paquete.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Claim-to-Proof Collector Testimonials */}
        <div className="pt-8 border-t border-[#1f4794]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#e8f4ff]">
              Opiniones de coleccionistas sobre nuestros envíos
            </h3>
            <p className="text-xs text-[#8eb8e8] tabular-nums">
              99.2% entregas sin daño de caja en los últimos 120 envíos
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {COLLECTOR_REVIEWS.map((rev) => (
              <figure
                key={rev.id}
                className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-5 flex flex-col justify-between"
              >
                <blockquote className="text-sm text-[#c7dffb] leading-relaxed mb-4">
                  “{rev.quote}”
                </blockquote>
                <figcaption className="pt-3 border-t border-[#1e4694] text-xs">
                  <span className="block font-semibold text-[#e8f4ff]">{rev.name}</span>
                  <span className="text-[#8eb8e8]">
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

import { useEffect } from 'react';
import { Camera, FileText, ShieldCheck, Truck, X } from 'lucide-react';

interface TermsModalProps {
  open: boolean;
  onClose: () => void;
  onAccept?: () => void;
  ownerName: string;
}

export function TermsModal({ open, onClose, onAccept, ownerName }: TermsModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-[#020c21]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] bg-[#0a275e] border border-[#2e84f0] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#eef7ff]"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#08204f] border-b border-[#1e4fa8] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#ff5cae] shrink-0" />
            <div className="min-w-0">
              <h2
                id="terms-modal-title"
                className="font-display text-lg font-bold text-[#eef7ff] truncate"
              >
                Términos y Condiciones de Compra
              </h2>
              <p className="text-[11px] text-[#96c9f7]">
                {ownerName} · Envíos en Ecuador (USD)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar términos y condiciones"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#b0d9ff] hover:bg-[#133c87] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 text-xs sm:text-sm text-[#d4efff] leading-relaxed">
          {/* Highlighted evidence warning */}
          <div className="rounded-xl border border-[#f59e0b]/70 bg-[#2d1f06] p-4 flex items-start gap-3 text-[#ffe6a7]">
            <Camera className="w-5 h-5 text-[#fbbf24] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-[#fde68a]">
                Aviso obligatorio: guarda tus comprobantes
              </p>
              <p className="text-xs leading-relaxed">
                Antes y después de pagar, <strong>guarda capturas de pantalla claras</strong> de tu
                transferencia, Deuna!, PayPhone, PayPal o recibo de tarjeta, junto con el{' '}
                <strong>número de transacción</strong> y el <strong>código de pedido (#DT-...)</strong>.
                Estos respaldos son indispensables para validar tu compra o resolver cualquier reclamo.
              </p>
            </div>
          </div>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span className="font-mono text-xs text-[#ff5cae]">01</span>
              <span>Precios y moneda</span>
            </h3>
            <p className="text-[#b5dcff]">
              Todos los precios publicados en la tienda están expresados en{' '}
              <strong className="text-white">dólares estadounidenses (USD)</strong>. El costo de envío
              se calcula según la provincia/zona y modalidad seleccionada antes de confirmar el pedido.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span className="font-mono text-xs text-[#ff5cae]">02</span>
              <span>Pagos digitales y verificación</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-[#b5dcff]">
              <li>
                En pagos digitales (Deuna!, transferencia bancaria, PayPhone, PayPal o link de
                tarjeta), el pedido queda en estado <em>Pendiente</em> hasta que nuestro equipo
                verifique el ingreso real del dinero.
              </li>
              <li>
                Es responsabilidad del comprador registrar el número de comprobante correcto y
                conservar la captura de pantalla del pago hasta recibir el pedido conforme.
              </li>
              <li>
                No envíes contraseñas bancarias, CVV, códigos SMS ni fotografías completas de
                tarjetas por ningún medio. Daniels Toys no almacena datos bancarios ni de tarjetas.
              </li>
              <li>
                <strong>Comprobante tributario / facturación:</strong> si necesitas factura o nota
                de venta con tus datos (cédula o RUC), solicítala al confirmar tu pago indicando tu
                código de pedido.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span className="font-mono text-xs text-[#ff5cae]">03</span>
              <Truck className="w-4 h-4 text-[#5cd1ff]" />
              <span>Envíos y tiempos de entrega</span>
            </h3>
            <p className="text-[#b5dcff]">
              Realizamos despachos a las 24 provincias de Ecuador. Los tiempos de entrega mostrados
              en la calculadora son estimados en días hábiles y comienzan a contar{' '}
              <strong className="text-white">una vez verificado el pago</strong>. Revisa que tu
              nombre, teléfono, dirección y código postal sean exactos; costos por reenvíos debido
              a datos incorrectos o ausencia en domicilio corren por cuenta del comprador.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span className="font-mono text-xs text-[#ff5cae]">04</span>
              <span>Cancelaciones, reclamos y apertura</span>
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-[#b5dcff]">
              <li>
                Puedes cancelar un pedido únicamente mientras se encuentre en estado{' '}
                <em>Pendiente</em> y antes de que haya sido despachado.
              </li>
              <li>
                Al recibir tu paquete, recomendamos grabar un{' '}
                <strong className="text-white">video continuo de apertura (unboxing)</strong>{' '}
                mostrando la guía y el estado de la caja sellada. Este video, junto con tus
                capturas de pago, respalda cualquier reclamo por daños en el transporte.
              </li>
              <li>
                Las figuras bajo pedido se importan específicamente para cada cliente; una vez
                aprobada la cotización y confirmado el encargo, los cambios están sujetos a
                disponibilidad del proveedor.
              </li>
            </ul>
          </section>

          <section className="space-y-1.5">
            <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <span className="font-mono text-xs text-[#ff5cae]">05</span>
              <ShieldCheck className="w-4 h-4 text-[#7ef0a6]" />
              <span>Privacidad y derechos del comprador</span>
            </h3>
            <p className="text-[#b5dcff]">
              Tu información de contacto y dirección se utiliza exclusivamente para coordinar el
              empaque, cobro, comprobante de venta y entrega de tus pedidos, conforme a buenas
              prácticas de protección de datos personales y derechos del consumidor en Ecuador.
              Puedes solicitar la corrección o eliminación de tus datos escribiendo a los canales
              oficiales de la tienda.
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#08204f] border-t border-[#1e4fa8] flex flex-wrap items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-10 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:bg-[#144091] text-xs sm:text-sm font-semibold text-[#d4efff] cursor-pointer"
          >
            Cerrar
          </button>
          {onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="px-5 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-xs sm:text-sm font-bold cursor-pointer shadow-md shadow-[#d90b74]/30"
            >
              Aceptar términos y continuar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { ExternalLink, MessageCircle } from 'lucide-react';
import { buildWhatsAppUrl, formatWhatsAppDisplay } from '../lib/whatsapp';
import type { ActiveTab, StoreSettings } from '../types/store';

interface FooterProps {
  onNavigate: (tab: ActiveTab) => void;
  onOpenCart: () => void;
  isAdmin: boolean;
  storeSettings: StoreSettings;
}

export function Footer({ onNavigate, onOpenCart, isAdmin, storeSettings }: FooterProps) {
  const ownerWaUrl = buildWhatsAppUrl(
    storeSettings.whatsappPhone,
    `Hola ${storeSettings.ownerName}, quiero consultar o reservar una figura del catálogo.`,
  );
  const formattedPhone = formatWhatsAppDisplay(storeSettings.whatsappPhone);

  return (
    <footer className="mt-auto bg-[#05163f] text-[#c7ddf7] border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-24 md:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
          <div className="md:col-span-5 space-y-3">
            <span className="block font-display text-lg font-extrabold text-white tracking-tight">
              Daniels Toys
            </span>
            <p className="text-xs sm:text-sm text-[#a8c5e8] leading-relaxed max-w-sm">
              Figuras coleccionables de anime con empaque reforzado para vitrina y seguimiento de envío en todo Ecuador.
            </p>
            {storeSettings.demoMode && (
              <p className="text-xs text-[#6cc4ff]">
                Versión en fase demo · Reservas coordinadas directamente con el dueño.
              </p>
            )}
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <p className="font-display font-semibold text-white">Tienda</p>
            <ul className="space-y-1.5 text-xs text-[#a8c5e8]">
              <li>
                <button type="button" onClick={() => onNavigate('tienda')} className="hover:text-white cursor-pointer">
                  Inicio
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('catalogo')} className="hover:text-white cursor-pointer">
                  Catálogo completo
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('encargos')} className="hover:text-white cursor-pointer">
                  Figuras bajo pedido
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('envios')} className="hover:text-white cursor-pointer">
                  Calculadora de envíos
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenCart} className="hover:text-white cursor-pointer">
                  Abrir carrito
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <p className="font-display font-semibold text-white">Atención y reservas</p>
            <ul className="space-y-1.5 text-xs text-[#a8c5e8]">
              <li>
                <button type="button" onClick={() => onNavigate('pedidos')} className="hover:text-white cursor-pointer">
                  Rastrear mis pedidos
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('cuenta')} className="hover:text-white cursor-pointer">
                  Mi cuenta y dirección
                </button>
              </li>
              {ownerWaUrl ? (
                <li className="pt-1">
                  <a
                    href={ownerWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#7ef0a6] hover:text-white font-medium"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp para reservas: {formattedPhone}</span>
                    <ExternalLink className="w-3 h-3 opacity-75" />
                  </a>
                </li>
              ) : (
                <li className="pt-1 text-[#98c0eb]">
                  WhatsApp directo del dueño: próximamente · Puedes reservar desde cada figura.
                </li>
              )}
              {isAdmin && (
                <li>
                  <button type="button" onClick={() => onNavigate('admin')} className="text-[#7ec9ff] hover:text-white cursor-pointer">
                    Panel de administración
                  </button>
                </li>
              )}
              <li className="pt-1 text-[#8eb0da]">
                Despacho de lunes a viernes · 9:00 a 18:00 h
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#8eb0da]">
          <p>© {new Date().getFullYear()} Daniels Toys. Todos los derechos reservados.</p>
          <p>Precios expresados en dólares estadounidenses (USD).</p>
        </div>
      </div>
    </footer>
  );
}

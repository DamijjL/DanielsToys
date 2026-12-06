import {
  ArrowRight,
  ArrowUpRight,
  LayoutGrid,
  Package,
  PackageSearch,
  ShieldCheck,
  Truck,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { FREE_SHIPPING_THRESHOLD_MXN } from '../data/catalog';
import { formatMxn } from '../lib/shipping';
import type { ActiveTab } from '../types/store';

interface HomeOverviewProps {
  catalogCount: number;
  ordersCount: number;
  requestsCount: number;
  wishlistCount: number;
  isSignedIn: boolean;
  onNavigate: (tab: ActiveTab) => void;
}

export function HomeOverview({
  catalogCount,
  ordersCount,
  requestsCount,
  wishlistCount,
  isSignedIn,
  onNavigate,
}: HomeOverviewProps) {
  const sections: {
    id: ActiveTab;
    title: string;
    meta: string;
    description: string;
    action: string;
    icon: typeof LayoutGrid;
  }[] = [
    {
      id: 'catalogo',
      title: 'Catálogo',
      meta: `${catalogCount} ${catalogCount === 1 ? 'figura activa' : 'figuras activas'}`,
      description: 'Busca por nombre, filtra por franquicia, revisa tus favoritos y elige protector acrílico.',
      action: 'Ver figuras',
      icon: LayoutGrid,
    },
    {
      id: 'envios',
      title: 'Envíos',
      meta: `Gratis desde ${formatMxn(FREE_SHIPPING_THRESHOLD_MXN)}`,
      description: 'Calcula costo y tiempo por código postal para Sierra, Costa, Amazonía y Galápagos.',
      action: 'Calcular envío',
      icon: Truck,
    },
    {
      id: 'pedidos',
      title: 'Pedidos',
      meta:
        isSignedIn && ordersCount > 0
          ? `${ordersCount} ${ordersCount === 1 ? 'pedido registrado' : 'pedidos registrados'}`
          : 'Rastreo y guías',
      description: 'Consulta el estado de empaque, copia tu número de guía y revisa el detalle de compra.',
      action: 'Ver pedidos',
      icon: Package,
    },
    {
      id: 'cuenta',
      title: 'Cuenta',
      meta: isSignedIn
        ? `${wishlistCount} en favoritos`
        : 'Acceso con Google',
      description: 'Guarda tu dirección en Ecuador y sincroniza carrito y favoritos entre celular y PC.',
      action: isSignedIn ? 'Abrir perfil' : 'Iniciar sesión',
      icon: UserIcon,
    },
  ];

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-14">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[#1f4794]">
          <div>
            <p className="text-xs font-semibold text-[#6cc4ff] tracking-wide mb-1.5">
              Accesos directos
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#e8f4ff] tracking-tight">
              Secciones de la tienda
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#98c0eb] max-w-md">
            Cada área abre en su propia vista para navegar más rápido desde celular o computador.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onNavigate(sec.id)}
                className="group text-left bg-[#0c2861] hover:bg-[#103275] border border-[#224e9e] hover:border-[#6cc4ff] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#082054] border border-[#2956a8] flex items-center justify-center text-[#6cc4ff] group-hover:border-[#6cc4ff]/70 transition-colors">
                      <Icon className="w-5 h-5" strokeWidth={1.75} />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-[#7caae0] group-hover:text-[#6cc4ff] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-bold text-[#e8f4ff]">
                      {sec.title}
                    </h3>
                    <p className="text-xs font-medium text-[#6cc4ff] tabular-nums mt-0.5">
                      {sec.meta}
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-[#a8caf0] leading-relaxed">
                    {sec.description}
                  </p>
                </div>

                <span className="text-xs font-semibold text-[#e8f4ff] group-hover:text-[#6cc4ff] transition-colors">
                  {sec.action} →
                </span>
              </button>
            );
          })}
        </div>

        {/* Dedicated Figuras Bajo Pedido callout */}
        <div className="bg-gradient-to-r from-[#0a235e] via-[#0e2f78] to-[#0a235e] border border-[#2d62c4] rounded-xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-lg bg-[#071c47] border border-[#4fb7ff]/60 flex items-center justify-center text-[#6cc4ff] shrink-0">
              <PackageSearch className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#6cc4ff] tracking-wide">
                Importación personalizada
                {isSignedIn && requestsCount > 0
                  ? ` · ${requestsCount} ${requestsCount === 1 ? 'solicitud activa' : 'solicitudes'}`
                  : ''}
              </p>
              <h3 className="font-display text-lg sm:text-xl font-bold text-[#e8f4ff] mt-0.5">
                ¿Buscas una figura que no está en el catálogo?
              </h3>
              <p className="text-xs sm:text-sm text-[#a8caf0] mt-1 max-w-xl leading-relaxed">
                Pídela bajo pedido sin costo de cotización. Buscamos ediciones oficiales y preventas y las traemos a cualquier provincia de Ecuador.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('encargos')}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] text-[#041438] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <span>Pedir bajo pedido</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-[#1f4794]">
        <div className="flex items-start gap-3.5">
          <ShieldCheck className="w-5 h-5 text-[#6cc4ff] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="font-display text-sm font-bold text-[#e8f4ff]">
              Empaque para coleccionistas
            </h3>
            <p className="text-xs text-[#9ec2ec] leading-relaxed mt-1">
              Doble caja, burbuja de alta densidad y esquineros rígidos para proteger cada sello.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <Truck className="w-5 h-5 text-[#6cc4ff] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="font-display text-sm font-bold text-[#e8f4ff]">
              Cobertura en las 24 provincias
            </h3>
            <p className="text-xs text-[#9ec2ec] leading-relaxed mt-1">
              Despachos por Servientrega, Urbano y Tramaco con número de guía en tu historial.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <Wallet className="w-5 h-5 text-[#6cc4ff] shrink-0 mt-0.5" strokeWidth={1.75} />
          <div>
            <h3 className="font-display text-sm font-bold text-[#e8f4ff]">
              Pagos flexibles en USD
            </h3>
            <p className="text-xs text-[#9ec2ec] leading-relaxed mt-1">
              Transferencia bancaria, Deuna!, tarjeta o contra entrega según tu ciudad.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

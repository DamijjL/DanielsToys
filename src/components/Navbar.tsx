import {
  Bell,
  Home,
  LayoutGrid,
  Package,
  PackageSearch,
  ShoppingBag,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { BRAND_LOGO_URL } from '../data/catalog';
import type { ActiveTab } from '../types/store';
import { ResilientImage } from './ResilientImage';

interface NavbarProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  cartCount: number;
  onOpenCart: () => void;
  isAdmin: boolean;
  unreadAdminAlerts?: number;
  onOpenAdminAlerts?: () => void;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  mobileLabel?: string;
  icon: typeof Home;
}[] = [
  { id: 'tienda', label: 'Inicio', icon: Home },
  { id: 'catalogo', label: 'Catálogo', icon: LayoutGrid },
  { id: 'encargos', label: 'Bajo pedido', mobileLabel: 'Encargos', icon: PackageSearch },
  { id: 'envios', label: 'Envíos', icon: Truck },
  { id: 'pedidos', label: 'Pedidos', icon: Package },
  { id: 'cuenta', label: 'Cuenta', icon: UserIcon },
];

export function Navbar({
  activeTab,
  onNavigate,
  cartCount,
  onOpenCart,
  isAdmin,
  unreadAdminAlerts = 0,
  onOpenAdminAlerts,
}: NavbarProps) {
  return (
    <>
      <header className="sticky top-0 z-40 h-16 bg-[#082152]/95 backdrop-blur-md border-b border-[#ff45a2]/45">
        <div className="max-w-[var(--app-max-width,1280px)] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 lg:gap-8">
          {/* Zone 1: Single-line Brand with top-left logo */}
          <button
            type="button"
            onClick={() => onNavigate('tienda')}
            className="flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group"
            aria-label="Daniels Toys — Ir al inicio"
          >
            <ResilientImage
              src={BRAND_LOGO_URL}
              alt="Logo Daniels Toys"
              loading="eager"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover ring-2 ring-[#ff45a2]/80 group-hover:ring-[#5cd1ff] transition-shadow shrink-0"
            />
            <span className="font-display text-lg sm:text-xl lg:text-2xl font-black tracking-tight italic whitespace-nowrap pr-1">
              <span className="bg-gradient-to-r from-[#ffffff] to-[#7dd8ff] bg-clip-text text-transparent">
                Daniels{' '}
              </span>
              <span className="bg-gradient-to-r from-[#ff45a2] via-[#ff7cc3] to-[#5cd1ff] bg-clip-text text-transparent">
                Toys
              </span>
            </span>
          </button>

          {/* Zone 2: Concise single-line section links (tablet & desktop) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-3 lg:gap-7 text-[13px] lg:text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                activeTab === item.id ||
                (item.id === 'cuenta' && activeTab === 'admin');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#ff5cae] border-[#ff45a2] font-semibold'
                      : 'text-[#b0d9ff] border-transparent hover:text-[#eef7ff] hover:border-[#ff45a2]/60'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Developer alerts bell (admin-only) + primary cart action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdmin && onOpenAdminAlerts && (
              <button
                type="button"
                onClick={onOpenAdminAlerts}
                aria-label={`Alertas de desarrolladores (${unreadAdminAlerts} sin leer)`}
                title="Alertas de desarrolladores"
                className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-[#2864c4] bg-[#0c2d6e] hover:border-[#ff45a2] hover:bg-[#144091] text-[#d4efff] hover:text-[#eef7ff] transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadAdminAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#d90b74] text-white text-[10px] font-extrabold tabular-nums flex items-center justify-center leading-none">
                    {unreadAdminAlerts > 99 ? '99+' : unreadAdminAlerts}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Abrir carrito, ${cartCount} artículos`}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] shadow-sm shadow-[#d90b74]/35"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span className="hidden min-[380px]:inline">Carrito</span>
              <span className="tabular-nums text-[#ffe0ef]">({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar for instant access to each separate section */}
      <nav
        aria-label="Secciones de la tienda"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#05173b]/95 backdrop-blur-md border-t border-[#1f52ad] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-6 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              activeTab === item.id ||
              (item.id === 'cuenta' && activeTab === 'admin');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#ff5cae] font-semibold'
                    : 'text-[#a6d2fa] hover:text-[#eef7ff]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-2 h-0.5 bg-[#ff45a2] rounded-b"
                  />
                )}
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.1 : 1.75} />
                <span className="truncate max-w-full px-0.5">
                  {item.mobileLabel ?? item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}

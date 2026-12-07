import { useState } from 'react';
import {
  Bell,
  Home,
  LayoutGrid,
  Package,
  PackageSearch,
  ShoppingBag,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { BRAND_LOGO_URL, FREE_SHIPPING_THRESHOLD_MXN } from '../data/catalog';
import { formatMxn } from '../lib/shipping';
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
  demoMode?: boolean;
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
  demoMode = false,
}: NavbarProps) {
  const [bannerVisible, setBannerVisible] = useState(true);

  return (
    <>
      {bannerVisible && (
        <div className="bg-[#041130] text-[#cbe3fc] text-xs px-4 py-2 border-b border-[#1c428a]/60">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
            <span className="hidden sm:block w-5" aria-hidden="true" />
            <p className="text-center leading-snug truncate">
              {demoMode && (
                <>
                  <span className="font-semibold text-[#6cc4ff]">Fase Demo</span> ·{' '}
                </>
              )}
              Envío asegurado a todo Ecuador · Gratis desde{' '}
              <span className="font-semibold text-[#e8f4ff] tabular-nums">
                {formatMxn(FREE_SHIPPING_THRESHOLD_MXN)}
              </span>{' '}
              · Cupón <span className="font-mono font-medium text-[#6cc4ff]">DANIELS10</span>
            </p>
            <button
              type="button"
              onClick={() => setBannerVisible(false)}
              aria-label="Cerrar aviso de envío"
              className="p-1 text-[#8eb8e8] hover:text-[#e8f4ff] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 h-16 bg-[#082054]/95 backdrop-blur-md border-b border-[#1f4999]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand with top-left logo */}
          <button
            type="button"
            onClick={() => onNavigate('tienda')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group"
            aria-label="Daniels Toys — Ir al inicio"
          >
            <ResilientImage
              src={BRAND_LOGO_URL}
              alt="Logo Daniels Toys"
              loading="eager"
              className="w-10 h-10 rounded-full object-cover ring-2 ring-[#6cc4ff]/60 group-hover:ring-[#6cc4ff] transition-shadow shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#e8f4ff] whitespace-nowrap">
              Daniels Toys
            </span>
          </button>

          {/* Zone 2: Concise single-line section links (desktop) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium"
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
                      ? 'text-[#e8f4ff] border-[#6cc4ff] font-semibold'
                      : 'text-[#a6c8f0] border-transparent hover:text-[#e8f4ff] hover:border-[#4b85db]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Developer alerts bell (admin-only) + primary cart action */}
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && onOpenAdminAlerts && (
              <button
                type="button"
                onClick={onOpenAdminAlerts}
                aria-label={`Alertas de desarrolladores (${unreadAdminAlerts} sin leer)`}
                title="Alertas de desarrolladores"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#2a5ab3] bg-[#0c2861] hover:bg-[#143a85] text-[#cbe3fc] hover:text-[#e8f4ff] transition-colors cursor-pointer shrink-0"
              >
                <Bell className="w-4 h-4" />
                {unreadAdminAlerts > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4fb7ff] text-[#041438] text-[10px] font-extrabold tabular-nums flex items-center justify-center leading-none">
                    {unreadAdminAlerts > 99 ? '99+' : unreadAdminAlerts}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Abrir carrito, ${cartCount} artículos`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1761db] hover:bg-[#2270f0] text-[#e8f4ff] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" />
              <span>Carrito</span>
              <span className="tabular-nums text-[#cbe3fc]">({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar for instant access to each separate section */}
      <nav
        aria-label="Secciones de la tienda"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#05163f]/95 backdrop-blur-md border-t border-[#1f4999] pb-[env(safe-area-inset-bottom)]"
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
                    ? 'text-[#6cc4ff] font-semibold'
                    : 'text-[#9ec2ec] hover:text-[#e8f4ff]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-2 h-0.5 bg-[#6cc4ff] rounded-b"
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

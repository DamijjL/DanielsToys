import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Settings2,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BLUEPRINT_LIMITS, type ShippingAddress } from '../types/store';

interface AccountViewProps {
  user: User | null;
  isAdmin: boolean;
  savedAddress: ShippingAddress | null;
  ordersCount: number;
  wishlistCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveAddress: (addr: ShippingAddress) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenOrders: () => void;
  onOpenCatalog: () => void;
}

export function AccountView({
  user,
  isAdmin,
  savedAddress,
  ordersCount,
  wishlistCount,
  onSignIn,
  onSignOut,
  onSaveAddress,
  onOpenAdmin,
  onOpenOrders,
  onOpenCatalog,
}: AccountViewProps) {
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!user) return;
    setRecipientName(savedAddress?.recipientName || user.displayName || '');
    setPhone(savedAddress?.phone || '');
    setAddress(savedAddress?.address || '');
    setCity(savedAddress?.city || '');
    setStateName(savedAddress?.state || '');
    setPostalCode(savedAddress?.postalCode || '');
  }, [savedAddress, user]);

  const isLocked = Boolean(savedAddress?.locked);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || isLocked) return;
    setErrorMsg('');
    setSaving(true);
    try {
      await onSaveAddress({
        email: user.email || '',
        recipientName,
        phone,
        address,
        city,
        state: stateName,
        postalCode: postalCode.replace(/\D/g, '').slice(0, 10),
        locked: true,
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 3000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar tu dirección. Verifica todos los campos.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="pb-6 border-b border-[#1f4794]">
        <p className="text-xs font-semibold text-[#6cc4ff] tracking-wide mb-1.5">
          Perfil de coleccionista
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#e8f4ff] tracking-tight">
          Mi cuenta
        </h1>
      </div>

      {!user ? (
        <div className="mt-10 bg-[#0c2861] border border-[#224e9e] rounded-xl p-8 sm:p-12 text-center">
          <UserIcon className="w-10 h-10 text-[#6cc4ff] mx-auto mb-3" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-bold text-[#e8f4ff] mb-2">
            Conecta tu cuenta de Google
          </h2>
          <p className="text-sm text-[#a6c8f0] max-w-md mx-auto mb-6 leading-relaxed">
            Sincroniza tu carrito, tus figuras favoritas, tu dirección de envío y el historial de pedidos en celular y PC.
          </p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#4fb7ff] hover:bg-[#70c8ff] text-[#041438] text-sm font-bold cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Iniciar sesión con Google</span>
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Profile Summary */}
          <div className="md:col-span-4 space-y-4">
            <div className="bg-[#0c2861] border border-[#224e9e] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Avatar'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-[#3a73cf]"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#143a85] text-[#e8f4ff] flex items-center justify-center font-display font-bold text-lg">
                    {(user.displayName || user.email || 'D')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-display font-bold text-[#e8f4ff] truncate">
                    {user.displayName || 'Coleccionista'}
                  </p>
                  <p className="text-xs text-[#8eb8e8] truncate">{user.email}</p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#1e4694] grid grid-cols-2 gap-3 text-center">
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="p-3 rounded-lg bg-[#081d48] hover:bg-[#143a85] border border-[#1f4794] transition-colors cursor-pointer"
                >
                  <span className="block text-xl font-bold text-[#6cc4ff] tabular-nums">
                    {ordersCount}
                  </span>
                  <span className="text-xs text-[#a6c8f0]">Pedidos</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCatalog}
                  className="p-3 rounded-lg bg-[#081d48] hover:bg-[#143a85] border border-[#1f4794] transition-colors cursor-pointer"
                >
                  <span className="block text-xl font-bold text-[#6cc4ff] tabular-nums">
                    {wishlistCount}
                  </span>
                  <span className="text-xs text-[#a6c8f0]">Favoritos</span>
                </button>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#1761db] hover:bg-[#2270f0] text-[#e8f4ff] text-xs font-semibold cursor-pointer"
                >
                  <Settings2 className="w-4 h-4" />
                  <span>Abrir Panel Admin</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-[#2a5ab3] bg-[#081d48] hover:bg-[#11347a] text-xs font-semibold text-[#cbe3fc] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>

          {/* Saved Shipping Address Form — Write-once & developer-locked */}
          <form
            onSubmit={handleSubmit}
            className="md:col-span-8 bg-[#0c2861] border border-[#224e9e] rounded-xl p-6 sm:p-7 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#e8f4ff]">
                  Datos personales y dirección de envío
                </h2>
                <p className="text-xs text-[#98c0eb] mt-0.5">
                  {isLocked
                    ? 'Tus datos están guardados y protegidos en Firebase.'
                    : 'Registra tus datos completos una sola vez. Se autocompletarán en el carrito.'}
                </p>
              </div>
              {isLocked && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7ef0a6] shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Protegidos</span>
                </span>
              )}
            </div>

            {isLocked ? (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#082054] border border-[#2956a8] text-xs text-[#cbe3fc] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                <div>
                  Por seguridad, esta información quedó bloqueada tras guardarse y{' '}
                  <strong className="text-[#e8f4ff]">
                    solo los desarrolladores autorizados pueden modificarla
                  </strong>
                  . Si necesitas corregir algún dato, solicítalo al equipo de Daniels Toys.
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#082054] border border-[#2956a8] text-xs text-[#a8caf0] leading-relaxed">
                <Lock className="w-4 h-4 text-[#6cc4ff] shrink-0 mt-0.5" />
                <span>
                  Revisa bien antes de guardar: por seguridad, una vez registrados tus datos quedarán bloqueados y solo los desarrolladores podrán cambiarlos.
                </span>
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="text-xs text-[#ffb3c6] bg-[#3b1526] border border-[#963653] p-3 rounded-lg">
                {errorMsg}
              </p>
            )}

            <div>
              <label htmlFor="acc-name" className="block text-xs font-medium text-[#cbe3fc] mb-1">
                Nombre de quien recibe {!isLocked && '*'}
              </label>
              <input
                id="acc-name"
                type="text"
                required
                disabled={isLocked}
                minLength={BLUEPRINT_LIMITS.recipientNameMin}
                maxLength={BLUEPRINT_LIMITS.recipientNameMax}
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] disabled:opacity-75 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="acc-phone" className="block text-xs font-medium text-[#cbe3fc] mb-1">
                  Teléfono {!isLocked && '*'}
                </label>
                <input
                  id="acc-phone"
                  type="tel"
                  required
                  disabled={isLocked}
                  minLength={BLUEPRINT_LIMITS.phoneMin}
                  maxLength={BLUEPRINT_LIMITS.phoneMax}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="099 123 4567"
                  className="w-full h-10 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f96c4] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label htmlFor="acc-cp" className="block text-xs font-medium text-[#cbe3fc] mb-1">
                  Código postal {!isLocked && '*'}
                </label>
                <input
                  id="acc-cp"
                  type="text"
                  inputMode="numeric"
                  required
                  disabled={isLocked}
                  minLength={4}
                  maxLength={10}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="170150"
                  className="w-full h-10 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm font-mono text-[#e8f4ff] placeholder:text-[#6f96c4] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div>
              <label htmlFor="acc-addr" className="block text-xs font-medium text-[#cbe3fc] mb-1">
                Calle principal, secundaria y sector {!isLocked && '*'}
              </label>
              <input
                id="acc-addr"
                type="text"
                required
                disabled={isLocked}
                minLength={BLUEPRINT_LIMITS.addressMin}
                maxLength={BLUEPRINT_LIMITS.addressMax}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Av. Amazonas N24-120 y Colón, La Mariscal"
                className="w-full h-10 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f96c4] disabled:opacity-75 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="acc-city" className="block text-xs font-medium text-[#cbe3fc] mb-1">
                  Ciudad {!isLocked && '*'}
                </label>
                <input
                  id="acc-city"
                  type="text"
                  required
                  disabled={isLocked}
                  minLength={BLUEPRINT_LIMITS.cityMin}
                  maxLength={BLUEPRINT_LIMITS.cityMax}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Quito"
                  className="w-full h-10 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f96c4] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label htmlFor="acc-state" className="block text-xs font-medium text-[#cbe3fc] mb-1">
                  Provincia {!isLocked && '*'}
                </label>
                <input
                  id="acc-state"
                  type="text"
                  required
                  disabled={isLocked}
                  minLength={BLUEPRINT_LIMITS.stateMin}
                  maxLength={BLUEPRINT_LIMITS.stateMax}
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  placeholder="Pichincha"
                  className="w-full h-10 px-3 rounded-lg border border-[#2956a8] bg-[#071c47] text-sm text-[#e8f4ff] placeholder:text-[#6f96c4] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {!isLocked ? (
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 h-10 rounded-lg bg-[#1761db] hover:bg-[#2270f0] text-[#e8f4ff] text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Guardando y bloqueando...' : 'Guardar y proteger datos'}</span>
                </button>
              ) : isAdmin ? (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-lg border border-[#4fb7ff] bg-[#082054] hover:bg-[#123780] text-[#e8f4ff] text-xs font-semibold cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#6cc4ff]" />
                  <span>Modificar desde Panel Admin → Clientes</span>
                </button>
              ) : null}

              {savedToast && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#7ef0a6]">
                  <Check className="w-4 h-4" />
                  Guardados y bloqueados correctamente
                </span>
              )}
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  clearLockoutState,
  formatFirebaseAuthError,
  getRemainingLockSeconds,
  recordFailedAttempt,
  validateStrongPassword,
} from '../lib/security';
import { BLUEPRINT_LIMITS, type ShippingAddress } from '../types/store';

export interface EmailSignupPayload {
  displayName: string;
  email: string;
  password: string;
  phone: string;
  city: string;
  state: string;
}

interface AccountViewProps {
  user: User | null;
  isAdmin: boolean;
  savedAddress: ShippingAddress | null;
  ordersCount: number;
  wishlistCount: number;
  onSignIn: () => Promise<void>;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onRegisterEmail: (payload: EmailSignupPayload) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onSaveAddress: (addr: ShippingAddress) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenConsole: () => void;
  onOpenOrders: () => void;
  onOpenCatalog: () => void;
}

type AuthMode = 'login' | 'register' | 'reset';

export function AccountView({
  user,
  isAdmin,
  savedAddress,
  ordersCount,
  wishlistCount,
  onSignIn,
  onSignInEmail,
  onRegisterEmail,
  onResetPassword,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onSaveAddress,
  onOpenAdmin,
  onOpenConsole,
  onOpenOrders,
  onOpenCatalog,
}: AccountViewProps) {
  // Auth UI state
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authCity, setAuthCity] = useState('');
  const [authState, setAuthState] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');
  const [lockSeconds, setLockSeconds] = useState(() => getRemainingLockSeconds('auth'));

  // Verification actions
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  // Shipping address form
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
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds(getRemainingLockSeconds('auth'));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  useEffect(() => {
    if (!user) return;
    setRecipientName(savedAddress?.recipientName || user.displayName || '');
    setPhone(savedAddress?.phone || '');
    setAddress(savedAddress?.address || '');
    setCity(savedAddress?.city || '');
    setStateName(savedAddress?.state || '');
    setPostalCode(savedAddress?.postalCode || '');
  }, [savedAddress, user]);

  const passwordCheck = useMemo(
    () => validateStrongPassword(authPassword, authEmail, authName),
    [authPassword, authEmail, authName],
  );

  const isLocked = Boolean(savedAddress?.locked);
  const isPasswordUser = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password'),
  );

  const switchAuthMode = (next: AuthMode) => {
    setAuthMode(next);
    setAuthError('');
    setAuthSuccess('');
    setShowPassword(false);
  };

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');

    const currentLock = getRemainingLockSeconds('auth');
    if (currentLock > 0) {
      setLockSeconds(currentLock);
      setAuthError(`Acceso pausado por seguridad. Intenta nuevamente en ${currentLock} s.`);
      return;
    }

    const cleanEmail = authEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAuthError('Ingresa un correo electrónico válido.');
      return;
    }

    if (authMode === 'reset') {
      setAuthBusy(true);
      try {
        await onResetPassword(cleanEmail);
        setAuthSuccess(
          'Si el correo tiene una cuenta registrada, te enviamos un enlace para restablecer tu contraseña.',
        );
      } catch (err) {
        setAuthError(formatFirebaseAuthError(err));
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (authMode === 'register') {
      const cleanName = authName.trim();
      if (cleanName.length < 2) {
        setAuthError('Ingresa tu nombre completo.');
        return;
      }
      if (!passwordCheck.valid) {
        setAuthError('Tu contraseña aún no cumple todos los requisitos de seguridad.');
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setAuthError('Las contraseñas no coinciden.');
        return;
      }
      if (authPhone.trim() && authPhone.trim().length < 7) {
        setAuthError('El teléfono debe tener al menos 7 dígitos o dejarse en blanco.');
        return;
      }

      setAuthBusy(true);
      try {
        await onRegisterEmail({
          displayName: cleanName,
          email: cleanEmail,
          password: authPassword,
          phone: authPhone.trim(),
          city: authCity.trim(),
          state: authState.trim(),
        });
        clearLockoutState('auth');
        setAuthPassword('');
        setAuthConfirmPassword('');
        setAuthSuccess(
          'Cuenta creada. Revisa tu correo y haz clic en el enlace de verificación para activar tu cuenta.',
        );
      } catch (err) {
        setAuthError(formatFirebaseAuthError(err));
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    // Login mode
    if (!authPassword) {
      setAuthError('Ingresa tu contraseña.');
      return;
    }

    setAuthBusy(true);
    try {
      await onSignInEmail(cleanEmail, authPassword);
      clearLockoutState('auth');
      setLockSeconds(0);
      setAuthPassword('');
    } catch (err) {
      const lockResult = recordFailedAttempt('auth');
      if (lockResult.lockedSeconds > 0) {
        setLockSeconds(lockResult.lockedSeconds);
        setAuthError(
          `Demasiados intentos fallidos. Acceso bloqueado temporalmente por ${lockResult.lockedSeconds} s.`,
        );
      } else {
        setAuthError(
          `${formatFirebaseAuthError(err)} (${lockResult.remainingBeforeLock} intento(s) restante(s) antes de bloqueo temporal).`,
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthSuccess('');
    setAuthBusy(true);
    try {
      await onSignIn();
      clearLockoutState('auth');
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResend = async () => {
    setVerifyMsg('');
    setResending(true);
    try {
      await onResendVerification();
      setVerifyMsg('Correo de verificación reenviado. Revisa tu bandeja de entrada o spam.');
    } catch (err) {
      setVerifyMsg(formatFirebaseAuthError(err));
    } finally {
      setResending(false);
    }
  };

  const handleCheckVerified = async () => {
    setVerifyMsg('');
    setVerifying(true);
    try {
      const verified = await onRefreshVerification();
      if (!verified) {
        setVerifyMsg(
          'Aún no aparece confirmado. Abre el enlace que enviamos a tu correo y vuelve a presionar aquí.',
        );
      }
    } catch (err) {
      setVerifyMsg(formatFirebaseAuthError(err));
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmitAddress = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || isLocked || !user.emailVerified) return;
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

  const strengthColors = [
    'bg-[#ff5c7a]',
    'bg-[#ff5c7a]',
    'bg-[#f59e0b]',
    'bg-[#38bdf8]',
    'bg-[#22d3ee]',
    'bg-[#7ef0a6]',
  ];

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="pb-6 border-b border-[#1e4fa8]">
        <p className="text-xs font-semibold text-[#ff5cae] tracking-wide mb-1.5">
          Perfil de coleccionista
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#eef7ff] tracking-tight">
          Mi cuenta
        </h1>
      </div>

      {!user ? (
        <div className="mt-10 max-w-xl mx-auto bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-6 sm:p-8 shadow-xl space-y-6">
          {/* Segmented tabs */}
          <div className="grid grid-cols-2 p-1 rounded-lg bg-[#061c45] border border-[#2157b3] gap-1">
            <button
              type="button"
              onClick={() => switchAuthMode('login')}
              className={`h-9 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                authMode === 'login' || authMode === 'reset'
                  ? 'bg-[#d90b74] text-[#ffffff]'
                  : 'text-[#b0d9ff] hover:text-[#eef7ff]'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => switchAuthMode('register')}
              className={`h-9 rounded-md text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                authMode === 'register'
                  ? 'bg-[#d90b74] text-[#ffffff]'
                  : 'text-[#b0d9ff] hover:text-[#eef7ff]'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <div className="text-center space-y-1">
            <h2 className="font-display text-xl font-bold text-[#eef7ff]">
              {authMode === 'register'
                ? 'Registra tu cuenta segura'
                : authMode === 'reset'
                  ? 'Recupera tu contraseña'
                  : 'Bienvenido de vuelta'}
            </h2>
            <p className="text-xs text-[#b0d9ff]">
              {authMode === 'register'
                ? 'Crea tu contraseña segura para guardar carrito, favoritos y pedidos.'
                : authMode === 'reset'
                  ? 'Te enviaremos un enlace seguro a tu correo para definir una nueva clave.'
                  : 'Ingresa con tu correo y contraseña o continúa con Google.'}
            </p>
          </div>

          {lockSeconds > 0 && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#3b171c] border border-[#ff45a2] text-xs text-[#ffd6d6]">
              <ShieldAlert className="w-4 h-4 text-[#ff5cae] shrink-0 mt-0.5" />
              <span>
                Bloqueo temporal activo contra intentos repetidos. Espera{' '}
                <strong className="tabular-nums">{lockSeconds} s</strong> antes de reintentar.
              </span>
            </div>
          )}

          {authError && (
            <p
              role="alert"
              className="text-xs text-[#ffa3a3] bg-[#3b171c] border border-[#a63a3a] p-3 rounded-lg"
            >
              {authError}
            </p>
          )}

          {authSuccess && (
            <p
              role="status"
              className="text-xs text-[#7ef0a6] bg-[#0b3a36] border border-[#1f7a68] p-3 rounded-lg"
            >
              {authSuccess}
            </p>
          )}

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-[#d4efff] mb-1">
                  Nombre completo *
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.displayNameMax}
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Ej. Daniel Pérez"
                  className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] focus:outline-none focus:border-[#ff45a2]"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#d4efff] mb-1">
                Correo electrónico *
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                maxLength={200}
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="tu.correo@ejemplo.com"
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] focus:outline-none focus:border-[#ff45a2]"
              />
            </div>

            {authMode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="text-xs font-medium text-[#d4efff]">
                    Contraseña *
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchAuthMode('reset')}
                      className="text-[11px] font-medium text-[#5cd1ff] hover:text-[#ff5cae] cursor-pointer"
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder={authMode === 'register' ? 'Mínimo 10 caracteres seguros' : 'Tu contraseña'}
                    className="w-full h-10 pl-3 pr-10 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] focus:outline-none focus:border-[#ff45a2]"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#96c9f7] hover:text-[#eef7ff] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {authMode === 'register' && (
                  <div className="mt-2.5 p-3 rounded-lg bg-[#08204f] border border-[#1e4fa8] space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#b0d9ff]">Seguridad de la contraseña</span>
                      <span className="font-semibold text-[#5cd1ff]">
                        {passwordCheck.strengthLabel}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {[1, 2, 3, 4, 5].map((step) => (
                        <div
                          key={step}
                          className={`h-1.5 rounded-full transition-colors ${
                            passwordCheck.score >= step
                              ? strengthColors[passwordCheck.score]
                              : 'bg-[#143778]'
                          }`}
                        />
                      ))}
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1">
                      {passwordCheck.rules.map((rule) => (
                        <li
                          key={rule.id}
                          className={`flex items-center gap-1.5 text-[11px] ${
                            rule.passed ? 'text-[#7ef0a6]' : 'text-[#96c9f7]'
                          }`}
                        >
                          <Check className={`w-3 h-3 shrink-0 ${rule.passed ? 'opacity-100' : 'opacity-30'}`} />
                          <span>{rule.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {authMode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#d4efff] mb-1">
                    Confirmar contraseña *
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={authConfirmPassword}
                    onChange={(e) => setAuthConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] focus:outline-none focus:border-[#ff45a2]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="auth-phone" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Celular (opcional)
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      maxLength={BLUEPRINT_LIMITS.phoneMax}
                      value={authPhone}
                      onChange={(e) => setAuthPhone(e.target.value)}
                      placeholder="099 123 4567"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-city" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Ciudad (opcional)
                    </label>
                    <input
                      id="auth-city"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.cityMax}
                      value={authCity}
                      onChange={(e) => setAuthCity(e.target.value)}
                      placeholder="Quito"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-state" className="block text-xs font-medium text-[#d4efff] mb-1">
                      Provincia (opcional)
                    </label>
                    <input
                      id="auth-state"
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.stateMax}
                      value={authState}
                      onChange={(e) => setAuthState(e.target.value)}
                      placeholder="Pichincha"
                      className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db]"
                    />
                  </div>
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={authBusy || lockSeconds > 0}
              className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-[#ffffff] text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {authBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : authMode === 'register' ? (
                <UserPlus className="w-4 h-4" />
              ) : authMode === 'reset' ? (
                <KeyRound className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>
                {authMode === 'register'
                  ? 'Crear cuenta segura'
                  : authMode === 'reset'
                    ? 'Enviar enlace de recuperación'
                    : 'Entrar con correo'}
              </span>
            </button>

            {authMode === 'reset' && (
              <button
                type="button"
                onClick={() => switchAuthMode('login')}
                className="w-full text-xs text-[#5cd1ff] hover:text-[#eef7ff] cursor-pointer"
              >
                Volver a iniciar sesión
              </button>
            )}
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[#1e4fa8]" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-[#96c9f7]">o</span>
            <div className="flex-1 border-t border-[#1e4fa8]" />
          </div>

          <button
            type="button"
            disabled={authBusy}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#38bdf8] hover:bg-[#72d4ff] text-[#041533] text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            <span>Continuar con Google</span>
          </button>

          <div className="flex items-start gap-2 pt-2 border-t border-[#1d4da6] text-[11px] text-[#96c9f7] leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-0.5" />
            <span>
              Tu contraseña se protege con cifrado directo en Firebase Authentication. Nunca se almacena en texto plano ni se muestra en ninguna consola.
            </span>
          </div>
        </div>
      ) : !user.emailVerified ? (
        <div className="mt-10 max-w-xl mx-auto bg-[#0c2d6e] border border-[#ff45a2] rounded-xl p-7 sm:p-9 space-y-5 text-center shadow-xl">
          <MailCheck className="w-11 h-11 text-[#ff5cae] mx-auto" strokeWidth={1.6} />
          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-[#eef7ff]">
              Confirma tu correo electrónico
            </h2>
            <p className="text-sm text-[#b0d9ff] leading-relaxed">
              Enviamos un enlace de verificación a{' '}
              <strong className="text-[#eef7ff]">{user.email}</strong>. Por seguridad, debes confirmarlo antes de guardar tus datos o realizar compras.
            </p>
          </div>

          {verifyMsg && (
            <p className="text-xs text-[#d4efff] bg-[#08204f] border border-[#2660bd] p-3 rounded-lg">
              {verifyMsg}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-1">
            <button
              type="button"
              disabled={verifying}
              onClick={() => void handleCheckVerified()}
              className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-[#ffffff] text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {verifying ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Ya verifiqué mi correo</span>
            </button>
            <button
              type="button"
              disabled={resending}
              onClick={() => void handleResend()}
              className="inline-flex items-center justify-center gap-2 px-5 h-10 rounded-lg border border-[#38bdf8] bg-[#08204f] hover:bg-[#144091] text-[#eef7ff] text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {resending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Reenviar enlace</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 text-xs text-[#96c9f7] hover:text-[#eef7ff] cursor-pointer pt-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Profile Summary */}
          <div className="md:col-span-4 space-y-4">
            <div className="bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Avatar'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-[#347de0]"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#144091] text-[#eef7ff] flex items-center justify-center font-display font-bold text-lg">
                    {(user.displayName || user.email || 'D')[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-display font-bold text-[#eef7ff] truncate">
                    {user.displayName || 'Coleccionista'}
                  </p>
                  <p className="text-xs text-[#96c9f7] truncate">{user.email}</p>
                  <p className="text-[11px] text-[#7ef0a6] mt-0.5 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span>{isPasswordUser ? 'Correo verificado' : 'Google verificado'}</span>
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[#1d4da6] grid grid-cols-2 gap-3 text-center">
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="p-3 rounded-lg bg-[#08204f] hover:bg-[#144091] border border-[#1e4fa8] transition-colors cursor-pointer"
                >
                  <span className="block text-xl font-bold text-[#5cd1ff] tabular-nums">
                    {ordersCount}
                  </span>
                  <span className="text-xs text-[#b0d9ff]">Pedidos</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCatalog}
                  className="p-3 rounded-lg bg-[#08204f] hover:bg-[#144091] border border-[#1e4fa8] transition-colors cursor-pointer"
                >
                  <span className="block text-xl font-bold text-[#5cd1ff] tabular-nums">
                    {wishlistCount}
                  </span>
                  <span className="text-xs text-[#b0d9ff]">Favoritos</span>
                </button>
              </div>

              {isAdmin && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onOpenConsole}
                    className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-[#ffffff] text-xs font-bold cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Consola de seguridad</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-xs font-semibold cursor-pointer"
                  >
                    <Settings2 className="w-4 h-4" />
                    <span>Abrir Panel Admin</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg border border-[#2864c4] bg-[#08204f] hover:bg-[#113882] text-xs font-semibold text-[#d4efff] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>

          {/* Saved Shipping Address Form — Write-once & developer-locked */}
          <form
            onSubmit={handleSubmitAddress}
            className="md:col-span-8 bg-[#0c2d6e] border border-[#2157b3] rounded-xl p-6 sm:p-7 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#eef7ff]">
                  Datos personales y dirección de envío
                </h2>
                <p className="text-xs text-[#a1d0f8] mt-0.5">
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
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#082152] border border-[#2660bd] text-xs text-[#d4efff] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-0.5" />
                <div>
                  Por seguridad, esta información quedó bloqueada tras guardarse y{' '}
                  <strong className="text-[#eef7ff]">
                    solo los desarrolladores autorizados pueden modificarla
                  </strong>
                  . Si necesitas corregir algún dato, solicítalo al equipo de Daniels Toys.
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#082152] border border-[#2660bd] text-xs text-[#b5dcff] leading-relaxed">
                <Lock className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-0.5" />
                <span>
                  Revisa bien antes de guardar: por seguridad, una vez registrados tus datos quedarán bloqueados y solo los desarrolladores podrán cambiarlos.
                </span>
              </div>
            )}

            {errorMsg && (
              <p role="alert" className="text-xs text-[#ffa3a3] bg-[#3b171c] border border-[#a63a3a] p-3 rounded-lg">
                {errorMsg}
              </p>
            )}

            <div>
              <label htmlFor="acc-name" className="block text-xs font-medium text-[#d4efff] mb-1">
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
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] disabled:opacity-75 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="acc-phone" className="block text-xs font-medium text-[#d4efff] mb-1">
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
                  className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label htmlFor="acc-cp" className="block text-xs font-medium text-[#d4efff] mb-1">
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
                  className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm font-mono text-[#eef7ff] placeholder:text-[#72a6db] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div>
              <label htmlFor="acc-addr" className="block text-xs font-medium text-[#d4efff] mb-1">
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
                className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] disabled:opacity-75 disabled:cursor-not-allowed"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="acc-city" className="block text-xs font-medium text-[#d4efff] mb-1">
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
                  className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
              <div>
                <label htmlFor="acc-state" className="block text-xs font-medium text-[#d4efff] mb-1">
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
                  className="w-full h-10 px-3 rounded-lg border border-[#2660bd] bg-[#061c45] text-sm text-[#eef7ff] placeholder:text-[#72a6db] disabled:opacity-75 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {!isLocked ? (
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 h-10 rounded-lg bg-[#1558d6] hover:bg-[#206bf0] text-[#eef7ff] text-sm font-semibold cursor-pointer disabled:opacity-60"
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
                  className="inline-flex items-center gap-2 px-4 h-10 rounded-lg border border-[#38bdf8] bg-[#082152] hover:bg-[#123c8a] text-[#eef7ff] text-xs font-semibold cursor-pointer"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#5cd1ff]" />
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

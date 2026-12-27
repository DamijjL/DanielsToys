import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Unlock,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  clearCapturedIssues,
  runStoreDiagnostics,
  type DiagnosticReport,
} from '../lib/diagnostics';
import {
  db,
  EmailAuthProvider,
  googleProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
} from '../lib/firebase';
import {
  fetchAccountRegistryAdmin,
  fetchAllOrderPaymentsAdmin,
  fetchConsoleVaultAdmin,
  fetchSecurityLogsAdmin,
  logSecurityEvent,
  saveConsoleVaultAdmin,
  updateAccountStatusAdmin,
} from '../lib/firestoreService';
import {
  clearLockoutState,
  CONSOLE_AUTO_LOCK_MS,
  CONSOLE_VAULT_ITERATIONS,
  formatFirebaseAuthError,
  generateUltraSecurePassword,
  getRemainingLockSeconds,
  hashConsoleMasterPassword,
  maskEmail,
  maskPhone,
  maskUid,
  recordFailedAttempt,
  TEN_SECURITY_LAYERS,
  validateConsoleMasterPassword,
  verifyConsoleMasterPassword,
} from '../lib/security';
import { formatDateTimeEs } from '../lib/shipping';
import type {
  AccountRegistryRecord,
  AdminNotification,
  BankAccountEntry,
  ConsoleVaultRecord,
  Order,
  OrderPaymentRecord,
  PaymentConfig,
  Product,
  SecurityEventType,
  SecurityLog,
  StoreSettings,
} from '../types/store';
import { AdminPaymentsTab } from './AdminPaymentsTab';

export type ConsoleSubTab = 'analysis' | 'payments' | 'accounts' | 'logs' | 'layers';

interface SecurityConsoleTabProps {
  currentUser: User | null;
  products: Product[];
  orders: Order[];
  paymentConfig: PaymentConfig;
  onPaymentConfigUpdated: (next: PaymentConfig) => void;
  bankAccounts: BankAccountEntry[];
  onBankAccountsUpdated: (next: BankAccountEntry[]) => void;
  storeSettings: StoreSettings;
  notifications: AdminNotification[];
  initialSubTab?: ConsoleSubTab;
  initialSubTabKey?: number;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

const EVENT_LABELS: Record<SecurityEventType, string> = {
  signup_verified: 'Cuenta registrada y verificada',
  login_success: 'Inicio de sesión verificado',
  password_reset_requested: 'Recuperación de contraseña',
  address_locked: 'Datos personales bloqueados',
  console_unlocked: 'Consola desbloqueada',
  console_locked: 'Consola bloqueada',
  console_unlock_failed: 'Intento fallido en consola',
  console_password_set: 'Clave maestra activada',
  console_password_rotated: 'Clave maestra rotada',
  pii_revealed: 'Datos personales revelados',
  account_status_changed: 'Cambio de estado de cuenta',
  admin_role_changed: 'Cambio de permisos admin',
  payment_config_updated: 'Configuración de pagos actualizada',
  payment_reviewed: 'Comprobante de pago revisado',
};

export function SecurityConsoleTab({
  currentUser,
  products,
  orders,
  paymentConfig,
  onPaymentConfigUpdated,
  bankAccounts,
  onBankAccountsUpdated,
  storeSettings,
  notifications,
  initialSubTab = 'analysis',
  initialSubTabKey = 0,
  onFlash,
  onError,
}: SecurityConsoleTabProps) {
  const [step1Verified, setStep1Verified] = useState(false);
  const [vaultChecked, setVaultChecked] = useState(false);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vault, setVault] = useState<ConsoleVaultRecord | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [showUnlockPassword, setShowUnlockPassword] = useState(false);
  const [masterPasswordInput, setMasterPasswordInput] = useState('');
  const [showMasterPassword, setShowMasterPassword] = useState(false);
  const [setupPassword, setSetupPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(true);
  const [setupConfirmed, setSetupConfirmed] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [savingVault, setSavingVault] = useState(false);
  const [verifyingMaster, setVerifyingMaster] = useState(false);

  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotatePassword, setRotatePassword] = useState('');
  const [showRotatePassword, setShowRotatePassword] = useState(true);
  const [rotateConfirmed, setRotateConfirmed] = useState(false);
  const [rotateCopied, setRotateCopied] = useState(false);
  const [rotating, setRotating] = useState(false);

  const [unlockError, setUnlockError] = useState('');
  const [lockSeconds, setLockSeconds] = useState(() => getRemainingLockSeconds('console'));
  const [remainingSessionSec, setRemainingSessionSec] = useState(
    Math.round(CONSOLE_AUTO_LOCK_MS / 1000),
  );
  const lastActivityRef = useRef<number>(Date.now());

  const [subTab, setSubTab] = useState<ConsoleSubTab>(initialSubTab);
  const [accounts, setAccounts] = useState<AccountRegistryRecord[]>([]);
  const [logs, setLogs] = useState<SecurityLog[]>([]);
  const [orderPayments, setOrderPayments] = useState<Record<string, OrderPaymentRecord>>({});
  const [diagReport, setDiagReport] = useState<DiagnosticReport | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [piiVisible, setPiiVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    if (initialSubTabKey > 0) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab, initialSubTabKey]);

  const hasPasswordProvider = Boolean(
    currentUser?.providerData?.some((p) => p.providerId === 'password'),
  );
  const hasGoogleProvider = Boolean(
    currentUser?.providerData?.some((p) => p.providerId === 'google.com'),
  );

  // Countdown for console lockout
  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds(getRemainingLockSeconds('console'));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  const executeAnalysis = useCallback(
    async (accList: AccountRegistryRecord[], logList: SecurityLog[]) => {
      setAnalyzing(true);
      try {
        const report = await runStoreDiagnostics({
          db,
          currentUser,
          products,
          storeSettings,
          notifications,
          accounts: accList,
          logs: logList,
        });
        setDiagReport(report);
      } finally {
        setAnalyzing(false);
      }
    },
    [currentUser, products, storeSettings, notifications],
  );

  const loadConsoleData = useCallback(async () => {
    setLoadingData(true);
    onError('');
    try {
      const [accList, logList, payMap] = await Promise.all([
        fetchAccountRegistryAdmin(),
        fetchSecurityLogsAdmin(),
        fetchAllOrderPaymentsAdmin().catch(() => ({} as Record<string, OrderPaymentRecord>)),
      ]);
      setAccounts(accList);
      setLogs(logList);
      setOrderPayments(payMap);
      await executeAnalysis(accList, logList);
    } catch {
      onError('No se pudieron cargar los registros de la consola de seguridad.');
    } finally {
      setLoadingData(false);
    }
  }, [onError, executeAnalysis]);

  const handleClearIssues = async () => {
    clearCapturedIssues();
    onFlash('Registro de errores locales limpiado.');
    await executeAnalysis(accounts, logs);
  };

  const lockConsole = useCallback(
    (reason: 'manual' | 'timeout') => {
      setUnlocked(false);
      setStep1Verified(false);
      setVaultChecked(false);
      setVault(null);
      setPiiVisible(false);
      setUnlockPassword('');
      setMasterPasswordInput('');
      setSetupPassword('');
      setSetupConfirmed(false);
      setRotateOpen(false);
      setRotatePassword('');
      setRotateConfirmed(false);
      setAccounts([]);
      setLogs([]);
      setOrderPayments({});
      setDiagReport(null);
      void logSecurityEvent(currentUser, {
        eventType: 'console_locked',
        severity: 'info',
        targetUid: currentUser?.uid || '',
        detail:
          reason === 'timeout'
            ? 'Consola bloqueada automáticamente tras 5 minutos de inactividad.'
            : 'Consola bloqueada manualmente por el administrador.',
      });
      if (reason === 'timeout') {
        onFlash('Consola bloqueada automáticamente por inactividad.');
      }
    },
    [currentUser, onFlash],
  );

  // Auto-lock after 5 minutes of inactivity (Layer 7)
  useEffect(() => {
    if (!unlocked) return;
    lastActivityRef.current = Date.now();
    setRemainingSessionSec(Math.round(CONSOLE_AUTO_LOCK_MS / 1000));

    const bumpActivity = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('mousemove', bumpActivity, { passive: true });
    window.addEventListener('keydown', bumpActivity, { passive: true });
    window.addEventListener('click', bumpActivity, { passive: true });
    window.addEventListener('scroll', bumpActivity, { passive: true });

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const leftMs = CONSOLE_AUTO_LOCK_MS - elapsed;
      if (leftMs <= 0) {
        lockConsole('timeout');
      } else {
        setRemainingSessionSec(Math.ceil(leftMs / 1000));
      }
    }, 1000);

    return () => {
      window.removeEventListener('mousemove', bumpActivity);
      window.removeEventListener('keydown', bumpActivity);
      window.removeEventListener('click', bumpActivity);
      window.removeEventListener('scroll', bumpActivity);
      window.clearInterval(interval);
    };
  }, [unlocked, lockConsole]);

  const handleStep1Success = async () => {
    setUnlockError('');
    setUnlockPassword('');
    setStep1Verified(true);
    setVaultLoading(true);
    try {
      const existingVault = await fetchConsoleVaultAdmin();
      setVault(existingVault);
      setVaultChecked(true);
      if (!existingVault) {
        setSetupPassword(generateUltraSecurePassword(24));
        setSetupConfirmed(false);
        setShowSetupPassword(true);
      }
    } catch {
      setStep1Verified(false);
      setUnlockError('No se pudo verificar el estado de la clave maestra en Firebase.');
    } finally {
      setVaultLoading(false);
    }
  };

  const handleFinalUnlock = async (detailText: string) => {
    clearLockoutState('console');
    setLockSeconds(0);
    setUnlockError('');
    setMasterPasswordInput('');
    setSetupPassword('');
    setSetupConfirmed(false);
    lastActivityRef.current = Date.now();
    setUnlocked(true);
    await logSecurityEvent(currentUser, {
      eventType: 'console_unlocked',
      severity: 'info',
      targetUid: currentUser?.uid || '',
      detail: detailText,
    });
    await loadConsoleData();
  };

  const handleUnlockFailure = async (err: unknown, customMessage?: string) => {
    const result = recordFailedAttempt('console');
    await logSecurityEvent(currentUser, {
      eventType: 'console_unlock_failed',
      severity: result.lockedSeconds > 0 ? 'critical' : 'warning',
      targetUid: currentUser?.uid || '',
      detail:
        result.lockedSeconds > 0
          ? `Consola pausada ${result.lockedSeconds} s por intentos fallidos repetidos.`
          : customMessage || 'Intento fallido de doble verificación al abrir la consola.',
    });
    if (result.lockedSeconds > 0) {
      setLockSeconds(result.lockedSeconds);
      setUnlockError(
        `Demasiados intentos fallidos. Consola bloqueada por ${result.lockedSeconds} s.`,
      );
    } else {
      const base = customMessage || formatFirebaseAuthError(err);
      setUnlockError(`${base} (${result.remainingBeforeLock} intento(s) restante(s)).`);
    }
  };

  const handleReauthGoogle = async () => {
    if (!currentUser) return;
    const currentLock = getRemainingLockSeconds('console');
    if (currentLock > 0) {
      setLockSeconds(currentLock);
      return;
    }
    setUnlocking(true);
    setUnlockError('');
    try {
      await reauthenticateWithPopup(currentUser, googleProvider);
      await handleStep1Success();
    } catch (err) {
      await handleUnlockFailure(err);
    } finally {
      setUnlocking(false);
    }
  };

  const handleReauthPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !currentUser.email) return;
    const currentLock = getRemainingLockSeconds('console');
    if (currentLock > 0) {
      setLockSeconds(currentLock);
      return;
    }
    if (!unlockPassword) {
      setUnlockError('Ingresa tu contraseña actual para continuar.');
      return;
    }
    setUnlocking(true);
    setUnlockError('');
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, unlockPassword);
      await reauthenticateWithCredential(currentUser, cred);
      await handleStep1Success();
    } catch (err) {
      await handleUnlockFailure(err);
    } finally {
      setUnlocking(false);
    }
  };

  const handleCopyText = async (value: string, target: 'setup' | 'rotate') => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'setup') {
        setCopiedKey(true);
        window.setTimeout(() => setCopiedKey(false), 1800);
      } else {
        setRotateCopied(true);
        window.setTimeout(() => setRotateCopied(false), 1800);
      }
      onFlash('Contraseña maestra copiada al portapapeles.');
    } catch {
      onError('No se pudo copiar automáticamente. Selecciónala y cópiala manualmente.');
    }
  };

  const setupValidation = useMemo(
    () => validateConsoleMasterPassword(setupPassword, currentUser?.email || ''),
    [setupPassword, currentUser?.email],
  );

  const rotateValidation = useMemo(
    () => validateConsoleMasterPassword(rotatePassword, currentUser?.email || ''),
    [rotatePassword, currentUser?.email],
  );

  const handleActivateMasterPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!setupValidation.valid) {
      setUnlockError('La contraseña maestra debe cumplir todos los requisitos de seguridad.');
      return;
    }
    if (!setupConfirmed) {
      setUnlockError('Confirma que guardaste tu contraseña maestra en un lugar seguro.');
      return;
    }
    setSavingVault(true);
    setUnlockError('');
    try {
      const hashed = await hashConsoleMasterPassword(setupPassword, CONSOLE_VAULT_ITERATIONS);
      const saved = await saveConsoleVaultAdmin(currentUser, hashed, false);
      setVault(saved);
      await handleFinalUnlock(
        'Doble verificación activada: correo admin + contraseña maestra PBKDF2.',
      );
    } catch {
      setUnlockError('No se pudo activar la contraseña maestra en Firebase.');
    } finally {
      setSavingVault(false);
    }
  };

  const handleVerifyMasterPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!vault) return;
    const currentLock = getRemainingLockSeconds('console');
    if (currentLock > 0) {
      setLockSeconds(currentLock);
      return;
    }
    if (!masterPasswordInput) {
      setUnlockError('Ingresa la contraseña maestra de la consola.');
      return;
    }
    setVerifyingMaster(true);
    setUnlockError('');
    try {
      const ok = await verifyConsoleMasterPassword(
        masterPasswordInput,
        vault.saltHex,
        vault.hashHex,
        vault.iterations,
      );
      if (!ok) {
        await handleUnlockFailure(null, 'Contraseña maestra de la consola incorrecta.');
        return;
      }
      await handleFinalUnlock(
        'Doble verificación completada (correo admin + contraseña maestra).',
      );
    } catch {
      setUnlockError('Error al verificar la contraseña maestra. Intenta de nuevo.');
    } finally {
      setVerifyingMaster(false);
    }
  };

  const handleOpenRotate = () => {
    setRotateOpen((prev) => {
      const next = !prev;
      if (next) {
        setRotatePassword(generateUltraSecurePassword(24));
        setRotateConfirmed(false);
        setShowRotatePassword(true);
      }
      return next;
    });
  };

  const handleRotateMasterPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !vault) return;
    if (!rotateValidation.valid) {
      onError('La nueva contraseña maestra debe cumplir todos los requisitos de seguridad.');
      return;
    }
    if (!rotateConfirmed) {
      onError('Confirma que guardaste la nueva contraseña maestra antes de aplicarla.');
      return;
    }
    setRotating(true);
    onError('');
    try {
      const hashed = await hashConsoleMasterPassword(rotatePassword, CONSOLE_VAULT_ITERATIONS);
      const updated = await saveConsoleVaultAdmin(currentUser, hashed, true);
      setVault(updated);
      setRotateOpen(false);
      setRotatePassword('');
      setRotateConfirmed(false);
      onFlash('Contraseña maestra actualizada correctamente.');
      const freshLogs = await fetchSecurityLogsAdmin();
      setLogs(freshLogs);
    } catch {
      onError('No se pudo actualizar la contraseña maestra.');
    } finally {
      setRotating(false);
    }
  };

  const handleTogglePii = async () => {
    const next = !piiVisible;
    setPiiVisible(next);
    if (next) {
      await logSecurityEvent(currentUser, {
        eventType: 'pii_revealed',
        severity: 'warning',
        targetUid: currentUser?.uid || '',
        detail: 'El administrador reveló temporalmente correos y teléfonos en la consola.',
      });
      await loadConsoleData();
    }
  };

  const handleToggleAccountStatus = async (acc: AccountRegistryRecord) => {
    if (acc.userId === currentUser?.uid) {
      onError('No puedes restringir tu propia cuenta de administrador.');
      return;
    }
    const nextStatus = acc.accountStatus === 'active' ? 'restricted' : 'active';
    setBusyUid(acc.userId);
    onError('');
    try {
      await updateAccountStatusAdmin(acc.userId, nextStatus, currentUser);
      setAccounts((prev) =>
        prev.map((item) =>
          item.userId === acc.userId ? { ...item, accountStatus: nextStatus } : item,
        ),
      );
      onFlash(
        nextStatus === 'restricted'
          ? `Cuenta ${acc.displayName} marcada como restringida.`
          : `Cuenta ${acc.displayName} reactivada.`,
      );
      const freshLogs = await fetchSecurityLogsAdmin();
      setLogs(freshLogs);
    } catch {
      onError('No se pudo actualizar el estado de la cuenta.');
    } finally {
      setBusyUid(null);
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.state.toLowerCase().includes(q) ||
        a.userId.toLowerCase().includes(q),
    );
  }, [accounts, searchQuery]);

  const passwordAccountsCount = accounts.filter((a) => a.authProvider === 'password').length;
  const googleAccountsCount = accounts.length - passwordAccountsCount;
  const minutesLeft = Math.floor(remainingSessionSec / 60);
  const secondsLeft = remainingSessionSec % 60;

  // Two-step authentication gate (Layers 5 & 6) — Pure Black Theme
  if (!unlocked) {
    return (
      <div className="mt-8 max-w-2xl mx-auto space-y-6">
        <div className="bg-[#070707] border border-[#262626] rounded-xl p-7 sm:p-9 shadow-2xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-black border border-[#333333] mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6 text-[#ff5cae]" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Consola protegida
            </h2>
            <p className="text-sm text-[#a3a3a3] max-w-md mx-auto leading-relaxed">
              Requiere <strong className="text-white">doble verificación</strong>: confirmar tu correo administrador y tu <strong className="text-white">contraseña maestra cifrada</strong>.
            </p>
          </div>

          {/* Step progress indicator */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div
              className={`rounded-lg border px-3 py-2.5 flex items-center gap-2 ${
                step1Verified
                  ? 'border-[#1f3d33] bg-[#050d0a] text-[#7ef0a6]'
                  : 'border-[#ff45a2]/70 bg-black text-white'
              }`}
            >
              {step1Verified ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <span className="font-mono font-bold text-[#ff5cae] shrink-0">01</span>
              )}
              <span className="font-semibold truncate">Correo admin</span>
            </div>
            <div
              className={`rounded-lg border px-3 py-2.5 flex items-center gap-2 ${
                step1Verified
                  ? 'border-[#ff45a2]/70 bg-black text-white'
                  : 'border-[#1f1f1f] bg-[#050505] text-[#666666]'
              }`}
            >
              <span
                className={`font-mono font-bold shrink-0 ${
                  step1Verified ? 'text-[#ff5cae]' : 'text-[#525252]'
                }`}
              >
                02
              </span>
              <span className="font-semibold truncate">Contraseña maestra</span>
            </div>
          </div>

          {lockSeconds > 0 && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#0d0507] border border-[#5c1a2a] text-xs text-[#ffd6e0]">
              <ShieldAlert className="w-4 h-4 text-[#ff5cae] shrink-0 mt-0.5" />
              <span>
                Bloqueo temporal activo contra fuerza bruta. Espera{' '}
                <strong className="tabular-nums">{lockSeconds} s</strong> antes de volver a intentar.
              </span>
            </div>
          )}

          {unlockError && (
            <p
              role="alert"
              className="text-xs text-[#ff9eb0] bg-[#0d0507] border border-[#4a1c24] p-3 rounded-lg"
            >
              {unlockError}
            </p>
          )}

          {!step1Verified ? (
            <div className="space-y-3">
              <p className="text-xs text-[#a3a3a3] text-center">
                Paso 1 de 2 · Confirma tu sesión de administrador:{' '}
                <span className="font-mono text-white">{currentUser?.email}</span>
              </p>

              {hasPasswordProvider && (
                <form onSubmit={(e) => void handleReauthPassword(e)} className="space-y-3">
                  <label htmlFor="console-reauth-pw" className="block text-xs font-medium text-[#d4d4d4]">
                    Contraseña de tu cuenta admin
                  </label>
                  <div className="relative">
                    <input
                      id="console-reauth-pw"
                      type={showUnlockPassword ? 'text' : 'password'}
                      value={unlockPassword}
                      onChange={(e) => setUnlockPassword(e.target.value)}
                      disabled={unlocking || lockSeconds > 0}
                      placeholder="Tu contraseña de administrador"
                      autoComplete="current-password"
                      className="w-full h-10 pl-3 pr-10 rounded-lg border border-[#2a2a2a] bg-black text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                    />
                    <button
                      type="button"
                      aria-label={showUnlockPassword ? 'Ocultar' : 'Mostrar'}
                      onClick={() => setShowUnlockPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c8c8c] hover:text-white cursor-pointer"
                    >
                      {showUnlockPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={unlocking || lockSeconds > 0}
                    className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    <span>Continuar al paso 2</span>
                  </button>
                </form>
              )}

              {(hasGoogleProvider || !hasPasswordProvider) && (
                <button
                  type="button"
                  disabled={unlocking || lockSeconds > 0}
                  onClick={() => void handleReauthGoogle()}
                  className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg bg-[#141414] hover:bg-[#1f1f1f] border border-[#333333] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {unlocking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4 text-[#5cd1ff]" />}
                  <span>Confirmar correo admin con Google</span>
                </button>
              )}
            </div>
          ) : vaultLoading || !vaultChecked ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs text-[#a3a3a3]">
              <Loader2 className="w-4 h-4 animate-spin text-[#ff5cae]" />
              <span>Verificando bóveda cifrada de la consola...</span>
            </div>
          ) : !vault ? (
            <form onSubmit={(e) => void handleActivateMasterPassword(e)} className="space-y-4">
              <div className="rounded-lg border border-[#262626] bg-black p-3.5 text-xs text-[#a3a3a3] leading-relaxed">
                <p className="text-white font-semibold flex items-center gap-1.5 mb-1">
                  <Sparkles className="w-4 h-4 text-[#ff5cae]" />
                  <span>Primera vez · Activa tu contraseña maestra ultra segura</span>
                </p>
                Generamos una clave aleatoria de <strong className="text-white">24 caracteres</strong> solo para ti en este navegador. Se guarda cifrada en Firebase (<span className="font-mono text-[#5cd1ff]">PBKDF2-SHA256 · 250,000 rondas</span>), nunca en texto plano ni en el código.
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="console-setup-pw" className="text-xs font-medium text-[#d4d4d4]">
                    Contraseña maestra (mín. 16 caracteres)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSetupPassword(generateUltraSecurePassword(24));
                      setSetupConfirmed(false);
                      setShowSetupPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5cd1ff] hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generar otra</span>
                  </button>
                </div>

                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      id="console-setup-pw"
                      type={showSetupPassword ? 'text' : 'password'}
                      value={setupPassword}
                      onChange={(e) => {
                        setSetupPassword(e.target.value);
                        setSetupConfirmed(false);
                      }}
                      autoComplete="new-password"
                      className="w-full h-11 pl-3 pr-10 rounded-lg border border-[#333333] bg-black font-mono text-sm text-[#7ef0a6] focus:outline-none focus:border-[#ff45a2]"
                    />
                    <button
                      type="button"
                      aria-label={showSetupPassword ? 'Ocultar' : 'Mostrar'}
                      onClick={() => setShowSetupPassword((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c8c8c] hover:text-white cursor-pointer"
                    >
                      {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(setupPassword, 'setup')}
                    className="px-3.5 h-11 rounded-lg border border-[#333333] bg-[#141414] hover:bg-[#222222] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {copiedKey ? <Check className="w-4 h-4 text-[#7ef0a6]" /> : <Copy className="w-4 h-4 text-[#5cd1ff]" />}
                    <span>{copiedKey ? 'Copiada' : 'Copiar'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-0.5">
                  <span className="text-[#8c8c8c]">Seguridad estimada:</span>
                  <span
                    className={`font-semibold ${
                      setupValidation.valid ? 'text-[#7ef0a6]' : 'text-[#ffd873]'
                    }`}
                  >
                    {setupValidation.strengthLabel} ({setupPassword.length} car.)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                  {setupValidation.rules.map((r) => (
                    <div
                      key={r.id}
                      className={`text-[11px] flex items-center gap-1.5 ${
                        r.passed ? 'text-[#7ef0a6]' : 'text-[#737373]'
                      }`}
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>{r.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#d4d4d4] cursor-pointer p-3 rounded-lg border border-[#262626] bg-[#050505]">
                <input
                  type="checkbox"
                  checked={setupConfirmed}
                  onChange={(e) => setSetupConfirmed(e.target.checked)}
                  className="accent-[#ff45a2] mt-0.5"
                />
                <span>
                  Ya copié y guardé esta contraseña maestra en un lugar seguro. La necesitaré cada vez que abra la consola.
                </span>
              </label>

              <button
                type="submit"
                disabled={savingVault || !setupValidation.valid || !setupConfirmed}
                className="w-full inline-flex items-center justify-center gap-2 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {savingVault ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>Activar protección doble y abrir consola</span>
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyMasterPassword(e)} className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="console-master-pw" className="font-medium text-[#d4d4d4]">
                  Paso 2 de 2 · Contraseña maestra de la consola
                </label>
                <span className="font-mono text-[10px] text-[#737373]">
                  PBKDF2 · {Math.round(vault.iterations / 1000)}k rondas
                </span>
              </div>
              <div className="relative">
                <input
                  id="console-master-pw"
                  type={showMasterPassword ? 'text' : 'password'}
                  value={masterPasswordInput}
                  onChange={(e) => setMasterPasswordInput(e.target.value)}
                  disabled={verifyingMaster || lockSeconds > 0}
                  placeholder="Ingresa tu contraseña maestra"
                  autoComplete="off"
                  autoFocus
                  className="w-full h-11 pl-3 pr-10 rounded-lg border border-[#333333] bg-black font-mono text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
                />
                <button
                  type="button"
                  aria-label={showMasterPassword ? 'Ocultar' : 'Mostrar'}
                  onClick={() => setShowMasterPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c8c8c] hover:text-white cursor-pointer"
                >
                  {showMasterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep1Verified(false);
                    setMasterPasswordInput('');
                    setUnlockError('');
                  }}
                  className="px-4 h-11 rounded-lg border border-[#2a2a2a] bg-[#0a0a0a] hover:bg-[#171717] text-xs font-semibold text-[#a3a3a3] hover:text-white cursor-pointer"
                >
                  Atrás
                </button>
                <button
                  type="submit"
                  disabled={verifyingMaster || lockSeconds > 0}
                  className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {verifyingMaster ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                  <span>Desbloquear consola</span>
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="bg-[#050505] border border-[#1f1f1f] rounded-xl p-5 space-y-3">
          <p className="text-xs font-semibold text-[#e5e5e5] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#7ef0a6]" />
            <span>10 capas de seguridad activas</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#a3a3a3]">
            {TEN_SECURITY_LAYERS.map((layer) => (
              <div key={layer.number} className="flex items-start gap-2">
                <span className="font-mono text-[#ff5cae] font-bold shrink-0">
                  {String(layer.number).padStart(2, '0')}
                </span>
                <span>{layer.title}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Top status bar */}
      <div className="bg-[#070707] border border-[#262626] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#7ef0a6] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-white">
              Consola de seguridad desbloqueada
            </p>
            <p className="text-xs text-[#a3a3a3] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#5cd1ff]" />
                <span>
                  Cierre automático en{' '}
                  <strong className="font-mono text-white">
                    {minutesLeft}:{String(secondsLeft).padStart(2, '0')}
                  </strong>
                </span>
              </span>
              <span>· 10/10 capas activas</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleTogglePii()}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#2e2e2e] bg-[#0f0f0f] hover:bg-[#1a1a1a] text-xs font-semibold text-white cursor-pointer"
          >
            {piiVisible ? <EyeOff className="w-3.5 h-3.5 text-[#ff5cae]" /> : <Eye className="w-3.5 h-3.5 text-[#5cd1ff]" />}
            <span>{piiVisible ? 'Ocultar correos y teléfonos' : 'Revelar datos (auditado)'}</span>
          </button>
          <button
            type="button"
            disabled={loadingData}
            onClick={() => void loadConsoleData()}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#262626] bg-[#0f0f0f] hover:bg-[#1a1a1a] text-xs font-semibold text-[#d4d4d4] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>
          <button
            type="button"
            onClick={handleOpenRotate}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-[#2e2e2e] bg-[#0f0f0f] hover:bg-[#1a1a1a] text-xs font-semibold text-[#d4d4d4] cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#ff5cae]" />
            <span>Cambiar clave</span>
          </button>
          <button
            type="button"
            onClick={() => lockConsole('manual')}
            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-xs font-bold text-white cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Bloquear ahora</span>
          </button>
        </div>
      </div>

      {/* Inline pure-black master password rotation panel */}
      {rotateOpen && (
        <form
          onSubmit={(e) => void handleRotateMasterPassword(e)}
          className="bg-[#050505] border border-[#333333] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#ff5cae]" />
                <span>Cambiar contraseña maestra de la consola</span>
              </h3>
              <p className="text-xs text-[#9a9a9a] mt-0.5">
                La clave anterior dejará de funcionar al instante y el cambio quedará registrado en la bitácora.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRotateOpen(false)}
              aria-label="Cerrar cambio de clave"
              className="text-[#8c8c8c] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <input
                type={showRotatePassword ? 'text' : 'password'}
                value={rotatePassword}
                onChange={(e) => {
                  setRotatePassword(e.target.value);
                  setRotateConfirmed(false);
                }}
                autoComplete="new-password"
                className="w-full h-10 pl-3 pr-10 rounded-lg border border-[#333333] bg-black font-mono text-sm text-[#7ef0a6] focus:outline-none focus:border-[#ff45a2]"
              />
              <button
                type="button"
                aria-label={showRotatePassword ? 'Ocultar' : 'Mostrar'}
                onClick={() => setShowRotatePassword((p) => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8c8c8c] hover:text-white cursor-pointer"
              >
                {showRotatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setRotatePassword(generateUltraSecurePassword(24));
                setRotateConfirmed(false);
              }}
              className="px-3 h-10 rounded-lg border border-[#333333] bg-[#0f0f0f] hover:bg-[#1a1a1a] text-xs font-semibold text-[#5cd1ff] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Generar otra</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyText(rotatePassword, 'rotate')}
              className="px-3 h-10 rounded-lg border border-[#333333] bg-[#0f0f0f] hover:bg-[#1a1a1a] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {rotateCopied ? <Check className="w-3.5 h-3.5 text-[#7ef0a6]" /> : <Copy className="w-3.5 h-3.5 text-[#5cd1ff]" />}
              <span>{rotateCopied ? 'Copiada' : 'Copiar'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {rotateValidation.rules.map((r) => (
              <div
                key={r.id}
                className={`text-[11px] flex items-center gap-1.5 ${
                  r.passed ? 'text-[#7ef0a6]' : 'text-[#737373]'
                }`}
              >
                <Check className="w-3 h-3 shrink-0" />
                <span>{r.label}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-[#d4d4d4] cursor-pointer">
              <input
                type="checkbox"
                checked={rotateConfirmed}
                onChange={(e) => setRotateConfirmed(e.target.checked)}
                className="accent-[#ff45a2]"
              />
              <span>Confirmo que ya guardé la nueva clave maestra</span>
            </label>
            <button
              type="submit"
              disabled={rotating || !rotateValidation.valid || !rotateConfirmed}
              className="px-4 h-9 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {rotating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Guardar nueva clave</span>
            </button>
          </div>
        </form>
      )}

      {/* Honest security note */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#050505] border border-[#1f1f1f] text-xs text-[#a3a3a3] leading-relaxed">
        <KeyRound className="w-4 h-4 text-[#5cd1ff] shrink-0 mt-0.5" />
        <span>
          Por seguridad real,{' '}
          <strong className="text-white">
            las contraseñas nunca se guardan en texto plano ni se muestran en esta consola
          </strong>
          . Firebase Authentication las cifra y valida directamente en servidores seguros. Aquí solo se registra el método de acceso, el correo verificado, la ubicación y la bitácora de auditoría.
        </span>
      </div>

      {/* Compact KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#070707] border border-[#1f1f1f] rounded-xl p-4">
          <p className="text-[11px] text-[#8c8c8c]">Capas de seguridad</p>
          <p className="font-display text-2xl font-bold text-[#7ef0a6] tabular-nums mt-1">10 / 10</p>
        </div>
        <div className="bg-[#070707] border border-[#1f1f1f] rounded-xl p-4">
          <p className="text-[11px] text-[#8c8c8c]">Cuentas verificadas</p>
          <p className="font-display text-2xl font-bold text-[#5cd1ff] tabular-nums mt-1">
            {accounts.length}
          </p>
        </div>
        <div className="bg-[#070707] border border-[#1f1f1f] rounded-xl p-4">
          <p className="text-[11px] text-[#8c8c8c]">Correo / Google</p>
          <p className="font-display text-2xl font-bold text-white tabular-nums mt-1">
            {passwordAccountsCount} / {googleAccountsCount}
          </p>
        </div>
        <div className="bg-[#070707] border border-[#1f1f1f] rounded-xl p-4">
          <p className="text-[11px] text-[#8c8c8c]">Eventos en bitácora</p>
          <p className="font-display text-2xl font-bold text-[#ff5cae] tabular-nums mt-1">
            {logs.length}
          </p>
        </div>
      </div>

      {/* Console sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
        <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#050505] border border-[#222222] gap-1">
          <button
            type="button"
            onClick={() => setSubTab('analysis')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subTab === 'analysis' ? 'bg-[#1a1a1a] text-white border border-[#3a3a3a]' : 'text-[#9a9a9a] hover:text-white'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5 text-[#ff5cae]" />
            <span>Análisis</span>
            {diagReport && (diagReport.errorCount > 0 || diagReport.warnCount > 0) && (
              <span
                className={`font-mono text-[11px] font-bold ${
                  diagReport.errorCount > 0 ? 'text-[#ff5cae]' : 'text-[#ffd873]'
                }`}
              >
                ({diagReport.errorCount > 0 ? `${diagReport.errorCount} falla` : `${diagReport.warnCount} aviso`})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('payments')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subTab === 'payments' ? 'bg-[#1a1a1a] text-white border border-[#3a3a3a]' : 'text-[#9a9a9a] hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 text-[#5cd1ff]" />
            <span>Pagos</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('accounts')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subTab === 'accounts' ? 'bg-[#1a1a1a] text-white border border-[#3a3a3a]' : 'text-[#9a9a9a] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Cuentas ({accounts.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subTab === 'logs' ? 'bg-[#1a1a1a] text-white border border-[#3a3a3a]' : 'text-[#9a9a9a] hover:text-white'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Auditoría ({logs.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('layers')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              subTab === 'layers' ? 'bg-[#1a1a1a] text-white border border-[#3a3a3a]' : 'text-[#9a9a9a] hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>10 Capas</span>
          </button>
        </div>

        {subTab === 'accounts' && (
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar nombre, correo o ciudad..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#262626] bg-black text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#ff45a2]"
            />
          </div>
        )}
      </div>

      {loadingData ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#a3a3a3]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Ejecutando diagnóstico y cargando registros...</span>
        </div>
      ) : subTab === 'analysis' ? (
        <div className="space-y-6">
          {/* Overall Health Banner — Pure Black */}
          <div
            className={`rounded-xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#070707] ${
              diagReport?.overallStatus === 'error'
                ? 'border-[#5c1a2a]'
                : diagReport?.overallStatus === 'warn'
                  ? 'border-[#4a3912]'
                  : 'border-[#1f3d33]'
            }`}
          >
            <div className="flex items-start gap-3">
              {diagReport?.overallStatus === 'error' ? (
                <XCircle className="w-6 h-6 text-[#ff5cae] shrink-0 mt-0.5" />
              ) : diagReport?.overallStatus === 'warn' ? (
                <AlertTriangle className="w-6 h-6 text-[#ffd873] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-6 h-6 text-[#7ef0a6] shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  {diagReport?.overallStatus === 'error'
                    ? 'Se detectaron fallas que requieren atención'
                    : diagReport?.overallStatus === 'warn'
                      ? 'Sistema operativo con avisos para revisar'
                      : 'Todo funcionando correctamente'}
                </h3>
                <p className="text-xs text-[#a3a3a3] mt-0.5">
                  {diagReport
                    ? `${diagReport.okCount} correctas · ${diagReport.warnCount} aviso(s) · ${diagReport.errorCount} falla(s)${diagReport.latencyMs !== null ? ` · Respuesta DB: ${diagReport.latencyMs} ms` : ''} · Revisado ${formatDateTimeEs(diagReport.checkedAtMs)}`
                    : 'Pulsa ejecutar análisis para revisar todos los módulos.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={analyzing}
              onClick={() => void executeAnalysis(accounts, logs)}
              className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-lg bg-[#d90b74] hover:bg-[#f01c88] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
            >
              {analyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Stethoscope className="w-4 h-4" />
              )}
              <span>{analyzing ? 'Analizando...' : 'Ejecutar análisis ahora'}</span>
            </button>
          </div>

          {/* Live Diagnostic Checks Grid — Pure Black */}
          {diagReport && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {diagReport.checks.map((chk) => (
                <div
                  key={chk.id}
                  className={`bg-[#070707] rounded-xl p-4 border flex items-start gap-3.5 ${
                    chk.status === 'error'
                      ? 'border-[#5c1a2a]'
                      : chk.status === 'warn'
                        ? 'border-[#4a3912]'
                        : 'border-[#1f1f1f]'
                  }`}
                >
                  <div className="shrink-0 mt-0.5">
                    {chk.status === 'error' ? (
                      <XCircle className="w-5 h-5 text-[#ff5cae]" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="w-5 h-5 text-[#ffd873]" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-[#7ef0a6]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] text-[#7a7a7a]">{chk.area}</p>
                        <p className="text-sm font-bold text-white">{chk.label}</p>
                      </div>
                      {chk.metric && (
                        <span
                          className={`font-mono text-xs font-bold shrink-0 ${
                            chk.status === 'error'
                              ? 'text-[#ff5cae]'
                              : chk.status === 'warn'
                                ? 'text-[#ffd873]'
                                : 'text-[#5cd1ff]'
                          }`}
                        >
                          {chk.metric}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#e5e5e5]">{chk.summary}</p>
                    <p className="text-xs text-[#9a9a9a] leading-relaxed">{chk.detail}</p>
                    {chk.actionHint && (
                      <p className="text-[11px] text-[#ff5cae] pt-1 border-t border-[#1f1f1f] mt-1.5">
                        Qué hacer: <span className="text-[#e5e5e5]">{chk.actionHint}</span>
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Captured runtime errors buffer — Pure Black */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-bold text-white">
                  Errores capturados recientemente ({diagReport?.recentIssues.length ?? 0})
                </h4>
                <p className="text-xs text-[#8c8c8c]">
                  Registra fallas reales de conexión, base de datos, autenticación o interfaz (sin guardar correos ni contraseñas).
                </p>
              </div>
              {diagReport && diagReport.recentIssues.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClearIssues()}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-[#262626] bg-[#0d0d0d] hover:bg-[#1a1a1a] text-xs font-semibold text-[#d4d4d4] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Limpiar registro</span>
                </button>
              )}
            </div>

            <div className="bg-[#050505] border border-[#1f1f1f] rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[600px]">
                <thead className="bg-black border-b border-[#1f1f1f] text-[#8c8c8c]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Hora</th>
                    <th className="py-2.5 px-3 font-semibold">Área</th>
                    <th className="py-2.5 px-3 font-semibold">Nivel</th>
                    <th className="py-2.5 px-3 font-semibold">Detalle detectado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]">
                  {!diagReport || diagReport.recentIssues.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#7ef0a6]">
                        Sin errores capturados en este dispositivo.
                      </td>
                    </tr>
                  ) : (
                    diagReport.recentIssues.map((iss) => (
                      <tr key={iss.id} className="hover:bg-[#111111]">
                        <td className="py-2.5 px-4 text-[#8c8c8c] whitespace-nowrap">
                          {formatDateTimeEs(iss.timestampMs)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">
                          {iss.area}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                            iss.severity === 'error' ? 'text-[#ff5cae]' : 'text-[#ffd873]'
                          }`}
                        >
                          {iss.severity === 'error' ? 'Falla' : 'Aviso'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#d4d4d4]">
                          {iss.message}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : subTab === 'payments' ? (
        <AdminPaymentsTab
          currentUser={currentUser}
          orders={orders}
          orderPayments={orderPayments}
          onOrderPaymentUpdated={(orderId, rec) =>
            setOrderPayments((prev) => ({ ...prev, [orderId]: rec }))
          }
          paymentConfig={paymentConfig}
          onPaymentConfigUpdated={onPaymentConfigUpdated}
          bankAccounts={bankAccounts}
          onBankAccountsUpdated={onBankAccountsUpdated}
          onFlash={onFlash}
          onError={onError}
        />
      ) : subTab === 'accounts' ? (
        <div className="bg-[#050505] border border-[#1f1f1f] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead className="bg-black border-b border-[#1f1f1f] text-[#8c8c8c]">
              <tr>
                <th className="py-3 px-4 font-semibold">Usuario</th>
                <th className="py-3 px-3 font-semibold">Correo</th>
                <th className="py-3 px-3 font-semibold">Teléfono</th>
                <th className="py-3 px-3 font-semibold">Método</th>
                <th className="py-3 px-3 font-semibold">Ubicación</th>
                <th className="py-3 px-3 font-semibold text-center">Ingresos</th>
                <th className="py-3 px-3 font-semibold">Último acceso</th>
                <th className="py-3 px-3 font-semibold text-right">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171717]">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#8c8c8c]">
                    Todavía no hay cuentas registradas con este filtro.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const isSelf = acc.userId === currentUser?.uid;
                  return (
                    <tr key={acc.userId} className="hover:bg-[#111111]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-white">{acc.displayName}</p>
                        <p className="font-mono text-[10px] text-[#737373]">
                          {maskUid(acc.userId)}
                        </p>
                      </td>
                      <td className="py-3 px-3 font-mono text-[#d4d4d4]">
                        {piiVisible ? acc.email : maskEmail(acc.email)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#a3a3a3]">
                        {piiVisible ? acc.phone || '—' : maskPhone(acc.phone)}
                      </td>
                      <td className="py-3 px-3 text-[#d4d4d4]">
                        {acc.authProvider === 'password' ? 'Correo + clave' : 'Google'}
                      </td>
                      <td className="py-3 px-3 text-[#a3a3a3]">
                        {acc.city || acc.state
                          ? [acc.city, acc.state].filter(Boolean).join(', ')
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-center tabular-nums text-[#5cd1ff] font-semibold">
                        {acc.loginCount}
                      </td>
                      <td className="py-3 px-3 text-[#8c8c8c] whitespace-nowrap">
                        {acc.lastLoginAtMs ? formatDateTimeEs(acc.lastLoginAtMs) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isSelf || busyUid === acc.userId}
                          onClick={() => void handleToggleAccountStatus(acc)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            acc.accountStatus === 'active'
                              ? 'border-[#1f3d33] bg-[#0a0a0a] text-[#7ef0a6] hover:bg-[#141414]'
                              : 'border-[#5c1a2a] bg-[#0a0a0a] text-[#ff9eb0] hover:bg-[#141414]'
                          }`}
                        >
                          {busyUid === acc.userId ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : acc.accountStatus === 'active' ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Ban className="w-3 h-3" />
                          )}
                          <span>
                            {acc.accountStatus === 'active' ? 'Activa' : 'Restringida'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : subTab === 'logs' ? (
        <div className="space-y-3">
          <p className="text-xs text-[#8c8c8c]">
            Registro inmutable: las reglas de Firebase impiden editar o eliminar eventos de auditoría.
          </p>
          <div className="bg-[#050505] border border-[#1f1f1f] rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead className="bg-black border-b border-[#1f1f1f] text-[#8c8c8c]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Fecha</th>
                  <th className="py-3 px-3 font-semibold">Evento</th>
                  <th className="py-3 px-3 font-semibold">Nivel</th>
                  <th className="py-3 px-3 font-semibold">Actor</th>
                  <th className="py-3 px-3 font-semibold">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#8c8c8c]">
                      Aún no hay eventos registrados.
                    </td>
                  </tr>
                ) : (
                  logs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#111111]">
                      <td className="py-3 px-4 text-[#8c8c8c] whitespace-nowrap">
                        {entry.createdAtMs ? formatDateTimeEs(entry.createdAtMs) : 'Ahora'}
                      </td>
                      <td className="py-3 px-3 font-semibold text-white whitespace-nowrap">
                        {EVENT_LABELS[entry.eventType] || entry.eventType}
                      </td>
                      <td
                        className={`py-3 px-3 font-semibold whitespace-nowrap ${
                          entry.severity === 'critical'
                            ? 'text-[#ff5cae]'
                            : entry.severity === 'warning'
                              ? 'text-[#ffd873]'
                              : 'text-[#5cd1ff]'
                        }`}
                      >
                        {entry.severity === 'critical'
                          ? 'Crítico'
                          : entry.severity === 'warning'
                            ? 'Alerta'
                            : 'Info'}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#d4d4d4]">
                        {piiVisible ? entry.actorEmail : maskEmail(entry.actorEmail)}
                      </td>
                      <td className="py-3 px-3 text-[#a3a3a3] max-w-xs">{entry.detail}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {TEN_SECURITY_LAYERS.map((layer) => (
            <div
              key={layer.number}
              className="bg-[#070707] border border-[#1f1f1f] rounded-xl p-4 flex items-start gap-3.5"
            >
              <div className="w-8 h-8 rounded-lg bg-black border border-[#333333] flex items-center justify-center font-mono text-xs font-bold text-[#ff5cae] shrink-0">
                {String(layer.number).padStart(2, '0')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-white">{layer.title}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7ef0a6] shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    <span>Activa</span>
                  </span>
                </div>
                <p className="text-xs text-[#9a9a9a] mt-1 leading-relaxed">
                  {layer.description}
                </p>
                <p className="text-[11px] font-mono text-[#5cd1ff] mt-1.5">{layer.scope}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

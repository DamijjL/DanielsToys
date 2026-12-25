import { doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { isImgBbViewerUrl } from './imageResolver';
import type {
  AccountRegistryRecord,
  AdminNotification,
  Product,
  SecurityLog,
  StoreSettings,
} from '../types/store';

export type DiagnosticStatus = 'ok' | 'warn' | 'error';

export type IssueArea = 'Base de datos' | 'Autenticación' | 'Interfaz' | 'Red' | 'Catálogo';

export interface CapturedAppIssue {
  id: string;
  area: IssueArea;
  severity: 'warn' | 'error';
  message: string;
  timestampMs: number;
}

export interface DiagnosticCheckResult {
  id: string;
  label: string;
  area: string;
  status: DiagnosticStatus;
  summary: string;
  detail: string;
  metric?: string;
  actionHint?: string;
}

export interface DiagnosticReport {
  overallStatus: DiagnosticStatus;
  okCount: number;
  warnCount: number;
  errorCount: number;
  latencyMs: number | null;
  checkedAtMs: number;
  checks: DiagnosticCheckResult[];
  recentIssues: CapturedAppIssue[];
}

const STORAGE_KEY = 'dt_diag_errors_v1';
const MAX_ISSUES = 30;
let listenersInstalled = false;

function sanitizeIssueMessage(raw: string): string {
  return String(raw || 'Error no especificado')
    // Mask email addresses
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[correo-oculto]')
    // Mask query secrets or tokens
    .replace(/(token|key|password|secret|authorization)=[^&\s]+/gi, '$1=[oculto]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

export function readCapturedIssues(): CapturedAppIssue[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (it): it is CapturedAppIssue =>
          Boolean(it) &&
          typeof it === 'object' &&
          typeof (it as CapturedAppIssue).message === 'string' &&
          typeof (it as CapturedAppIssue).timestampMs === 'number',
      )
      .slice(0, MAX_ISSUES);
  } catch {
    return [];
  }
}

export function recordAppIssue(
  area: IssueArea,
  rawMessage: string,
  severity: 'warn' | 'error' = 'error',
): void {
  const cleanMsg = sanitizeIssueMessage(rawMessage);
  if (!cleanMsg) return;
  // Ignore noisy HMR websocket messages inside iframe preview
  if (/websocket|hmr|vite/i.test(cleanMsg)) return;

  try {
    const existing = readCapturedIssues();
    const last = existing[0];
    // Avoid flooding identical consecutive errors within 5 seconds
    if (
      last &&
      last.area === area &&
      last.message === cleanMsg &&
      Date.now() - last.timestampMs < 5000
    ) {
      return;
    }
    const next: CapturedAppIssue[] = [
      {
        id: `iss-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        area,
        severity,
        message: cleanMsg,
        timestampMs: Date.now(),
      },
      ...existing,
    ].slice(0, MAX_ISSUES);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCapturedIssues(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function installGlobalErrorListeners(): void {
  if (typeof window === 'undefined' || listenersInstalled) return;
  listenersInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event.message || (event.error instanceof Error ? event.error.message : '');
    if (msg) {
      recordAppIssue('Interfaz', msg, 'error');
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Promesa rechazada sin manejar';
    if (/auth\//i.test(msg)) {
      recordAppIssue('Autenticación', msg, 'error');
    } else if (/firestore|permission-denied|unavailable/i.test(msg)) {
      recordAppIssue('Base de datos', msg, 'error');
    } else {
      recordAppIssue('Interfaz', msg, 'error');
    }
  });

  window.addEventListener('offline', () => {
    recordAppIssue('Red', 'Se perdió la conexión a internet en este dispositivo.', 'warn');
  });
}

export interface RunDiagnosticsInput {
  db: Firestore;
  currentUser: User | null;
  products: Product[];
  storeSettings: StoreSettings;
  notifications: AdminNotification[];
  accounts: AccountRegistryRecord[];
  logs: SecurityLog[];
}

export async function runStoreDiagnostics(
  input: RunDiagnosticsInput,
): Promise<DiagnosticReport> {
  const checks: DiagnosticCheckResult[] = [];
  const recentIssues = readCapturedIssues();

  // 1. Live Firestore connectivity + latency check
  let latencyMs: number | null = null;
  try {
    const t0 = performance.now();
    await getDocFromServer(doc(input.db, 'storeSettings', 'public'));
    latencyMs = Math.round(performance.now() - t0);

    if (latencyMs > 1800) {
      checks.push({
        id: 'firestore',
        label: 'Conexión con Firebase Firestore',
        area: 'Base de datos',
        status: 'warn',
        summary: 'Respuesta lenta del servidor',
        detail: `La consulta real tardó ${latencyMs} ms. Puede deberse a señal inestable o alta latencia.`,
        metric: `${latencyMs} ms`,
        actionHint: 'Revisa tu conexión a internet e intenta actualizar en unos segundos.',
      });
    } else {
      checks.push({
        id: 'firestore',
        label: 'Conexión con Firebase Firestore',
        area: 'Base de datos',
        status: 'ok',
        summary: 'Servidor respondiendo normalmente',
        detail: 'Lectura directa confirmada sin errores de permisos ni desconexión.',
        metric: `${latencyMs} ms`,
      });
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    recordAppIssue('Base de datos', errMsg, 'error');
    checks.push({
      id: 'firestore',
      label: 'Conexión con Firebase Firestore',
      area: 'Base de datos',
      status: 'error',
      summary: 'No se pudo consultar el servidor',
      detail: sanitizeIssueMessage(errMsg),
      metric: 'Falla',
      actionHint: 'Verifica tu internet, las reglas publicadas o el estado del proyecto en Firebase.',
    });
  }

  // 2. Catalog health check
  const activeProducts = input.products.filter((p) => p.active);
  const brokenImages = input.products.filter((p) => !p.imageUrl || !p.imageUrl.trim());
  const ibbImages = input.products.filter((p) => isImgBbViewerUrl(p.imageUrl));
  const invalidPrices = input.products.filter((p) => !Number.isFinite(p.priceMxn) || p.priceMxn <= 0);
  const outOfStock = activeProducts.filter((p) => p.stock <= 0);
  const skuMap = new Map<string, number>();
  input.products.forEach((p) => {
    const key = p.sku.trim().toUpperCase();
    skuMap.set(key, (skuMap.get(key) || 0) + 1);
  });
  const duplicateSkus = Array.from(skuMap.entries()).filter(([, count]) => count > 1);

  if (input.products.length === 0 || brokenImages.length > 0 || invalidPrices.length > 0) {
    checks.push({
      id: 'catalog',
      label: 'Integridad del catálogo',
      area: 'Catálogo',
      status: 'error',
      summary:
        input.products.length === 0
          ? 'Catálogo sin figuras cargadas'
          : `${brokenImages.length} sin foto · ${invalidPrices.length} con precio inválido`,
      detail: `Se revisaron ${input.products.length} figuras (${activeProducts.length} visibles).`,
      metric: `${activeProducts.length} activas`,
      actionHint: 'Abre Admin → Figuras para corregir precios en $0 o imágenes faltantes.',
    });
  } else if (ibbImages.length > 0 || duplicateSkus.length > 0) {
    checks.push({
      id: 'catalog',
      label: 'Integridad del catálogo',
      area: 'Catálogo',
      status: 'warn',
      summary:
        ibbImages.length > 0
          ? `${ibbImages.length} figura(s) usan enlace de página ibb.co`
          : `${duplicateSkus.length} SKU repetido(s)`,
      detail: `${activeProducts.length} visibles · ${outOfStock.length} agotadas temporalmente.`,
      metric: `${ibbImages.length + duplicateSkus.length} aviso(s)`,
      actionHint: 'Usa el botón "Corregir fotos en Firebase" en Admin → Figuras para evitar imágenes rotas.',
    });
  } else {
    checks.push({
      id: 'catalog',
      label: 'Integridad del catálogo',
      area: 'Catálogo',
      status: 'ok',
      summary: 'Fotos, precios y SKU en orden',
      detail: `${activeProducts.length} figuras visibles · ${outOfStock.length} agotadas temporalmente.`,
      metric: `${activeProducts.length} activas`,
    });
  }

  // 3. Store settings & WhatsApp check
  const phoneDigits = (input.storeSettings.whatsappPhone || '').replace(/\D/g, '');
  if (!phoneDigits) {
    checks.push({
      id: 'whatsapp',
      label: 'Contacto y WhatsApp del dueño',
      area: 'Tienda',
      status: 'warn',
      summary: 'Número de WhatsApp aún sin configurar',
      detail: 'Los clientes pueden registrar reservas en el panel, pero el botón directo de WhatsApp está pendiente.',
      metric: 'Pendiente',
      actionHint: 'Configúralo en Admin → Alertas para habilitar el envío directo por WhatsApp.',
    });
  } else if (phoneDigits.length < 10) {
    checks.push({
      id: 'whatsapp',
      label: 'Contacto y WhatsApp del dueño',
      area: 'Tienda',
      status: 'warn',
      summary: 'Número de WhatsApp parece incompleto',
      detail: 'Verifica que incluya el código de Ecuador (593) y el número móvil completo.',
      metric: `${phoneDigits.length} dígitos`,
      actionHint: 'Edítalo en Admin → Alertas.',
    });
  } else {
    checks.push({
      id: 'whatsapp',
      label: 'Contacto y WhatsApp del dueño',
      area: 'Tienda',
      status: 'ok',
      summary: 'Canal directo configurado',
      detail: 'El número de contacto tiene longitud válida para abrir WhatsApp.',
      metric: 'Activo',
    });
  }

  // 4. Authentication & Email/Password provider status check
  const hasAuthOpNotAllowed = recentIssues.some((i) =>
    /operation-not-allowed/i.test(i.message),
  );
  const authErrorsCount = recentIssues.filter(
    (i) => i.area === 'Autenticación' && Date.now() - i.timestampMs < 24 * 60 * 60 * 1000,
  ).length;

  if (hasAuthOpNotAllowed) {
    checks.push({
      id: 'auth',
      label: 'Autenticación (Correo y Google)',
      area: 'Autenticación',
      status: 'error',
      summary: 'Correo y contraseña deshabilitado en Firebase',
      detail: 'Se detectó el error "operation-not-allowed" al intentar registrar o entrar con correo.',
      metric: 'Acción req.',
      actionHint: 'Actívalo en Firebase Console → Authentication → Sign-in method → Correo electrónico/contraseña.',
    });
  } else if (!input.currentUser || !input.currentUser.emailVerified) {
    checks.push({
      id: 'auth',
      label: 'Autenticación (Correo y Google)',
      area: 'Autenticación',
      status: 'error',
      summary: 'Sesión actual no verificada',
      detail: 'El acceso seguro requiere una cuenta con correo confirmado.',
      metric: 'Revisar',
      actionHint: 'Vuelve a iniciar sesión y verifica tu correo.',
    });
  } else if (authErrorsCount > 0) {
    checks.push({
      id: 'auth',
      label: 'Autenticación (Correo y Google)',
      area: 'Autenticación',
      status: 'warn',
      summary: `${authErrorsCount} error(es) de acceso en las últimas 24 h`,
      detail: 'Tu sesión actual funciona, pero se registraron intentos con error en este navegador.',
      metric: `${authErrorsCount} hoy`,
      actionHint: 'Revisa el detalle en la tabla de errores capturados más abajo.',
    });
  } else {
    checks.push({
      id: 'auth',
      label: 'Autenticación (Correo y Google)',
      area: 'Autenticación',
      status: 'ok',
      summary: 'Sesión verificada sin fallas',
      detail: 'Autenticación activa y sin errores recientes registrados.',
      metric: 'Verificada',
    });
  }

  // 5. Security audit analysis (last 24h)
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recentLogs = input.logs.filter((l) => l.createdAtMs >= dayAgo);
  const criticalCount = recentLogs.filter((l) => l.severity === 'critical').length;
  const failedUnlocks = recentLogs.filter((l) => l.eventType === 'console_unlock_failed').length;
  const piiReveals = recentLogs.filter((l) => l.eventType === 'pii_revealed').length;

  if (criticalCount > 0 || failedUnlocks >= 3) {
    checks.push({
      id: 'audit',
      label: 'Actividad de seguridad (24 h)',
      area: 'Seguridad',
      status: 'error',
      summary: `${criticalCount} evento(s) crítico(s) · ${failedUnlocks} fallo(s) en consola`,
      detail: 'Se detectaron varios intentos fallidos o bloqueos recientes al intentar abrir la consola.',
      metric: `${criticalCount} crítico(s)`,
      actionHint: 'Revisa la pestaña Auditoría para confirmar quién intentó acceder.',
    });
  } else if (failedUnlocks > 0 || piiReveals >= 5) {
    checks.push({
      id: 'audit',
      label: 'Actividad de seguridad (24 h)',
      area: 'Seguridad',
      status: 'warn',
      summary: `${failedUnlocks} intento(s) fallido(s) · ${piiReveals} revelación(es) de datos`,
      detail: 'Hubo actividad sensible reciente, pero sin bloqueos críticos.',
      metric: `${recentLogs.length} eventos`,
      actionHint: 'Verifica que la actividad en Auditoría corresponda a tu equipo.',
    });
  } else {
    checks.push({
      id: 'audit',
      label: 'Actividad de seguridad (24 h)',
      area: 'Seguridad',
      status: 'ok',
      summary: 'Sin alertas críticas ni intentos sospechosos',
      detail: `${recentLogs.length} eventos auditados en las últimas 24 horas.`,
      metric: `${recentLogs.length} eventos`,
    });
  }

  // 6. Registered accounts health
  const restrictedAccounts = input.accounts.filter((a) => a.accountStatus === 'restricted');
  const incompleteAccounts = input.accounts.filter((a) => !a.phone && !a.city);
  if (restrictedAccounts.length > 0) {
    checks.push({
      id: 'accounts',
      label: 'Estado de cuentas registradas',
      area: 'Cuentas',
      status: 'warn',
      summary: `${restrictedAccounts.length} cuenta(s) restringida(s)`,
      detail: `${input.accounts.length} total · ${incompleteAccounts.length} sin teléfono o ciudad aún.`,
      metric: `${input.accounts.length} total`,
      actionHint: 'Revisa la pestaña Cuentas si deseas reactivar o revisar usuarios restringidos.',
    });
  } else {
    checks.push({
      id: 'accounts',
      label: 'Estado de cuentas registradas',
      area: 'Cuentas',
      status: 'ok',
      summary: 'Todas las cuentas verificadas están activas',
      detail: `${input.accounts.length} registrada(s) · ${incompleteAccounts.length} sin datos de contacto todavía.`,
      metric: `${input.accounts.length} activas`,
    });
  }

  // 7. Unread admin alerts
  const unreadAlerts = input.notifications.filter((n) => !n.read).length;
  checks.push({
    id: 'alerts',
    label: 'Alertas y solicitudes pendientes',
    area: 'Operación',
    status: unreadAlerts > 0 ? 'warn' : 'ok',
    summary:
      unreadAlerts > 0
        ? `${unreadAlerts} alerta(s) sin revisar`
        : 'Sin alertas pendientes de revisión',
    detail: `${input.notifications.length} notificaciones totales en el historial.`,
    metric: unreadAlerts > 0 ? `${unreadAlerts} nueva(s)` : 'Al día',
    actionHint:
      unreadAlerts > 0 ? 'Revisa la pestaña Alertas para atender pedidos o reservas.' : undefined,
  });

  // 8. Browser, network & localStorage health
  let storageOk = true;
  try {
    const probeKey = '__dt_diag_probe__';
    window.localStorage.setItem(probeKey, '1');
    window.localStorage.removeItem(probeKey);
  } catch {
    storageOk = false;
  }
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;

  if (!online || !storageOk) {
    checks.push({
      id: 'browser',
      label: 'Red y almacenamiento del navegador',
      area: 'Red',
      status: 'error',
      summary: !online ? 'Sin conexión a internet' : 'Almacenamiento local bloqueado',
      detail: !online
        ? 'El navegador reporta que estás desconectado de internet.'
        : 'El navegador bloqueó el guardado local del carrito y la protección temporal.',
      metric: 'Falla',
      actionHint: !online
        ? 'Reconecta tu Wi-Fi o datos móviles.'
        : 'Desactiva el modo incógnito estricto o permite almacenamiento para este sitio.',
    });
  } else {
    const notifPerm =
      typeof window !== 'undefined' && 'Notification' in window
        ? window.Notification.permission
        : 'unsupported';
    checks.push({
      id: 'browser',
      label: 'Red y almacenamiento del navegador',
      area: 'Red',
      status: 'ok',
      summary: 'Conexión y guardado local operativos',
      detail: `Notificaciones del navegador: ${
        notifPerm === 'granted'
          ? 'permitidas'
          : notifPerm === 'denied'
            ? 'bloqueadas'
            : notifPerm === 'default'
              ? 'sin activar'
              : 'no compatibles'
      }.`,
      metric: 'Online',
    });
  }

  // Sort: errors first, then warnings, then ok
  const order: Record<DiagnosticStatus, number> = { error: 0, warn: 1, ok: 2 };
  const sortedChecks = [...checks].sort((a, b) => order[a.status] - order[b.status]);

  const errorCount = sortedChecks.filter((c) => c.status === 'error').length;
  const warnCount = sortedChecks.filter((c) => c.status === 'warn').length;
  const okCount = sortedChecks.filter((c) => c.status === 'ok').length;
  const overallStatus: DiagnosticStatus =
    errorCount > 0 ? 'error' : warnCount > 0 ? 'warn' : 'ok';

  return {
    overallStatus,
    okCount,
    warnCount,
    errorCount,
    latencyMs,
    checkedAtMs: Date.now(),
    checks: sortedChecks,
    recentIssues,
  };
}

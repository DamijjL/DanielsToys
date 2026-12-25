export interface PasswordRuleResult {
  id: string;
  label: string;
  passed: boolean;
}

export interface PasswordValidation {
  valid: boolean;
  score: number; // 0..5
  strengthLabel: 'Muy débil' | 'Débil' | 'Media' | 'Fuerte' | 'Excelente';
  rules: PasswordRuleResult[];
}

const COMMON_PASSWORDS = new Set([
  '1234567890',
  '12345678910',
  'password123',
  'password123!',
  'qwerty12345',
  'qwerty12345!',
  'admin12345',
  'admin12345!',
  'danielstoys',
  'danielstoys1',
  'letmein123!',
  'welcome123!',
  'contraseña1',
  'contrasena1',
  'abcd123456',
  '1111111111',
  '0000000000',
  'iloveyou123',
]);

export function validateStrongPassword(
  password: string,
  email = '',
  displayName = '',
): PasswordValidation {
  const lower = password.toLowerCase();
  const emailLocal = email.trim().toLowerCase().split('@')[0] || '';
  const nameTokens = displayName
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const hasMinLen = password.length >= 10;
  const hasUpper = /[A-ZÁÉÍÓÚÑ]/.test(password);
  const hasLower = /[a-záéíóúñ]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9ÁÉÍÓÚÑáéíóúñ\s]/.test(password);

  const containsIdentity =
    (emailLocal.length >= 3 && lower.includes(emailLocal)) ||
    nameTokens.some((tok) => lower.includes(tok));
  const isCommon = COMMON_PASSWORDS.has(lower.replace(/\s+/g, ''));
  const notPredictable = password.length > 0 && !containsIdentity && !isCommon;

  const rules: PasswordRuleResult[] = [
    { id: 'len', label: 'Mínimo 10 caracteres', passed: hasMinLen },
    { id: 'upper', label: 'Al menos una mayúscula (A-Z)', passed: hasUpper },
    { id: 'lower', label: 'Al menos una minúscula (a-z)', passed: hasLower },
    { id: 'num', label: 'Al menos un número (0-9)', passed: hasNumber },
    { id: 'sym', label: 'Al menos un símbolo (!@#$%...)', passed: hasSymbol },
    {
      id: 'unique',
      label: 'Sin ser común ni incluir tu nombre o correo',
      passed: notPredictable,
    },
  ];

  const passedCount = rules.filter((r) => r.passed).length;
  const valid = passedCount === rules.length;

  let score = 0;
  if (password.length >= 6) score = 1;
  if (passedCount >= 3) score = 2;
  if (passedCount >= 4) score = 3;
  if (passedCount >= 5) score = 4;
  if (valid && password.length >= 12) score = 5;
  else if (valid) score = 4;

  const labels: PasswordValidation['strengthLabel'][] = [
    'Muy débil',
    'Muy débil',
    'Débil',
    'Media',
    'Fuerte',
    'Excelente',
  ];

  return {
    valid,
    score,
    strengthLabel: labels[score] || 'Muy débil',
    rules,
  };
}

export function maskEmail(email: string): string {
  const clean = (email || '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '•••';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return 'Sin registro';
  if (digits.length <= 4) return '••••';
  return `${digits.slice(0, 3)}••••${digits.slice(-2)}`;
}

export function maskUid(uid: string): string {
  const clean = (uid || '').trim();
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 5)}…${clean.slice(-4)}`;
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta registrada con este correo. Inicia sesión o recupera tu contraseña.';
    case 'auth/invalid-email':
      return 'El formato del correo electrónico no es válido.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil. Usa una combinación más segura.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Correo o contraseña incorrectos.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos seguidos. Espera unos minutos antes de volver a intentar.';
    case 'auth/user-disabled':
      return 'Esta cuenta fue deshabilitada por seguridad.';
    case 'auth/operation-not-allowed':
      return 'El acceso con correo y contraseña aún no está habilitado en Firebase. Actívalo en Authentication → Sign-in method.';
    case 'auth/popup-closed-by-user':
      return 'Se cerró la ventana de verificación antes de terminar.';
    case 'auth/requires-recent-login':
      return 'Por seguridad, vuelve a confirmar tu identidad antes de continuar.';
    case 'auth/network-request-failed':
      return 'Sin conexión con el servidor de autenticación. Revisa tu internet.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'No se pudo completar la autenticación.';
  }
}

// ---------------------------------------------------------------------------
// Progressive brute-force lockout (client-side UX guard alongside Firebase Auth)
// ---------------------------------------------------------------------------
export interface LockoutState {
  attempts: number;
  lockedUntilMs: number;
  lockCount: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const BASE_LOCK_SECONDS = 60;

export function readLockoutState(bucket: string): LockoutState {
  try {
    const raw = window.localStorage.getItem(`dt_sec_lock_${bucket}`);
    if (!raw) return { attempts: 0, lockedUntilMs: 0, lockCount: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      attempts: Math.max(0, Number(parsed.attempts) || 0),
      lockedUntilMs: Math.max(0, Number(parsed.lockedUntilMs) || 0),
      lockCount: Math.max(0, Number(parsed.lockCount) || 0),
    };
  } catch {
    return { attempts: 0, lockedUntilMs: 0, lockCount: 0 };
  }
}

function writeLockoutState(bucket: string, state: LockoutState): void {
  try {
    window.localStorage.setItem(`dt_sec_lock_${bucket}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function getRemainingLockSeconds(bucket: string): number {
  const state = readLockoutState(bucket);
  const diff = state.lockedUntilMs - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export function recordFailedAttempt(bucket: string): {
  remainingBeforeLock: number;
  lockedSeconds: number;
} {
  const prev = readLockoutState(bucket);
  const now = Date.now();
  if (prev.lockedUntilMs > now) {
    return {
      remainingBeforeLock: 0,
      lockedSeconds: Math.ceil((prev.lockedUntilMs - now) / 1000),
    };
  }

  const nextAttempts = prev.attempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    const nextLockCount = prev.lockCount + 1;
    const lockedSeconds = Math.min(900, BASE_LOCK_SECONDS * Math.pow(2, nextLockCount - 1));
    writeLockoutState(bucket, {
      attempts: 0,
      lockedUntilMs: now + lockedSeconds * 1000,
      lockCount: nextLockCount,
    });
    return { remainingBeforeLock: 0, lockedSeconds };
  }

  writeLockoutState(bucket, {
    attempts: nextAttempts,
    lockedUntilMs: 0,
    lockCount: prev.lockCount,
  });
  return {
    remainingBeforeLock: MAX_FAILED_ATTEMPTS - nextAttempts,
    lockedSeconds: 0,
  };
}

export function clearLockoutState(bucket: string): void {
  try {
    window.localStorage.removeItem(`dt_sec_lock_${bucket}`);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Real 10 Security Layers metadata (each wired to real controls in the app)
// ---------------------------------------------------------------------------
export interface SecurityLayerDescriptor {
  number: number;
  title: string;
  description: string;
  scope: string;
}

export const TEN_SECURITY_LAYERS: SecurityLayerDescriptor[] = [
  {
    number: 1,
    title: 'Control de acceso por rol',
    description: 'Solo administradores verificados en la lista autorizada pueden abrir esta consola y listar cuentas.',
    scope: 'Reglas + Panel',
  },
  {
    number: 2,
    title: 'Contraseñas cifradas sin texto plano',
    description: 'Las contraseñas se cifran en servidores de Firebase Auth y jamás se guardan ni muestran en la consola.',
    scope: 'Firebase Auth',
  },
  {
    number: 3,
    title: 'Política de contraseña robusta',
    description: 'Exige 10+ caracteres, mayúscula, minúscula, número, símbolo y bloquea claves comunes o predecibles.',
    scope: 'Registro',
  },
  {
    number: 4,
    title: 'Verificación obligatoria de correo',
    description: 'Se envía enlace de confirmación al registrarse; sin correo verificado no se habilitan datos ni compras.',
    scope: 'Auth + Reglas',
  },
  {
    number: 5,
    title: 'Bloqueo progresivo contra fuerza bruta',
    description: 'Tras 5 intentos fallidos seguidos, el acceso o desbloqueo se pausa con espera progresiva automática.',
    scope: 'Acceso + Consola',
  },
  {
    number: 6,
    title: 'Doble verificación para la consola',
    description: 'Exige re-confirmar el correo admin y una contraseña maestra cifrada (PBKDF2-SHA256 · 250,000 rondas).',
    scope: 'Consola',
  },
  {
    number: 7,
    title: 'Cierre automático por inactividad',
    description: 'La consola se vuelve a bloquear sola tras 5 minutos sin movimiento y ofrece bloqueo manual inmediato.',
    scope: 'Sesión',
  },
  {
    number: 8,
    title: 'Bitácora inmutable de auditoría',
    description: 'Cada registro, inicio de sesión, desbloqueo y revelación queda anotado sin permiso de edición ni borrado.',
    scope: 'Firestore',
  },
  {
    number: 9,
    title: 'Esquemas cerrados y anti-inyección',
    description: 'Las reglas validan campos exactos, longitudes, formatos, hora del servidor y evitan escalada de privilegios.',
    scope: 'Firestore Rules',
  },
  {
    number: 10,
    title: 'Datos personales enmascarados por defecto',
    description: 'Correos y teléfonos permanecen ocultos hasta revelarse explícitamente, dejando constancia en auditoría.',
    scope: 'Privacidad',
  },
];

export const CONSOLE_AUTO_LOCK_MS = 5 * 60 * 1000;
export const CONSOLE_VAULT_ITERATIONS = 250_000;

// ---------------------------------------------------------------------------
// Console Master Password — Web Crypto PBKDF2-SHA256 + CSPRNG generator
// ---------------------------------------------------------------------------
const UPPER_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const DIGIT_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{}?';
const ALL_CHARS = UPPER_CHARS + LOWER_CHARS + DIGIT_CHARS + SYMBOL_CHARS;

function randomIndex(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / max) * max;
  let value = 0;
  do {
    window.crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
}

/**
 * Generates a cryptographically random 24-character master password using CSPRNG.
 * Guarantees at least 2 chars from each character class and performs Fisher-Yates shuffle.
 */
export function generateUltraSecurePassword(length = 24): string {
  const targetLen = Math.max(16, Math.min(40, Math.floor(length)));
  const chars: string[] = [
    UPPER_CHARS[randomIndex(UPPER_CHARS.length)],
    UPPER_CHARS[randomIndex(UPPER_CHARS.length)],
    LOWER_CHARS[randomIndex(LOWER_CHARS.length)],
    LOWER_CHARS[randomIndex(LOWER_CHARS.length)],
    DIGIT_CHARS[randomIndex(DIGIT_CHARS.length)],
    DIGIT_CHARS[randomIndex(DIGIT_CHARS.length)],
    SYMBOL_CHARS[randomIndex(SYMBOL_CHARS.length)],
    SYMBOL_CHARS[randomIndex(SYMBOL_CHARS.length)],
  ];
  while (chars.length < targetLen) {
    chars.push(ALL_CHARS[randomIndex(ALL_CHARS.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function validateConsoleMasterPassword(password: string, email = ''): PasswordValidation {
  const lower = password.toLowerCase();
  const emailLocal = email.trim().toLowerCase().split('@')[0] || '';
  const hasMinLen = password.length >= 16;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(password);
  const containsEmail = emailLocal.length >= 3 && lower.includes(emailLocal);
  const isCommon = COMMON_PASSWORDS.has(lower.replace(/\s+/g, ''));
  const notPredictable = password.length > 0 && !containsEmail && !isCommon;

  const rules: PasswordRuleResult[] = [
    { id: 'len', label: 'Mínimo 16 caracteres', passed: hasMinLen },
    { id: 'upper', label: 'Al menos una mayúscula (A-Z)', passed: hasUpper },
    { id: 'lower', label: 'Al menos una minúscula (a-z)', passed: hasLower },
    { id: 'num', label: 'Al menos un número (0-9)', passed: hasNumber },
    { id: 'sym', label: 'Al menos un símbolo (!@#$%...)', passed: hasSymbol },
    { id: 'unique', label: 'Sin ser común ni incluir tu correo', passed: notPredictable },
  ];

  const passedCount = rules.filter((r) => r.passed).length;
  const valid = passedCount === rules.length;
  let score = 0;
  if (password.length >= 8) score = 1;
  if (passedCount >= 3) score = 2;
  if (passedCount >= 4) score = 3;
  if (passedCount >= 5) score = 4;
  if (valid && password.length >= 20) score = 5;
  else if (valid) score = 4;

  const labels: PasswordValidation['strengthLabel'][] = [
    'Muy débil',
    'Muy débil',
    'Débil',
    'Media',
    'Fuerte',
    'Excelente',
  ];

  return { valid, score, strengthLabel: labels[score] || 'Muy débil', rules };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function derivePbkdf2Hex(
  password: string,
  saltBytes: Uint8Array,
  iterations: number,
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength,
      ) as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function hashConsoleMasterPassword(
  password: string,
  iterations = CONSOLE_VAULT_ITERATIONS,
): Promise<{ saltHex: string; hashHex: string; iterations: number }> {
  const saltBytes = new Uint8Array(32);
  window.crypto.getRandomValues(saltBytes);
  const hashHex = await derivePbkdf2Hex(password, saltBytes, iterations);
  return {
    saltHex: bytesToHex(saltBytes),
    hashHex,
    iterations,
  };
}

export async function verifyConsoleMasterPassword(
  password: string,
  saltHex: string,
  expectedHashHex: string,
  iterations: number,
): Promise<boolean> {
  if (!password || !/^[a-f0-9]{64}$/.test(saltHex) || !/^[a-f0-9]{64}$/.test(expectedHashHex)) {
    return false;
  }
  const saltBytes = hexToBytes(saltHex);
  const candidateHex = await derivePbkdf2Hex(password, saltBytes, iterations);
  return timingSafeEqualHex(candidateHex, expectedHashHex);
}

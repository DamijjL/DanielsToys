import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { recordAppIssue } from './diagnostics';

/**
 * Inicialización de Firebase para Daniels Toys.
 * La configuración activa se carga desde /firebase-applet-config.json.
 * Si deseas cambiar a otro proyecto de Firebase, actualiza ese archivo con tus credenciales.
 */
const app = initializeApp(firebaseConfig);

export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
};

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const ADMIN_BOOTSTRAP_EMAILS = [
  'damijdvv@gmail.com',
] as const;
export const ADMIN_BOOTSTRAP_EMAIL = ADMIN_BOOTSTRAP_EMAILS[0];
export const ADMIN_BOOTSTRAP_ROLE_LABEL = 'Desarrollador · Mantenimiento y soporte técnico';
export const ADMIN_BOOTSTRAP_ACCOUNTS = [
  {
    email: 'damijdvv@gmail.com',
    role: 'Desarrollador · Mantenimiento y soporte técnico',
    scope: 'Cuenta principal para mantenimiento, actualizaciones, soporte y gestión de accesos',
  },
] as const;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  recordAppIssue(
    'Base de datos',
    `Error en ${operationType}${path ? ` (${path.split('/')[0]})` : ''}: ${errInfo.error}`,
    'error',
  );
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('No se pudo conectar con Firestore. Revisa tu configuración de Firebase.');
    }
  }
}

void testConnection();

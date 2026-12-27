import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);

function createFirestoreDb() {
  if (typeof window === 'undefined') {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
  try {
    return initializeFirestore(
      firebaseApp,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreDb();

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
  path: string | null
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFriendlyFirestoreError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  let inner = raw;
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (typeof parsed.error === 'string') {
      inner = parsed.error;
    }
  } catch {
    // Plain error string
  }
  const lower = inner.toLowerCase();
  if (lower.includes('quota exceeded')) {
    return 'Firestore daily free quota has been reached. Quota resets at midnight Pacific time.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'Permission denied. Please sign in with your verified Google account or contact the admin if your approval is pending.';
  }
  if (lower.includes('offline')) {
    return 'Unable to reach Firestore right now. Please check your internet connection and retry.';
  }
  return inner || 'An unexpected database error occurred.';
}

let connectionTested = false;
export function testFirestoreConnection(): void {
  if (connectionTested || typeof window === 'undefined') return;
  connectionTested = true;

  const probe = (attempt: number) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    void getDocFromServer(doc(db, 'test', 'connection')).catch((error) => {
      const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
      const isTransientOffline =
        msg.includes('the client is offline') ||
        msg.includes('unavailable') ||
        msg.includes('could not reach cloud firestore');
      if (isTransientOffline && attempt === 0) {
        window.setTimeout(() => probe(1), 2000);
        return;
      }
      if (isTransientOffline) {
        console.warn(
          'Firestore backend temporarily unreachable. The app will automatically reconnect when network access is restored.'
        );
      }
    });
  };

  probe(0);
}

testFirestoreConnection();

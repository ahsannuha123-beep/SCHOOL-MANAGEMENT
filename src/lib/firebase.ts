import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(
    app,
    {
      experimentalForceLongPolling: true,
      experimentalLongPollingOptions: { timeoutSeconds: 8 },
      ignoreUndefinedProperties: true,
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = firestoreInstance;
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

function firestoreRestBaseUrl(): string {
  const projectId = encodeURIComponent(firebaseConfig.projectId);
  const databaseId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents`;
}

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreRestValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } };

function decodeRestValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map(decodeRestValue);
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeRestValue(v);
    }
    return out;
  }
  return undefined;
}

function encodeRestValue(val: unknown): FirestoreRestValue | undefined {
  if (val === undefined) return undefined;
  if (val === null) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    const values = val.map(encodeRestValue).filter((v): v is FirestoreRestValue => v !== undefined);
    return { arrayValue: { values } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const encoded = encodeRestValue(v);
      if (encoded !== undefined) fields[k] = encoded;
    }
    return { mapValue: { fields } };
  }
  return undefined;
}

export function decodeRestDocument(docObj: {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}): Record<string, unknown> & { id: string } {
  const fullName = docObj.name || '';
  const id = fullName.split('/').pop() || '';
  const out: Record<string, unknown> & { id: string } = { id };
  for (const [k, v] of Object.entries(docObj.fields || {})) {
    out[k] = decodeRestValue(v);
  }
  return out;
}

export async function getDocumentViaRest<T extends Record<string, unknown>>(
  docPath: string,
  idToken: string
): Promise<(T & { id: string }) | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const resp = await fetch(`${firestoreRestBaseUrl()}/${docPath}`, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    if (resp.status === 404) return null;
    if (!resp.ok) {
      throw new Error(`Firestore REST GET ${docPath} failed (${resp.status})`);
    }
    const data = (await resp.json()) as { name?: string; fields?: Record<string, FirestoreRestValue> };
    return decodeRestDocument(data) as T & { id: string };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function saveDocumentViaRest(
  docPath: string,
  idToken: string,
  payload: Record<string, unknown>
): Promise<void> {
  const fields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(payload)) {
    const encoded = encodeRestValue(v);
    if (encoded !== undefined) fields[k] = encoded;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(`${firestoreRestBaseUrl()}/${docPath}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`Firestore REST PATCH ${docPath} failed (${resp.status})`);
    }
  } finally {
    window.clearTimeout(timer);
  }
}

export async function querySchoolCollectionViaRest<T extends { id: string }>(
  colName: string,
  schoolId: string,
  idToken: string
): Promise<T[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);
  try {
    const projectId = encodeURIComponent(firebaseConfig.projectId);
    const databaseId = encodeURIComponent(firebaseConfig.firestoreDatabaseId || '(default)');
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents:runQuery`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: colName }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'schoolId' },
                op: 'EQUAL',
                value: { stringValue: schoolId },
              },
            },
            limit: 500,
          },
        }),
        signal: controller.signal,
      }
    );
    if (!resp.ok) return [];
    const results = (await resp.json()) as Array<{
      document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
    }>;
    return results
      .filter((r) => Boolean(r.document))
      .map((r) => decodeRestDocument(r.document!) as unknown as T);
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

async function probeFirestoreRestReachable(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(`${firestoreRestBaseUrl()}/test/connection`, {
      signal: controller.signal,
    });
    // 200 or 403 proves the configured database exists and responds over HTTPS
    return resp.status === 200 || resp.status === 403 || resp.status === 401;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      const restOk = await probeFirestoreRestReachable();
      if (restOk) {
        return true;
      }
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

testConnection();

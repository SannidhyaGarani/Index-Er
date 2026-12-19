import { initializeApp, getApps, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { RpcError } from './errors';

function getServiceAccountFromEnv(): ServiceAccount {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    } catch {
      throw new RpcError(
        'failed-precondition',
        'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON in Environment Variables.',
        500
      );
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  throw new RpcError(
    'failed-precondition',
    'Server is missing Firebase Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY).',
    500
  );
}

export function ensureAdmin(): { adminAuth: Auth; adminDb: Firestore } {
  if (getApps().length === 0) {
    if (process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'demo-index-hms' });
    } else {
      initializeApp({ credential: cert(getServiceAccountFromEnv()) });
    }
  }
  return {
    adminAuth: getAuth(),
    adminDb: getFirestore()
  };
}

export function getDeployEnv(): 'prod' | 'staging' | 'dev' {
  const raw = String(process.env.INDEX_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV || 'dev').toLowerCase();
  if (raw === 'production' || raw === 'prod') return 'prod';
  if (raw === 'preview' || raw === 'staging') return 'staging';
  return 'dev';
}

export function getIstDateParts(date: Date = new Date()) {
  const istOffsetMs = 330 * 60 * 1000;
  const ist = new Date(date.getTime() + istOffsetMs);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  const hourNum = ist.getUTCHours();
  const minsNum = ist.getUTCMinutes();
  return {
    dateKey: `${year}${month}${day}`,
    yyMM: `${String(year).slice(-2)}${month}`,
    isoDate: `${year}-${month}-${day}`,
    hourStr: `${String(hourNum).padStart(2, '0')}:00`,
    hourNum,
    hhmm: `${String(hourNum).padStart(2, '0')}:${String(minsNum).padStart(2, '0')}`
  };
}

export function toUtcRangeFromIstDates(fromDateStr: string, toDateStr: string) {
  const istOffsetMs = 330 * 60 * 1000;
  const fromUtc = new Date(`${fromDateStr}T00:00:00.000Z`).getTime() - istOffsetMs;
  const toUtc = new Date(`${toDateStr}T23:59:59.999Z`).getTime() - istOffsetMs;
  return {
    fromIso: new Date(fromUtc).toISOString(),
    toIso: new Date(toUtc).toISOString()
  };
}

export { FieldValue, Timestamp };

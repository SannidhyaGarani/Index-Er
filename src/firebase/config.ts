import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, browserLocalPersistence, setPersistence, Auth } from 'firebase/auth';
import {
  initializeFirestore,
  memoryLocalCache,
  connectFirestoreEmulator,
  getFirestore,
  Firestore
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator, FirebaseStorage } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator, Functions } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, AppCheck } from 'firebase/app-check';
import { getAnalytics, isSupported as isAnalyticsSupported, Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || ''
};

if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
  if (import.meta.env.PROD) {
    console.error('[IndexHMS] Missing required VITE_FIREBASE_* environment variables.');
  }
}

const isNewApp = getApps().length === 0;
export const app: FirebaseApp = isNewApp
  ? initializeApp(
      firebaseConfig.apiKey
        ? firebaseConfig
        : {
            apiKey: 'demo-local-key',
            authDomain: 'demo-indexhms.firebaseapp.com',
            projectId: 'demo-indexhms'
          }
    )
  : getApp();

export const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === 'true';
export const FUNCTIONS_REGION = import.meta.env.VITE_FUNCTIONS_REGION || 'asia-south1';

// App Check (reCAPTCHA Enterprise for production login & API protection)
let appCheckInstance: AppCheck | null = null;
if (typeof window !== 'undefined' && import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY) {
  if (USE_EMULATORS || import.meta.env.DEV) {
    (window as any).FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY),
      isTokenAutoRefreshEnabled: true
    });
  } catch (err) {
    console.warn('App Check initialization skipped:', err);
  }
}
export { appCheckInstance };

export const auth: Auth = getAuth(app);
if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Auth persistence setup failed:', err);
  });
}

// Firestore uses memoryLocalCache to avoid Firebase 10.14.1 IndexedDB assertion crashes;
// ward downtime mode uses our dedicated offlineDowntimeQueue (localStorage/idempotency).
let dbInstance: Firestore;
if (isNewApp) {
  try {
    dbInstance = initializeFirestore(app, { localCache: memoryLocalCache() });
  } catch {
    dbInstance = getFirestore(app);
  }
} else {
  dbInstance = getFirestore(app);
}
export const db: Firestore = dbInstance;

export const storage: FirebaseStorage = getStorage(app);
export const functions: Functions = getFunctions(app, FUNCTIONS_REGION);

// Strict PHI protection: Analytics is DISABLED by default on clinical HMS deployments unless explicitly opted-in.
export let analytics: Analytics | null = null;
if (
  typeof window !== 'undefined' &&
  !USE_EMULATORS &&
  import.meta.env.VITE_ENABLE_ANALYTICS === 'true' &&
  firebaseConfig.measurementId
) {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) analytics = getAnalytics(app);
    })
    .catch(() => {});
}

const globalKey = '__INDEX_ER_EMULATORS_CONNECTED__';
if (USE_EMULATORS && typeof window !== 'undefined' && !(window as any)[globalKey]) {
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    (window as any)[globalKey] = true;
  } catch (err) {
    console.warn('[Firebase] Emulator connection notice:', err);
  }
}

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, browserLocalPersistence, setPersistence, Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
  getFirestore,
  Firestore
} from 'firebase/firestore';
import { getStorage, connectStorageEmulator, FirebaseStorage } from 'firebase/storage';
import { getFunctions, connectFunctionsEmulator, Functions } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaV3Provider, AppCheck } from 'firebase/app-check';
import { getAnalytics, isSupported as isAnalyticsSupported, Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAbm8V8f2GLTn1SX0HHym883SnFieODwOg',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'index-5a2b0.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'index-5a2b0',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'index-5a2b0.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '662167080924',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:662167080924:web:e9579054f41bc9389ac919',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-XX67QC4LYE'
};

const isNewApp = getApps().length === 0;
export const app: FirebaseApp = isNewApp ? initializeApp(firebaseConfig) : getApp();

export const USE_EMULATORS = import.meta.env.VITE_USE_EMULATORS === 'true';
export const FUNCTIONS_REGION = import.meta.env.VITE_FUNCTIONS_REGION || 'asia-south1';

// App Check (reCAPTCHA v3)
let appCheckInstance: AppCheck | null = null;
if (typeof window !== 'undefined' && import.meta.env.VITE_RECAPTCHA_SITE_KEY) {
  if (USE_EMULATORS || import.meta.env.DEV) {
    (window as any).FIREBASE_APPCHECK_DEBUG_TOKEN =
      import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
  }
  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true
    });
  } catch (err) {
    console.warn('App Check initialization skipped:', err);
  }
}
export { appCheckInstance };

// Auth with persistent browser session
export const auth: Auth = getAuth(app);
if (typeof window !== 'undefined') {
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Auth persistence setup failed:', err);
  });
}

// Firestore with multi-tab offline persistence
let dbInstance: Firestore;
if (isNewApp) {
  try {
    dbInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });
  } catch {
    dbInstance = getFirestore(app);
  }
} else {
  dbInstance = getFirestore(app);
}
export const db: Firestore = dbInstance;

// Cloud Storage
export const storage: FirebaseStorage = getStorage(app);

// Cloud Functions in asia-south1 (Mumbai)
export const functions: Functions = getFunctions(app, FUNCTIONS_REGION);

// Firebase Analytics (browser-only, skipped in emulators or unsupported environments)
export let analytics: Analytics | null = null;
if (typeof window !== 'undefined' && !USE_EMULATORS && firebaseConfig.measurementId) {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) analytics = getAnalytics(app);
    })
    .catch(() => {});
}

// Connect local Firebase Emulator Suite if configured
const globalKey = '__INDEX_ER_EMULATORS_CONNECTED__';
if (USE_EMULATORS && typeof window !== 'undefined' && !(window as any)[globalKey]) {
  try {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
    (window as any)[globalKey] = true;
    console.info('[Firebase] Connected to local Emulator Suite (Auth, Firestore, Storage, Functions)');
  } catch (err) {
    console.warn('[Firebase] Emulator connection notice:', err);
  }
}

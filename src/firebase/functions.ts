import { httpsCallable } from 'firebase/functions';
import { auth, functions, USE_EMULATORS } from './config';

/**
 * Routes RPC calls to Vercel Serverless `/api/rpc` by default (works on Vercel Free
 * + Firebase Spark plans without needing Firebase Cloud Functions Blaze billing).
 * Uses Firebase Cloud Functions only when running Firebase Emulators or VITE_API_MODE=firebase.
 */
export const callFunction = async <TReq = any, TRes = any>(name: string, data?: TReq): Promise<TRes> => {
  const useFirebaseFunctions = USE_EMULATORS || import.meta.env.VITE_API_MODE === 'firebase';

  if (useFirebaseFunctions) {
    const fn = httpsCallable<TReq, TRes>(functions, name);
    const res = await fn(data as TReq);
    return res.data;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch('/api/rpc', {
    method: 'POST',
    headers,
    body: JSON.stringify({ fn: name, data: data ?? {} })
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const err: any = new Error(
      response.status === 404
        ? 'API route /api/rpc not found. On local dev use `vercel dev`, or deploy to Vercel.'
        : `Server returned HTTP ${response.status}.`
    );
    err.code = 'functions/unavailable';
    throw err;
  }

  const payload = await response.json();
  if (!response.ok || !payload?.ok) {
    const code = payload?.error?.code ? `functions/${payload.error.code}` : 'functions/internal';
    const err: any = new Error(payload?.error?.message || 'Request failed.');
    err.code = code;
    throw err;
  }

  return payload.data as TRes;
};

export { functions };

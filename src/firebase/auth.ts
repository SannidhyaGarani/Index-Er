import {
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  onIdTokenChanged,
  User
} from 'firebase/auth';
import { callFunction } from './functions';
import { auth } from './config';

export const signInEmailPassword = async (email: string, password: string) => {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
};

export const signOutUser = async () => {
  await signOut(auth);
};

export const requestPasswordReset = async (email: string) => {
  await sendPasswordResetEmail(auth, email.trim());
};

export const changeOwnPassword = async (currentPassword: string, newPassword: string) => {
  const user = auth.currentUser;
  if (!user || !user.email) throw new Error('No authenticated user');

  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);

  await callFunction('clearMustChangePassword', {});
  await user.getIdToken(true);
};

export const refreshClaimsToken = async (user?: User | null) => {
  const target = user || auth.currentUser;
  if (!target) return null;
  await target.getIdToken(true);
  return target.getIdTokenResult();
};

export const subscribeAuthToken = (callback: (user: User | null) => void) => {
  return onIdTokenChanged(auth, callback);
};

export { auth };

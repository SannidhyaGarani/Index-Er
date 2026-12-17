import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  orderBy,
  updateDoc
} from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { UserProfile, UserRole, StaffDesignation } from '../types/hms';

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  mobile: string;
  role: UserRole;
  designation?: StaffDesignation;
  qualification?: string;
  departmentId: string;
  shift: 'Morning' | 'Evening' | 'Night' | 'All';
}

export const subscribeDepartmentStaff = (
  departmentId: string | null,
  isSuperAdmin: boolean,
  callback: (users: UserProfile[]) => void,
  onError?: (err: Error) => void
) => {
  const usersRef = collection(db, 'users');
  const q = isSuperAdmin
    ? query(usersRef, orderBy('name', 'asc'))
    : query(usersRef, where('departmentId', '==', departmentId));

  return onSnapshot(
    q,
    (snap) => {
      const list = (
        snap.docs.map((d) => ({
          id: d.id,
          uid: d.id,
          ...d.data()
        })) as UserProfile[]
      ).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const createUserAccount = async (payload: CreateUserPayload) => {
  return callFunction<CreateUserPayload, { uid: string; message: string }>('createUser', payload);
};

export const setUserActiveStatus = async (uid: string, active: boolean) => {
  return callFunction<{ uid: string; active: boolean }, { uid: string; active: boolean }>('setUserActive', {
    uid,
    active
  });
};

export const resetStaffPassword = async (uid: string, temporaryPassword?: string) => {
  return callFunction<
    { uid: string; temporaryPassword?: string },
    { uid: string; resetLink?: string; tempPasswordSet: boolean; message: string }
  >('resetUserPassword', { uid, temporaryPassword });
};

export const updateUserRoleAndDepartment = async (
  uid: string,
  role: UserRole,
  departmentId: string,
  designation?: StaffDesignation
) => {
  return callFunction('updateUserRole', { uid, role, departmentId, designation });
};

export const changeUserDepartment = async (uid: string, departmentId: string) => {
  return callFunction('changeDepartment', { uid, departmentId });
};

export const updateOwnPreferences = async (
  uid: string,
  prefs: Partial<Pick<UserProfile, 'language' | 'theme'>>
) => {
  await updateDoc(doc(db, 'users', uid), prefs);
};

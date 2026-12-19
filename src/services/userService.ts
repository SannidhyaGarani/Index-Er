import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  updateDoc,
  type DocumentSnapshot
} from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { UserProfile, UserRole } from '../types/hms';

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  mobile: string;
  role: UserRole;
  designation?: string;
  qualification?: string;
  nmcRegNo?: string;
  employeeId?: string;
  reportingTo?: string | null;
  departmentId: string;
  shift: 'Morning' | 'Evening' | 'Night' | 'All' | 'Admin';
  permissions?: string[];
  mustChangePassword?: boolean;
}

export const subscribeDepartmentStaff = (
  departmentId: string | null,
  isSuperAdmin: boolean,
  callback: (users: UserProfile[]) => void,
  onError?: (err: Error) => void,
  maxItems = 100
) => {
  const usersRef = collection(db, 'users');
  const q = isSuperAdmin
    ? query(usersRef, orderBy('name', 'asc'), limit(maxItems))
    : query(usersRef, where('departmentId', '==', departmentId), orderBy('name', 'asc'), limit(maxItems));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        uid: d.id,
        ...d.data()
      })) as UserProfile[];
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const getUsersPage = async (params: {
  departmentId?: string | null;
  isSuperAdmin: boolean;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}) => {
  const pageSize = params.pageSize || 30;
  const constraints: any[] = [];
  if (!params.isSuperAdmin || (params.departmentId && params.departmentId !== 'ALL')) {
    constraints.push(where('departmentId', '==', params.departmentId));
  }
  constraints.push(orderBy('name', 'asc'));
  if (params.cursor) constraints.push(startAfter(params.cursor));
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(collection(db, 'users'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  return {
    users: docs.map((d) => ({ id: d.id, uid: d.id, ...d.data() })) as UserProfile[],
    lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore
  };
};

export const getUserSessions = async (uid: string) => {
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'sessions'), orderBy('lastSeenAt', 'desc'), limit(20))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const createUserAccount = async (payload: CreateUserPayload) => {
  return callFunction<CreateUserPayload, { uid: string; message: string; role: UserRole; departmentId: string }>(
    'createUser',
    payload
  );
};

export const bulkImportUsers = async (rows: Array<CreateUserPayload>) => {
  return callFunction('bulkImportUsers', { rows });
};

export const setUserActiveStatus = async (uid: string, active: boolean) => {
  return callFunction<{ uid: string; active: boolean }, { uid: string; active: boolean }>('setUserActive', {
    uid,
    active
  });
};

export const resetStaffPassword = async (uid: string, temporaryPassword?: string, forceChangeOnLogin = true) => {
  return callFunction<
    { uid: string; temporaryPassword?: string; forceChangeOnLogin?: boolean },
    { uid: string; resetLink?: string; tempPasswordSet: boolean; message: string }
  >('resetUserPassword', { uid, temporaryPassword, forceChangeOnLogin });
};

export const updateUserRoleAndDepartment = async (
  uid: string,
  role: UserRole,
  departmentId: string,
  designation?: string,
  permissions?: string[]
) => {
  return callFunction('updateUserRole', { uid, role, departmentId, designation, permissions });
};

export const updateUserPermissions = async (uid: string, permissions: string[], designation?: string) => {
  return callFunction('updateUserPermissions', { uid, permissions, designation });
};

export const updateUserProfileAdmin = async (payload: {
  uid: string;
  designation?: string;
  qualification?: string;
  nmcRegNo?: string;
  employeeId?: string;
  reportingTo?: string | null;
  mobile?: string;
  shift?: string;
}) => {
  return callFunction('updateUserProfile', payload);
};

export const changeUserDepartment = async (uid: string, departmentId: string) => {
  return callFunction('changeDepartment', { uid, departmentId });
};

export const revokeUserSession = async (uid: string, sessionId?: string, revokeAll = false) => {
  return callFunction('revokeSession', { uid, sessionId, revokeAll });
};

export const updateOwnPreferences = async (
  uid: string,
  prefs: Partial<Pick<UserProfile, 'language' | 'theme'>>
) => {
  await updateDoc(doc(db, 'users', uid), prefs);
};

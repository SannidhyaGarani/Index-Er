import { collection, onSnapshot, orderBy, query } from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { Department } from '../types/hms';

export const subscribeDepartments = (
  callback: (departments: Department[]) => void,
  onError?: (err: Error) => void
) => {
  const q = query(collection(db, 'departments'), orderBy('name', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...d.data()
      })) as Department[];
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const createDepartment = async (payload: {
  name: string;
  code: string;
  hodUid?: string;
  hodName?: string;
  hodEmail?: string;
  hodMobile?: string;
  totalBeds?: number;
  floor?: string;
}) => {
  return callFunction('createDepartment', payload);
};

export const assignDepartmentHod = async (payload: {
  departmentId: string;
  hodUid: string;
}) => {
  return callFunction('assignHod', payload);
};

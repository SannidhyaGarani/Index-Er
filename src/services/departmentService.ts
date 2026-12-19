import { collection, onSnapshot, orderBy, query, limit } from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { Department, DepartmentType } from '../types/hms';

export const subscribeDepartments = (
  callback: (departments: Department[]) => void,
  onError?: (err: Error) => void,
  maxItems = 80
) => {
  const q = query(collection(db, 'departments'), orderBy('name', 'asc'), limit(maxItems));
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
  type?: DepartmentType;
  building?: string;
  floor?: string;
  hodUid?: string;
  hodName?: string;
  hodEmail?: string;
  hodMobile?: string;
  costCentre?: string;
  enabledModules?: string[];
  bedCount?: number;
  totalBeds?: number;
}) => {
  return callFunction('createDepartment', payload);
};

export const updateDepartment = async (payload: {
  departmentId: string;
  name?: string;
  type?: DepartmentType;
  building?: string;
  floor?: string;
  costCentre?: string;
  bedCount?: number;
  enabledModules?: string[];
  active?: boolean;
}) => {
  return callFunction('updateDepartment', payload);
};

export const assignDepartmentHod = async (payload: {
  departmentId: string;
  hodUid: string;
}) => {
  return callFunction('assignHod', payload);
};

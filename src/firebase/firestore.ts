import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  getCountFromServer,
  onSnapshotsInSync,
  enableNetwork,
  disableNetwork,
  DocumentSnapshot
} from 'firebase/firestore';
import { db } from './config';

export type { DocumentSnapshot };

export {
  db,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  getCountFromServer,
  onSnapshotsInSync,
  enableNetwork,
  disableNetwork
};

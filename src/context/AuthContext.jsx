import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  signInEmailPassword,
  signOutUser,
  requestPasswordReset,
  changeOwnPassword,
  refreshClaimsToken,
  subscribeAuthToken
} from '../firebase/auth';
import { doc, getDoc, onSnapshot } from '../firebase/firestore';
import { db } from '../firebase/config';

export const AuthContext = createContext(null);

export const ROLES = {
  SUPER_ADMIN: 'superAdmin',
  HOD: 'hod',
  STAFF: 'staff'
};

export const ROLE_LOGIN_ROUTES = {
  [ROLES.SUPER_ADMIN]: '/admin/login',
  [ROLES.HOD]: '/hod/login',
  [ROLES.STAFF]: '/staff/login'
};

const INACTIVITY_MINUTES = Number(import.meta.env.VITE_INACTIVITY_TIMEOUT_MIN || 30);
const INACTIVITY_MS = INACTIVITY_MINUTES * 60 * 1000;

export const AuthProvider = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [claims, setClaims] = useState({ role: null, departmentId: null });
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const lastActivityRef = useRef(Date.now());

  const performLogout = useCallback(async (reason = null) => {
    try {
      await signOutUser();
    } catch (e) {
      console.warn('Logout error:', e);
    }
    setFirebaseUser(null);
    setCurrentUser(null);
    setClaims({ role: null, departmentId: null });
    if (reason) {
      setAuthError(reason);
    }
  }, []);

  useEffect(() => {
    const unsubscribeAuth = subscribeAuthToken(async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setCurrentUser(null);
        setClaims({ role: null, departmentId: null });
        setLoading(false);
        return;
      }

      setFirebaseUser(user);
      try {
        const tokenRes = await user.getIdTokenResult();
        setClaims({
          role: tokenRes.claims.role || null,
          departmentId: tokenRes.claims.departmentId || null
        });
      } catch (err) {
        console.error('Failed to read token claims:', err);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!firebaseUser?.uid) return;

    const userRef = doc(db, 'users', firebaseUser.uid);
    const unsubscribeUser = onSnapshot(
      userRef,
      async (snap) => {
        if (!snap.exists()) {
          await performLogout('Your staff profile was removed or is not provisioned.');
          setLoading(false);
          return;
        }

        const data = snap.data();
        if (data.active !== true) {
          await performLogout('Your account has been disabled by your HOD or Super Admin.');
          setLoading(false);
          return;
        }

        if (
          (data.role && data.role !== claims.role) ||
          (data.departmentId && data.departmentId !== claims.departmentId)
        ) {
          try {
            const refreshed = await refreshClaimsToken(firebaseUser);
            if (refreshed) {
              setClaims({
                role: refreshed.claims.role || data.role,
                departmentId: refreshed.claims.departmentId || data.departmentId
              });
            }
          } catch (err) {
            console.warn('Claim refresh deferred:', err);
          }
        }

        setCurrentUser({
          uid: firebaseUser.uid,
          id: firebaseUser.uid,
          ...data,
          role: claims.role || data.role,
          departmentId: claims.departmentId || data.departmentId,
          roleTitle:
            data.roleTitle ||
            data.designation ||
            (data.role === ROLES.SUPER_ADMIN
              ? 'Super Administrator'
              : data.role === ROLES.HOD
              ? 'HOD & Chief Consultant'
              : 'Clinical Staff')
        });
        setAuthError(null);
        setLoading(false);
      },
      (err) => {
        console.error('User profile snapshot error:', err);
        setLoading(false);
      }
    );

    return () => unsubscribeUser();
  }, [firebaseUser?.uid, claims.role, claims.departmentId, performLogout]);

  useEffect(() => {
    if (!currentUser) return;

    const resetActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    events.forEach((evt) => window.addEventListener(evt, resetActivity, { passive: true }));

    const interval = setInterval(() => {
      if (Date.now() - lastActivityRef.current > INACTIVITY_MS) {
        performLogout(`Session expired after ${INACTIVITY_MINUTES} minutes of inactivity.`);
      }
    }, 15000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetActivity));
      clearInterval(interval);
    };
  }, [currentUser, performLogout]);

  const login = async (email, password, expectedRole = null) => {
    setAuthError(null);
    const user = await signInEmailPassword(email, password);
    const tokenRes = await refreshClaimsToken(user);
    let actualRole = tokenRes?.claims?.role;

    if (!actualRole) {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      actualRole = userSnap.exists() ? userSnap.data()?.role : null;
    }

    if (expectedRole && actualRole !== expectedRole) {
      await signOutUser();
      const correctRoute = ROLE_LOGIN_ROUTES[actualRole] || '/login';
      throw new Error(
        `Access denied for this portal. Your account role is "${actualRole || 'unknown'}". Please sign in at ${correctRoute}.`
      );
    }

    lastActivityRef.current = Date.now();
    return user;
  };

  const logout = async () => {
    const previousRole = currentUser?.role;
    await performLogout(null);
    return ROLE_LOGIN_ROUTES[previousRole] || '/login';
  };

  const sendPasswordReset = async (email) => {
    await requestPasswordReset(email);
  };

  const updateOwnPassword = async (currentPassword, newPassword) => {
    await changeOwnPassword(currentPassword, newPassword);
  };

  const forceRefreshClaims = async () => {
    const res = await refreshClaimsToken(firebaseUser);
    if (res) {
      setClaims({
        role: res.claims.role || null,
        departmentId: res.claims.departmentId || null
      });
    }
    return res;
  };

  const can = useCallback(
    (action) => {
      if (!currentUser || currentUser.active !== true) return false;
      const role = currentUser.role;

      switch (action) {
        case 'VIEW_ALL_DEPARTMENTS':
        case 'MANAGE_DEPARTMENTS':
        case 'GLOBAL_SETTINGS':
        case 'CHANGE_USER_ROLE':
          return role === ROLES.SUPER_ADMIN;

        case 'MANAGE_STAFF':
        case 'WHATSAPP_SETTINGS':
        case 'ER_REPORTS':
        case 'VIEW_AUDIT_LOGS':
        case 'REOPEN_CLOSED_CASE':
        case 'SOFT_DELETE_PATIENT':
          return role === ROLES.SUPER_ADMIN || role === ROLES.HOD;

        case 'ADD_PATIENT':
        case 'UPDATE_STATUS':
        case 'UPDATE_TRIAGE':
        case 'RECORD_VITALS':
        case 'ADD_MEDICATION':
        case 'ADD_ORDER':
        case 'UPDATE_ORDER':
        case 'ADD_NOTE':
        case 'RECORD_OUTCOME':
        case 'VIEW_BED_MAP':
        case 'VIEW_PATIENTS':
        case 'SHIFT_HANDOVER':
          return role === ROLES.SUPER_ADMIN || role === ROLES.HOD || role === ROLES.STAFF;

        default:
          return false;
      }
    },
    [currentUser]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        currentUser,
        isAuthenticated: Boolean(firebaseUser && currentUser && currentUser.active === true),
        loading,
        authError,
        setAuthError,
        roles: ROLES,
        loginRoutes: ROLE_LOGIN_ROUTES,
        login,
        logout,
        sendPasswordReset,
        updateOwnPassword,
        forceRefreshClaims,
        can,
        inactivityMinutes: INACTIVITY_MINUTES
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

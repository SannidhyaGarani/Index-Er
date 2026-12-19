import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  signInEmailPassword,
  signOutUser,
  requestPasswordReset,
  changeOwnPassword,
  refreshClaimsToken,
  subscribeAuthToken
} from '../firebase/auth';
import { callFunction } from '../firebase/functions';
import { doc, getDoc, onSnapshot } from '../firebase/firestore';
import { db } from '../firebase/config';
import { ROLE_CREATION_MATRIX, DESIGNATION_PERMISSION_TEMPLATES } from '../data/hmsCatalogue';

export const AuthContext = createContext(null);

export const ROLES = {
  SUPER_ADMIN: 'superAdmin',
  HOD: 'hod',
  CONSULTANT: 'consultant',
  PG: 'pg',
  STAFF: 'staff'
};

export const ROLE_LOGIN_ROUTES = {
  [ROLES.SUPER_ADMIN]: '/admin/login',
  [ROLES.HOD]: '/hod/login',
  [ROLES.CONSULTANT]: '/staff/login',
  [ROLES.PG]: '/staff/login',
  [ROLES.STAFF]: '/staff/login'
};

const INACTIVITY_MINUTES = Number(import.meta.env.VITE_INACTIVITY_TIMEOUT_MIN || 30);
const INACTIVITY_MS = INACTIVITY_MINUTES * 60 * 1000;
const SESSION_KEY = 'indexhms_session_id';

function getOrCreateSessionId() {
  try {
    let sid = sessionStorage.getItem(SESSION_KEY);
    if (!sid) {
      sid = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return `sess_${Date.now()}`;
  }
}

export const AuthProvider = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [claims, setClaims] = useState({ role: null, departmentId: null, permissions: [] });
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const lastActivityRef = useRef(Date.now());

  const performLogout = useCallback(async (reason = null) => {
    try {
      await signOutUser();
    } catch (e) {
      console.warn('Logout error:', e);
    }
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    setFirebaseUser(null);
    setCurrentUser(null);
    setClaims({ role: null, departmentId: null, permissions: [] });
    if (reason) setAuthError(reason);
  }, []);

  useEffect(() => {
    const unsubscribeAuth = subscribeAuthToken(async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setCurrentUser(null);
        setClaims({ role: null, departmentId: null, permissions: [] });
        setLoading(false);
        return;
      }

      setFirebaseUser(user);
      try {
        const tokenRes = await user.getIdTokenResult();
        setClaims({
          role: tokenRes.claims.role || null,
          departmentId: tokenRes.claims.departmentId || null,
          permissions: Array.isArray(tokenRes.claims.permissions) ? tokenRes.claims.permissions : []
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
                departmentId: refreshed.claims.departmentId || data.departmentId,
                permissions: Array.isArray(refreshed.claims.permissions)
                  ? refreshed.claims.permissions
                  : Array.isArray(data.permissions)
                  ? data.permissions
                  : []
              });
            }
          } catch (err) {
            console.warn('Claim refresh deferred:', err);
          }
        }

        const resolvedRole = claims.role || data.role;
        const resolvedPermissions =
          Array.isArray(data.permissions) && data.permissions.length > 0
            ? data.permissions
            : Array.isArray(claims.permissions) && claims.permissions.length > 0
            ? claims.permissions
            : DESIGNATION_PERMISSION_TEMPLATES[data.designation] ||
              DESIGNATION_PERMISSION_TEMPLATES[
                resolvedRole === ROLES.SUPER_ADMIN
                  ? 'Super Admin'
                  : resolvedRole === ROLES.HOD
                  ? 'HOD'
                  : resolvedRole === ROLES.CONSULTANT
                  ? 'Consultant'
                  : resolvedRole === ROLES.PG
                  ? 'PG'
                  : 'Nurse'
              ] ||
              [];

        setCurrentUser({
          uid: firebaseUser.uid,
          id: firebaseUser.uid,
          ...data,
          role: resolvedRole,
          departmentId: claims.departmentId || data.departmentId,
          permissions: resolvedPermissions,
          roleTitle:
            data.roleTitle ||
            data.designation ||
            (resolvedRole === ROLES.SUPER_ADMIN
              ? 'Super Administrator'
              : resolvedRole === ROLES.HOD
              ? 'HOD'
              : resolvedRole === ROLES.CONSULTANT
              ? 'Consultant'
              : resolvedRole === ROLES.PG
              ? 'PG Resident'
              : 'Staff')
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

    const portalMatches =
      !expectedRole ||
      actualRole === expectedRole ||
      (expectedRole === ROLES.STAFF &&
        [ROLES.STAFF, ROLES.PG, ROLES.CONSULTANT].includes(actualRole));

    if (!portalMatches) {
      await signOutUser();
      const correctRoute = ROLE_LOGIN_ROUTES[actualRole] || '/login';
      throw new Error(
        `Access denied for this portal. Your account role is "${actualRole || 'unknown'}". Please sign in at ${correctRoute}.`
      );
    }

    // Track session best-effort
    callFunction('recordSession', {
      sessionId: getOrCreateSessionId(),
      deviceLabel: navigator.userAgent?.slice(0, 120) || 'Web Browser'
    }).catch(() => {});

    lastActivityRef.current = Date.now();
    return user;
  };

  const logout = async () => {
    const previousRole = currentUser?.role;
    const uid = currentUser?.uid;
    try {
      const sid = sessionStorage.getItem(SESSION_KEY);
      if (uid && sid) {
        await callFunction('revokeSession', { uid, sessionId: sid }).catch(() => {});
      }
    } catch {}
    await performLogout(null);
    return ROLE_LOGIN_ROUTES[previousRole] || '/login';
  };

  const sendPasswordReset = async (email) => requestPasswordReset(email);
  const updateOwnPassword = async (currentPassword, newPassword) => changeOwnPassword(currentPassword, newPassword);

  const forceRefreshClaims = async () => {
    const res = await refreshClaimsToken(firebaseUser);
    if (res) {
      setClaims({
        role: res.claims.role || null,
        departmentId: res.claims.departmentId || null,
        permissions: Array.isArray(res.claims.permissions) ? res.claims.permissions : []
      });
    }
    return res;
  };

  const hasPermission = useCallback(
    (permKey) => {
      if (!currentUser || currentUser.active !== true) return false;
      if (currentUser.role === ROLES.SUPER_ADMIN) return true;
      return Array.isArray(currentUser.permissions) && currentUser.permissions.includes(permKey);
    },
    [currentUser]
  );

  const canCreateRole = useCallback(
    (targetRole, targetDeptId = null) => {
      if (!currentUser || currentUser.active !== true) return false;
      const allowed = ROLE_CREATION_MATRIX[currentUser.role] || [];
      if (!allowed.includes(targetRole)) return false;
      if (currentUser.role === ROLES.SUPER_ADMIN) return true;
      if (targetDeptId && targetDeptId !== currentUser.departmentId) return false;
      return true;
    },
    [currentUser]
  );

  const can = useCallback(
    (action) => {
      if (!currentUser || currentUser.active !== true) return false;
      const role = currentUser.role;
      const isSuperAdmin = role === ROLES.SUPER_ADMIN;
      const isHod = role === ROLES.HOD;
      const isConsultant = role === ROLES.CONSULTANT;

      switch (action) {
        case 'VIEW_ALL_DEPARTMENTS':
        case 'MANAGE_DEPARTMENTS':
        case 'GLOBAL_SETTINGS':
        case 'CHANGE_USER_ROLE':
          return isSuperAdmin;

        case 'MANAGE_STAFF':
          return isSuperAdmin || isHod || isConsultant || hasPermission('users.create');
        case 'WHATSAPP_SETTINGS':
          return isSuperAdmin || isHod || hasPermission('er.alerts.manage');
        case 'ER_REPORTS':
          return isSuperAdmin || isHod || isConsultant || hasPermission('reports.view');
        case 'VIEW_AUDIT_LOGS':
          return isSuperAdmin || isHod || hasPermission('audit.view');
        case 'REOPEN_CLOSED_CASE':
          return isSuperAdmin || isHod || hasPermission('encounter.reopen');
        case 'SOFT_DELETE_PATIENT':
          return isSuperAdmin || isHod || hasPermission('patient.delete');
        case 'MERGE_PATIENTS':
          return isSuperAdmin || isHod || hasPermission('patient.merge') || hasPermission('mrd.merge');
        case 'MANAGE_BEDS':
          return isSuperAdmin || isHod || hasPermission('beds.manage');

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
          return true;

        default:
          return hasPermission(action);
      }
    },
    [currentUser, hasPermission]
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
        hasPermission,
        canCreateRole,
        can,
        inactivityMinutes: INACTIVITY_MINUTES
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

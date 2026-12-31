import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  clampText,
  SCHEMA_LIMITS,
  type UserProfile,
} from '../lib/validation';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  emailVerified: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<{ verificationSent: boolean }>;
  signInWithGoogle: () => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  updateUserProfile: (updates: {
    displayName: string;
    phone: string;
    ward: string;
    address: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function ensureUserProfile(firebaseUser: User, explicitName?: string): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const userRef = doc(db, 'users', firebaseUser.uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const fallbackName =
      explicitName?.trim() ||
      firebaseUser.displayName?.trim() ||
      firebaseUser.email?.split('@')[0] ||
      'Resident';

    const payload = {
      uid: firebaseUser.uid,
      displayName: clampText(fallbackName, SCHEMA_LIMITS.displayNameMax),
      email: clampText(firebaseUser.email || '', SCHEMA_LIMITS.emailMax),
      phone: '',
      ward: '',
      address: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, payload);
    const createdSnap = await getDoc(userRef);
    if (createdSnap.exists()) {
      return createdSnap.data() as UserProfile;
    }
    return {
      uid: payload.uid,
      displayName: payload.displayName,
      email: payload.email,
      phone: '',
      ward: '',
      address: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function checkAdminStatus(firebaseUser: User): Promise<boolean> {
  if (!firebaseUser.emailVerified) return false;
  if (firebaseUser.email === ADMIN_BOOTSTRAP_EMAIL) return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const hydrateUser = useCallback(async (firebaseUser: User | null) => {
    setUser(firebaseUser);
    if (!firebaseUser) {
      setProfile(null);
      setIsAdmin(false);
      setAuthReady(true);
      return;
    }

    try {
      const [loadedProfile, adminFlag] = await Promise.all([
        ensureUserProfile(firebaseUser),
        checkAdminStatus(firebaseUser),
      ]);
      setProfile(loadedProfile);
      setIsAdmin(adminFlag);
    } catch {
      setProfile({
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Resident',
        email: firebaseUser.email || '',
        createdAt: null,
        updatedAt: null,
      });
      setIsAdmin(false);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      void hydrateUser(firebaseUser);
    });
    return unsubscribe;
  }, [hydrateUser]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<{ verificationSent: boolean }> => {
      const trimmedName = clampText(name, SCHEMA_LIMITS.displayNameMax);
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
      }
      await ensureUserProfile(cred.user, trimmedName);
      let verificationSent = false;
      try {
        await sendEmailVerification(cred.user);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
      return { verificationSent };
    },
    []
  );

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserProfile(cred.user);
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshAuthUser = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setUser(refreshed);
    const adminFlag = await checkAdminStatus(refreshed);
    setIsAdmin(adminFlag);
    return refreshed.emailVerified;
  }, []);

  const updateUserProfile = useCallback(
    async (updates: { displayName: string; phone: string; ward: string; address: string }) => {
      const current = auth.currentUser;
      if (!current) return;
      const path = `users/${current.uid}`;
      const clean = {
        displayName: clampText(updates.displayName, SCHEMA_LIMITS.displayNameMax),
        phone: clampText(updates.phone, SCHEMA_LIMITS.phoneMax),
        ward: clampText(updates.ward, SCHEMA_LIMITS.wardMax),
        address: clampText(updates.address, SCHEMA_LIMITS.addressMax),
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(doc(db, 'users', current.uid), clean);
        if (clean.displayName && current.displayName !== clean.displayName) {
          await updateProfile(current, { displayName: clean.displayName });
        }
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName: clean.displayName,
                phone: clean.phone,
                ward: clean.ward,
                address: clean.address,
                updatedAt: new Date(),
              }
            : null
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      isAdmin,
      emailVerified: Boolean(user?.emailVerified),
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      sendResetEmail,
      resendVerification,
      refreshAuthUser,
      updateUserProfile,
      logout,
    }),
    [
      user,
      profile,
      authReady,
      isAdmin,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      sendResetEmail,
      resendVerification,
      refreshAuthUser,
      updateUserProfile,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

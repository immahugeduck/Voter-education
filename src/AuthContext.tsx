import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User, signInWithPopup, GoogleAuthProvider, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { UserProfile } from './types';

function sanitizeBoundedIdList(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().slice(0, 128);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
    if (clean.length >= 100) break;
  }
  return clean;
}

function readLocalIdList(key: string): string[] {
  try {
    const saved = localStorage.getItem(key);
    return saved ? sanitizeBoundedIdList(JSON.parse(saved)) : [];
  } catch {
    return [];
  }
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  userProfile: UserProfile | null;
  updateLocation: (state: string, address: string) => Promise<void>;
  updateFollowedLegislators: (legislatorIds: string[]) => Promise<boolean>;
  updateWatchlist: (billIds: string[]) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signInWithGoogle: async () => {},
  signOut: async () => {},
  userProfile: null,
  updateLocation: async () => {},
  updateFollowedLegislators: async () => false,
  updateWatchlist: async () => false
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (currentUser) => {
      setUser(currentUser);
      try {
        if (currentUser) {
          const userPath = `users/${currentUser.uid}`;
          const userRef = doc(db, 'users', currentUser.uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const raw = userSnap.data() as UserProfile;
            setUserProfile({
              ...raw,
              followedLegislators: sanitizeBoundedIdList(raw.followedLegislators),
              watchlist: sanitizeBoundedIdList(raw.watchlist)
            });
          } else {
            const localFollows = readLocalIdList('capitol_followed_legislators');
            const localWatchlist = readLocalIdList('capitol_watchlist');
            let localState = '';
            try {
              localState = (localStorage.getItem('capitol_user_local_state') || '').slice(0, 10);
            } catch {
              localState = '';
            }

            const newProfile: UserProfile = {
              uid: currentUser.uid,
              email: (currentUser.email || '').slice(0, 256),
              displayName: (currentUser.displayName || '').slice(0, 256),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              state: localState,
              address: '',
              followedLegislators: localFollows,
              watchlist: localWatchlist
            };
            try {
              await setDoc(userRef, newProfile);
            } catch (writeErr) {
              try {
                handleFirestoreError(writeErr, OperationType.CREATE, userPath);
              } catch {
                // Handled gracefully with local fallback state
              }
            }
            setUserProfile(newProfile);
          }
        } else {
          setUserProfile(null);
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.GET, currentUser ? `users/${currentUser.uid}` : 'users');
        } catch {
          // Graceful fallback to local state
        }
        if (currentUser) {
          setUserProfile({
            uid: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || '',
            state: '',
            address: '',
            followedLegislators: [],
            watchlist: []
          });
        }
      } finally {
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Error signing in with Google:', error);
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const updateLocation = useCallback(async (state: string, address: string) => {
    if (!user) return;
    const safeState = state.slice(0, 10);
    const safeAddress = address.slice(0, 512);
    setUserProfile((prev) => (prev ? { ...prev, state: safeState, address: safeAddress } : prev));
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      await setDoc(
        userRef,
        {
          uid: user.uid,
          email: (user.email || '').slice(0, 256),
          state: safeState,
          address: safeAddress,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } catch {
        // Non-fatal fallback
      }
    }
  }, [user]);

  const updateFollowedLegislators = useCallback(async (legislatorIds: string[]): Promise<boolean> => {
    if (!user) return false;
    const bounded = sanitizeBoundedIdList(legislatorIds);
    setUserProfile((prev) =>
      prev
        ? { ...prev, followedLegislators: bounded }
        : {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || '',
            followedLegislators: bounded
          }
    );
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      await setDoc(
        userRef,
        {
          uid: user.uid,
          email: (user.email || '').slice(0, 256),
          followedLegislators: bounded,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      return true;
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } catch {
        // Non-fatal fallback: localStorage remains authoritative until connectivity returns
      }
      return false;
    }
  }, [user]);

  const updateWatchlist = useCallback(async (billIds: string[]): Promise<boolean> => {
    if (!user) return false;
    const bounded = sanitizeBoundedIdList(billIds);
    setUserProfile((prev) =>
      prev
        ? { ...prev, watchlist: bounded }
        : {
            uid: user.uid,
            email: user.email || '',
            displayName: user.displayName || '',
            watchlist: bounded
          }
    );
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      await setDoc(
        userRef,
        {
          uid: user.uid,
          email: (user.email || '').slice(0, 256),
          watchlist: bounded,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      return true;
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      } catch {
        // Non-fatal fallback
      }
      return false;
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signInWithGoogle,
        signOut,
        userProfile,
        updateLocation,
        updateFollowedLegislators,
        updateWatchlist
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};


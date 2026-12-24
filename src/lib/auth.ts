import { useEffect, useState } from 'react';
import {
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    type User,
} from 'firebase/auth';
import {
    FIREBASE_ADMIN_EMAIL,
    FIREBASE_ADMIN_USERNAME,
    firebaseAuth,
    isFirebaseConfigured,
} from './firebase';

export type AdminAuthState = {
    user: User | null;
    isAdmin: boolean;
    authReady: boolean;
    signInAdmin: (username: string, password: string) => Promise<void>;
    signOutAdmin: () => Promise<void>;
};

export function useAdminAuth(): AdminAuthState {
    const [user, setUser] = useState<User | null>(() => (isFirebaseConfigured ? firebaseAuth.currentUser : null));
    const [authReady, setAuthReady] = useState(!isFirebaseConfigured);

    useEffect(() => {
        if (!isFirebaseConfigured) {
            return;
        }

        return onAuthStateChanged(firebaseAuth, (nextUser) => {
            setUser(nextUser);
            setAuthReady(true);
        });
    }, []);

    const isAdmin = Boolean(user?.email && user.email.toLowerCase() === FIREBASE_ADMIN_EMAIL.toLowerCase());

    const signInAdmin = async (username: string, password: string): Promise<void> => {
        if (username.trim().toLowerCase() !== FIREBASE_ADMIN_USERNAME.toLowerCase()) {
            throw new Error('INVALID_ADMIN_USERNAME');
        }

        await signInWithEmailAndPassword(firebaseAuth, FIREBASE_ADMIN_EMAIL, password);
    };

    const signOutAdmin = async (): Promise<void> => {
        await signOut(firebaseAuth);
    };

    return {
        user,
        isAdmin,
        authReady,
        signInAdmin,
        signOutAdmin,
    };
}

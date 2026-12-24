import { useEffect, useState } from 'react';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    limit,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    writeBatch,
} from 'firebase/firestore';
import { FIREBASE_ADMIN_EMAIL, firestore, isFirebaseConfigured } from './firebase';

export const FIRESTORE_FLAPPY_GAME_ID = 'flappy';
export const TOP_SCORES_LIMIT = 15;
export const MAX_VALID_SCORE = 9999;

export type ScoreRow = {
    id: string;
    name: string;
    normalizedName: string;
    score: number;
};

export type BannedNameRow = {
    id: string;
    originalName: string;
};

export function sanitizeDisplayName(raw: string): string {
    return raw.trim().replace(/\s+/g, ' ').slice(0, 20);
}

/**
 * Canonical normalization shared 1:1 with Firestore Security Rules.
 * Collapses accents, spaces, punctuation, and casing so trolls cannot reuse
 * variations like "Tróll_Name!!" after "Troll Name" is blacklisted.
 */
export function normalizePlayerName(raw: string): string {
    return raw
        .toLowerCase()
        .replace(/[áàäâã]/g, 'a')
        .replace(/[éèëê]/g, 'e')
        .replace(/[íìïî]/g, 'i')
        .replace(/[óòöôõ]/g, 'o')
        .replace(/[úùüû]/g, 'u')
        .replace(/ñ/g, 'n')
        .replace(/[^a-z0-9]+/g, '');
}

type LeaderboardSnapshotState = {
    scores: ScoreRow[];
    loading: boolean;
    error: string;
};

type SharedStore = {
    state: LeaderboardSnapshotState;
    listeners: Set<(state: LeaderboardSnapshotState) => void>;
    unsubscribeFirestore: (() => void) | null;
};

const stores = new Map<string, SharedStore>();

function getOrCreateStore(gameId: string): SharedStore {
    const existing = stores.get(gameId);

    if (existing) {
        return existing;
    }

    const created: SharedStore = {
        state: {
            scores: [],
            loading: isFirebaseConfigured,
            error: '',
        },
        listeners: new Set(),
        unsubscribeFirestore: null,
    };

    stores.set(gameId, created);
    return created;
}

function notifyStore(store: SharedStore): void {
    store.listeners.forEach((listener) => listener(store.state));
}

export function useLeaderboardScores(gameId = FIRESTORE_FLAPPY_GAME_ID): LeaderboardSnapshotState {
    const [snapshotState, setSnapshotState] = useState<LeaderboardSnapshotState>(() => getOrCreateStore(gameId).state);

    useEffect(() => {
        if (!isFirebaseConfigured) {
            return;
        }

        const store = getOrCreateStore(gameId);
        store.listeners.add(setSnapshotState);
        setSnapshotState(store.state);

        if (!store.unsubscribeFirestore) {
            const scoresRef = collection(firestore, 'games', gameId, 'scores');
            const scoresQuery = query(scoresRef, orderBy('score', 'desc'), limit(TOP_SCORES_LIMIT));

            store.unsubscribeFirestore = onSnapshot(
                scoresQuery,
                (snapshot) => {
                    const scores = snapshot.docs.map((document) => {
                        const data = document.data();
                        const name = String(data.name ?? '—');
                        return {
                            id: document.id,
                            name,
                            normalizedName: typeof data.normalizedName === 'string' && data.normalizedName.length > 0
                                ? data.normalizedName
                                : normalizePlayerName(name),
                            score: Number(data.score ?? 0),
                        };
                    });

                    store.state = {
                        scores,
                        loading: false,
                        error: '',
                    };
                    notifyStore(store);
                },
                () => {
                    store.state = {
                        ...store.state,
                        loading: false,
                        error: 'No se pudo cargar la tabla.',
                    };
                    notifyStore(store);
                },
            );
        }

        return () => {
            store.listeners.delete(setSnapshotState);

            if (store.listeners.size === 0 && store.unsubscribeFirestore) {
                store.unsubscribeFirestore();
                store.unsubscribeFirestore = null;
            }
        };
    }, [gameId]);

    return snapshotState;
}

export function useBannedNames(enabled: boolean): { bannedNames: BannedNameRow[]; loading: boolean } {
    const [bannedNames, setBannedNames] = useState<BannedNameRow[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!isFirebaseConfigured || !enabled) {
            setBannedNames([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        const bannedQuery = query(collection(firestore, 'bannedNames'), orderBy('originalName', 'asc'));

        const unsubscribe = onSnapshot(
            bannedQuery,
            (snapshot) => {
                setBannedNames(
                    snapshot.docs.map((document) => ({
                        id: document.id,
                        originalName: String(document.data().originalName ?? document.id),
                    })),
                );
                setLoading(false);
            },
            () => {
                setLoading(false);
            },
        );

        return () => unsubscribe();
    }, [enabled]);

    return { bannedNames, loading };
}

export class LeaderboardValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'LeaderboardValidationError';
    }
}

export async function isNameBlacklisted(normalizedName: string): Promise<boolean> {
    if (!normalizedName) {
        return true;
    }

    const bannedDoc = await getDoc(doc(firestore, 'bannedNames', normalizedName));
    return bannedDoc.exists();
}

export async function submitLeaderboardScore(gameId: string, rawName: string, rawScore: number): Promise<void> {
    const cleanName = sanitizeDisplayName(rawName);
    const normalizedName = normalizePlayerName(cleanName);
    const score = Math.round(rawScore);

    if (!cleanName || normalizedName.length === 0) {
        throw new LeaderboardValidationError('Escribe un nombre válido con letras o números.');
    }

    if (!Number.isFinite(score) || score <= 0 || score > MAX_VALID_SCORE) {
        throw new LeaderboardValidationError('Puntaje fuera de rango.');
    }

    if (await isNameBlacklisted(normalizedName)) {
        throw new LeaderboardValidationError('Ese nombre está bloqueado. Elige otro nombre.');
    }

    await addDoc(collection(firestore, 'games', gameId, 'scores'), {
        name: cleanName,
        normalizedName,
        score,
        createdAt: serverTimestamp(),
    });
}

export async function deleteScoreOnly(gameId: string, scoreId: string): Promise<void> {
    await deleteDoc(doc(firestore, 'games', gameId, 'scores', scoreId));
}

export async function banPlayerAndDeleteScores(
    gameId: string,
    target: ScoreRow,
    visibleScores: readonly ScoreRow[],
): Promise<void> {
    const normalizedKey = target.normalizedName || normalizePlayerName(target.name);
    const batch = writeBatch(firestore);

    if (normalizedKey.length > 0) {
        batch.set(doc(firestore, 'bannedNames', normalizedKey), {
            originalName: sanitizeDisplayName(target.name) || normalizedKey,
            normalizedName: normalizedKey,
            bannedBy: FIREBASE_ADMIN_EMAIL,
            bannedAt: serverTimestamp(),
        });
    }

    const matchingRows = normalizedKey.length > 0
        ? visibleScores.filter((row) => (row.normalizedName || normalizePlayerName(row.name)) === normalizedKey)
        : [target];

    const idsToDelete = new Set<string>([target.id, ...matchingRows.map((row) => row.id)]);

    idsToDelete.forEach((scoreId) => {
        batch.delete(doc(firestore, 'games', gameId, 'scores', scoreId));
    });

    await batch.commit();
}

export async function banNameManually(rawName: string): Promise<void> {
    const cleanName = sanitizeDisplayName(rawName);
    const normalizedKey = normalizePlayerName(cleanName);

    if (!cleanName || normalizedKey.length === 0) {
        throw new LeaderboardValidationError('Ingresa un nombre válido para bloquear.');
    }

    const batch = writeBatch(firestore);
    batch.set(doc(firestore, 'bannedNames', normalizedKey), {
        originalName: cleanName,
        normalizedName: normalizedKey,
        bannedBy: FIREBASE_ADMIN_EMAIL,
        bannedAt: serverTimestamp(),
    });
    await batch.commit();
}

export async function unbanPlayerName(normalizedKey: string): Promise<void> {
    await deleteDoc(doc(firestore, 'bannedNames', normalizedKey));
}

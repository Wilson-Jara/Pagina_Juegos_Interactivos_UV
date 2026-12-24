import { useEffect, useState, type FormEvent } from 'react';
import { isFirebaseConfigured } from '../lib/firebase';
import {
    FIRESTORE_FLAPPY_GAME_ID,
    LeaderboardValidationError,
    submitLeaderboardScore,
    TOP_SCORES_LIMIT,
    useLeaderboardScores,
} from '../lib/leaderboard';

export default function FirebaseRecordPrompt() {
    const { scores, loading } = useLeaderboardScores(FIRESTORE_FLAPPY_GAME_ID);
    const [pendingScore, setPendingScore] = useState<number | null>(null);
    const [savedNotice, setSavedNotice] = useState('');
    const [name, setName] = useState('');
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isFirebaseConfigured) {
            return;
        }

        const handleGameOver = (event: Event): void => {
            const detail = (event as CustomEvent<{ gameId?: string; score?: number }>).detail;

            if (detail?.gameId === FIRESTORE_FLAPPY_GAME_ID) {
                setPendingScore(Number(detail.score ?? 0));
                setSavedNotice('');
                setMessage('');
            }
        };

        const handleRestart = (event: Event): void => {
            const detail = (event as CustomEvent<{ gameId?: string }>).detail;

            if (detail?.gameId === FIRESTORE_FLAPPY_GAME_ID) {
                setPendingScore(null);
                setSavedNotice('');
                setMessage('');
            }
        };

        window.addEventListener('game:over', handleGameOver);
        window.addEventListener('game:restart', handleRestart);

        return () => {
            window.removeEventListener('game:over', handleGameOver);
            window.removeEventListener('game:restart', handleRestart);
        };
    }, []);

    const lowestTopScore = scores[scores.length - 1]?.score ?? 0;
    const qualifies = pendingScore !== null
        && pendingScore > 0
        && (scores.length < TOP_SCORES_LIMIT || pendingScore > lowestTopScore);

    const handleSave = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();

        if (saving || pendingScore === null || !qualifies) {
            return;
        }

        setSaving(true);
        setMessage('Guardando...');

        try {
            await submitLeaderboardScore(FIRESTORE_FLAPPY_GAME_ID, name, pendingScore);
            setName('');
            setPendingScore(null);
            setMessage('');
            setSavedNotice('¡Récord guardado en el Top 15!');
        } catch (err) {
            if (err instanceof LeaderboardValidationError) {
                setMessage(err.message);
            } else {
                setMessage('No se pudo guardar el récord (verifica que el nombre no esté bloqueado).');
            }
        } finally {
            setSaving(false);
        }
    };

    if (savedNotice) {
        return (
            <div className="firebase-record-prompt firebase-record-prompt--saved" role="status" aria-live="polite">
                <strong>{savedNotice}</strong>
            </div>
        );
    }

    if (pendingScore === null) {
        return null;
    }

    return (
        <div className="firebase-record-prompt" role="status" aria-live="polite">
            {loading ? (
                <small>Comprobando la tabla de récords...</small>
            ) : qualifies ? (
                <>
                    <strong>¡Nuevo récord Top 15: {pendingScore}!</strong>
                    <form onSubmit={(event) => void handleSave(event)}>
                        <input
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            maxLength={20}
                            placeholder="Escribe tu nombre"
                            aria-label="Nombre para el récord"
                            disabled={saving}
                            required
                        />
                        <button type="submit" disabled={saving}>
                            {saving ? '...' : 'Guardar'}
                        </button>
                    </form>
                </>
            ) : (
                <small>
                    Puntaje: {pendingScore}. Para entrar al Top 15 debes superar {lowestTopScore}.
                </small>
            )}
            {message && <small className="firebase-record-prompt__error">{message}</small>}
        </div>
    );
}

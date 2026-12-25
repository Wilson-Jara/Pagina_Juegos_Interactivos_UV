import { useState, type FormEvent } from 'react';
import { useAdminAuth } from '../lib/auth';
import {
    banNameManually,
    banPlayerAndDeleteScores,
    deleteScoreOnly,
    FIRESTORE_FLAPPY_GAME_ID,
    LeaderboardValidationError,
    unbanPlayerName,
    useBannedNames,
    useLeaderboardScores,
    type ScoreRow,
} from '../lib/leaderboard';
import { IconBan, IconShield, IconTrash, IconTrophy } from './UiIcons';

export default function FirebaseLeaderboard() {
    const { isAdmin } = useAdminAuth();
    const { scores, loading, error } = useLeaderboardScores(FIRESTORE_FLAPPY_GAME_ID);
    const [showBlacklist, setShowBlacklist] = useState(false);
    const { bannedNames, loading: bannedLoading } = useBannedNames(isAdmin && showBlacklist);
    const [manualBanName, setManualBanName] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);
    const [feedback, setFeedback] = useState('');

    const handleBanScore = async (row: ScoreRow): Promise<void> => {
        if (!isAdmin || busyId) {
            return;
        }

        setBusyId(row.id);
        setFeedback('');

        try {
            await banPlayerAndDeleteScores(FIRESTORE_FLAPPY_GAME_ID, row, scores);
            setFeedback(`"${row.name}" eliminado y añadido a la lista negra.`);
        } catch {
            setFeedback('No se pudo bloquear el nombre.');
        } finally {
            setBusyId(null);
        }
    };

    const handleDeleteOnly = async (row: ScoreRow): Promise<void> => {
        if (!isAdmin || busyId) {
            return;
        }

        setBusyId(row.id);
        setFeedback('');

        try {
            await deleteScoreOnly(FIRESTORE_FLAPPY_GAME_ID, row.id);
            setFeedback(`Puntaje de "${row.name}" eliminado.`);
        } catch {
            setFeedback('No se pudo eliminar el puntaje.');
        } finally {
            setBusyId(null);
        }
    };

    const handleManualBan = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();

        if (!isAdmin || busyId) {
            return;
        }

        setBusyId('manual-ban');
        setFeedback('');

        try {
            await banNameManually(manualBanName);
            setManualBanName('');
            setFeedback('Nombre añadido a la lista negra.');
        } catch (err) {
            setFeedback(err instanceof LeaderboardValidationError ? err.message : 'No se pudo añadir a la lista negra.');
        } finally {
            setBusyId(null);
        }
    };

    const handleUnban = async (normalizedKey: string, originalName: string): Promise<void> => {
        if (!isAdmin || busyId) {
            return;
        }

        setBusyId(`unban-${normalizedKey}`);
        setFeedback('');

        try {
            await unbanPlayerName(normalizedKey);
            setFeedback(`"${originalName}" quitado de la lista negra.`);
        } catch {
            setFeedback('No se pudo desbloquear el nombre.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <aside className="visual-leaderboard" aria-label="Tabla de mejores puntuaciones">
            <header className="visual-leaderboard__title">
                <span className="visual-leaderboard__title-left">
                    <IconTrophy size={19} className="visual-leaderboard__trophy" />
                    <h2>Top 15</h2>
                </span>
                <span className="visual-leaderboard__live">
                    <i aria-hidden="true" />
                    EN VIVO
                </span>
            </header>
            <div className={`visual-leaderboard__head ${isAdmin ? 'is-admin' : ''}`}>
                <span>#</span>
                <span>Jugador</span>
                <span className="visual-leaderboard__head-score">Score</span>
                {isAdmin && <span className="visual-leaderboard__head-mod">Mod</span>}
            </div>

            <ol className="visual-score-list">
                {loading ? (
                    <li className="visual-score-empty">Cargando récords...</li>
                ) : scores.length === 0 ? (
                    <li className="visual-score-empty">Sin récords todavía</li>
                ) : scores.map((score, index) => (
                    <li key={score.id} className={`${isAdmin ? 'is-admin' : ''} ${index < 3 ? `is-top-${index + 1}` : ''}`}>
                        <span className={`visual-score-list__rank ${index < 3 ? `rank-medal rank-medal--${index + 1}` : ''}`}>
                            {index + 1}
                        </span>
                        <strong title={score.name}>{score.name}</strong>
                        <b>{score.score.toLocaleString('es-ES')}</b>
                        {isAdmin && (
                            <span className="visual-score-list__actions">
                                <button
                                    type="button"
                                    className="score-mod-btn score-mod-btn--ban"
                                    disabled={busyId !== null}
                                    title={`Eliminar récord y bloquear "${score.name}" en lista negra`}
                                    aria-label={`Eliminar y bloquear nombre ${score.name}`}
                                    onClick={() => void handleBanScore(score)}
                                >
                                    <IconBan size={13} />
                                </button>
                                <button
                                    type="button"
                                    className="score-mod-btn score-mod-btn--delete"
                                    disabled={busyId !== null}
                                    title={`Eliminar solo este puntaje de "${score.name}"`}
                                    aria-label={`Eliminar puntaje de ${score.name}`}
                                    onClick={() => void handleDeleteOnly(score)}
                                >
                                    <IconTrash size={13} />
                                </button>
                            </span>
                        )}
                    </li>
                ))}
            </ol>

            {isAdmin && (
                <div className="leaderboard-admin-panel">
                    <div className="leaderboard-admin-panel__bar">
                        <small>
                            <IconShield size={13} />
                            Moderador activo
                        </small>
                        <button
                            type="button"
                            className="leaderboard-admin-panel__toggle"
                            onClick={() => setShowBlacklist((open) => !open)}
                        >
                            <IconBan size={12} />
                            <span>{showBlacklist ? 'Ocultar lista' : 'Lista negra'}</span>
                        </button>
                    </div>

                    {showBlacklist && (
                        <div className="leaderboard-blacklist">
                            <form className="leaderboard-blacklist__form" onSubmit={(event) => void handleManualBan(event)}>
                                <input
                                    type="text"
                                    value={manualBanName}
                                    onChange={(event) => setManualBanName(event.target.value)}
                                    maxLength={20}
                                    placeholder="Bloquear nombre..."
                                    aria-label="Bloquear nombre manualmente"
                                    required
                                />
                                <button type="submit" disabled={busyId !== null}>Bloquear</button>
                            </form>

                            {bannedLoading ? (
                                <small className="leaderboard-blacklist__empty">Cargando lista negra...</small>
                            ) : bannedNames.length === 0 ? (
                                <small className="leaderboard-blacklist__empty">No hay nombres bloqueados.</small>
                            ) : (
                                <ul className="leaderboard-blacklist__list">
                                    {bannedNames.map((entry) => (
                                        <li key={entry.id}>
                                            <span title={`Clave: ${entry.id}`}>{entry.originalName}</span>
                                            <button
                                                type="button"
                                                disabled={busyId !== null}
                                                onClick={() => void handleUnban(entry.id, entry.originalName)}
                                            >
                                                Quitar
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}
                </div>
            )}

            {(feedback || error) && (
                <small className="visual-leaderboard__message">{feedback || error}</small>
            )}
        </aside>
    );
}

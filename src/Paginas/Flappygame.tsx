import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import FirebaseAuthButton from '../components/FirebaseAuthButton';
import HandCamera from '../components/HandCamera';
import FirebaseLeaderboard from '../components/FirebaseLeaderboard';
import FirebaseRecordPrompt from '../components/FirebaseRecordPrompt';
import PhaserGame from '../components/PhaserGame';
import { useAdminAuth } from '../lib/auth';
import { getGameConfig } from '../lib/gameRegistry';

const CUSTOM_PANEL_STORAGE_KEY = 'play-arcade-flappy-panel-image';

function readStoredPanelImage(): string | null {
    try {
        return localStorage.getItem(CUSTOM_PANEL_STORAGE_KEY);
    } catch {
        return null;
    }
}

async function compressImageFile(file: File, maxDimension = 960): Promise<string> {
    const bitmap = await createImageBitmap(file);

    try {
        const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error('Canvas context unavailable');
        }

        context.drawImage(bitmap, 0, 0, width, height);
        return canvas.toDataURL('image/webp', 0.84);
    } finally {
        bitmap.close();
    }
}

export default function FlappyGame() {
    const { isAdmin } = useAdminAuth();
    const gameConfig = useMemo(() => getGameConfig('flappy-bird'), []);
    const [panelImage, setPanelImage] = useState<string | null>(() => readStoredPanelImage());
    const [objectUrl, setObjectUrl] = useState<string | null>(null);
    const imageInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        return () => {
            if (objectUrl) {
                URL.revokeObjectURL(objectUrl);
            }
        };
    }, [objectUrl]);

    const handleImageChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
        const file = event.target.files?.[0];
        event.currentTarget.value = '';

        if (!file || !isAdmin) {
            return;
        }

        try {
            const dataUrl = await compressImageFile(file);
            setPanelImage(dataUrl);
            setObjectUrl(null);
            try {
                localStorage.setItem(CUSTOM_PANEL_STORAGE_KEY, dataUrl);
            } catch {
                // Keep in-memory dataUrl if localStorage quota is exceeded.
            }
        } catch {
            const fallbackUrl = URL.createObjectURL(file);
            setObjectUrl(fallbackUrl);
            setPanelImage(fallbackUrl);
        }
    };

    const handleClearImage = (): void => {
        if (!isAdmin) {
            return;
        }

        setPanelImage(null);
        setObjectUrl(null);

        try {
            localStorage.removeItem(CUSTOM_PANEL_STORAGE_KEY);
        } catch {
            // Ignore storage errors.
        }
    };

    return (
        <div className="visual-game-shell">
            <header className="visual-game-navbar">
                <div className="visual-game-navbar__inner">
                    <Link className="visual-game-logo" to="/">JUEGOS</Link>
                    <FirebaseAuthButton variant="navbar" align="right" />
                </div>
            </header>

            <main className="visual-game-layout">
                <FirebaseLeaderboard />

                <section className="visual-game-board" aria-label="Juego Flappy Bird">
                    <PhaserGame config={gameConfig} />
                    <FirebaseRecordPrompt />
                </section>

                <aside className="visual-side-panels" aria-label="Paneles auxiliares">
                    <div className="visual-camera-panel">
                        <HandCamera />
                    </div>

                    <div className={`visual-image-panel ${panelImage ? 'has-image' : 'is-guide'}`}>
                        {panelImage ? (
                            <img src={panelImage} alt="Panel informativo" />
                        ) : (
                            <div className="visual-guide">
                                <div className="visual-guide__header">
                                    <span className="visual-guide__eyebrow">GUÍA DE JUEGO</span>
                                    <strong>Controles y Medallas</strong>
                                </div>

                                <div className="visual-guide__controls">
                                    <div className="visual-guide__card">
                                        <span className="visual-guide__icon" aria-hidden="true">🖐️</span>
                                        <div>
                                            <strong>Mano abierta</strong>
                                            <small>Vuelo continuo hacia arriba</small>
                                        </div>
                                    </div>
                                    <div className="visual-guide__card">
                                        <span className="visual-guide__icon" aria-hidden="true">✊</span>
                                        <div>
                                            <strong>Mano cerrada</strong>
                                            <small>Descenso controlado</small>
                                        </div>
                                    </div>
                                    <div className="visual-guide__card">
                                        <span className="visual-guide__icon" aria-hidden="true">⌨️</span>
                                        <div>
                                            <strong>Espacio o Clic</strong>
                                            <small>Control alternativo · 3 vidas</small>
                                        </div>
                                    </div>
                                </div>

                                <div className="visual-guide__medals" aria-label="Medallas por puntaje">
                                    <span>🥉 10+</span>
                                    <span>🥈 20+</span>
                                    <span>🥇 30+</span>
                                    <span>💎 40+</span>
                                </div>
                            </div>
                        )}

                        {isAdmin && (
                            <>
                                <input
                                    ref={imageInputRef}
                                    className="visual-image-panel__input"
                                    type="file"
                                    accept="image/*"
                                    onChange={(event) => void handleImageChange(event)}
                                />
                                <div className="visual-image-panel__admin-actions">
                                    <button type="button" onClick={() => imageInputRef.current?.click()}>
                                        🖼️ {panelImage ? 'Cambiar flyer' : 'Subir flyer'}
                                    </button>
                                    {panelImage && (
                                        <button
                                            type="button"
                                            className="visual-image-panel__clear"
                                            onClick={handleClearImage}
                                        >
                                            ✕ Guía
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </aside>
            </main>
        </div>
    );
}

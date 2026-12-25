import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type ChangeEvent,
    type DragEvent,
} from 'react';
import { Link } from 'react-router-dom';
import FirebaseAuthButton from '../components/FirebaseAuthButton';
import FpsSelector from '../components/FpsSelector';
import HandCamera from '../components/HandCamera';
import FirebaseLeaderboard from '../components/FirebaseLeaderboard';
import FirebaseRecordPrompt from '../components/FirebaseRecordPrompt';
import PhaserGame from '../components/PhaserGame';
import { IconArrowLeft, IconClose, IconImage, IconUpload } from '../components/UiIcons';
import { getGameConfig } from '../lib/gameRegistry';

const PANEL_CACHE_NAME = 'play-arcade-custom-image-v1';
const PANEL_CACHE_KEY = '/__local_browser_cache__/flappy-custom-image';
const LEGACY_STORAGE_KEY = 'play-arcade-flappy-panel-image';

async function loadCachedImageBlob(): Promise<Blob | null> {
    if (typeof window === 'undefined' || !('caches' in window)) {
        return null;
    }

    try {
        const cache = await window.caches.open(PANEL_CACHE_NAME);
        const response = await cache.match(PANEL_CACHE_KEY);
        return response ? await response.blob() : null;
    } catch {
        return null;
    }
}

async function saveCachedImageBlob(file: File): Promise<'cache' | 'local' | 'none'> {
    if (typeof window !== 'undefined' && 'caches' in window) {
        try {
            const cache = await window.caches.open(PANEL_CACHE_NAME);
            const response = new Response(file, {
                headers: {
                    'Content-Type': file.type || 'application/octet-stream',
                    'Cache-Control': 'max-age=31536000',
                },
            });
            await cache.put(PANEL_CACHE_KEY, response);
            return 'cache';
        } catch {
            // Fall through to localStorage fallback.
        }
    }

    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                if (typeof reader.result === 'string') {
                    localStorage.setItem(LEGACY_STORAGE_KEY, reader.result);
                    resolve('local');
                    return;
                }
            } catch {
                // Ignore quota restrictions.
            }
            resolve('none');
        };
        reader.onerror = () => resolve('none');
        reader.readAsDataURL(file);
    });
}

async function deleteCachedImageBlob(): Promise<void> {
    try {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // Ignore storage restrictions.
    }

    if (typeof window === 'undefined' || !('caches' in window)) {
        return;
    }

    try {
        const cache = await window.caches.open(PANEL_CACHE_NAME);
        await cache.delete(PANEL_CACHE_KEY);
    } catch {
        // Ignore cache deletion errors.
    }
}

export default function FlappyGame() {
    const gameConfig = useMemo(() => getGameConfig('flappy-bird'), []);
    const [selectedImage, setSelectedImage] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const objectUrlRef = useRef<string | null>(null);
    const imageInputRef = useRef<HTMLInputElement | null>(null);

    const replaceObjectUrl = (nextUrl: string | null): void => {
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
        }

        objectUrlRef.current = nextUrl && nextUrl.startsWith('blob:') ? nextUrl : null;
        setSelectedImage(nextUrl);
    };

    useEffect(() => {
        let cancelled = false;

        const restoreFromCache = async (): Promise<void> => {
            const cachedBlob = await loadCachedImageBlob();

            if (cancelled) {
                return;
            }

            if (cachedBlob) {
                const url = URL.createObjectURL(cachedBlob);
                replaceObjectUrl(url);
                return;
            }

            try {
                const legacyDataUrl = localStorage.getItem(LEGACY_STORAGE_KEY);

                if (legacyDataUrl && !cancelled) {
                    replaceObjectUrl(legacyDataUrl);
                }
            } catch {
                // Ignore storage restrictions.
            }
        };

        void restoreFromCache();

        return () => {
            cancelled = true;

            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = null;
            }
        };
    }, []);

    const applyImageFile = async (file: File): Promise<void> => {
        if (!file.type.startsWith('image/')) {
            return;
        }

        const previewUrl = URL.createObjectURL(file);
        replaceObjectUrl(previewUrl);
        const mode = await saveCachedImageBlob(file);

        if (mode === 'cache') {
            try {
                localStorage.removeItem(LEGACY_STORAGE_KEY);
            } catch {
                // Ignore storage restrictions.
            }
        }
    };

    const handleImageChange = (event: ChangeEvent<HTMLInputElement>): void => {
        const file = event.target.files?.[0];
        event.currentTarget.value = '';

        if (!file) {
            return;
        }

        void applyImageFile(file);
    };

    const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
        event.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
        event.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
        event.preventDefault();
        setIsDragging(false);
        const file = event.dataTransfer.files?.[0];

        if (file) {
            void applyImageFile(file);
        }
    };

    const handleClearImage = (): void => {
        replaceObjectUrl(null);
        void deleteCachedImageBlob();
    };

    return (
        <div className="visual-game-shell">
            <header className="visual-game-navbar">
                <div className="visual-game-navbar__inner">
                    <Link className="visual-game-logo" to="/">
                        <IconArrowLeft size={17} />
                        <span>JUEGOS</span>
                    </Link>
                    <div className="visual-game-navbar__title" aria-hidden="true">
                        <i className="visual-game-navbar__pulse" />
                        <span>FLAPPY BIRD</span>
                    </div>
                    <div className="visual-game-navbar__controls">
                        <FpsSelector />
                        <FirebaseAuthButton variant="navbar" align="right" />
                    </div>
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

                    <div
                        className={`visual-image-panel ${selectedImage ? 'has-image' : 'is-empty'} ${isDragging ? 'is-dragging' : ''}`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    >
                        <input
                            ref={imageInputRef}
                            className="visual-image-panel__input"
                            type="file"
                            accept="image/*"
                            onChange={handleImageChange}
                        />

                        {selectedImage ? (
                            <>
                                <img src={selectedImage} alt="Imagen personalizada" />
                                <div className="visual-image-panel__actions">
                                    <button type="button" onClick={() => imageInputRef.current?.click()}>
                                        <IconUpload size={13} />
                                        <span>Cambiar</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="visual-image-panel__clear"
                                        onClick={handleClearImage}
                                        aria-label="Quitar imagen personalizada"
                                    >
                                        <IconClose size={13} />
                                        <span>Quitar</span>
                                    </button>
                                </div>
                            </>
                        ) : (
                            <div
                                className="visual-image-panel__dropzone"
                                role="button"
                                tabIndex={0}
                                onClick={() => imageInputRef.current?.click()}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                        event.preventDefault();
                                        imageInputRef.current?.click();
                                    }
                                }}
                            >
                                <span className="visual-image-panel__placeholder">Imagen personalizada</span>
                                <span className="visual-image-panel__icon" aria-hidden="true">
                                    <IconImage size={26} />
                                </span>
                                <span className="visual-image-panel__empty">
                                    Arrastra o selecciona una imagen
                                    <br />
                                    <small>Se guarda solo en la caché de este navegador</small>
                                </span>
                                <span className="visual-image-panel__cta">
                                    <IconUpload size={13} />
                                    <span>Seleccionar imagen</span>
                                </span>
                            </div>
                        )}
                    </div>
                </aside>
            </main>
        </div>
    );
}

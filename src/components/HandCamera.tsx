import { useEffect, useRef, useState } from 'react';
import {
    DEFAULT_HAND_MODEL_ASSET_PATH,
    DEFAULT_HAND_WASM_ROOT,
    HandTracker,
} from '../engine/HandTracker';
import { clearCameraFrame, publishCameraFrame } from '../engine/cameraInput';
import { evaluateHandOpen } from '../engine/handGesture';
import type { CameraFrame } from '../engine/types';
import { getCameraProfileForFps, getTargetFps, useTargetFps } from '../lib/performanceSettings';
import { IconHandClosed, IconHandOpen } from './UiIcons';

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
];

type GestureVisualState = 'none' | 'open' | 'closed';

type OverlayState = {
    ctx: CanvasRenderingContext2D | null;
    cssWidth: number;
    cssHeight: number;
    dpr: number;
    wasEmpty: boolean;
};

function drawHandOverlay(
    canvas: HTMLCanvasElement,
    overlayState: OverlayState,
    frame: CameraFrame,
    isHandOpen: boolean,
): void {
    const cssWidth = overlayState.cssWidth;
    const cssHeight = overlayState.cssHeight;

    if (cssWidth <= 0 || cssHeight <= 0) {
        return;
    }

    const dpr = overlayState.dpr;
    const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
    const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));

    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        overlayState.wasEmpty = false;
    }

    if (!overlayState.ctx) {
        overlayState.ctx = canvas.getContext('2d');
    }

    const context = overlayState.ctx;

    if (!context) {
        return;
    }

    const landmarks = frame.hands[0]?.landmarks;

    if (!landmarks || landmarks.length < 21) {
        if (!overlayState.wasEmpty) {
            context.setTransform(dpr, 0, 0, dpr, 0, 0);
            context.clearRect(0, 0, cssWidth, cssHeight);
            overlayState.wasEmpty = true;
        }
        return;
    }

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, cssWidth, cssHeight);
    overlayState.wasEmpty = false;

    const sourceWidth = Math.max(1, frame.width);
    const sourceHeight = Math.max(1, frame.height);
    const coverScale = Math.max(cssWidth / sourceWidth, cssHeight / sourceHeight);
    const renderedWidth = sourceWidth * coverScale;
    const renderedHeight = sourceHeight * coverScale;
    const cropX = (renderedWidth - cssWidth) / 2;
    const cropY = (renderedHeight - cssHeight) / 2;

    // Batch all 21 bone segments into a single stroke draw call.
    context.strokeStyle = isHandOpen ? 'rgba(184, 241, 75, 0.95)' : 'rgba(123, 212, 255, 0.88)';
    context.lineWidth = isHandOpen ? 2.4 : 2;
    context.lineCap = 'round';
    context.beginPath();

    for (const [from, to] of HAND_CONNECTIONS) {
        const start = landmarks[from];
        const end = landmarks[to];
        context.moveTo(start.x * renderedWidth - cropX, start.y * renderedHeight - cropY);
        context.lineTo(end.x * renderedWidth - cropX, end.y * renderedHeight - cropY);
    }

    context.stroke();

    // Batch all 21 joint markers into a single fill draw call.
    context.fillStyle = isHandOpen ? '#d5ff78' : '#7bd4ff';
    context.beginPath();

    for (const landmark of landmarks) {
        const x = landmark.x * renderedWidth - cropX;
        const y = landmark.y * renderedHeight - cropY;
        context.moveTo(x + 3, y);
        context.arc(x, y, 3, 0, Math.PI * 2);
    }

    context.fill();
}

export default function HandCamera() {
    const [targetFps] = useTargetFps();
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const overlayRef = useRef<HTMLCanvasElement | null>(null);
    const trackerRef = useRef<HandTracker | null>(null);
    const cameraReadyRef = useRef(false);
    const trackerReadyRef = useRef(false);
    const handOpenRef = useRef(false);
    const gestureStateRef = useRef<GestureVisualState>('none');

    const [status, setStatus] = useState('Preparando cámara...');
    const [cameraReady, setCameraReady] = useState(false);
    const [trackerReady, setTrackerReady] = useState(false);
    const [delegate, setDelegate] = useState<'GPU' | 'CPU' | null>(null);
    const [gestureState, setGestureState] = useState<GestureVisualState>('none');

    useEffect(() => {
        trackerRef.current?.setCaptureProfile(getCameraProfileForFps(targetFps));
    }, [targetFps]);

    useEffect(() => {
        const video = videoRef.current;
        const overlay = overlayRef.current;

        if (!video || !overlay) {
            return;
        }

        let disposed = false;
        let stream: MediaStream | null = null;
        const initialBounds = overlay.getBoundingClientRect();
        const overlayState: OverlayState = {
            ctx: null,
            cssWidth: initialBounds.width,
            cssHeight: initialBounds.height,
            dpr: Math.min(window.devicePixelRatio || 1, 1.5),
            wasEmpty: false,
        };

        const resizeObserver = typeof ResizeObserver !== 'undefined'
            ? new ResizeObserver((entries) => {
                const entry = entries[0];
                if (entry) {
                    overlayState.cssWidth = entry.contentRect.width;
                    overlayState.cssHeight = entry.contentRect.height;
                    overlayState.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
                }
            })
            : null;
        resizeObserver?.observe(overlay);

        const updateStatus = (message: string): void => {
            if (!cameraReadyRef.current || !trackerReadyRef.current) {
                setStatus(message);
            } else {
                setStatus('');
            }
        };

        const initialProfile = getCameraProfileForFps(getTargetFps());
        const tracker = new HandTracker({
            modelAssetPath: DEFAULT_HAND_MODEL_ASSET_PATH,
            wasmRoot: DEFAULT_HAND_WASM_ROOT,
            maxHands: 1,
            delegate: 'GPU',
            inferenceWidth: initialProfile.inferenceWidth,
            inferenceIntervalMs: initialProfile.inferenceIntervalMs,
        });
        trackerRef.current = tracker;

        const unsubscribeReady = tracker.on('ready', ({ delegate: activeDelegate }) => {
            if (disposed) {
                return;
            }

            trackerReadyRef.current = true;
            setTrackerReady(true);
            setDelegate(activeDelegate);
            updateStatus('Cargando cámara...');
        });

        const unsubscribeFrame = tracker.on('frame', (frame) => {
            if (disposed) {
                return;
            }

            publishCameraFrame(frame);

            const primaryHand = frame.hands[0];
            const isOpen = evaluateHandOpen(primaryHand, handOpenRef.current);
            handOpenRef.current = isOpen;

            const nextGesture: GestureVisualState = !primaryHand
                ? 'none'
                : isOpen
                    ? 'open'
                    : 'closed';

            if (gestureStateRef.current !== nextGesture) {
                gestureStateRef.current = nextGesture;
                setGestureState(nextGesture);
            }

            drawHandOverlay(overlay, overlayState, frame, isOpen);
        });

        const unsubscribeError = tracker.on('error', ({ error }) => {
            if (!disposed) {
                trackerReadyRef.current = false;
                setTrackerReady(false);
                setStatus(`Detector no disponible: ${error.message}`);
            }
        });

        const startCamera = async (): Promise<void> => {
            if (!navigator.mediaDevices?.getUserMedia) {
                updateStatus('Cámara no disponible. Usa mouse o teclado.');
                return;
            }

            try {
                updateStatus('Solicitando permiso de cámara...');
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        facingMode: 'user',
                        width: { ideal: 360 },
                        height: { ideal: 270 },
                        frameRate: { ideal: 24, max: 30 },
                    },
                });

                if (disposed) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }

                video.srcObject = stream;
                await video.play();
                tracker.start(video);
                cameraReadyRef.current = true;
                setCameraReady(true);
                updateStatus('Cargando detección de manos...');
            } catch {
                cameraReadyRef.current = false;
                setCameraReady(false);
                setStatus('Sin cámara. Usa mouse o teclado.');
            }
        };

        void startCamera();

        return () => {
            disposed = true;
            trackerRef.current = null;
            resizeObserver?.disconnect();
            unsubscribeReady();
            unsubscribeFrame();
            unsubscribeError();
            tracker.dispose();
            stream?.getTracks().forEach((track) => track.stop());
            video.pause();
            video.srcObject = null;
            clearCameraFrame();
        };
    }, []);

    const badge = trackerReady ? `MEDIAPIPE ${delegate ?? 'ACTIVO'}` : cameraReady ? 'CÁMARA ACTIVA' : 'SIN CÁMARA';
    const showStatus = status.length > 0 && !(cameraReady && trackerReady);

    return (
        <div
            className={`hand-camera ${gestureState === 'open' ? 'is-open' : gestureState === 'closed' ? 'is-closed' : ''}`}
            aria-label="Cámara y detector de manos"
        >
            <video ref={videoRef} autoPlay muted playsInline />
            <canvas ref={overlayRef} aria-hidden="true" />
            <span className="hand-camera__corners" aria-hidden="true" />
            <span className={`hand-camera__badge ${trackerReady ? 'is-active' : ''}`}>
                <i className="hand-camera__dot" aria-hidden="true" />
                {badge}
            </span>
            <span className="hand-camera__privacy" aria-label="La cámara no se está grabando">NO SE ESTÁ GRABANDO</span>
            {trackerReady && gestureState !== 'none' && (
                <span className={`hand-camera__gesture ${gestureState === 'open' ? 'is-open' : 'is-closed'}`}>
                    {gestureState === 'open' ? <IconHandOpen size={13} /> : <IconHandClosed size={13} />}
                    <span>{gestureState === 'open' ? 'MANO ABIERTA' : 'MANO CERRADA'}</span>
                </span>
            )}
            {showStatus && <span className="hand-camera__status">{status}</span>}
        </div>
    );
}

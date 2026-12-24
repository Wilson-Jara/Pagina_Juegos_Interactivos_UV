import { EventBus } from './events';
import type { CameraFrame } from './types';
import type { HandWorkerMessage, HandWorkerResponse } from './handWorker';

export const DEFAULT_HAND_BUNDLE_URL =
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/vision_bundle.mjs';
export const DEFAULT_HAND_MODEL_ASSET_PATH =
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
export const DEFAULT_HAND_WASM_ROOT =
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';

type HandTrackerEvents = {
    ready: { delegate: 'GPU' | 'CPU' };
    frame: CameraFrame;
    error: { error: Error };
};

type VideoFrameSource = HTMLVideoElement & {
    requestVideoFrameCallback?: (callback: () => void) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
};

const DEFAULT_INFERENCE_WIDTH = 256;
const DEFAULT_INFERENCE_INTERVAL_MS = 30;
const CPU_MIN_INFERENCE_INTERVAL_MS = 42;
const CPU_MAX_INFERENCE_WIDTH = 224;

export type HandCaptureProfile = {
    inferenceWidth: number;
    inferenceIntervalMs: number;
};

export type HandTrackerOptions = {
    bundleUrl?: string;
    modelAssetPath: string;
    wasmRoot: string;
    maxHands?: number;
    delegate?: 'GPU' | 'CPU';
    inferenceWidth?: number;
    inferenceIntervalMs?: number;
    worker?: Worker;
};

export class HandTracker {
    private readonly events = new EventBus<HandTrackerEvents>();
    private readonly worker: Worker;
    private video: HTMLVideoElement | null = null;
    private frameRequest: number | null = null;
    private frameRequestMode: 'video' | 'animation' | null = null;
    private running = false;
    private processing = false;
    private workerReady = false;
    private activeDelegate: 'GPU' | 'CPU' = 'GPU';
    private requestedWidth: number;
    private requestedIntervalMs: number;
    private lastInferenceTimestamp = Number.NEGATIVE_INFINITY;

    constructor(options: HandTrackerOptions) {
        this.requestedWidth = options.inferenceWidth ?? DEFAULT_INFERENCE_WIDTH;
        this.requestedIntervalMs = options.inferenceIntervalMs ?? DEFAULT_INFERENCE_INTERVAL_MS;
        this.worker = options.worker ?? new Worker(new URL('./handWorker.ts', import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', this.handleMessage);
        this.worker.addEventListener('error', this.handleError);
        this.worker.postMessage({
            type: 'init',
            bundleUrl: options.bundleUrl ?? DEFAULT_HAND_BUNDLE_URL,
            modelAssetPath: options.modelAssetPath,
            wasmRoot: options.wasmRoot,
            maxHands: options.maxHands ?? 1,
            delegate: options.delegate ?? 'GPU',
        } satisfies HandWorkerMessage);
    }

    on<EventName extends keyof HandTrackerEvents>(
        event: EventName,
        listener: (payload: HandTrackerEvents[EventName]) => void,
    ): () => void {
        return this.events.on(event, listener);
    }

    setCaptureProfile(profile: HandCaptureProfile): void {
        this.requestedWidth = Math.max(128, Math.round(profile.inferenceWidth));
        this.requestedIntervalMs = Math.max(16, Math.round(profile.inferenceIntervalMs));
    }

    start(video: HTMLVideoElement): void {
        if (this.running) {
            return;
        }

        this.video = video;
        this.running = true;
        this.processing = false;
        this.lastInferenceTimestamp = Number.NEGATIVE_INFINITY;
        this.scheduleFrame();
    }

    stop(): void {
        const video = this.video as VideoFrameSource | null;
        this.running = false;
        this.video = null;

        if (this.frameRequest !== null) {
            if (this.frameRequestMode === 'video' && video?.cancelVideoFrameCallback) {
                video.cancelVideoFrameCallback(this.frameRequest);
            } else {
                cancelAnimationFrame(this.frameRequest);
            }

            this.frameRequest = null;
            this.frameRequestMode = null;
        }

        this.processing = false;
        this.lastInferenceTimestamp = Number.NEGATIVE_INFINITY;
    }

    dispose(): void {
        this.stop();
        this.worker.removeEventListener('message', this.handleMessage);
        this.worker.removeEventListener('error', this.handleError);
        this.worker.terminate();
        this.workerReady = false;
        this.events.clear();
    }

    private getEffectiveIntervalMs(): number {
        return this.activeDelegate === 'CPU'
            ? Math.max(this.requestedIntervalMs, CPU_MIN_INFERENCE_INTERVAL_MS)
            : this.requestedIntervalMs;
    }

    private getEffectiveWidth(): number {
        return this.activeDelegate === 'CPU'
            ? Math.min(this.requestedWidth, CPU_MAX_INFERENCE_WIDTH)
            : this.requestedWidth;
    }

    private scheduleFrame(): void {
        const video = this.video as VideoFrameSource | null;

        if (!this.running) {
            return;
        }

        if (video?.requestVideoFrameCallback) {
            this.frameRequestMode = 'video';
            this.frameRequest = video.requestVideoFrameCallback(() => void this.processFrame());
        } else {
            this.frameRequestMode = 'animation';
            this.frameRequest = requestAnimationFrame(() => void this.processFrame());
        }
    }

    private async processFrame(): Promise<void> {
        if (!this.running || !this.video || this.processing || !this.workerReady) {
            this.scheduleFrame();
            return;
        }

        const video = this.video;

        // Wait until the webcam has decoded a valid non-empty frame.
        if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
            this.scheduleFrame();
            return;
        }

        const captureTimestamp = performance.now();

        if (captureTimestamp - this.lastInferenceTimestamp < this.getEffectiveIntervalMs()) {
            this.scheduleFrame();
            return;
        }

        this.lastInferenceTimestamp = captureTimestamp;
        this.processing = true;

        const sourceWidth = video.videoWidth;
        const sourceHeight = video.videoHeight;
        const targetWidth = this.getEffectiveWidth();
        const resizeScale = Math.min(1, targetWidth / sourceWidth);
        const frameWidth = Math.max(1, Math.round(sourceWidth * resizeScale));
        const frameHeight = Math.max(1, Math.round(sourceHeight * resizeScale));

        try {
            const bitmap = await createImageBitmap(video, {
                resizeWidth: frameWidth,
                resizeHeight: frameHeight,
                resizeQuality: 'low',
            });

            if (!this.running || this.video !== video) {
                bitmap.close();
                this.processing = false;
                return;
            }

            const message: HandWorkerMessage = {
                type: 'frame',
                timestamp: captureTimestamp,
                width: sourceWidth,
                height: sourceHeight,
                bitmap,
            };
            this.worker.postMessage(message, [bitmap]);
        } catch {
            // Transient frame capture error (e.g. tab backgrounded); continue on next frame.
            this.processing = false;
        } finally {
            this.scheduleFrame();
        }
    }

    private readonly handleMessage = (event: MessageEvent<HandWorkerResponse>): void => {
        if (event.data.type === 'ready') {
            this.workerReady = true;
            this.activeDelegate = event.data.delegate;
            this.events.emit('ready', { delegate: event.data.delegate });
        } else if (event.data.type === 'frame') {
            this.processing = false;
            this.events.emit('frame', event.data.frame);
        } else {
            this.processing = false;

            if (event.data.fatal) {
                this.workerReady = false;
                this.events.emit('error', { error: new Error(event.data.message) });
            }
        }
    };

    private readonly handleError = (event: ErrorEvent): void => {
        this.workerReady = false;
        this.processing = false;
        this.events.emit('error', { error: new Error(event.message) });
    };
}

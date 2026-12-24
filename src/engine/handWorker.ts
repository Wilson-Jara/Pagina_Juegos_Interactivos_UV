import { OneEuroVector2Filter } from './OneEuroFilter';
import type { CameraFrame, HandLandmark, TrackedHand } from './types';

type InitMessage = {
    type: 'init';
    bundleUrl: string;
    modelAssetPath: string;
    wasmRoot: string;
    maxHands: number;
    delegate: 'GPU' | 'CPU';
};

type FrameMessage = {
    type: 'frame';
    timestamp: number;
    width: number;
    height: number;
    bitmap: ImageBitmap;
};

export type HandWorkerMessage = InitMessage | FrameMessage;

type ReadyResponse = { type: 'ready'; delegate: 'GPU' | 'CPU' };
type FrameResponse = { type: 'frame'; frame: CameraFrame };
type ErrorResponse = { type: 'error'; message: string; fatal: boolean };
export type HandWorkerResponse = ReadyResponse | FrameResponse | ErrorResponse;

type RawLandmark = { x: number; y: number; z?: number };

type WorkerScope = {
    onmessage: ((event: MessageEvent<HandWorkerMessage>) => void) | null;
    postMessage(message: HandWorkerResponse): void;
};

const LANDMARK_COUNT = 21;
const FILTER_RESET_GAP_MS = 280;

const scope = globalThis as unknown as WorkerScope;
const landmarkFilters = Array.from(
    { length: LANDMARK_COUNT },
    () => new OneEuroVector2Filter({ minCutoff: 1.8, beta: 1.8 }),
);

let lastVideoTimestamp = 0;
let lastHandSeenTimestamp = Number.NEGATIVE_INFINITY;

let landmarker: {
    detectForVideo: (image: ImageBitmap, timestamp: number) => {
        landmarks: Array<RawLandmark[]>;
        handednesses: Array<Array<{ score?: number; categoryName?: string }>>;
    };
} | null = null;

function resetLandmarkFilters(): void {
    for (const filter of landmarkFilters) {
        filter.reset();
    }
}

function handProximity(landmarks: readonly RawLandmark[]): number {
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;

    for (const landmark of landmarks) {
        minX = Math.min(minX, landmark.x);
        maxX = Math.max(maxX, landmark.x);
        minY = Math.min(minY, landmark.y);
        maxY = Math.max(maxY, landmark.y);
    }

    const projectedArea = (maxX - minX) * (maxY - minY);
    const palmWidth = landmarks.length > 17
        ? Math.hypot(landmarks[5].x - landmarks[17].x, landmarks[5].y - landmarks[17].y)
        : 0;

    return projectedArea + palmWidth * palmWidth * 0.35;
}

scope.onmessage = async (event) => {
    if (event.data.type === 'init') {
        try {
            const { FilesetResolver, HandLandmarker } = await import(/* @vite-ignore */ event.data.bundleUrl);
            const vision = await FilesetResolver.forVisionTasks(event.data.wasmRoot, true);

            const options = {
                baseOptions: { modelAssetPath: event.data.modelAssetPath, delegate: event.data.delegate },
                numHands: event.data.maxHands,
                runningMode: 'VIDEO' as const,
                minHandDetectionConfidence: 0.45,
                minTrackingConfidence: 0.45,
                minHandPresenceConfidence: 0.45,
            };

            let activeDelegate = event.data.delegate;

            try {
                landmarker = await HandLandmarker.createFromOptions(vision, options);
            } catch {
                activeDelegate = event.data.delegate === 'GPU' ? 'CPU' : 'GPU';
                landmarker = await HandLandmarker.createFromOptions(vision, {
                    ...options,
                    baseOptions: {
                        ...options.baseOptions,
                        delegate: activeDelegate,
                    },
                });
            }

            lastVideoTimestamp = 0;
            lastHandSeenTimestamp = Number.NEGATIVE_INFINITY;
            resetLandmarkFilters();
            scope.postMessage({ type: 'ready', delegate: activeDelegate });
        } catch (error) {
            scope.postMessage({
                type: 'error',
                message: error instanceof Error ? error.message : String(error),
                fatal: true,
            });
        }
        return;
    }

    const { bitmap, width, height, timestamp } = event.data;

    if (!landmarker) {
        bitmap.close();
        return;
    }

    // MediaPipe VIDEO mode strictly requires monotonically increasing timestamps.
    const safeTimestamp = Math.max(lastVideoTimestamp + 1, Math.round(timestamp));
    lastVideoTimestamp = safeTimestamp;

    try {
        const result = landmarker.detectForVideo(bitmap, safeTimestamp);
        bitmap.close();

        const rawEntries = result.landmarks.map((landmarks, index) => ({
            landmarks,
            category: result.handednesses[index]?.[0],
        }));

        if (rawEntries.length > 1) {
            rawEntries.sort((first, second) => handProximity(second.landmarks) - handProximity(first.landmarks));
        }

        if (rawEntries.length === 0) {
            if (safeTimestamp - lastHandSeenTimestamp > FILTER_RESET_GAP_MS) {
                resetLandmarkFilters();
            }

            scope.postMessage({
                type: 'frame',
                frame: { timestamp: safeTimestamp, width, height, hands: [] },
            });
            return;
        }

        if (safeTimestamp - lastHandSeenTimestamp > FILTER_RESET_GAP_MS) {
            resetLandmarkFilters();
        }
        lastHandSeenTimestamp = safeTimestamp;

        const hands: TrackedHand[] = rawEntries.map((entry, handIndex) => {
            const normalizedLandmarks: HandLandmark[] = entry.landmarks.map((landmark, lmIndex) => {
                if (handIndex === 0 && lmIndex < LANDMARK_COUNT) {
                    const smoothed = landmarkFilters[lmIndex].filter(landmark, safeTimestamp);
                    return {
                        x: smoothed.x,
                        y: smoothed.y,
                        z: landmark.z,
                    };
                }

                return {
                    x: landmark.x,
                    y: landmark.y,
                    z: landmark.z,
                };
            });

            return {
                landmarks: normalizedLandmarks,
                confidence: entry.category?.score ?? 0,
                handedness: entry.category?.categoryName,
            };
        });

        scope.postMessage({
            type: 'frame',
            frame: { timestamp: safeTimestamp, width, height, hands },
        });
    } catch {
        bitmap.close();
        // Recover cleanly from transient frame errors without killing the detector.
        scope.postMessage({
            type: 'frame',
            frame: { timestamp: safeTimestamp, width, height, hands: [] },
        });
    }
};

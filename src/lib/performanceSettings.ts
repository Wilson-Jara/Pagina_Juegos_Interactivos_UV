import { useEffect, useState } from 'react';
import type * as Phaser from 'phaser';

export type TargetFps = 30 | 45 | 60;

export const FPS_OPTIONS: readonly TargetFps[] = [30, 45, 60];
const FPS_STORAGE_KEY = 'play-arcade-target-fps';

function readStoredFps(): TargetFps {
    if (typeof window === 'undefined') {
        return 60;
    }

    try {
        const raw = Number(localStorage.getItem(FPS_STORAGE_KEY));
        if (raw === 30 || raw === 45 || raw === 60) {
            return raw;
        }
    } catch {
        // Ignore storage restrictions.
    }

    return 60;
}

let currentTargetFps: TargetFps = readStoredFps();
let currentMeasuredFps = 0;

const targetListeners = new Set<(fps: TargetFps) => void>();
const measuredListeners = new Set<(fps: number) => void>();

export function getTargetFps(): TargetFps {
    return currentTargetFps;
}

export function setTargetFps(nextFps: TargetFps): void {
    if (currentTargetFps === nextFps) {
        return;
    }

    currentTargetFps = nextFps;

    try {
        localStorage.setItem(FPS_STORAGE_KEY, String(nextFps));
    } catch {
        // Ignore storage restrictions.
    }

    targetListeners.forEach((listener) => listener(currentTargetFps));
}

export function reportMeasuredFps(fps: number): void {
    const rounded = Math.max(0, Math.round(fps));

    if (currentMeasuredFps === rounded) {
        return;
    }

    currentMeasuredFps = rounded;
    measuredListeners.forEach((listener) => listener(currentMeasuredFps));
}

export function useTargetFps(): [TargetFps, (fps: TargetFps) => void] {
    const [fps, setFps] = useState<TargetFps>(currentTargetFps);

    useEffect(() => {
        setFps(currentTargetFps);
        targetListeners.add(setFps);
        return () => {
            targetListeners.delete(setFps);
        };
    }, []);

    return [fps, setTargetFps];
}

export function useMeasuredFps(): number {
    const [fps, setFps] = useState<number>(currentMeasuredFps);

    useEffect(() => {
        setFps(currentMeasuredFps);
        measuredListeners.add(setFps);
        return () => {
            measuredListeners.delete(setFps);
        };
    }, []);

    return fps;
}

export function getCameraProfileForFps(fps: TargetFps): { inferenceWidth: number; inferenceIntervalMs: number } {
    if (fps === 30) {
        return { inferenceWidth: 192, inferenceIntervalMs: 48 };
    }

    if (fps === 45) {
        return { inferenceWidth: 224, inferenceIntervalMs: 38 };
    }

    return { inferenceWidth: 256, inferenceIntervalMs: 30 };
}

type MutableTimeStep = Phaser.Core.TimeStep & {
    targetFps?: number;
    fpsLimit?: number;
    hasFpsLimit?: boolean;
    _limitRate?: number;
};

/**
 * Updates Phaser's TimeStep FPS cap dynamically without recreating the game
 * or interrupting an active run.
 */
export function applyPhaserFpsLimit(game: Phaser.Game, fps: TargetFps): void {
    const loop = game.loop as MutableTimeStep | undefined;

    if (!loop) {
        return;
    }

    loop.targetFps = fps;
    loop.fpsLimit = fps;
    loop.hasFpsLimit = true;
    loop._limitRate = 1000 / fps;
}

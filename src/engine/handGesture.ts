import type { HandLandmark, TrackedHand } from './types';

const FINGER_CHAINS: ReadonlyArray<readonly [tip: number, pip: number, mcp: number]> = [
    [8, 6, 5],
    [12, 10, 9],
    [16, 14, 13],
    [20, 18, 17],
];

function distance2D(a: HandLandmark, b: HandLandmark): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Orientation- and distance-invariant open-hand detector with hysteresis.
 * Works regardless of whether the hand is close/far or tilted, and avoids
 * flickering when fingers are near the decision boundary.
 */
export function evaluateHandOpen(hand: TrackedHand | undefined, previouslyOpen: boolean): boolean {
    if (!hand || hand.landmarks.length < 21) {
        return false;
    }

    const lm = hand.landmarks;
    const wrist = lm[0];
    const palmSize = Math.max(0.02, distance2D(wrist, lm[9]));

    const pipRatio = previouslyOpen ? 1.05 : 1.13;
    const mcpRatio = previouslyOpen ? 1.18 : 1.28;

    let extendedCount = 0;

    for (const [tipIdx, pipIdx, mcpIdx] of FINGER_CHAINS) {
        const tipDist = distance2D(wrist, lm[tipIdx]);
        const pipDist = distance2D(wrist, lm[pipIdx]);
        const mcpDist = distance2D(wrist, lm[mcpIdx]);

        if (tipDist > pipDist * pipRatio && tipDist > mcpDist * mcpRatio) {
            extendedCount += 1;
        }
    }

    const thumbPinkySpread = distance2D(lm[4], lm[17]) / palmSize;
    const thumbIndexGap = distance2D(lm[4], lm[5]) / palmSize;
    const thumbSpreadThreshold = previouslyOpen ? 0.86 : 0.96;
    const thumbGapThreshold = previouslyOpen ? 0.36 : 0.44;

    if (thumbPinkySpread > thumbSpreadThreshold && thumbIndexGap > thumbGapThreshold) {
        extendedCount += 1;
    }

    return previouslyOpen ? extendedCount >= 2 : extendedCount >= 3;
}

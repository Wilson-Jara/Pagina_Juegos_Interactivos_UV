import { useEffect, useRef } from 'react';
import * as Phaser from 'phaser';
import {
    getTargetFps,
    reportMeasuredFps,
    useTargetFps,
    type TargetFps,
} from '../lib/performanceSettings';

type PhaserGameProps = {
    config: Phaser.Types.Core.GameConfig;
};

export default function PhaserGame({ config }: PhaserGameProps) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const targetFpsRef = useRef<TargetFps>(getTargetFps());
    const [targetFps] = useTargetFps();

    useEffect(() => {
        targetFpsRef.current = targetFps;
    }, [targetFps]);

    useEffect(() => {
        const host = hostRef.current;

        if (!host) {
            return;
        }

        let disposed = false;
        let rafId = 0;

        const game = new Phaser.Game({
            ...config,
            parent: host,
            scale: {
                ...config.scale,
                parent: host,
                mode: Phaser.Scale.RESIZE,
                width: '100%',
                height: '100%',
                expandParent: false,
                autoCenter: Phaser.Scale.CENTER_BOTH,
            },
        });

        const startCustomPacer = (): void => {
            if (disposed) {
                return;
            }

            // Stop Phaser's uncapped rAF loop and drive game.step() at the exact chosen FPS.
            game.loop.stop();

            let lastStepTime = performance.now();
            let lastTarget = targetFpsRef.current;
            let frameCount = 0;
            let meterStart = lastStepTime;

            const tick = (now: number): void => {
                if (disposed) {
                    return;
                }

                rafId = window.requestAnimationFrame(tick);

                const target = targetFpsRef.current;

                if (target !== lastTarget) {
                    lastTarget = target;
                    frameCount = 0;
                    meterStart = now;
                }

                const minInterval = 1000 / target;
                const elapsed = now - lastStepTime;

                // Small 1.5ms tolerance prevents 60Hz displays from skipping frames at ~16.5ms.
                if (elapsed < minInterval - 1.5) {
                    return;
                }

                const clampedDelta = Math.min(Math.max(elapsed, 1), 100);
                lastStepTime = elapsed > minInterval * 2
                    ? now
                    : now - Math.max(0, Math.min(elapsed - minInterval, minInterval * 0.5));

                game.loop.now = now;
                game.loop.delta = clampedDelta;
                game.loop.frame += 1;
                game.step(now, clampedDelta);

                frameCount += 1;
                const meterElapsed = now - meterStart;

                if (meterElapsed >= 500) {
                    reportMeasuredFps((frameCount * 1000) / meterElapsed);
                    frameCount = 0;
                    meterStart = now;
                }
            };

            rafId = window.requestAnimationFrame(tick);
        };

        const schedulePacerStart = (): void => {
            rafId = window.requestAnimationFrame(startCustomPacer);
        };

        if (game.isRunning) {
            schedulePacerStart();
        } else {
            game.events.once(Phaser.Core.Events.READY, schedulePacerStart);
        }

        return () => {
            disposed = true;
            if (rafId !== 0) {
                window.cancelAnimationFrame(rafId);
            }
            reportMeasuredFps(0);
            game.destroy(true);
        };
    }, [config]);

    return <div ref={hostRef} className="phaser-game-host" aria-label="Juego Phaser" />;
}

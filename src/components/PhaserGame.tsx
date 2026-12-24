import { useEffect, useRef } from 'react';
import * as Phaser from 'phaser';
import {
    applyPhaserFpsLimit,
    getTargetFps,
    reportMeasuredFps,
    useTargetFps,
} from '../lib/performanceSettings';

type PhaserGameProps = {
    config: Phaser.Types.Core.GameConfig;
};

export default function PhaserGame({ config }: PhaserGameProps) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const gameRef = useRef<Phaser.Game | null>(null);
    const [targetFps] = useTargetFps();

    useEffect(() => {
        if (gameRef.current) {
            applyPhaserFpsLimit(gameRef.current, targetFps);
        }
    }, [targetFps]);

    useEffect(() => {
        const host = hostRef.current;

        if (!host) {
            return;
        }

        const initialFps = getTargetFps();
        const fpsConfig: Phaser.Types.Core.FPSConfig & { limit?: number } = {
            ...config.fps,
            target: initialFps,
            limit: initialFps,
            min: 20,
            smoothStep: true,
        };

        const game = new Phaser.Game({
            ...config,
            parent: host,
            fps: fpsConfig,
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

        gameRef.current = game;
        applyPhaserFpsLimit(game, initialFps);

        const meterInterval = window.setInterval(() => {
            const actual = game.loop?.actualFps;
            if (typeof actual === 'number' && Number.isFinite(actual)) {
                reportMeasuredFps(actual);
            }
        }, 500);

        return () => {
            window.clearInterval(meterInterval);
            reportMeasuredFps(0);
            gameRef.current = null;
            game.destroy(true);
        };
    }, [config]);

    return <div ref={hostRef} className="phaser-game-host" aria-label="Juego Phaser" />;
}

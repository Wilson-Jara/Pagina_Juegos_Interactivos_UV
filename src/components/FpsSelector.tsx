import {
    FPS_OPTIONS,
    useMeasuredFps,
    useTargetFps,
    type TargetFps,
} from '../lib/performanceSettings';

const FPS_TITLES: Readonly<Record<TargetFps, string>> = {
    30: '30 FPS — Modo ahorro para cualquier PC',
    45: '45 FPS — Rendimiento equilibrado',
    60: '60 FPS — Máxima fluidez',
};

export default function FpsSelector() {
    const [targetFps, setTargetFps] = useTargetFps();
    const measuredFps = useMeasuredFps();
    const displayFps = measuredFps > 0 ? measuredFps : targetFps;
    const isStable = measuredFps === 0 || measuredFps >= Math.floor(targetFps * 0.85);

    return (
        <div className="fps-selector" role="group" aria-label="Selector de cuadros por segundo">
            <span
                className={`fps-selector__live ${isStable ? 'is-stable' : 'is-warn'}`}
                title="Cuadros por segundo actuales"
            >
                {displayFps} FPS
            </span>
            <div className="fps-selector__options">
                {FPS_OPTIONS.map((option) => (
                    <button
                        key={option}
                        type="button"
                        className={`fps-selector__btn ${targetFps === option ? 'is-active' : ''}`}
                        aria-pressed={targetFps === option}
                        title={FPS_TITLES[option]}
                        onClick={() => setTargetFps(option)}
                    >
                        {option}
                    </button>
                ))}
            </div>
        </div>
    );
}

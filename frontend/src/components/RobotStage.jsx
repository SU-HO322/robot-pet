import React, { Component, Suspense, lazy, useEffect, useState } from "react";
import RobotFallback3D from "./RobotFallback3D";
import "./RobotStage.css";

const RobotCanvas3D = lazy(() => import("./RobotCanvas3D"));

function detectWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onFallback?.();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export default function RobotStage({
  expression = "happy",
  reaction = null,
  focusFace = false,
  onToggleFocusFace,
  onHitPart,
  pet = null,
  speechBubble = "",
  compact = false,
  showToolbar = true,
  height = 460,
}) {
  const [webglReady, setWebglReady] = useState(() => detectWebGL());
  const [lightweightMode, setLightweightMode] = useState(false);
  const [pointerNorm, setPointerNorm] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setWebglReady(detectWebGL());
  }, []);

  const useFallback = !webglReady || lightweightMode;

  const handlePointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setPointerNorm({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  const fallbackNode = (
    <RobotFallback3D
      expression={expression}
      reaction={reaction}
      focusFace={focusFace}
      pointerNorm={pointerNorm}
      onHitPart={onHitPart}
    />
  );

  return (
    <div
      className={`robot-stage-viewport ${focusFace ? "is-zoomed" : ""}`}
      style={{ height: `${height}px` }}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setPointerNorm({ x: 0, y: 0 })}
    >
      {showToolbar && (
        <div className="stage-toolbar">
          <div className="stage-toolbar-left">
            <span className="pill-badge">
              {useFallback ? "CSS 3D • Lightweight" : "Interactive 3D • WebGL"}
            </span>
            {onToggleFocusFace && (
              <button
                type="button"
                className={`stage-control-btn ${focusFace ? "is-active" : ""}`}
                onClick={onToggleFocusFace}
                aria-pressed={focusFace}
              >
                {focusFace ? "Reset view" : "Inspect face"}
              </button>
            )}
          </div>
          <button
            type="button"
            className={`stage-control-btn ${lightweightMode ? "is-active" : ""}`}
            onClick={() => {
              setLightweightMode((prev) => {
                const next = !prev;
                if (!next) setWebglReady(detectWebGL());
                return next;
              });
            }}
            aria-pressed={lightweightMode}
          >
            {lightweightMode ? "Enable WebGL" : "Lightweight mode"}
          </button>
        </div>
      )}

      {speechBubble && (
        <div className="stage-speech-bubble" role="status" aria-live="polite">
          {speechBubble}
        </div>
      )}

      {focusFace && pet && (
        <div className="stage-hud-pills" aria-live="polite">
          <span className="pill-badge">Fuel {Math.round(pet.hunger)}%</span>
          <span className="pill-badge">Battery {Math.round(pet.energy)}%</span>
          <span className="pill-badge">Mood {Math.round(pet.mood)}%</span>
          <span className="pill-badge pill-badge-accent">{pet.expression}</span>
        </div>
      )}

      {useFallback ? (
        fallbackNode
      ) : (
        <CanvasErrorBoundary fallback={fallbackNode} onFallback={() => setWebglReady(false)}>
          <Suspense
            fallback={
              <div className="stage-loading" role="status">
                <span className="btn-spinner" />
                <span>Initializing 3D VOLT-7...</span>
              </div>
            }
          >
            <RobotCanvas3D
              expression={expression}
              reaction={reaction}
              focusFace={focusFace}
              pointerNorm={pointerNorm}
              compact={compact}
              onHitPart={onHitPart}
              onContextLost={() => setWebglReady(false)}
            />
          </Suspense>
        </CanvasErrorBoundary>
      )}
    </div>
  );
}

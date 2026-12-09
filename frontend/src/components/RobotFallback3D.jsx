import React from "react";
import "./RobotStage.css";

export default function RobotFallback3D({
  expression = "happy",
  reaction = null,
  focusFace = false,
  pointerNorm = { x: 0, y: 0 },
  onHitPart,
}) {
  const rx = (-pointerNorm.y * 8).toFixed(2);
  const ry = (pointerNorm.x * 12).toFixed(2);
  const eyeX = (pointerNorm.x * 5).toFixed(1);
  const eyeY = (pointerNorm.y * 3).toFixed(1);
  const reactionClass = reaction?.kind ? `react-${reaction.kind}` : "";

  return (
    <div
      className={`css3d-scene ${focusFace ? "is-zoomed" : ""} expr-${expression} ${reactionClass}`}
      style={{
        "--bot-rx": `${rx}deg`,
        "--bot-ry": `${ry}deg`,
        "--eye-x": `${eyeX}px`,
        "--eye-y": `${eyeY}px`,
      }}
    >
      <div className="css3d-rig">
        {/* Head */}
        <button
          type="button"
          className="css3d-head"
          onClick={() => onHitPart?.("pet")}
          aria-label="Pet VOLT-7 visor"
        >
          <span
            className="css3d-antenna"
            onClick={(e) => {
              e.stopPropagation();
              onHitPart?.("boop");
            }}
          >
            <span className="css3d-antenna-orb" />
          </span>
          <span className="css3d-ear left" />
          <span className="css3d-ear right" />
          <span className="css3d-visor">
            <span className="css3d-eyes">
              <span className="css3d-eye" />
              <span className="css3d-eye" />
            </span>
            <span className="css3d-mouth" />
          </span>
        </button>

        {/* Torso & Arms */}
        <div className="css3d-torso-row">
          <span className="css3d-arm left" />
          <button
            type="button"
            className="css3d-torso"
            onClick={() => onHitPart?.("tickle")}
            aria-label="Tickle VOLT-7 core"
          >
            <span className="css3d-core" />
          </button>
          <span className="css3d-arm right" />
        </div>

        {/* Legs & Boots */}
        <div className="css3d-legs">
          <span className="css3d-leg">
            <span className="css3d-boot" />
          </span>
          <span className="css3d-leg">
            <span className="css3d-boot" />
          </span>
        </div>
      </div>

      {/* Holographic Pedestal */}
      <div className="css3d-pedestal" aria-hidden="true">
        <div className="css3d-ring outer" />
        <div className="css3d-ring inner" />
      </div>
    </div>
  );
}

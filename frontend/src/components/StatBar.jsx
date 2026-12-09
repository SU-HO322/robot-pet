import React from "react";
import "./StatBar.css";

/**
 * Accessible Askane-tokenized telemetry StatBar (0-100).
 * Supports standard health (higher = healthier) or invertHealth (0 = optimal).
 */
export default function StatBar({ label, value = 0, invertHealth = false }) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

  let severity = "normal";
  if (invertHealth) {
    if (pct >= 85) severity = "critical";
    else if (pct >= 70) severity = "low";
  } else {
    if (pct <= 15) severity = "critical";
    else if (pct <= 30) severity = "low";
  }

  return (
    <div className={`stat-bar-item is-${severity}`}>
      <div className="stat-bar-header">
        <span className="stat-bar-label">{label}</span>
        <span className="stat-bar-values">
          {severity !== "normal" && (
            <span className="stat-bar-badge">
              {severity === "critical" ? "Critical" : "Low"}
            </span>
          )}
          <span className="stat-bar-pct">{pct}%</span>
        </span>
      </div>
      <div
        className="stat-bar-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className="stat-bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

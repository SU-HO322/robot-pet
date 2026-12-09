import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";
import RobotStage from "../components/RobotStage";
import "./LandingPage.css";

export default function LandingPage() {
  const { isAuthenticated, authenticate, pet } = useAuth();
  const navigate = useNavigate();

  const [previewReaction, setPreviewReaction] = useState(null);
  const [speechBubble, setSpeechBubble] = useState("");
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState("");

  const [healthState, setHealthState] = useState({ status: "idle", data: null, error: "" });

  const handlePreviewHit = (kind) => {
    setPreviewReaction({ kind, id: Date.now() });
    const lines = {
      pet: "*happy chirp!* Tap 'Adopt VOLT-7' or Demo login to sync telemetry!",
      boop: "*bzz-boing!* Orbital antenna calibrated!",
      tickle: "*whirrr!* Core resonance active!",
    };
    setSpeechBubble(lines[kind] || lines.pet);
  };

  const handleDemoAccess = async () => {
    setDemoError("");
    setDemoLoading(true);
    try {
      await authenticate("/api/auth/login", {
        username: "demo",
        password: "robofiesta2026",
      });
      navigate("/dashboard");
    } catch (err) {
      setDemoError(err.message || "Demo login failed.");
    } finally {
      setDemoLoading(false);
    }
  };

  const handleHealthCheck = async () => {
    setHealthState({ status: "loading", data: null, error: "" });
    try {
      const [health, lore] = await Promise.all([
        apiRequest("/api/health"),
        apiRequest("/api/lore"),
      ]);
      setHealthState({
        status: "ok",
        data: { ...health, model: lore.lore?.model_code || lore.default_name },
        error: "",
      });
    } catch (err) {
      setHealthState({
        status: "error",
        data: null,
        error: err.message || "API health probe failed.",
      });
    }
  };

  return (
    <main className="page-shell landing-page">
      {/* 2-Column Hero Glass Card */}
      <section className="glass-card hero-card">
        <div className="hero-copy">
          <span className="pill-badge pill-badge-accent">VOLT-7 &bull; 3D AI companion</span>
          <h1 className="hero-title">
            Meet <em>VOLT-7</em>, your orbital robot companion.
          </h1>
          <p className="hero-subtitle">
            Keep your interactive 3D telemetry bot fueled, charged, and entertained.
            Stats evolve in real time—even offline—while Gemini AI adapts every reply to live care.
          </p>

          {demoError && (
            <div className="feedback-banner is-error" role="alert">
              <span>{demoError}</span>
            </div>
          )}

          <div className="hero-actions">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary">
                Open command deck
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn btn-primary">
                  Adopt VOLT-7
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={demoLoading}
                  onClick={handleDemoAccess}
                >
                  {demoLoading && <span className="btn-spinner" aria-hidden="true" />}
                  {demoLoading ? "Connecting..." : "Demo login"}
                </button>
                <Link to="/login" className="btn btn-ghost">
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="hero-viewport-wrap">
          <RobotStage
            compact
            height={360}
            showToolbar={false}
            expression={pet?.expression || "happy"}
            reaction={previewReaction}
            speechBubble={speechBubble}
            onHitPart={handlePreviewHit}
          />
          <p className="hero-hint muted-text">
            Drag to orbit &bull; Scroll to zoom &bull; Click VOLT-7 to interact
          </p>
        </div>
      </section>

      {/* 3-Column Feature Card Grid */}
      <section className="feature-grid" aria-label="Platform capabilities">
        <article className="glass-card glass-card-hover feature-card">
          <span className="pill-badge">01 &bull; Telemetry</span>
          <h2>Live vitals</h2>
          <p className="muted-text">
            Real-time Hunger, Energy, and Mood meters drive VOLT-7&apos;s 3D expressions,
            blinking optics, posture tilts, and care particle reactions.
          </p>
        </article>

        <article className="glass-card glass-card-hover feature-card">
          <span className="pill-badge">02 &bull; Persistence</span>
          <h2>Offline time sync</h2>
          <p className="muted-text">
            Every stat decays smoothly from UTC timestamps in SQLite—returning hours later
            reveals your companion&apos;s true elapsed state.
          </p>
        </article>

        <article className="glass-card glass-card-hover feature-card">
          <span className="pill-badge">03 &bull; Neural link</span>
          <h2>Personal companion</h2>
          <p className="muted-text">
            Server-side Gemini AI conversation adapts tone to recent care logs, and
            status prompts zoom straight into VOLT-7&apos;s visor HUD.
          </p>
        </article>
      </section>

      {/* Interactive API Health Check Card */}
      <section className="glass-card health-card" aria-label="Backend health diagnostics">
        <div className="health-info">
          <div>
            <h2>API health check</h2>
            <p className="muted-text">
              Probe the FastAPI telemetry &amp; lore endpoints directly from the client.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={healthState.status === "loading"}
            onClick={handleHealthCheck}
          >
            {healthState.status === "loading" && <span className="btn-spinner" aria-hidden="true" />}
            {healthState.status === "loading" ? "Checking..." : "Run health probe"}
          </button>
        </div>

        {healthState.status === "ok" && healthState.data && (
          <div className="feedback-banner is-status" role="status">
            <span>
              Status: {healthState.data.status} &bull; App: {healthState.data.app} &bull; Unit: {healthState.data.model}
            </span>
          </div>
        )}
        {healthState.status === "error" && (
          <div className="feedback-banner is-error" role="alert">
            <span>{healthState.error}</span>
          </div>
        )}
      </section>
    </main>
  );
}

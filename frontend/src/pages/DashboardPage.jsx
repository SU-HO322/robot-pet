import React, { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import RobotStage from "../components/RobotStage";
import StatBar from "../components/StatBar";
import "./DashboardPage.css";

const EXPRESSION_CAPTIONS = {
  ecstatic: "Optics radiating at peak orbital joy — all telemetry cores green.",
  happy: "Balanced hover cadence and warm visor optics. Ready for Holo-Fetch.",
  neutral: "Steady telemetry cruise. Keep fuel and battery topped up.",
  hungry: "Fuel reserve running low — feed a Thermal Byte-Berry soon.",
  sleepy: "Solar battery is dimming — dock for a Solar charge.",
  sad: "Core joy dipped low — play Holo-Fetch or chat to cheer up.",
  critical: "Low-power hazard state! Immediate Byte-Berry or Solar charge needed.",
};

function computeCompanionLevel(pet, careLogs) {
  if (!pet) return { level: 1, rank: "Orbital cadet" };
  const avg = (Number(pet.hunger) + Number(pet.energy) + Number(pet.mood)) / 3;
  const bonus = Math.min(5, careLogs?.length || 0);
  const level = Math.max(1, Math.min(9, Math.floor(avg / 18) + Math.floor(bonus / 2)));
  const ranks = [
    "Orbital cadet",
    "Telemetry scout",
    "Solar courier",
    "Relay specialist",
    "Starlight ace",
  ];
  return {
    level,
    rank: ranks[Math.min(ranks.length - 1, Math.floor((level - 1) / 2))],
  };
}

export default function DashboardPage() {
  const {
    token,
    isAuthenticated,
    loadingSession,
    pet,
    careLogs,
    chatHistory,
    performCare,
    interactWithPet,
    renamePet,
    sendChatMessage,
  } = useAuth();

  const [reaction, setReaction] = useState(null);
  const [speechBubble, setSpeechBubble] = useState("");
  const [focusFace, setFocusFace] = useState(false);

  const [careBusy, setCareBusy] = useState("");
  const [careFeedback, setCareFeedback] = useState({ type: "", text: "" });
  const [interactBusy, setInteractBusy] = useState(false);

  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);

  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [aiMode, setAiMode] = useState("Server AI");
  const [optimisticMsg, setOptimisticMsg] = useState("");

  const bubbleTimerRef = useRef(null);
  const zoomTimerRef = useRef(null);
  const chatScrollRef = useRef(null);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatHistory, chatBusy, optimisticMsg]);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
      if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    };
  }, []);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (loadingSession || !pet) {
    return (
      <main className="page-shell dashboard-loading">
        <div className="glass-card loading-card" role="status">
          <span className="btn-spinner" />
          <span>Syncing VOLT-7 telemetry...</span>
        </div>
      </main>
    );
  }

  const showBubble = (text, ms = 3800) => {
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    setSpeechBubble(text);
    bubbleTimerRef.current = setTimeout(() => setSpeechBubble(""), ms);
  };

  const triggerFaceZoom = (active, autoResetMs = 0) => {
    if (zoomTimerRef.current) clearTimeout(zoomTimerRef.current);
    setFocusFace(active);
    if (active && autoResetMs > 0) {
      zoomTimerRef.current = setTimeout(() => {
        setFocusFace(false);
      }, autoResetMs);
    }
  };

  const handleCare = async (action) => {
    setCareBusy(action);
    setCareFeedback({ type: "", text: "" });
    try {
      const data = await performCare(action);
      setReaction({ kind: action, id: Date.now() });
      const labelMap = {
        feed: "Byte-Berry absorbed (+28 fuel, +6 mood).",
        charge: "Solar dock synced (+32 energy, +5 mood).",
        play: "Holo-Fetch complete (+30 mood, -14 energy).",
      };
      const msg = labelMap[action] || "Care action synced.";
      setCareFeedback({ type: "status", text: msg });
      showBubble(msg);
      if (data?.pet?.expression === "ecstatic") {
        setCareFeedback({ type: "status", text: `${msg} ${data.pet.name} is ecstatic!` });
      }
    } catch (err) {
      setCareFeedback({ type: "error", text: err.message || "Care action failed." });
    } finally {
      setCareBusy("");
    }
  };

  const handleInteract = async (kind) => {
    if (interactBusy) return;
    setInteractBusy(true);
    setReaction({ kind, id: Date.now() });
    try {
      const data = await interactWithPet(kind);
      if (data.focus_face) {
        triggerFaceZoom(true, 5000);
      }
      if (data.reaction) {
        showBubble(data.reaction, 4200);
      }
    } catch (err) {
      setCareFeedback({ type: "error", text: err.message || "Interaction failed." });
    } finally {
      setInteractBusy(false);
    }
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    const next = renameValue.trim();
    if (!next) {
      setCareFeedback({ type: "error", text: "Pet name cannot be empty." });
      return;
    }
    setRenameBusy(true);
    try {
      const data = await renamePet(next);
      setRenaming(false);
      setCareFeedback({ type: "status", text: `Renamed companion to ${data.pet.name}.` });
    } catch (err) {
      setCareFeedback({ type: "error", text: err.message || "Unable to rename pet." });
    } finally {
      setRenameBusy(false);
    }
  };

  const submitChat = async (messageText) => {
    const trimmed = messageText.trim();
    if (!trimmed || chatBusy) return;

    setChatInput("");
    setOptimisticMsg(trimmed);
    setChatBusy(true);
    setCareFeedback({ type: "", text: "" });

    try {
      const data = await sendChatMessage(trimmed);
      setAiMode(data.used_gemini ? "Gemini live" : "Offline fallback");
      if (data.focus_face) {
        triggerFaceZoom(true, 5500);
        showBubble("*optical scan* Live telemetry locked!", 4200);
      } else if (data.interaction_cue === "happy_chirp") {
        setReaction({ kind: "pet", id: Date.now() });
      }
    } catch (err) {
      setChatInput(trimmed);
      setCareFeedback({ type: "error", text: err.message || "Failed to send message." });
    } finally {
      setOptimisticMsg("");
      setChatBusy(false);
    }
  };

  const handleChatFormSubmit = (e) => {
    e.preventDefault();
    submitChat(chatInput);
  };

  const { level, rank } = computeCompanionLevel(pet, careLogs);
  const lastSyncTime = new Date(pet.last_updated).toLocaleTimeString();

  return (
    <main className="page-shell command-deck">
      {/* LEFT SIDE PANEL */}
      <aside className="deck-left">
        <section className="glass-card panel-card" aria-label="Core telemetry">
          <div className="panel-header-row">
            <div>
              <h2>Core telemetry</h2>
              <p className="muted-text panel-sub">Real-time UTC decay</p>
            </div>
            <span className="pill-badge pill-badge-accent">
              Lvl {String(level).padStart(2, "0")} &bull; {rank}
            </span>
          </div>

          <div className="telemetry-bars">
            <StatBar label="Hunger (fuel)" value={pet.hunger} />
            <StatBar label="Energy (battery)" value={pet.energy} />
            <StatBar label="Mood (core joy)" value={pet.mood} />
          </div>

          <div className="telemetry-meta">
            <span>Last synced: {lastSyncTime}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setRenameValue(pet.name);
                setRenaming((prev) => !prev);
              }}
            >
              {renaming ? "Close rename" : "Rename"}
            </button>
          </div>

          {renaming && (
            <form className="rename-inline-form" onSubmit={handleRenameSubmit}>
              <input
                type="text"
                className="text-input"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                maxLength={24}
                placeholder="New name (1–24 chars)"
                aria-label="New pet name"
                disabled={renameBusy}
                required
              />
              <button type="submit" className="btn btn-secondary btn-sm" disabled={renameBusy}>
                {renameBusy ? "Saving..." : "Save"}
              </button>
            </form>
          )}
        </section>

        <section className="glass-card panel-card" aria-label="Session telemetry log">
          <div className="panel-header-row">
            <h2>Session telemetry log</h2>
            <span className="pill-badge">{careLogs.length} events</span>
          </div>
          <ul className="telemetry-log-list">
            {careLogs.length === 0 ? (
              <li className="muted-text">No care actions recorded yet.</li>
            ) : (
              careLogs.map((log) => (
                <li key={log.id} className="telemetry-log-item">
                  <span className="log-action">{log.action}</span>
                  <span className="muted-text">
                    {new Date(log.created_at).toLocaleTimeString()} &bull; F {Math.round(log.hunger_after)}% / E{" "}
                    {Math.round(log.energy_after)}% / M {Math.round(log.mood_after)}%
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
      </aside>

      {/* CENTER 3D ROBOT STAGE */}
      <section className="glass-card deck-center" aria-label="3D robot stage">
        <div className="stage-header">
          <div className="stage-title-group">
            <h1>{pet.name}</h1>
            <span className="pill-badge">Level {String(level).padStart(2, "0")}</span>
          </div>
          <span className="pill-badge pill-badge-accent">{pet.expression}</span>
        </div>

        <div className="stage-canvas-frame">
          <RobotStage
            height={460}
            expression={pet.expression}
            reaction={reaction}
            focusFace={focusFace}
            onToggleFocusFace={() => triggerFaceZoom(!focusFace)}
            onHitPart={handleInteract}
            pet={pet}
            speechBubble={speechBubble}
          />
        </div>

        <div className="stage-interact-row" aria-label="Direct tactile controls">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={interactBusy}
            onClick={() => handleInteract("pet")}
          >
            Pet visor
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={interactBusy}
            onClick={() => handleInteract("boop")}
          >
            Boop antenna
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={interactBusy}
            onClick={() => handleInteract("tickle")}
          >
            Tickle core
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={interactBusy}
            onClick={() => handleInteract("status_scan")}
          >
            Status scan
          </button>
        </div>

        <p className="stage-caption muted-text">
          {EXPRESSION_CAPTIONS[pet.expression] || EXPRESSION_CAPTIONS.neutral}
        </p>
      </section>

      {/* RIGHT SIDE PANEL */}
      <aside className="deck-right">
        <section className="glass-card panel-card" aria-label="Care controls">
          <div className="panel-header-row">
            <h2>Care controls</h2>
            <span className="pill-badge">{careBusy ? "Syncing..." : "Ready"}</span>
          </div>

          <div className="care-buttons-grid">
            <button
              type="button"
              className="btn btn-secondary care-action-btn"
              disabled={Boolean(careBusy)}
              onClick={() => handleCare("feed")}
            >
              <span className="care-icon" aria-hidden="true">&#9889;</span>
              <span className="care-meta">
                <strong>{careBusy === "feed" ? "Feeding..." : "Feed Byte-Berry"}</strong>
                <small>+28 fuel &bull; +6 mood</small>
              </span>
            </button>

            <button
              type="button"
              className="btn btn-secondary care-action-btn"
              disabled={Boolean(careBusy)}
              onClick={() => handleCare("charge")}
            >
              <span className="care-icon" aria-hidden="true">&#128267;</span>
              <span className="care-meta">
                <strong>{careBusy === "charge" ? "Charging..." : "Solar charge"}</strong>
                <small>+32 energy &bull; +5 mood</small>
              </span>
            </button>

            <button
              type="button"
              className="btn btn-secondary care-action-btn"
              disabled={Boolean(careBusy)}
              onClick={() => handleCare("play")}
            >
              <span className="care-icon" aria-hidden="true">&#127918;</span>
              <span className="care-meta">
                <strong>{careBusy === "play" ? "Playing..." : "Play Holo-Fetch"}</strong>
                <small>+30 mood &bull; -14 energy</small>
              </span>
            </button>
          </div>

          {careFeedback.text && (
            <div
              className={`feedback-banner ${careFeedback.type === "error" ? "is-error" : "is-status"}`}
              role={careFeedback.type === "error" ? "alert" : "status"}
            >
              <span>{careFeedback.text}</span>
            </div>
          )}
        </section>

        <section className="glass-card panel-card" aria-label="Live behavior state">
          <div className="panel-header-row">
            <h2>Live behavior state</h2>
            <span className="pill-badge pill-badge-accent">{pet.expression}</span>
          </div>
          <p className="behavior-copy muted-text">
            {EXPRESSION_CAPTIONS[pet.expression] || EXPRESSION_CAPTIONS.neutral}
          </p>
        </section>

        <section className="glass-card panel-card chat-panel" aria-label="Gemini neural link chat">
          <div className="panel-header-row">
            <h2>Gemini neural link</h2>
            <span className="pill-badge">{aiMode}</span>
          </div>

          <div ref={chatScrollRef} className="chat-thread" aria-live="polite">
            {chatHistory.length === 0 && !optimisticMsg ? (
              <div className="chat-bubble is-pet">
                *chirp!* Neural link ready. Ask for a status check or say hello!
              </div>
            ) : (
              chatHistory.map((item) => (
                <div
                  key={item.id}
                  className={`chat-bubble ${item.sender === "user" ? "is-user" : "is-pet"}`}
                >
                  {item.message}
                </div>
              ))
            )}
            {optimisticMsg && <div className="chat-bubble is-user">{optimisticMsg}</div>}
            {chatBusy && (
              <div className="chat-bubble is-pet is-typing" aria-label={`${pet.name} is thinking`}>
                <span>{pet.name} is thinking</span>
                <span className="typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            )}
          </div>

          <div className="prompt-chips">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={chatBusy}
              onClick={() => submitChat("Status check! How are your sensors?")}
            >
              Status check
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={chatBusy}
              onClick={() => submitChat("How is your battery right now?")}
            >
              Battery level
            </button>
          </div>

          <form className="chat-input-row" onSubmit={handleChatFormSubmit}>
            <input
              type="text"
              className="text-input"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask for status or chat..."
              aria-label="Message to your robot pet"
              maxLength={500}
              disabled={chatBusy}
              required
            />
            <button type="submit" className="btn btn-primary" disabled={chatBusy}>
              {chatBusy && <span className="btn-spinner" aria-hidden="true" />}
              {chatBusy ? "Sending..." : "Send"}
            </button>
          </form>
        </section>
      </aside>
    </main>
  );
}

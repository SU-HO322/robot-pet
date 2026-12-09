import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./AuthPage.css";

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,24}$/;

export default function AuthPage({ mode = "login" }) {
  const isSignup = mode === "signup";
  const { authenticate, isAuthenticated, sessionError, setSessionError } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [petName, setPetName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    setError(sessionError || "");
  }, [sessionError, mode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSessionError("");

    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setError("Please enter your username.");
      return;
    }
    if (isSignup && !USERNAME_RE.test(trimmedUser)) {
      setError("Username must be 3–24 characters using letters, numbers, _ or -.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    if (isSignup && password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        await authenticate("/api/auth/signup", {
          username: trimmedUser,
          password,
          pet_name: petName.trim() || "VOLT-7",
        });
      } else {
        await authenticate("/api/auth/login", {
          username: trimmedUser,
          password,
        });
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    setSessionError("");
    setDemoLoading(true);
    try {
      await authenticate("/api/auth/login", {
        username: "demo",
        password: "robofiesta2026",
      });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(err.message || "Demo login failed.");
    } finally {
      setDemoLoading(false);
    }
  };

  const busy = submitting || demoLoading;

  return (
    <main className="page-shell auth-page">
      <section className="glass-card auth-card" aria-label={isSignup ? "Create account" : "Log in"}>
        <div className="auth-card-header">
          <span className="pill-badge pill-badge-accent">VOLT-7 telemetry access</span>
          <h1>{isSignup ? "Adopt your robot pet" : "Welcome back"}</h1>
          <p className="muted-text">
            {isSignup
              ? "Create your orbital keeper profile to initialize a persistent companion."
              : "Sign in to sync your companion's live telemetry and Gemini neural link."}
          </p>
        </div>

        <div className="auth-mode-switch" role="tablist" aria-label="Authentication mode">
          <Link
            to="/login"
            role="tab"
            aria-selected={!isSignup}
            className={`auth-mode-tab ${!isSignup ? "is-active" : ""}`}
          >
            Log in
          </Link>
          <Link
            to="/signup"
            role="tab"
            aria-selected={isSignup}
            className={`auth-mode-tab ${isSignup ? "is-active" : ""}`}
          >
            Sign up
          </Link>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label className="field-label">
            <span>Username</span>
            <input
              type="text"
              className="text-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. cyber_keeper"
              autoComplete="username"
              maxLength={24}
              disabled={busy}
              required
            />
          </label>

          <label className="field-label">
            <span>Password</span>
            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                className="text-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={isSignup ? "new-password" : "current-password"}
                maxLength={128}
                disabled={busy}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </label>

          {isSignup && (
            <label className="field-label">
              <span>Name your robot pet</span>
              <input
                type="text"
                className="text-input"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="VOLT-7"
                maxLength={24}
                disabled={busy}
              />
            </label>
          )}

          {error && (
            <div className="feedback-banner is-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
            {submitting && <span className="btn-spinner" aria-hidden="true" />}
            {submitting
              ? isSignup
                ? "Adopting..."
                : "Logging in..."
              : isSignup
              ? "Create account & adopt"
              : "Log in"}
          </button>
        </form>

        <div className="auth-demo-box">
          <div>
            <strong>Instant judge access</strong>
            <p className="muted-text">
              Demo user: <code>demo</code> / <code>robofiesta2026</code>
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={handleDemoLogin}
          >
            {demoLoading && <span className="btn-spinner" aria-hidden="true" />}
            {demoLoading ? "Connecting..." : "Demo login"}
          </button>
        </div>
      </section>
    </main>
  );
}

import React, { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "./Navbar.css";

export default function Navbar() {
  const { isAuthenticated, user, pet, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate("/");
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-left">
          <Link to="/" className="navbar-brand" onClick={() => setMenuOpen(false)}>
            <span className="navbar-orb" aria-hidden="true" />
            <span className="navbar-title">TomoGPTchi</span>
          </Link>
          <span className="pill-badge navbar-status-pill">
            <span className="status-dot" aria-hidden="true" />
            {isAuthenticated && pet ? `${pet.name} live` : "Telemetry ready"}
          </span>
        </div>

        <button
          type="button"
          className="hamburger-btn"
          aria-expanded={menuOpen}
          aria-controls="primary-nav-menu"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span className={`hamburger-line ${menuOpen ? "open" : ""}`} />
          <span className={`hamburger-line ${menuOpen ? "open" : ""}`} />
        </button>

        <nav
          id="primary-nav-menu"
          className={`navbar-links ${menuOpen ? "is-open" : ""}`}
          aria-label="Primary navigation"
        >
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}
            onClick={() => setMenuOpen(false)}
          >
            Home
          </NavLink>
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}
            onClick={() => setMenuOpen(false)}
          >
            Dashboard
          </NavLink>

          {isAuthenticated ? (
            <div className="navbar-user-group">
              <span className="pill-badge pill-badge-accent">@{user?.username}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleLogout}>
                Log out
              </button>
            </div>
          ) : (
            <div className="navbar-auth-group">
              <NavLink
                to="/login"
                className={({ isActive }) => `nav-link ${isActive ? "is-active" : ""}`}
                onClick={() => setMenuOpen(false)}
              >
                Log in
              </NavLink>
              <Link
                to="/signup"
                className="btn btn-secondary btn-sm"
                onClick={() => setMenuOpen(false)}
              >
                Sign up
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}

# TomoGPTchi

An original full-stack AI robot pet web app built for the **RoboFiesta Build Your Web Hackathon — Problem Statement 3 (PS3)**.

Meet **VOLT-7**, a palm-sized solar-telemetry companion bot recovered from Orbital Relay Station 09. Feed it Thermal Byte-Berries, recharge it on its Solar Dock, play Holo-Fetch, and chat with it via a server-side Google Gemini AI endpoint whose personality adapts in real time to its current stats and recent care history.

---

## Instant Judge Demo Account

Log in immediately using the **Demo Login** button on the sign-in page, or enter:

- **Username:** `demo`
- **Password:** `robofiesta2026`

---

## Core Features

- **User Accounts & Ownership:** Sign-up and login with PBKDF2-HMAC-SHA256 password hashing and JWT bearer auth. Each user owns a persistent robot pet stored in SQLite.
- **Original Robot Pet & SVG/Canvas Animation:** Custom-designed **VOLT-7** SVG chassis with blinking OLED eyes, expressive visor waveforms, pulsing core LED, and HTML5 Canvas particle bursts on care actions.
- **Real-Time Offline Decay:** Hunger, Energy, and Mood decay based on real elapsed time using a stored `last_updated` UTC timestamp—calculated whenever stats are fetched or updated so decay works even while logged out.
- **Interactive Care Actions:** `Feed` (Thermal Byte-Berry), `Charge` (Solar Dock), and `Play` (Holo-Fetch) persist to SQLite, log care history, and visibly update VOLT-7's expression (`ecstatic`, `happy`, `neutral`, `hungry`, `sleepy`, `sad`, `critical`).
- **Server-Side Gemini AI Chat:** `/api/chat` builds a dynamic system prompt from VOLT-7's live stats and recent care logs and calls Google Gemini (`google-genai`) on the server. API keys are never exposed to the frontend. (Includes a deterministic offline fallback if `GEMINI_API_KEY` is not set.)

---

## Modular 3-PC Architecture

Designed so 3 teammates can work in parallel with minimal merge conflicts:

| Module | Owner | Responsibility |
| :--- | :--- | :--- |
| `backend/` | PC 1 | FastAPI routes, SQLite DB, auth, and server-side Gemini integration |
| `pet_engine/` | PC 2 | Pure pet state, elapsed-time decay math, care deltas, lore, and prompt builder |
| `frontend/` | PC 3 | Responsive UI (`index.html`, `styles.css`), SVG/Canvas animations (`pet_canvas.js`), auth & chat (`auth.js`, `app.js`) |
| `tests/` | Shared | Unit tests for `pet_engine` and integration tests for `backend` API |

---

## Tech Stack

- **Backend:** Python 3.14, FastAPI, Uvicorn, Pydantic, PyJWT
- **Database:** SQLite (`data/tomogptchi.db`)
- **AI:** Google Gemini API (`google-genai`, default `gemini-3.5-flash-lite`)
- **Frontend:** Vanilla HTML5, CSS3, JavaScript, SVG + HTML5 Canvas

---

## Local Setup

1. **Clone the repository and create a virtual environment:**
   ```bash
   python -m venv .venv
   # Windows PowerShell:
   .venv\Scripts\Activate.ps1
   # macOS/Linux:
   source .venv/bin/activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add your `GEMINI_API_KEY` and a random `JWT_SECRET`.

4. **Run the server:**
   ```bash
   python main.py
   ```
   Open `http://localhost:8000` in your browser.

5. **Run tests:**
   ```bash
   pytest
   ```

---

## HTTPS Deployment Notes

TomoGPTchi serves both the API and static frontend from a single FastAPI process (`uvicorn backend.app:app --host 0.0.0.0 --port $PORT`), making it ready for HTTPS deployment on platforms like **Render**, **Railway**, or **Fly.io** without CORS issues. Set `GEMINI_API_KEY` and `JWT_SECRET` in your hosting provider's environment variables.

# TomoGPTchi Backend — Render Deployment Guide

## Environment Variables (Set on Render)
- `DATABASE_URL` — Supabase PostgreSQL connection string
- `JWT_SECRET` — Long random string for signing JWTs
- `AI_API_KEY` — Google Gemini API key
- `FRONTEND_URL` — Public HTTPS URL of your frontend (e.g. `https://tomogptchi.onrender.com`)
- `PORT` — Automatically provided by Render

## Render Web Service Settings
- **Root Directory:** `.` (repository root)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn backend.app:app --host 0.0.0.0 --port $PORT`

## Local Setup
1. Copy `backend/.env.example` to `backend/.env` and fill in your values.
2. Install dependencies: `pip install -r requirements.txt`
3. Start server: `python main.py`
4. `backend/schema.sql` runs automatically on startup and seeds `demo@tomogptchi.app` (`demo1234`).

-- TomoGPTchi PostgreSQL Schema (Supabase)
-- Applied automatically on server startup if tables do not exist.

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pets (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    hunger DOUBLE PRECISION NOT NULL DEFAULT 80.0 CHECK (hunger >= 0 AND hunger <= 100),
    energy DOUBLE PRECISION NOT NULL DEFAULT 80.0 CHECK (energy >= 0 AND energy <= 100),
    mood DOUBLE PRECISION NOT NULL DEFAULT 80.0 CHECK (mood >= 0 AND mood <= 100),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_care_action TEXT,
    last_care_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS care_log (
    id SERIAL PRIMARY KEY,
    pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    hunger_after DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    energy_after DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    mood_after DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id SERIAL PRIMARY KEY,
    pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK (sender IN ('user', 'pet')),
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

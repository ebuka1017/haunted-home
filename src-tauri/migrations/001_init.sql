-- Core tables from the spec.
CREATE TABLE kill_events (
    id            TEXT PRIMARY KEY,
    creature_id   TEXT NOT NULL,
    creature_name TEXT NOT NULL,
    weapon_id     TEXT NOT NULL,
    killed_at     TEXT NOT NULL, -- UTC, e.g. 2026-10-31T23:59:59.123Z
    display_id    TEXT NOT NULL
);
CREATE INDEX idx_kill_events_killed_at ON kill_events (killed_at);

CREATE TABLE creature_definitions (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    category        TEXT NOT NULL,
    asset_path      TEXT NOT NULL,
    behaviour       TEXT NOT NULL,
    enabled         INTEGER NOT NULL DEFAULT 1,
    is_custom       INTEGER NOT NULL DEFAULT 0,
    -- Full definition (frames, hitbox, speed, weight...) as JSON.
    definition_json TEXT NOT NULL
);

CREATE TABLE user_settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE assets (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    file_path  TEXT NOT NULL,
    asset_type TEXT NOT NULL,
    created_at TEXT NOT NULL
);

-- Additions needed for the accuracy and "total encounters" statistics.
CREATE TABLE shot_events (
    id        TEXT PRIMARY KEY,
    weapon_id TEXT NOT NULL,
    outcome   TEXT NOT NULL CHECK (outcome IN ('miss', 'hit', 'kill', 'fizzle')),
    shot_at   TEXT NOT NULL
);
CREATE INDEX idx_shot_events_shot_at ON shot_events (shot_at);

CREATE TABLE encounter_events (
    id            TEXT PRIMARY KEY,
    creature_id   TEXT NOT NULL,
    creature_name TEXT NOT NULL,
    spawned_at    TEXT NOT NULL
);

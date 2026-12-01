// Shared by the Vercel API functions: Postgres (Neon) connection, table setup and vote validation.
import { neon } from "@neondatabase/serverless";

// level id -> number of urinals or stalls (must match LEVELS in index.html and server.mjs).
// Urinal rooms: "2".."6" ("1" = old Solo room). Stall rooms (players who don't use urinals) start with "s",
// so their votes never mix with urinal votes.
export const LEVELS = { "1": 1, "2": 2, "3": 3, "4": 4, "4s": 4, "5": 5, "6": 6,
  "s2": 2, "s3": 3, "s4": 4, "s4s": 4, "s5": 5, "s6": 6 };   // "s4s" is no longer played (kept for old votes)

export const sql = neon(process.env.DATABASE_URL);

let ready;
export function ensureTable() {
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS votes (
      id         BIGSERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      player     TEXT    NOT NULL,
      level      TEXT    NOT NULL,
      occupied   TEXT    NOT NULL,   -- comma-separated, sorted, 0-based ("" = empty room)
      choice     INTEGER NOT NULL    -- 0-based; urinal #1 is closest to the door
    )`;
    await sql`CREATE INDEX IF NOT EXISTS votes_situation ON votes (level, occupied)`;
    // answer to the opening question "Do you usually use bathrooms with urinals?" (latest answer per player)
    await sql`CREATE TABLE IF NOT EXISTS players (
      player       TEXT PRIMARY KEY,
      uses_urinals TEXT NOT NULL,   -- yes | no
      answered_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  })().catch(e => { ready = undefined; throw e; });
  return ready;
}

export const URINAL_ANSWERS = ["yes", "no"];

export function parseOccupied(raw, n) {
  if (raw === "" || raw == null) return [];
  const list = String(raw).split(",").map(Number);
  if (list.some(x => !Number.isInteger(x) || x < 0 || x >= n) || new Set(list).size !== list.length) return null;
  return list.sort((a, b) => a - b);
}

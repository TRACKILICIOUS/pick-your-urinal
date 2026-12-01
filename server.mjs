// Local server for Pick Your Urinal: serves the game and stores every selection in SQLite.
// Run: node server.mjs   (then open http://localhost:5178)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { cleanText, validGroupId, validResultCode, newGroupId, MAX_MEMBERS } from "./lib/group-rules.js";

const ROOT = import.meta.dirname;
const PORT = Number(process.env.PORT) || 5178;
const HOST = process.env.HOST || "127.0.0.1";

// level id -> number of urinals (must match LEVELS in index.html)
const LEVELS = { "1": 1, "2": 2, "3": 3, "4": 4, "4s": 4, "5": 5, "6": 6,
  "s2": 2, "s3": 3, "s4": 4, "s4s": 4, "s5": 5, "s6": 6 };   // "s" = stall rooms, kept separate from urinals

fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
const db = new DatabaseSync(path.join(ROOT, "data", "votes.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS votes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    player     TEXT    NOT NULL,
    level      TEXT    NOT NULL,
    occupied   TEXT    NOT NULL,   -- comma-separated, sorted, 0-based ("" = empty room)
    choice     INTEGER NOT NULL    -- 0-based; urinal #1 is closest to the door
  );
  CREATE INDEX IF NOT EXISTS votes_situation ON votes(level, occupied);
  CREATE TABLE IF NOT EXISTS players (
    player       TEXT PRIMARY KEY,
    uses_urinals TEXT NOT NULL,   -- answer to "Do you usually use bathrooms with urinals?": yes | no
    answered_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  -- groups compare finished pick orders; every pick is still saved in votes as usual
  CREATE TABLE IF NOT EXISTS groups (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE TABLE IF NOT EXISTS group_members (
    group_id   TEXT NOT NULL REFERENCES groups(id),
    player     TEXT NOT NULL,
    name       TEXT NOT NULL,
    code       TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (group_id, player)
  );
`);
const qCounts = db.prepare("SELECT choice, COUNT(*) AS n FROM votes WHERE level = ? AND occupied = ? GROUP BY choice");
const qInsert = db.prepare("INSERT INTO votes (player, level, occupied, choice) VALUES (?, ?, ?, ?)");
const qAll = db.prepare("SELECT v.id, v.created_at, v.player, p.uses_urinals, v.level, v.occupied, v.choice FROM votes v LEFT JOIN players p USING (player) ORDER BY v.id");
const qAnswer = db.prepare("INSERT INTO players (player, uses_urinals) VALUES (?, ?) ON CONFLICT(player) DO UPDATE SET uses_urinals = excluded.uses_urinals, answered_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')");
const qAnswers = db.prepare("SELECT uses_urinals AS a, COUNT(*) AS n FROM players GROUP BY uses_urinals");
const URINAL_ANSWERS = ["yes", "no"];
const qGroup = db.prepare("SELECT id, name FROM groups WHERE id = ?");
const qGroupNew = db.prepare("INSERT INTO groups (id, name) VALUES (?, ?)");
const qMembers = db.prepare("SELECT name, code, updated_at AS updatedAt FROM group_members WHERE group_id = ? ORDER BY updated_at");
const qMemberCount = db.prepare("SELECT COUNT(*) AS n FROM group_members WHERE group_id = ?");
const qMember = db.prepare("SELECT 1 AS x FROM group_members WHERE group_id = ? AND player = ?");
const qJoin = db.prepare(`INSERT INTO group_members (group_id, player, name, code) VALUES (?, ?, ?, ?)
  ON CONFLICT(group_id, player) DO UPDATE SET name = excluded.name, code = excluded.code, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')`);
const qTotal = db.prepare("SELECT COUNT(*) AS total, COUNT(DISTINCT player) AS players FROM votes");
const qKinds = db.prepare("SELECT CASE WHEN level LIKE 's%' THEN 'stall' ELSE 'urinal' END AS k, COUNT(*) AS total, COUNT(DISTINCT player) AS players FROM votes GROUP BY k");
const qGroups = db.prepare("SELECT level, occupied, choice, COUNT(*) AS n FROM votes GROUP BY level, occupied, choice");

function parseOccupied(raw, n) {
  if (raw === "" || raw == null) return [];
  const list = String(raw).split(",").map(Number);
  if (list.some(x => !Number.isInteger(x) || x < 0 || x >= n) || new Set(list).size !== list.length) return null;
  return list.sort((a, b) => a - b);
}

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

function readBody(req, limit = 2048) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", c => { data += c; if (data.length > limit) { reject(new Error("too large")); req.destroy(); } });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon" };
const PRIVATE = /^(data|node_modules|api|lib|\.vercel|\.git)\b|\.(db|mjs|py)$|^package/i;   // never serve the database or server code

async function handle(req, res) {
  const url = new URL(req.url, "http://x");

  if (url.pathname === "/api/stats" && req.method === "GET") {
    const level = url.searchParams.get("level"), n = LEVELS[level];
    const occ = n ? parseOccupied(url.searchParams.get("occupied"), n) : null;
    if (!n || !occ) return send(res, 400, { error: "bad level or occupied" });
    const counts = {};
    for (const r of qCounts.all(level, occ.join(","))) counts[r.choice] = r.n;
    return send(res, 200, { counts });
  }

  if (url.pathname === "/api/vote" && req.method === "POST") {
    let b;
    try { b = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "bad json" }); }
    const n = LEVELS[b?.level];
    const occ = n ? parseOccupied(Array.isArray(b.occupied) ? b.occupied.join(",") : "", n) : null;
    const player = typeof b?.player === "string" ? b.player.slice(0, 64) : "";
    if (!n || !occ || !player || !Number.isInteger(b.choice) || b.choice < 0 || b.choice >= n || occ.includes(b.choice))
      return send(res, 400, { error: "invalid vote" });
    qInsert.run(player, b.level, occ.join(","), b.choice);
    return send(res, 201, { ok: true });
  }

  if (url.pathname === "/api/summary" && req.method === "GET") return send(res, 200, { ...qTotal.get(), rows: qGroups.all(), kinds: Object.fromEntries(qKinds.all().map(r => [r.k, { total: r.total, players: r.players }])), usesUrinals: Object.fromEntries(qAnswers.all().map(r => [r.a, r.n])) });

  if (url.pathname === "/api/group" && req.method === "GET") {
    const id = url.searchParams.get("id") || "";
    if (!validGroupId(id)) return send(res, 400, { error: "bad group id" });
    const g = qGroup.get(id);
    if (!g) return send(res, 404, { error: "no such group" });
    return send(res, 200, { id: g.id, name: g.name, members: qMembers.all(id) });
  }
  if (url.pathname === "/api/group" && req.method === "POST") {
    let b; try { b = JSON.parse(await readBody(req)); } catch { b = {}; }
    const id = newGroupId();
    qGroupNew.run(id, cleanText(b?.name, 40) || "Our group");
    return send(res, 201, { id });
  }
  if (url.pathname === "/api/group-join" && req.method === "POST") {
    let b; try { b = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "bad json" }); }
    const player = typeof b?.player === "string" ? b.player.slice(0, 64) : "";
    if (!validGroupId(b?.id) || !player || !validResultCode(b?.code)) return send(res, 400, { error: "invalid" });
    if (!qGroup.get(b.id)) return send(res, 404, { error: "no such group" });
    if (!qMember.get(b.id, player) && qMemberCount.get(b.id).n >= MAX_MEMBERS) return send(res, 409, { error: "group is full" });
    qJoin.run(b.id, player, cleanText(b?.name, 24) || "Anonymous", b.code);
    return send(res, 201, { ok: true });
  }

  if (url.pathname === "/api/answer" && req.method === "POST") {
    let b;
    try { b = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "bad json" }); }
    const player = typeof b?.player === "string" ? b.player.slice(0, 64) : "";
    if (!player || !URINAL_ANSWERS.includes(b?.usesUrinals)) return send(res, 400, { error: "invalid answer" });
    qAnswer.run(player, b.usesUrinals);
    return send(res, 201, { ok: true });
  }

  if ((url.pathname === "/api/export.csv" || url.pathname === "/api/export") && req.method === "GET") {
    const rows = qAll.all().map(r => [r.id, r.created_at, r.player, r.uses_urinals ?? "", r.level, `"${r.occupied}"`, r.choice].join(","));
    return send(res, 200, ["id,created_at,player,uses_urinals,level,occupied,choice", ...rows].join("\n"), "text/csv; charset=utf-8");
  }

  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, { error: "method not allowed" });

  // static files
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "") || "index.html";
  if (rel && !path.extname(rel)) rel += ".html";   // clean URLs, like Vercel (/results -> results.html)
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT + path.sep) || PRIVATE.test(rel)) return send(res, 404, "Not found", "text/plain");
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, "Not found", "text/plain");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": st.size, "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
}

http.createServer((req, res) => handle(req, res).catch(e => { console.error(e); send(res, 500, { error: "server error" }); }))
  .listen(PORT, HOST, () => console.log(`Pick Your Urinal running at http://localhost:${PORT}`));

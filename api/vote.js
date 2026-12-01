// POST /api/vote  { player, level, occupied: [..], choice }
import { sql, ensureTable, LEVELS, parseOccupied } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
  const n = LEVELS[b?.level];
  const occ = n && Array.isArray(b.occupied) ? parseOccupied(b.occupied.join(","), n) : null;
  const player = typeof b?.player === "string" ? b.player.slice(0, 64) : "";
  if (!n || !occ || !player || !Number.isInteger(b.choice) || b.choice < 0 || b.choice >= n || occ.includes(b.choice))
    return res.status(400).json({ error: "invalid vote" });
  await ensureTable();
  await sql`INSERT INTO votes (player, level, occupied, choice) VALUES (${player}, ${b.level}, ${occ.join(",")}, ${b.choice})`;
  res.status(201).json({ ok: true });
}

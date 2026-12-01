// POST /api/answer  { player, usesUrinals: "yes" | "sometimes" | "no" }  (answer to the opening question)
import { sql, ensureTable, URINAL_ANSWERS } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
  const player = typeof b?.player === "string" ? b.player.slice(0, 64) : "";
  if (!player || !URINAL_ANSWERS.includes(b?.usesUrinals)) return res.status(400).json({ error: "invalid answer" });
  await ensureTable();
  await sql`INSERT INTO players (player, uses_urinals) VALUES (${player}, ${b.usesUrinals})
            ON CONFLICT (player) DO UPDATE SET uses_urinals = EXCLUDED.uses_urinals, answered_at = now()`;
  res.status(201).json({ ok: true });
}

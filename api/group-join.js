// POST /api/group-join { id, player, name, code }  ->  adds (or updates) this player's finished game in the group
import { sql, ensureTable, cleanText, validGroupId, validResultCode, MAX_MEMBERS } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
  const player = typeof b?.player === "string" ? b.player.slice(0, 64) : "";
  const name = cleanText(b?.name, 24) || "Anonymous";
  if (!validGroupId(b?.id) || !player || !validResultCode(b?.code)) return res.status(400).json({ error: "invalid" });
  await ensureTable();
  const [g] = await sql`SELECT id FROM groups WHERE id = ${b.id}`;
  if (!g) return res.status(404).json({ error: "no such group" });
  const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM group_members WHERE group_id = ${b.id}`;
  const [mine] = await sql`SELECT 1 FROM group_members WHERE group_id = ${b.id} AND player = ${player}`;
  if (!mine && n >= MAX_MEMBERS) return res.status(409).json({ error: "group is full" });
  await sql`INSERT INTO group_members (group_id, player, name, code) VALUES (${b.id}, ${player}, ${name}, ${b.code})
            ON CONFLICT (group_id, player) DO UPDATE SET name = EXCLUDED.name, code = EXCLUDED.code, updated_at = now()`;
  res.status(201).json({ ok: true });
}

// GET /api/stats?level=4&occupied=0,3  ->  { counts: { "1": 12, "2": 40 } }
import { sql, ensureTable, LEVELS, parseOccupied } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "method not allowed" });
  const level = String(req.query.level || ""), n = LEVELS[level];
  const occ = n ? parseOccupied(req.query.occupied, n) : null;
  if (!n || !occ) return res.status(400).json({ error: "bad level or occupied" });
  await ensureTable();
  const rows = await sql`SELECT choice, COUNT(*)::int AS n FROM votes WHERE level = ${level} AND occupied = ${occ.join(",")} GROUP BY choice`;
  const counts = {};
  for (const r of rows) counts[r.choice] = r.n;
  res.status(200).json({ counts });
}

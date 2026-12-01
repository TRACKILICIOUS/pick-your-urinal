// GET /api/summary  ->  { total, players, rows: [{ level, occupied, choice, n }], kinds: { urinal|stall: { total, players } }, usesUrinals: { yes, no } }
// Aggregated counts only (no player ids), used by results.html.
import { sql, ensureTable } from "../lib/db.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "method not allowed" });
  await ensureTable();
  const [tot] = await sql`SELECT COUNT(*)::int AS total, COUNT(DISTINCT player)::int AS players FROM votes`;
  const kindRows = await sql`SELECT CASE WHEN level LIKE 's%' THEN 'stall' ELSE 'urinal' END AS k,
                                    COUNT(*)::int AS total, COUNT(DISTINCT player)::int AS players FROM votes GROUP BY 1`;
  const kinds = Object.fromEntries(kindRows.map(r => [r.k, { total: r.total, players: r.players }]));
  const rows = await sql`SELECT level, occupied, choice, COUNT(*)::int AS n FROM votes GROUP BY level, occupied, choice`;
  const answers = await sql`SELECT uses_urinals AS a, COUNT(*)::int AS n FROM players GROUP BY uses_urinals`;
  const usesUrinals = Object.fromEntries(answers.map(r => [r.a, r.n]));
  res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
  res.status(200).json({ total: tot.total, players: tot.players, rows, kinds, usesUrinals });
}

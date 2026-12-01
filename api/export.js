// GET /api/export?key=EXPORT_KEY  ->  every vote as CSV (needs the EXPORT_KEY environment variable)
import { sql, ensureTable } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.EXPORT_KEY;
  if (!key || req.query.key !== key) return res.status(403).json({ error: "forbidden" });
  await ensureTable();
  const rows = await sql`SELECT id, created_at, player, level, occupied, choice FROM votes ORDER BY id`;
  const lines = rows.map(r => [r.id, new Date(r.created_at).toISOString(), r.player, r.level, `"${r.occupied}"`, r.choice].join(","));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="urinal-votes.csv"');
  res.status(200).send(["id,created_at,player,level,occupied,choice", ...lines].join("\n"));
}

// GET /api/export?key=EXPORT_KEY  ->  every vote as CSV (needs the EXPORT_KEY environment variable)
import { sql, ensureTable } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const key = process.env.EXPORT_KEY;
  if (!key || req.query.key !== key) return res.status(403).json({ error: "forbidden" });
  await ensureTable();
  const rows = await sql`SELECT v.id, v.created_at, v.player, p.uses_urinals, v.level, v.occupied, v.choice
                          FROM votes v LEFT JOIN players p USING (player) ORDER BY v.id`;
  const lines = rows.map(r => [r.id, new Date(r.created_at).toISOString(), r.player, r.uses_urinals ?? "", r.level, `"${r.occupied}"`, r.choice].join(","));
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="urinal-votes.csv"');
  res.status(200).send(["id,created_at,player,uses_urinals,level,occupied,choice", ...lines].join("\n"));
}

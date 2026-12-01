// GET  /api/group?id=abc23xyz  ->  { id, name, members: [{ name, code, updatedAt }] }
// POST /api/group { name }     ->  { id }   (creates a group)
import { sql, ensureTable, cleanText, validGroupId, newGroupId } from "../lib/db.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  await ensureTable();
  if (req.method === "GET") {
    const id = String(req.query.id || "");
    if (!validGroupId(id)) return res.status(400).json({ error: "bad group id" });
    const [g] = await sql`SELECT id, name FROM groups WHERE id = ${id}`;
    if (!g) return res.status(404).json({ error: "no such group" });
    const members = await sql`SELECT name, code, updated_at AS "updatedAt" FROM group_members WHERE group_id = ${id} ORDER BY updated_at`;
    return res.status(200).json({ id: g.id, name: g.name, members });
  }
  if (req.method === "POST") {
    let b = req.body;
    if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
    const name = cleanText(b?.name, 40) || "Our group";
    const id = newGroupId();
    await sql`INSERT INTO groups (id, name) VALUES (${id}, ${name})`;
    return res.status(201).json({ id });
  }
  res.status(405).json({ error: "method not allowed" });
}

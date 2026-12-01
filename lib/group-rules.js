// Validation shared by the Vercel group functions and the local server (server.mjs).
import { randomBytes } from "node:crypto";

export const MAX_MEMBERS = 200;
const ID_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";   // no look-alikes (0/o, 1/l/i)

export function newGroupId(){
  return [...randomBytes(8)].map(b => ID_CHARS[b % ID_CHARS.length]).join("");
}
export const validGroupId = id => typeof id === "string" && /^[a-z0-9]{8}$/.test(id);

// trims, collapses spaces, strips control characters, caps the length
export function cleanText(s, max){
  if (typeof s !== "string") return "";
  return s.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

// a finished game's pick order, as made by encodeShare() in index.html: base64url JSON
// { v: 3, m: "u" | "s", p: "10.210....", f: "of.oof...." }
export function validResultCode(code){
  if (typeof code !== "string" || code.length > 300 || !/^[A-Za-z0-9_-]+$/.test(code)) return false;
  try {
    const d = JSON.parse(Buffer.from(code, "base64url").toString("utf8"));
    if (d.v !== 3 || (d.m !== "u" && d.m !== "s")) return false;
    const P = String(d.p).split("."), F = String(d.f).split(".");
    const rooms = d.m === "s" ? [2, 3, 4, 5, 6] : [2, 3, 4, 4, 5, 6];
    return P.length === rooms.length && F.length === rooms.length && rooms.every((n, k) =>
      P[k].length === n && F[k].length === n && new Set(P[k]).size === n &&
      [...P[k]].every(c => +c >= 0 && +c < n) && /^[orf]+$/.test(F[k]));
  } catch { return false; }
}

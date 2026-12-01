import fs from "node:fs";
import * as lame from "@breezystack/lamejs";
const [,, inp, out] = process.argv;
const b = fs.readFileSync(inp);
// parse WAV (PCM16)
let p = 12, fmt, data;
while (p < b.length) { const id = b.toString("ascii", p, p + 4), sz = b.readUInt32LE(p + 4);
  if (id === "fmt ") fmt = { ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12) };
  if (id === "data") data = b.subarray(p + 8, p + 8 + sz);
  p += 8 + sz + (sz & 1); }
const m = data.length / 2 / fmt.ch, P = fmt.sr, n = m + 2 * P, L = new Int16Array(n), R = new Int16Array(n);
for (let i = 0; i < n; i++) { const j = ((i - P) % m + m) % m; L[i] = data.readInt16LE(j * 2 * fmt.ch); R[i] = data.readInt16LE(j * 2 * fmt.ch + 2); }
const enc = new lame.Mp3Encoder(2, fmt.sr, 160), chunks = [];
for (let i = 0; i < n; i += 1152) { const c = enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152)); if (c.length) chunks.push(Buffer.from(c)); }
chunks.push(Buffer.from(enc.flush()));
fs.writeFileSync(out, Buffer.concat(chunks));
console.log("ok", n / fmt.sr, "s");

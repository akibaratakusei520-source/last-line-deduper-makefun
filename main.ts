import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir).find((n) => n.endsWith(".in")) as string;
const buf = readFileSync(inDir + "/" + name);
const n = buf.length;

// Capacity: enough slots that probing stays short even for ~1-byte lines.
let cap = 1024;
while (cap < n / 3) cap <<= 1;
const mask = cap - 1;
const tStart = new Int32Array(cap).fill(-1);
const tLen = new Int32Array(cap);
const tHash = new Int32Array(cap);

const keptStart = new Int32Array(Math.max(1024, n >> 1));
const keptLen = new Int32Array(Math.max(1024, n >> 1));
let kept = 0;
let outBytes = 0;

function hashLine(s: number, len: number): number {
  let h = (len * 2654435761) | 0;
  if (len <= 64) {
    for (let i = 0; i < len; i++) h = Math.imul(h ^ buf[s + i], 16777619);
  } else {
    // Sample spread positions; exact byte comparison resolves collisions.
    for (let k = 0; k < 64; k++) {
      const i = (k * (len - 1) / 63) | 0;
      h = Math.imul(h ^ buf[s + i], 16777619);
    }
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return h | 0;
}

function equalLine(a: number, b: number, len: number): boolean {
  for (let i = 0; i < len; i++) if (buf[a + i] !== buf[b + i]) return false;
  return true;
}

// Walk lines from the end: the first time we meet a line from behind is
// its last occurrence, which is the copy to keep.
let end = n - 1; // index of the final LF; line content ends here
while (end >= 0) {
  const nl = end === 0 ? -1 : buf.lastIndexOf(10, end - 1);
  const s = nl + 1;
  const len = end - s;
  const h = hashLine(s, len);
  let slot = h & mask;
  for (;;) {
    const ts = tStart[slot];
    if (ts === -1) {
      tStart[slot] = s;
      tLen[slot] = len;
      tHash[slot] = h;
      keptStart[kept] = s;
      keptLen[kept] = len;
      kept++;
      outBytes += len + 1;
      break;
    }
    if (tHash[slot] === h && tLen[slot] === len && equalLine(ts, s, len)) break;
    slot = (slot + 1) & mask;
  }
  end = nl;
}

const out = Buffer.allocUnsafe(outBytes);
let off = 0;
for (let i = kept - 1; i >= 0; i--) {
  const s = keptStart[i];
  const len = keptLen[i] + 1;
  buf.copy(out, off, s, s + len);
  off += len;
}
writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", out);

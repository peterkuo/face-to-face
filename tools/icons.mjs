// Minimalist anti-aliased dual-sided hinged slate icon (180, 192, 512).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function mix(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k)
  ];
}

function sdfRoundRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - hw + r;
  const dy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function sdfSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax, pay = py - ay;
  const bax = bx - ax, bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

const BG = [0x1c, 0x20, 0x24];       // Deep charcoal slate frame
const SLATE = [0xf5, 0xf2, 0xea];    // Warm ceramic ivory
const HINGE = [0x4c, 0x6f, 0x5f];    // Quiet sage hinge
const INK = [0x22, 0x26, 0x29];      // Crisp charcoal chalk/ink

mkdirSync('icons', { recursive: true });

for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = 1.25 / n;
  for (let y = 0; y < n; y++) {
    const row = y * (n * 3 + 1);
    data[row] = 0;
    const py = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;
      let col = BG;

      // Top mirrored cream slate half
      const dTop = sdfRoundRect(px, py, 0.5, 0.305, 0.33, 0.165, 0.055);
      col = mix(col, SLATE, 0.5 - dTop / aa);

      // Bottom cream slate half
      const dBot = sdfRoundRect(px, py, 0.5, 0.695, 0.33, 0.165, 0.055);
      col = mix(col, SLATE, 0.5 - dBot / aa);

      // Center sage hinge line
      const dHinge = sdfRoundRect(px, py, 0.5, 0.5, 0.36, 0.018, 0.018);
      col = mix(col, HINGE, 0.5 - dHinge / aa);

      // Bottom minimal handwritten mark + dot
      const s1 = sdfSegment(px, py, 0.30, 0.695, 0.56, 0.695) - 0.022;
      const s2 = sdfSegment(px, py, 0.64, 0.695, 0.70, 0.695) - 0.022;
      col = mix(col, INK, 0.5 - Math.min(s1, s2) / aa);

      // Top 180-degree mirrored mark + dot
      const m1 = sdfSegment(px, py, 0.44, 0.305, 0.70, 0.305) - 0.022;
      const m2 = sdfSegment(px, py, 0.30, 0.305, 0.36, 0.305) - 0.022;
      col = mix(col, HINGE, 0.5 - Math.min(m1, m2) / aa);

      const idx = row + 1 + x * 3;
      data[idx] = col[0];
      data[idx + 1] = col[1];
      data[idx + 2] = col[2];
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(n), u32(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync(`icons/app-${n}.png`, png);
}
console.log('Generated crisp face-to-face icons (180, 192, 512)');

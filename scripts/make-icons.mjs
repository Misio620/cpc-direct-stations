// 產生 App 圖示：自行繪製的加油機，不使用任何品牌商標或第三方圖庫
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
const BLUE = [18, 63, 140], WHITE = [255, 255, 255], AMBER = [255, 190, 60];
// 以下座標都以 24×24 的畫布為準
const rect = (x0, y0, x1, y1, r) => (x, y) => { const dx = Math.max(x0 + r - x, 0, x - x1 + r), dy = Math.max(y0 + r - y, 0, y - y1 + r); return x >= x0 && x <= x1 && y >= y0 && y <= y1 && dx * dx + dy * dy <= r * r; };
const line = (ax, ay, bx, by, w) => (x, y) => { const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy))); return Math.hypot(x - ax - t * vx, y - ay - t * vy) <= w / 2; };
const arc = (cx, cy, r, w, ok) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) <= w / 2 && ok(x - cx, y - cy);
const drop = (cx, cy, r) => (x, y) => { if (Math.hypot(x - cx, y - cy) <= r) return true; const top = cy - r * 2.3, base = cy - r * .43; return y > top && y < base && Math.abs(x - cx) <= r * .9 * (y - top) / (base - top); };
const shapes = [
  [WHITE, rect(6, 4.8, 13.8, 18.6, 1.4)], [WHITE, rect(5, 17.6, 14.8, 19.4, .7)],
  [AMBER, rect(7.6, 6.5, 12.2, 9.9, .6)], [BLUE, drop(9.9, 14.6, 1.35)],
  // 油管與油槍
  [WHITE, line(13.6, 11.8, 14.6, 11.8, 1.15)], [WHITE, arc(14.6, 13.3, 1.5, 1.15, (x, y) => x >= 0 && y <= 0)], [WHITE, line(16.1, 13.3, 16.1, 16, 1.15)],
  [WHITE, arc(17.35, 16, 1.25, 1.15, (x, y) => y >= 0)], [WHITE, line(18.6, 16, 18.6, 9.2, 1.15)], [WHITE, line(18.6, 9.2, 16.2, 6.3, 1.15)], [AMBER, rect(17.5, 8.8, 19.5, 11.6, .6)],
];
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), b.length + 4); return o; };
for (const n of [192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const sum = [0, 0, 0];
    for (let i = 0; i < 16; i++) {
      const px = (x + (i % 4 + .5) / 4) / n * 24 + .2, py = (y + ((i >> 2) + .5) / 4) / n * 24 + .1;
      let c = BLUE; for (const [col, hit] of shapes) if (hit(px, py)) c = col;
      for (let k = 0; k < 3; k++) sum[k] += c[k] / 16;
    }
    sum.forEach((v, k) => { raw[y * (n * 3 + 1) + 1 + x * 3 + k] = Math.round(v); });
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  writeFileSync(new URL(`../icons/icon-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

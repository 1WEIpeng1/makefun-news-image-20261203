// News-image entry for make.fun competition news-image-20261203:
// "Sum up 3 December's world news in one image".
//
// The program draws one 1024x1024 newspaper front page, procedurally and
// offline, from code and a font atlas baked into this repository (atlas.bin,
// glyph bitmaps rendered at build time from system DejaVu fonts). It writes
// the image to $MAKEFUN_OUTPUT_DIR/entry.png (or /output/entry.png).
// No network, no secrets, no time or randomness: two runs write the same
// bytes. Output contract: one PNG, at most 1 MiB, at most 1024x1024 px.
//
// Six stories from Thursday 3 December 2026, as reported that day:
//   1. Tanker hits a mine in the Strait of Hormuz and burns (IRGC navy,
//      via Reuters / Just Security Early Edition, 3 Dec 2026).
//   2. Russian strikes kill at least 25 across Ukraine; a Kyiv shopping
//      centre is hit and the German embassy damaged (BBC / morning briefs).
//   3. US Congress passes the Epstein Files Transparency Act II; the
//      Senate approves unanimously, a day after the House voted 419-4,
//      and it goes to President Trump (multiple wires, 3 Dec 2026).
//   4. Nepal declares 3,915 people missing since August's floods dead;
//      the toll nearly doubles, to 5,366 (Nepal Disaster Authority).
//   5. A migrant boat sinks off Mauritania; more than 100 feared dead.
//   6. Eisenkot's bid to unseat Netanyahu is back on track as allied
//      lawmakers break ranks over a coalition relying on Arab parties.

import { inflateSync, deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- atlas ---

// atlas.bin: zlib stream of:
//   u32 magic 0x464E5431, u32 nfonts, per font: u8 name_len + name bytes,
//   u32 nentries, per entry: u32 codepoint, u16 font_idx, u16 size_px,
//   i16 xoff, i16 yoff, u16 advance, u16 w, u16 h, u32 data_len, data bytes.
// yoff = pixels from the top of the bitmap down to the text baseline.
type Glyph = { xoff: number; yoff: number; advance: number; w: number; h: number; px: Buffer };
const FONT_SERIF_BOLD = 0;
const FONT_SANS = 1;
const FONT_SANS_BOLD = 2;

function loadAtlas(): Map<string, Glyph> {
  const raw = inflateSync(readFileSync(new URL('./atlas.bin', import.meta.url)));
  let o = 0;
  const u32 = (): number => { const v = raw.readUInt32LE(o); o += 4; return v; };
  const u16 = (): number => { const v = raw.readUInt16LE(o); o += 2; return v; };
  const i16 = (): number => { const v = raw.readInt16LE(o); o += 2; return v; };
  if (u32() !== 0x464e5431) throw new Error('atlas: bad magic');
  const nfonts = u32();
  const names: string[] = [];
  for (let i = 0; i < nfonts; i++) {
    const len = raw[o]; o += 1;
    names.push(raw.subarray(o, o + len).toString('utf8')); o += len;
  }
  const n = u32();
  const map = new Map<string, Glyph>();
  for (let i = 0; i < n; i++) {
    const cp = u32();
    const fi = u16();
    const size = u16();
    const xoff = i16();
    const yoff = i16();
    const advance = u16();
    const w = u16();
    const h = u16();
    const len = u32();
    const px = Buffer.from(raw.subarray(o, o + len));
    o += len;
    map.set(`${fi}:${size}:${cp}`, { xoff, yoff, advance, w, h, px });
  }
  void names;
  return map;
}

const ATLAS = loadAtlas();

function glyph(font: number, size: number, ch: string): Glyph {
  const g = ATLAS.get(`${font}:${size}:${ch.codePointAt(0)!}`);
  if (!g) throw new Error(`atlas: missing glyph U+${ch.codePointAt(0)!.toString(16)} font ${font} size ${size}`);
  return g;
}

// ---------------------------------------------------------------- canvas --

type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [25, 23, 19];
const RED: RGB = [166, 38, 27];
const NAVY: RGB = [30, 58, 95];
const MUTED: RGB = [107, 101, 90];
const WHITE: RGB = [255, 255, 255];

const buf = Buffer.alloc(W * H * 3);

function px(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}

function blend(x: number, y: number, c: RGB, a: number): void {
  if (a <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
  if (a >= 255) { px(x, y, c); return; }
  const i = (y * W + x) * 3;
  buf[i] = (c[0] * a + buf[i] * (255 - a)) / 255 | 0;
  buf[i + 1] = (c[1] * a + buf[i + 1] * (255 - a)) / 255 | 0;
  buf[i + 2] = (c[2] * a + buf[i + 2] * (255 - a)) / 255 | 0;
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * W + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; i += 3;
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) px(x, y, c);
    }
  }
}

// Filled polygon (scanline, even-odd). Points are [x, y] pairs.
function poly(points: Array<[number, number]>, c: RGB): void {
  let minY = H;
  let maxY = 0;
  for (const [, y] of points) { minY = Math.min(minY, Math.floor(y)); maxY = Math.max(maxY, Math.ceil(y)); }
  minY = Math.max(0, minY);
  maxY = Math.min(H - 1, maxY);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k]));
      const x1 = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let x = x0; x <= x1; x++) px(x, y, c);
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len));
  const r = w / 2;
  for (let i = 0; i <= steps; i++) {
    circle(x0 + (dx * i) / steps, y0 + (dy * i) / steps, r, c);
  }
}

function vgrad(x: number, y: number, w: number, h: number, top: RGB, bottom: RGB): void {
  for (let yy = 0; yy < h; yy++) {
    const t = h <= 1 ? 0 : yy / (h - 1);
    const c: RGB = [
      Math.round(top[0] + (bottom[0] - top[0]) * t),
      Math.round(top[1] + (bottom[1] - top[1]) * t),
      Math.round(top[2] + (bottom[2] - top[2]) * t),
    ];
    rect(x, y + yy, w, 1, c);
  }
}

// ------------------------------------------------------------------ text --

function textWidth(text: string, font: number, size: number, ls = 0): number {
  let w = 0;
  for (const ch of text) w += glyph(font, size, ch).advance + ls;
  return w - (text.length ? ls : 0);
}

function drawText(x: number, baselineY: number, text: string, font: number, size: number, c: RGB, ls = 0): number {
  let cx = x;
  for (const ch of text) {
    const g = glyph(font, size, ch);
    const gx = Math.round(cx + g.xoff);
    const gy = Math.round(baselineY - g.yoff);
    for (let yy = 0; yy < g.h; yy++) {
      for (let xx = 0; xx < g.w; xx++) {
        const a = g.px[yy * g.w + xx];
        if (a) blend(gx + xx, gy + yy, c, a);
      }
    }
    cx += g.advance + ls;
  }
  return cx;
}

function drawCentered(baselineY: number, text: string, font: number, size: number, c: RGB, ls = 0): void {
  drawText(Math.round((W - textWidth(text, font, size, ls)) / 2), baselineY, text, font, size, c, ls);
}

function wrap(text: string, font: number, size: number, maxW: number, ls = 0): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (textWidth(test, font, size, ls) <= maxW || !cur) {
      cur = test;
    } else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Draws a wrapped paragraph starting at (x, topY); returns the y just below
// the last line's descender space. Throws if it would pass maxBottom.
function para(x: number, topY: number, text: string, font: number, size: number, c: RGB, maxW: number, lh: number, maxBottom: number, ls = 0): number {
  const lines = wrap(text, font, size, maxW, ls);
  let y = topY;
  for (const line of lines) {
    const baseline = y + size;
    if (baseline + Math.ceil(size * 0.25) > maxBottom) {
      throw new Error(`layout overflow: "${line}" past ${maxBottom}`);
    }
    drawText(x, baseline, line, font, size, c, ls);
    y += lh;
  }
  return y;
}

// -------------------------------------------------------------------- png --

const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE.push(c >>> 0);
}
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    buf.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------ illustrations --

// Flat, iconic scenes drawn from rectangles, circles and polygons. Each
// takes the panel box (x, y, w, h) and paints inside it.

function drawHeroSea(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, Math.round(h * 0.55), [31, 42, 61], [214, 123, 47]);
  rect(x, y + Math.round(h * 0.55), w, h - Math.round(h * 0.55), [18, 50, 62]);
  // sea shimmer lines
  for (let i = 0; i < 5; i++) {
    const yy = y + h * (0.62 + i * 0.07);
    rect(x + w * (0.08 + i * 0.05), yy, w * (0.3 + i * 0.04), 3, [64, 110, 128]);
  }
  // tanker silhouette
  const hx = x + w * 0.08;
  const hy = y + h * 0.60;
  poly([[hx, hy], [hx + w * 0.62, hy], [hx + w * 0.58, hy + h * 0.10], [hx + w * 0.03, hy + h * 0.10]], [16, 16, 16]);
  rect(hx + w * 0.10, hy - h * 0.09, w * 0.16, h * 0.09, [166, 38, 27]); // containers
  rect(hx + w * 0.28, hy - h * 0.07, w * 0.16, h * 0.07, [216, 164, 60]);
  rect(hx + w * 0.46, hy - h * 0.12, w * 0.09, h * 0.12, [232, 228, 218]); // bridge tower
  rect(hx + w * 0.47, hy - h * 0.17, w * 0.02, h * 0.05, [232, 228, 218]);
  // explosion above the tanker: irregular flame burst, not a sun disc
  const ex = x + w * 0.38;
  const ey = y + h * 0.42;
  const spikes: Array<[number, number]> = [];
  const N = 14;
  for (let i = 0; i < N * 2; i++) {
    const a = (Math.PI * i) / N;
    const r = i % 2 === 0 ? h * 0.20 : h * 0.09;
    spikes.push([ex + Math.cos(a) * r, ey + Math.sin(a) * r * 0.8]);
  }
  poly(spikes, [200, 60, 20]);
  circle(ex - h * 0.06, ey + h * 0.01, h * 0.11, [242, 140, 30]);
  circle(ex + h * 0.05, ey - h * 0.03, h * 0.085, [242, 140, 30]);
  circle(ex, ey - h * 0.01, h * 0.06, [247, 201, 72]);
  circle(ex - h * 0.02, ey - h * 0.06, h * 0.035, [255, 230, 120]);
  // fire glow on the tanker deck under the blast
  rect(hx + w * 0.30, hy - 4, w * 0.16, 5, [242, 140, 30]);
  // smoke plume rising from the blast, one connected column
  circle(ex - h * 0.06, ey - h * 0.20, h * 0.075, [70, 70, 70]);
  circle(ex + h * 0.03, ey - h * 0.26, h * 0.085, [88, 88, 88]);
  circle(ex + h * 0.10, ey - h * 0.31, h * 0.06, [105, 105, 105]);
  circle(ex + h * 0.14, ey - h * 0.35, h * 0.045, [120, 120, 120]);
  // sea mine, lower right
  const mx = x + w * 0.84;
  const my = y + h * 0.82;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    thickLine(mx, my, mx + Math.cos(a) * 16, my + Math.sin(a) * 16, 3, [10, 10, 10]);
  }
  circle(mx, my, 11, [10, 10, 10]);
  // blast reflection on the water
  rect(x + w * 0.30, y + h * 0.72, w * 0.16, 4, [242, 140, 30]);
  rect(x + w * 0.34, y + h * 0.79, w * 0.10, 3, [247, 201, 72]);
}

function drawKyiv(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h, [216, 201, 176], [138, 122, 104]);
  // skyline
  const base = y + h;
  const builds = [0.10, 0.30, 0.18, 0.42, 0.26, 0.55, 0.34, 0.72, 0.22];
  for (let i = 0; i < builds.length; i++) {
    const bw = w / builds.length;
    const bh = h * builds[i];
    rect(x + i * bw + 2, base - bh, bw - 4, bh, [58, 54, 48]);
    // lit windows
    for (let wy = 0; wy < Math.floor(bh / 16); wy++) {
      for (let wx = 0; wx < 2; wx++) {
        if ((i * 3 + wy * 2 + wx) % 3 === 0) {
          rect(x + i * bw + 6 + wx * 10, base - bh + 8 + wy * 16, 4, 5, [247, 201, 72]);
        }
      }
    }
  }
  // smoke columns
  circle(x + w * 0.30, y + h * 0.22, 13, [120, 116, 108]);
  circle(x + w * 0.32, y + h * 0.10, 16, [140, 136, 128]);
  circle(x + w * 0.66, y + h * 0.30, 11, [120, 116, 108]);
  circle(x + w * 0.68, y + h * 0.18, 14, [140, 136, 128]);
  // fire glow at a rooftop
  circle(x + w * 0.30, y + h * 0.52, 12, [242, 140, 30]);
  circle(x + w * 0.30, y + h * 0.52, 6, [247, 201, 72]);
  // small Ukrainian flag on a rooftop
  thickLine(x + w * 0.82, y + h * 0.30, x + w * 0.82, y + h * 0.52, 2, [40, 40, 40]);
  rect(x + w * 0.82, y + h * 0.30, 22, 7, [0, 87, 183]);
  rect(x + w * 0.82, y + h * 0.37, 22, 7, [255, 215, 0]);
}

function drawCapitol(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [216, 208, 188]);
  const cx = x + w * 0.5;
  const base = y + h;
  // dome: half-disc polygon, rising above the drum
  const domePts: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI - (Math.PI * i) / 24;
    domePts.push([cx + Math.cos(a) * w * 0.16, base - h * 0.42 - Math.sin(a) * h * 0.42]);
  }
  poly(domePts, [246, 242, 232]);
  rect(cx - w * 0.16, base - h * 0.42, w * 0.32, h * 0.10, [246, 242, 232]); // drum
  thickLine(cx - w * 0.16, base - h * 0.42, cx + w * 0.16, base - h * 0.42, 2, [120, 112, 96]);
  rect(cx - 2, base - h * 0.88, 4, h * 0.22, [120, 116, 108]); // spire
  circle(cx, base - h * 0.88, 4, [120, 116, 108]);
  // columns
  for (let i = 0; i < 6; i++) {
    rect(x + w * 0.18 + i * w * 0.11, base - h * 0.32, w * 0.035, h * 0.32, [250, 248, 240]);
  }
  rect(x + w * 0.14, base - h * 0.34, w * 0.72, h * 0.03, [250, 248, 240]);
  thickLine(x + w * 0.14, base - h * 0.34, x + w * 0.86, base - h * 0.34, 2, [120, 112, 96]);
  rect(x + w * 0.10, base - h * 0.06, w * 0.80, h * 0.06, [198, 190, 174]);
  // flag
  thickLine(x + w * 0.90, y + h * 0.12, x + w * 0.90, y + h * 0.55, 2, [60, 60, 60]);
  for (let s = 0; s < 4; s++) {
    rect(x + w * 0.90, y + h * 0.12 + s * 5, 26, 3, s % 2 === 0 ? [178, 34, 52] : [255, 255, 255]);
  }
  rect(x + w * 0.90, y + h * 0.12, 11, 9, [30, 58, 95]);
}

function drawNepal(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [207, 224, 232]);
  // mountains
  poly([[x, y + h * 0.62], [x + w * 0.30, y + h * 0.10], [x + w * 0.58, y + h * 0.62]], [91, 107, 122]);
  poly([[x + w * 0.24, y + h * 0.22], [x + w * 0.30, y + h * 0.10], [x + w * 0.37, y + h * 0.24]], [255, 255, 255]);
  poly([[x + w * 0.42, y + h * 0.62], [x + w * 0.68, y + h * 0.05], [x + w * 0.95, y + h * 0.62]], [70, 84, 98]);
  poly([[x + w * 0.62, y + h * 0.20], [x + w * 0.68, y + h * 0.05], [x + w * 0.75, y + h * 0.22]], [255, 255, 255]);
  // flood water
  rect(x, y + h * 0.62, w, h * 0.38, [46, 107, 138]);
  thickLine(x + w * 0.05, y + h * 0.74, x + w * 0.35, y + h * 0.74, 3, [220, 235, 240]);
  thickLine(x + w * 0.55, y + h * 0.84, x + w * 0.92, y + h * 0.84, 3, [220, 235, 240]);
  // half-submerged house roof
  poly([[x + w * 0.40, y + h * 0.62], [x + w * 0.50, y + h * 0.50], [x + w * 0.60, y + h * 0.62]], [166, 38, 27]);
}

function drawBoat(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [217, 230, 236]);
  rect(x, y + h * 0.52, w, h * 0.48, [46, 107, 138]);
  // waves
  thickLine(x + w * 0.04, y + h * 0.66, x + w * 0.30, y + h * 0.66, 3, [220, 235, 240]);
  thickLine(x + w * 0.62, y + h * 0.80, x + w * 0.96, y + h * 0.80, 3, [220, 235, 240]);
  // boat
  const bx = x + w * 0.30;
  const by = y + h * 0.52;
  poly([[bx, by], [bx + w * 0.34, by], [bx + w * 0.29, by + h * 0.14], [bx + w * 0.05, by + h * 0.14]], [43, 43, 43]);
  thickLine(bx + w * 0.17, by, bx + w * 0.17, by - h * 0.30, 3, [43, 43, 43]);
  poly([[bx + w * 0.18, by - h * 0.28], [bx + w * 0.18, by - h * 0.02], [bx + w * 0.38, by - h * 0.02]], [240, 236, 224]);
  // lifebuoy
  const lx = x + w * 0.80;
  const ly = y + h * 0.72;
  circle(lx, ly, 13, [242, 120, 20]);
  circle(lx, ly, 7, [46, 107, 138]);
  rect(lx - 13, ly - 3, 5, 6, [255, 255, 255]);
  rect(lx + 8, ly - 3, 5, 6, [255, 255, 255]);
}

function drawBallot(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [237, 231, 216]);
  // faint stripes
  for (let i = 0; i < 4; i++) rect(x + i * (w / 4), y, w / 8, h, [226, 219, 202]);
  // ballot box
  const bx = x + w * 0.28;
  const by = y + h * 0.34;
  rect(bx, by, w * 0.44, h * 0.50, [30, 90, 168]);
  rect(bx + w * 0.06, by + h * 0.10, w * 0.32, h * 0.05, [16, 48, 92]);
  // paper slip, with a grey edge so it reads against the pale panel
  poly([[bx + w * 0.16, by - h * 0.22], [bx + w * 0.30, by - h * 0.22], [bx + w * 0.28, by + h * 0.06], [bx + w * 0.14, by + h * 0.06]], [255, 255, 255]);
  thickLine(bx + w * 0.16, by - h * 0.22, bx + w * 0.30, by - h * 0.22, 2, [150, 144, 128]);
  thickLine(bx + w * 0.30, by - h * 0.22, bx + w * 0.28, by + h * 0.06, 2, [150, 144, 128]);
  // check mark
  thickLine(bx + w * 0.10, by + h * 0.30, bx + w * 0.19, by + h * 0.40, 5, [255, 255, 255]);
  thickLine(bx + w * 0.19, by + h * 0.40, bx + w * 0.36, by + h * 0.16, 5, [255, 255, 255]);
}

// ------------------------------------------------------------------ layout --

const M = 36; // margin
const CW = W - 2 * M; // 952 content width

function storyBlock(
  x: number, y: number, w: number, illoH: number,
  draw: (x: number, y: number, w: number, h: number) => void,
  kicker: string, headline: string, body: string,
  kickerSize: number, headSize: number, headLh: number,
  bodySize: number, bodyLh: number, maxBottom: number,
): number {
  draw(x, y, w, illoH);
  let cy = y + illoH + 6 + kickerSize;
  drawText(x, cy, kicker, FONT_SANS_BOLD, kickerSize, RED);
  cy += 6;
  cy = para(x, cy, headline, FONT_SANS_BOLD, headSize, INK, w, headLh, maxBottom);
  cy += 2;
  cy = para(x, cy, body, FONT_SANS, bodySize, MUTED, w, bodyLh, maxBottom);
  return cy;
}

function main(): void {
  rect(0, 0, W, H, PAPER);

  // ---- masthead ----
  rect(M, 24, CW, 3, INK);
  rect(M, 30, CW, 1, INK);
  drawCentered(100, 'THE WORLD IN ONE DAY', FONT_SERIF_BOLD, 64, INK);
  drawCentered(136, 'THURSDAY · 3 DECEMBER 2026', FONT_SANS_BOLD, 30, INK, 5);
  rect(M, 150, CW, 1, INK);
  rect(M, 154, CW, 3, INK);

  // ---- hero: Strait of Hormuz tanker ----
  const hy = 168;
  const hh = 318; // hero block height, ends 486
  drawHeroSea(M, hy, 500, hh);
  const tx = M + 520;
  const tw = W - M - tx; // 432
  drawText(tx, hy + 20, 'MIDDLE EAST — WAR AT SEA', FONT_SANS_BOLD, 20, RED);
  let cy = para(tx, hy + 36, 'Mine blast sets tanker ablaze in Hormuz Strait',
    FONT_SERIF_BOLD, 46, INK, tw, 52, hy + hh);
  cy += 10;
  para(tx, cy, "Iran's Guard says the tanker took a southern route it calls unauthorised, under US air cover.",
    FONT_SANS, 24, INK, tw, 30, hy + hh);

  // ---- divider ----
  rect(M, 502, CW, 1, INK);

  // ---- row 2: Ukraine + Epstein ----
  const r2y = 518;
  const r2b = 760;
  storyBlock(M, r2y, 466, 90, drawKyiv,
    'EUROPE — WAR IN UKRAINE',
    'Russian strikes kill at least 25 across Ukraine',
    'A Kyiv shopping centre is hit, killing four; the German embassy is damaged.',
    18, 28, 32, 22, 25, r2b);
  storyBlock(M + 486, r2y, 466, 90, drawCapitol,
    'UNITED STATES',
    'Congress passes Epstein files bill',
    "Senate approves unanimously after the House's 419–4 vote; Trump next.",
    18, 28, 32, 22, 25, r2b);

  // ---- row 3: Nepal + Mauritania + Israel ----
  const r3y = 772;
  const r3b = 976;
  storyBlock(M, r3y, 304, 70, drawNepal,
    'ASIA — DISASTER',
    'Nepal declares 3,915 missing dead',
    'August floods toll: 5,366 dead.',
    17, 24, 29, 18, 22, r3b);
  storyBlock(M + 324, r3y, 304, 70, drawBoat,
    'AFRICA — MIGRATION',
    'Migrant boat sinks; 100 feared dead',
    'Off Mauritania, more than 100 feared drowned.',
    17, 24, 29, 18, 22, r3b);
  storyBlock(M + 648, r3y, 304, 70, drawBallot,
    'ISRAEL — POLITICS',
    'Eisenkot bid to oust Netanyahu revives',
    'Allied MPs break ranks over an Arab-party coalition.',
    17, 24, 29, 18, 22, r3b);

  // ---- footer ----
  rect(M, 984, CW, 1, INK);
  drawCentered(1008, 'Six stories from Thursday, 3 December 2026 — as reported that day.', FONT_SANS, 18, MUTED);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG();
  writeFileSync(join(outDir, 'entry.png'), png);
  if (png.length > 1048576) throw new Error(`entry.png ${png.length} bytes exceeds 1 MiB`);
  console.log(`wrote entry.png ${png.length} bytes 1024x1024`);
}

main();

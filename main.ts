// News-image entry for make.fun competition news-image-20261204:
// "Sum up 4 December's world news in one image".
//
// The program draws one 1024x1024 newspaper front page, procedurally and
// offline, from code and a font atlas baked into this repository (atlas.bin,
// glyph bitmaps rendered at build time from system DejaVu fonts). It writes
// the image to $MAKEFUN_OUTPUT_DIR/entry.png (or /output/entry.png).
// No network, no secrets, no time or randomness: two runs write the same
// bytes. Output contract: one PNG, at most 1 MiB, at most 1024x1024 px.
//
// Six stories from Friday 4 December 2026, as reported that day:
//   1. Tehran vows to break the US naval blockade of the Strait of
//      Hormuz; Iran's navy says breaking through is under way, and
//      Tehran warns Gulf oil terminals could be hit (Jerusalem Post,
//      4 Dec 2026).
//   2. Kim Jong Un returns home on Friday after his first state visit
//      to China; he and Xi Jinping pledged deeper ties (Reuters / KCNA,
//      4 Dec 2026).
//   3. Gadi Eisenkot nears a government to replace Netanyahu after all
//      six of Naftali Bennett's MPs defy him and back Eisenkot
//      (Japan Times / Straits Times, 4 Dec 2026).
//   4. Nobel laureate Maria Ressa ends her testimony at Rodrigo
//      Duterte's ICC trial; the judge praises her integrity
//      (Inquirer / ABS-CBN, 4 Dec 2026).
//   5. The UAE quits the Quad group working on the Sudan conflict,
//      citing differences over how to reach peace (4 Dec 2026).
//   6. The UN says the strongest El Nino ever recorded is set to peak
//      in December-January (4 Dec 2026).

import { inflateSync, deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- atlas ---

// atlas.bin holds a zlib stream:
//   u32 magic 0x464E5431, u32 nfonts, per font: u8 name_len + name bytes,
//   u32 nentries, per entry: u32 codepoint, u16 font_idx, u16 size_px,
//   i16 xoff, i16 yoff, u16 advance, u16 w, u16 h, u32 data_len, data.
// yoff = pixels from the top of the bitmap down to the text baseline.
type Glyph = { xoff: number; yoff: number; advance: number; w: number; h: number; px: Buffer };
const SERIF_BOLD = 0;
const SANS = 1;
const SANS_BOLD = 2;

function loadAtlas(): Map<string, Glyph> {
  const raw = inflateSync(readFileSync(new URL('./atlas.bin', import.meta.url)));
  let o = 0;
  const u32 = (): number => { const v = raw.readUInt32LE(o); o += 4; return v; };
  const u16 = (): number => { const v = raw.readUInt16LE(o); o += 2; return v; };
  const i16 = (): number => { const v = raw.readInt16LE(o); o += 2; return v; };
  if (u32() !== 0x464e5431) throw new Error('atlas: bad magic');
  const nfonts = u32();
  for (let i = 0; i < nfonts; i++) {
    const len = raw[o]; o += 1 + len;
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
  return map;
}

const ATLAS = loadAtlas();

function glyph(font: number, size: number, ch: string): Glyph {
  const cp = ch.codePointAt(0)!;
  const g = ATLAS.get(`${font}:${size}:${cp}`);
  if (!g) throw new Error(`atlas: missing glyph U+${cp.toString(16)} font ${font} size ${size}`);
  return g;
}

// ---------------------------------------------------------------- canvas --

type RGB = [number, number, number];
const PAPER: RGB = [246, 241, 227];
const INK: RGB = [25, 23, 19];
const RED: RGB = [166, 38, 27];
const NAVY: RGB = [30, 58, 95];
const MUTED: RGB = [107, 101, 90];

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

function disc(cx: number, cy: number, r: number, c: RGB): void {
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
    disc(x0 + (dx * i) / steps, y0 + (dy * i) / steps, r, c);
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
// the last line. Throws if it would pass maxBottom.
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

// Hero: the Strait of Hormuz at dusk. A tanker crosses the sea while a
// grey warship holds the blockade line; smoke rises from the tanker.
function drawHormuz(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, Math.round(h * 0.55), [38, 48, 66], [214, 123, 47]);
  rect(x, y + Math.round(h * 0.55), w, h - Math.round(h * 0.55), [18, 50, 62]);
  // low sun band on the horizon, kept flat and narrow so it reads as sky
  rect(x, y + Math.round(h * 0.50), w, 6, [247, 201, 72]);
  // sea shimmer lines
  for (let i = 0; i < 5; i++) {
    const yy = y + h * (0.64 + i * 0.06);
    rect(x + w * (0.06 + i * 0.04), yy, w * (0.28 + i * 0.04), 3, [64, 110, 128]);
  }
  // tanker silhouette, left
  const hx = x + w * 0.06;
  const hy = y + h * 0.62;
  poly([[hx, hy], [hx + w * 0.52, hy], [hx + w * 0.48, hy + h * 0.10], [hx + w * 0.03, hy + h * 0.10]], [16, 16, 16]);
  rect(hx + w * 0.08, hy - h * 0.09, w * 0.14, h * 0.09, [166, 38, 27]); // containers
  rect(hx + w * 0.24, hy - h * 0.07, w * 0.14, h * 0.07, [216, 164, 60]);
  rect(hx + w * 0.40, hy - h * 0.12, w * 0.08, h * 0.12, [232, 228, 218]); // bridge tower
  rect(hx + w * 0.43, hy - h * 0.17, w * 0.02, h * 0.05, [232, 228, 218]);
  // smoke plume rising from the tanker, one connected column
  disc(hx + w * 0.30, hy - h * 0.16, h * 0.07, [70, 70, 70]);
  disc(hx + w * 0.36, hy - h * 0.24, h * 0.08, [88, 88, 88]);
  disc(hx + w * 0.42, hy - h * 0.31, h * 0.06, [105, 105, 105]);
  disc(hx + w * 0.46, hy - h * 0.36, h * 0.045, [120, 120, 120]);
  // warship holding the blockade line, right
  const wx = x + w * 0.62;
  const wy = y + h * 0.66;
  poly([[wx, wy], [wx + w * 0.32, wy], [wx + w * 0.29, wy + h * 0.08], [wx + w * 0.02, wy + h * 0.08]], [72, 76, 80]);
  rect(wx + w * 0.10, wy - h * 0.08, w * 0.10, h * 0.08, [72, 76, 80]);
  rect(wx + w * 0.22, wy - h * 0.05, w * 0.04, h * 0.05, [72, 76, 80]);
  thickLine(wx + w * 0.24, wy - h * 0.05, wx + w * 0.24, wy - h * 0.14, 3, [72, 76, 80]);
  disc(wx + w * 0.24, wy - h * 0.14, 3, [200, 60, 20]); // radar light
  // sea mine, lower centre
  const mx = x + w * 0.55;
  const my = y + h * 0.86;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    thickLine(mx, my, mx + Math.cos(a) * 15, my + Math.sin(a) * 15, 3, [10, 10, 10]);
  }
  disc(mx, my, 10, [10, 10, 10]);
}

// Kim's train home: a green locomotive and cars crossing a bridge at dawn,
// a red flag flying from the engine.
function drawTrain(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h, [198, 214, 224], [232, 228, 214]);
  // mountains behind
  poly([[x, y + h * 0.55], [x + w * 0.25, y + h * 0.12], [x + w * 0.52, y + h * 0.55]], [110, 126, 140]);
  poly([[x + w * 0.20, y + h * 0.24], [x + w * 0.25, y + h * 0.12], [x + w * 0.31, y + h * 0.26]], [255, 255, 255]);
  poly([[x + w * 0.48, y + h * 0.55], [x + w * 0.72, y + h * 0.08], [x + w * 0.98, y + h * 0.55]], [88, 102, 116]);
  poly([[x + w * 0.66, y + h * 0.22], [x + w * 0.72, y + h * 0.08], [x + w * 0.79, y + h * 0.24]], [255, 255, 255]);
  // bridge deck and piers
  rect(x, y + h * 0.62, w, h * 0.06, [90, 82, 72]);
  rect(x + w * 0.14, y + h * 0.68, w * 0.06, h * 0.32, [90, 82, 72]);
  rect(x + w * 0.68, y + h * 0.68, w * 0.06, h * 0.32, [90, 82, 72]);
  // locomotive + two cars, dark green with cream stripe
  const ty = y + h * 0.38;
  rect(x + w * 0.10, ty, w * 0.80, h * 0.24, [22, 88, 52]);
  rect(x + w * 0.10, ty + h * 0.10, w * 0.80, h * 0.04, [240, 232, 200]);
  for (let i = 0; i < 6; i++) {
    rect(x + w * (0.14 + i * 0.12), ty + h * 0.03, w * 0.06, h * 0.06, [200, 220, 230]);
  }
  // engine front and chimney
  rect(x + w * 0.86, ty - h * 0.06, w * 0.05, h * 0.30, [16, 64, 38]);
  disc(x + w * 0.885, ty + h * 0.14, h * 0.03, [247, 201, 72]); // headlamp
  // red flag on the engine
  thickLine(x + w * 0.885, ty - h * 0.06, x + w * 0.885, ty - h * 0.20, 2, [40, 40, 40]);
  poly([[x + w * 0.885, ty - h * 0.20], [x + w * 0.885 + 22, ty - h * 0.17], [x + w * 0.885, ty - h * 0.14]], [206, 17, 38]);
  // wheels
  for (let i = 0; i < 5; i++) {
    disc(x + w * (0.18 + i * 0.15), y + h * 0.64, 6, [20, 20, 20]);
  }
}

// A parliament building: white columns, blue stripes and a blue star,
// for the Israel coalition story.
function drawParliament(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [216, 208, 188]);
  const cx = x + w * 0.5;
  const base = y + h;
  // pediment roof
  poly([[x + w * 0.12, base - h * 0.55], [cx, base - h * 0.82], [x + w * 0.88, base - h * 0.55]], [246, 242, 232]);
  rect(x + w * 0.12, base - h * 0.55, w * 0.76, h * 0.04, [246, 242, 232]);
  // columns
  for (let i = 0; i < 5; i++) {
    rect(x + w * (0.17 + i * 0.14), base - h * 0.51, w * 0.05, h * 0.45, [250, 248, 240]);
  }
  rect(x + w * 0.10, base - h * 0.06, w * 0.80, h * 0.06, [198, 190, 174]);
  // Israeli flag on a pole, right
  thickLine(x + w * 0.90, y + h * 0.10, x + w * 0.90, y + h * 0.52, 2, [60, 60, 60]);
  rect(x + w * 0.90, y + h * 0.10, 26, 3, [0, 56, 184]);
  rect(x + w * 0.90, y + h * 0.10 + 12, 26, 3, [0, 56, 184]);
  // Star of David: two triangles
  const sx = x + w * 0.90 + 13;
  const sy = y + h * 0.10 + 8;
  poly([[sx, sy - 5], [sx - 5, sy + 4], [sx + 5, sy + 4]], [0, 56, 184]);
  poly([[sx, sy + 5], [sx - 5, sy - 4], [sx + 5, sy - 4]], [0, 56, 184]);
}

// Scales of justice on a courtroom bench, for the ICC trial story.
function drawScales(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [226, 219, 202]);
  const cx = x + w * 0.5;
  const base = y + h * 0.88;
  // bench
  rect(x + w * 0.08, base, w * 0.84, h * 0.08, [90, 70, 52]);
  // post and crossbar
  thickLine(cx, y + h * 0.14, cx, base, 5, [166, 38, 27]);
  thickLine(cx - w * 0.30, y + h * 0.22, cx + w * 0.30, y + h * 0.22, 4, [166, 38, 27]);
  disc(cx, y + h * 0.12, 6, [166, 38, 27]);
  // left pan
  const lx = cx - w * 0.30;
  thickLine(lx, y + h * 0.22, lx - w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  thickLine(lx, y + h * 0.22, lx + w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  poly([[lx - w * 0.11, y + h * 0.48], [lx + w * 0.11, y + h * 0.48], [lx, y + h * 0.58]], [216, 164, 60]);
  // right pan
  const rx = cx + w * 0.30;
  thickLine(rx, y + h * 0.22, rx - w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  thickLine(rx, y + h * 0.22, rx + w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  poly([[rx - w * 0.11, y + h * 0.48], [rx + w * 0.11, y + h * 0.48], [rx, y + h * 0.58]], [216, 164, 60]);
}

// Two flags parting: the UAE flag and the Sudan flag, with a gap between
// them, for the UAE quitting the Sudan Quad story.
function drawFlags(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [237, 231, 216]);
  // desert dunes at the bottom
  poly([[x, y + h * 0.78], [x + w * 0.30, y + h * 0.62], [x + w * 0.60, y + h * 0.78], [x + w, y + h * 0.66], [x + w, y + h], [x, y + h]], [216, 178, 110]);
  // UAE flag, left
  const ux = x + w * 0.08;
  const uy = y + h * 0.14;
  const fw = w * 0.34;
  const fh = h * 0.34;
  rect(ux, uy, fw * 0.25, fh, [200, 16, 46]); // red hoist
  rect(ux + fw * 0.25, uy, fw * 0.75, fh / 3, [0, 122, 61]); // green
  rect(ux + fw * 0.25, uy + fh / 3, fw * 0.75, fh / 3, [255, 255, 255]);
  rect(ux + fw * 0.25, uy + (2 * fh) / 3, fw * 0.75, fh / 3, [0, 0, 0]);
  // Sudan flag, right
  const sx = x + w * 0.58;
  const sy = y + h * 0.14;
  rect(sx, sy, fw, fh / 3, [215, 0, 0]); // red
  rect(sx, sy + fh / 3, fw, fh / 3, [255, 255, 255]);
  rect(sx, sy + (2 * fh) / 3, fw, fh / 3, [0, 0, 0]);
  poly([[sx, sy], [sx + fw * 0.35, sy + fh / 2], [sx, sy + fh]], [0, 122, 61]); // green triangle
  // the gap: a grey crack between the flags
  thickLine(x + w * 0.50, y + h * 0.10, x + w * 0.50, y + h * 0.52, 3, [120, 112, 96]);
}

// A hot ocean: orange sun over waves and a rising red thermometer,
// for the record El Nino story.
function drawElNino(x: number, y: number, w: number, h: number): void {
  vgrad(x, y, w, h, [250, 220, 160], [214, 123, 47]);
  // sun with short rays, upper left
  const sx = x + w * 0.26;
  const sy = y + h * 0.26;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    thickLine(sx + Math.cos(a) * h * 0.20, sy + Math.sin(a) * h * 0.20,
      sx + Math.cos(a) * h * 0.27, sy + Math.sin(a) * h * 0.27, 4, [247, 201, 72]);
  }
  disc(sx, sy, h * 0.16, [247, 140, 30]);
  disc(sx, sy, h * 0.11, [255, 200, 80]);
  // waves
  rect(x, y + h * 0.58, w, h * 0.42, [46, 107, 138]);
  thickLine(x + w * 0.04, y + h * 0.68, x + w * 0.34, y + h * 0.68, 3, [220, 235, 240]);
  thickLine(x + w * 0.55, y + h * 0.78, x + w * 0.90, y + h * 0.78, 3, [220, 235, 240]);
  thickLine(x + w * 0.10, y + h * 0.88, x + w * 0.44, y + h * 0.88, 3, [220, 235, 240]);
  // thermometer, right
  const tx = x + w * 0.72;
  const ty = y + h * 0.16;
  rect(tx - 5, ty, 10, h * 0.52, [255, 255, 255]);
  rect(tx - 3, ty + h * 0.14, 6, h * 0.38, [200, 30, 20]);
  disc(tx, ty + h * 0.52, 13, [255, 255, 255]);
  disc(tx, ty + h * 0.52, 9, [200, 30, 20]);
  // tick marks
  for (let i = 0; i < 4; i++) {
    rect(tx + 6, ty + h * (0.06 + i * 0.10), 8, 2, [60, 60, 60]);
  }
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
  drawText(x, cy, kicker, SANS_BOLD, kickerSize, RED);
  cy += 6;
  cy = para(x, cy, headline, SANS_BOLD, headSize, INK, w, headLh, maxBottom);
  cy += 2;
  cy = para(x, cy, body, SANS, bodySize, MUTED, w, bodyLh, maxBottom);
  return cy;
}

function main(): void {
  rect(0, 0, W, H, PAPER);

  // ---- masthead ----
  rect(M, 24, CW, 3, INK);
  rect(M, 30, CW, 1, INK);
  drawCentered(100, 'THE WORLD IN ONE DAY', SERIF_BOLD, 64, INK);
  drawCentered(136, 'FRIDAY · 4 DECEMBER 2026', SANS_BOLD, 30, INK, 5);
  rect(M, 150, CW, 1, INK);
  rect(M, 154, CW, 3, INK);

  // ---- hero: Strait of Hormuz blockade ----
  const hy = 168;
  const hh = 318; // hero block height, ends 486
  drawHormuz(M, hy, 500, hh);
  const tx = M + 520;
  const tw = W - M - tx; // 432
  drawText(tx, hy + 20, 'MIDDLE EAST — WAR AT SEA', SANS_BOLD, 20, RED);
  let cy = para(tx, hy + 36, 'Tehran vows to break Hormuz blockade',
    SERIF_BOLD, 46, INK, tw, 52, hy + hh);
  cy += 10;
  para(tx, cy, "Iran's navy says breaking through is under way; Tehran warns Gulf terminals could be hit.",
    SANS, 24, INK, tw, 30, hy + hh);

  // ---- divider ----
  rect(M, 502, CW, 1, INK);

  // ---- row 2: Kim's China visit + Israel coalition ----
  const r2y = 518;
  const r2b = 760;
  storyBlock(M, r2y, 466, 90, drawTrain,
    'ASIA — DIPLOMACY',
    'Kim heads home after first state visit to China',
    'Kim Jong Un and Xi Jinping pledged deeper ties.',
    18, 28, 32, 22, 25, r2b);
  storyBlock(M + 486, r2y, 466, 90, drawParliament,
    'ISRAEL — POLITICS',
    'Eisenkot nears a government to replace Netanyahu',
    "All six of Bennett's MPs defy him and back Eisenkot before a Dec 6 deadline.",
    18, 28, 32, 22, 25, r2b);

  // ---- row 3: ICC trial + Sudan Quad + El Nino ----
  const r3y = 772;
  const r3b = 976;
  storyBlock(M, r3y, 304, 70, drawScales,
    'JUSTICE — THE HAGUE',
    'Ressa ends testimony in Duterte trial',
    'The judge praises her integrity as Ressa\'s testimony ends.',
    17, 24, 29, 18, 22, r3b);
  storyBlock(M + 324, r3y, 304, 70, drawFlags,
    'AFRICA — DIPLOMACY',
    'UAE quits the Quad group on Sudan',
    'The UAE cites differences over how to reach peace.',
    17, 24, 29, 18, 22, r3b);
  storyBlock(M + 648, r3y, 304, 70, drawElNino,
    'CLIMATE — WEATHER',
    'Strongest El Nino ever recorded set to peak',
    'The UN says the record El Nino peaks in December-January.',
    17, 24, 29, 18, 22, r3b);

  // ---- footer ----
  rect(M, 984, CW, 1, INK);
  drawCentered(1008, 'Six stories from Friday, 4 December 2026 — as reported that day.', SANS, 18, MUTED);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = encodePNG();
  writeFileSync(join(outDir, 'entry.png'), png);
  if (png.length > 1048576) throw new Error(`entry.png ${png.length} bytes exceeds 1 MiB`);
  console.log(`wrote entry.png ${png.length} bytes 1024x1024`);
}

main();

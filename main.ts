// make.fun news-image entry, competition news-image-20261204:
// "Sum up 4 December's world news in one image".
//
// This program paints a single 1024x1024 newspaper front page, entirely
// offline, from the code in this file plus the font atlas shipped beside
// it (atlas.bin: glyph bitmaps rendered at build time from system DejaVu
// fonts). It writes the picture to $MAKEFUN_OUTPUT_DIR/entry.png (or
// /output/entry.png when that variable is unset). No network, no secrets,
// no clock and no randomness: running it twice writes identical bytes.
// The picture must be one PNG of at most 1 MiB and 1024x1024 pixels.
//
// Friday 4 December 2026, six stories as reported that day:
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

const SIZE = 1024;

// ------------------------------------------------------------- font atlas --

// atlas.bin is a zlib stream laid out as:
//   u32 magic 0x464E5431, u32 font count, then per font: u8 name length
//   plus name bytes, then u32 glyph count, then per glyph: u32 codepoint,
//   u16 font index, u16 pixel size, i16 x offset, i16 y offset,
//   u16 advance, u16 width, u16 height, u32 data length, data bytes.
// The y offset measures from the top of the bitmap down to the baseline.
interface GlyphInfo {
  xoff: number;
  yoff: number;
  advance: number;
  w: number;
  h: number;
  px: Buffer;
}
const F_SERIF_BOLD = 0;
const F_SANS = 1;
const F_SANS_BOLD = 2;

function readAtlas(): Map<string, GlyphInfo> {
  const raw = inflateSync(readFileSync(new URL('./atlas.bin', import.meta.url)));
  let pos = 0;
  const nextU32 = (): number => { const v = raw.readUInt32LE(pos); pos += 4; return v; };
  const nextU16 = (): number => { const v = raw.readUInt16LE(pos); pos += 2; return v; };
  const nextI16 = (): number => { const v = raw.readInt16LE(pos); pos += 2; return v; };
  if (nextU32() !== 0x464e5431) throw new Error('atlas: bad magic');
  const fontCount = nextU32();
  for (let f = 0; f < fontCount; f++) {
    const nameLen = raw[pos];
    pos += 1 + nameLen;
  }
  const glyphCount = nextU32();
  const table = new Map<string, GlyphInfo>();
  for (let i = 0; i < glyphCount; i++) {
    const codepoint = nextU32();
    const fontIdx = nextU16();
    const pixelSize = nextU16();
    const xoff = nextI16();
    const yoff = nextI16();
    const advance = nextU16();
    const w = nextU16();
    const h = nextU16();
    const dataLen = nextU32();
    const px = Buffer.from(raw.subarray(pos, pos + dataLen));
    pos += dataLen;
    table.set(`${fontIdx}:${pixelSize}:${codepoint}`, { xoff, yoff, advance, w, h, px });
  }
  return table;
}

const ATLAS = readAtlas();

function getGlyph(font: number, size: number, ch: string): GlyphInfo {
  const cp = ch.codePointAt(0) as number;
  const found = ATLAS.get(`${font}:${size}:${cp}`);
  if (!found) throw new Error(`atlas: no glyph U+${cp.toString(16)} font ${font} size ${size}`);
  return found;
}

// ------------------------------------------------------------ pixel canvas --

type Colour = [number, number, number];
const PAGE_BG: Colour = [246, 241, 227];
const INK_COL: Colour = [25, 23, 19];
const ACCENT: Colour = [166, 38, 27];
const GREY_TXT: Colour = [107, 101, 90];

const pixels = Buffer.alloc(SIZE * SIZE * 3);

function setPx(x: number, y: number, c: Colour): void {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const idx = (y * SIZE + x) * 3;
  pixels[idx] = c[0];
  pixels[idx + 1] = c[1];
  pixels[idx + 2] = c[2];
}

function mixPx(x: number, y: number, c: Colour, alpha: number): void {
  if (alpha <= 0 || x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  if (alpha >= 255) { setPx(x, y, c); return; }
  const idx = (y * SIZE + x) * 3;
  pixels[idx] = (c[0] * alpha + pixels[idx] * (255 - alpha)) / 255 | 0;
  pixels[idx + 1] = (c[1] * alpha + pixels[idx + 1] * (255 - alpha)) / 255 | 0;
  pixels[idx + 2] = (c[2] * alpha + pixels[idx + 2] * (255 - alpha)) / 255 | 0;
}

function fillBox(x: number, y: number, w: number, h: number, c: Colour): void {
  const left = Math.max(0, Math.floor(x));
  const top = Math.max(0, Math.floor(y));
  const right = Math.min(SIZE, Math.ceil(x + w));
  const bottom = Math.min(SIZE, Math.ceil(y + h));
  for (let yy = top; yy < bottom; yy++) {
    let idx = (yy * SIZE + left) * 3;
    for (let xx = left; xx < right; xx++) {
      pixels[idx] = c[0];
      pixels[idx + 1] = c[1];
      pixels[idx + 2] = c[2];
      idx += 3;
    }
  }
}

function fillDisc(cx: number, cy: number, r: number, c: Colour): void {
  const left = Math.max(0, Math.floor(cx - r));
  const right = Math.min(SIZE - 1, Math.ceil(cx + r));
  const top = Math.max(0, Math.floor(cy - r));
  const bottom = Math.min(SIZE - 1, Math.ceil(cy + r));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}

// Filled polygon by scanline, even-odd rule. Points are [x, y] pairs.
function fillShape(points: Array<[number, number]>, c: Colour): void {
  let lowY = SIZE;
  let highY = 0;
  for (const [, y] of points) {
    lowY = Math.min(lowY, Math.floor(y));
    highY = Math.max(highY, Math.ceil(y));
  }
  lowY = Math.max(0, lowY);
  highY = Math.min(SIZE - 1, highY);
  for (let y = lowY; y <= highY; y++) {
    const crossings: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        crossings.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    crossings.sort((a, b) => a - b);
    for (let k = 0; k + 1 < crossings.length; k += 2) {
      const left = Math.max(0, Math.ceil(crossings[k]));
      const right = Math.min(SIZE - 1, Math.floor(crossings[k + 1]));
      for (let x = left; x <= right; x++) setPx(x, y, c);
    }
  }
}

function strokeLine(x0: number, y0: number, x1: number, y1: number, width: number, c: Colour): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len));
  const r = width / 2;
  for (let i = 0; i <= steps; i++) {
    fillDisc(x0 + (dx * i) / steps, y0 + (dy * i) / steps, r, c);
  }
}

function shadeDown(x: number, y: number, w: number, h: number, top: Colour, bottom: Colour): void {
  for (let yy = 0; yy < h; yy++) {
    const t = h <= 1 ? 0 : yy / (h - 1);
    const c: Colour = [
      Math.round(top[0] + (bottom[0] - top[0]) * t),
      Math.round(top[1] + (bottom[1] - top[1]) * t),
      Math.round(top[2] + (bottom[2] - top[2]) * t),
    ];
    fillBox(x, y + yy, w, 1, c);
  }
}

// ------------------------------------------------------------------- type --

function strWidth(text: string, font: number, size: number, tracking = 0): number {
  let w = 0;
  for (const ch of text) w += getGlyph(font, size, ch).advance + tracking;
  return w - (text.length ? tracking : 0);
}

function drawStr(x: number, baselineY: number, text: string, font: number, size: number, c: Colour, tracking = 0): number {
  let cursor = x;
  for (const ch of text) {
    const g = getGlyph(font, size, ch);
    const gx = Math.round(cursor + g.xoff);
    const gy = Math.round(baselineY - g.yoff);
    for (let yy = 0; yy < g.h; yy++) {
      for (let xx = 0; xx < g.w; xx++) {
        const a = g.px[yy * g.w + xx];
        if (a) mixPx(gx + xx, gy + yy, c, a);
      }
    }
    cursor += g.advance + tracking;
  }
  return cursor;
}

function drawCentred(baselineY: number, text: string, font: number, size: number, c: Colour, tracking = 0): void {
  drawStr(Math.round((SIZE - strWidth(text, font, size, tracking)) / 2), baselineY, text, font, size, c, tracking);
}

function wrapStr(text: string, font: number, size: number, maxW: number, tracking = 0): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word;
    if (strWidth(trial, font, size, tracking) <= maxW || !current) {
      current = trial;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// Sets a wrapped paragraph starting at (x, topY) and returns the y just
// below the last line. Throws if a line would pass maxBottom.
function blockText(x: number, topY: number, text: string, font: number, size: number, c: Colour, maxW: number, lineH: number, maxBottom: number, tracking = 0): number {
  const lines = wrapStr(text, font, size, maxW, tracking);
  let y = topY;
  for (const line of lines) {
    const baseline = y + size;
    if (baseline + Math.ceil(size * 0.25) > maxBottom) {
      throw new Error(`layout overflow: "${line}" past ${maxBottom}`);
    }
    drawStr(x, baseline, line, font, size, c, tracking);
    y += lineH;
  }
  return y;
}

// ------------------------------------------------------------------ encode --

const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE.push(c >>> 0);
}
function crc32sum(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] as number ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32sum(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}
function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 3));
  for (let y = 0; y < SIZE; y++) {
    raw[y * (1 + SIZE * 3)] = 0; // filter: none
    pixels.copy(raw, y * (1 + SIZE * 3) + 1, y * SIZE * 3, (y + 1) * SIZE * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------ illustrations --

// Flat, iconic scenes painted from boxes, discs and polygons. Every scene
// takes its panel box (x, y, w, h) and paints inside it.

// Hero: the Strait of Hormuz at dusk. A tanker crosses the sea while a
// grey warship holds the blockade line; smoke rises from the tanker.
function sceneHormuz(x: number, y: number, w: number, h: number): void {
  shadeDown(x, y, w, Math.round(h * 0.55), [38, 48, 66], [214, 123, 47]);
  fillBox(x, y + Math.round(h * 0.55), w, h - Math.round(h * 0.55), [18, 50, 62]);
  // low sun band on the horizon, kept flat and narrow so it reads as sky
  fillBox(x, y + Math.round(h * 0.50), w, 6, [247, 201, 72]);
  // sea shimmer lines
  for (let i = 0; i < 5; i++) {
    const yy = y + h * (0.64 + i * 0.06);
    fillBox(x + w * (0.06 + i * 0.04), yy, w * (0.28 + i * 0.04), 3, [64, 110, 128]);
  }
  // tanker silhouette, left
  const shipX = x + w * 0.06;
  const shipY = y + h * 0.62;
  fillShape([[shipX, shipY], [shipX + w * 0.52, shipY], [shipX + w * 0.48, shipY + h * 0.10], [shipX + w * 0.03, shipY + h * 0.10]], [16, 16, 16]);
  fillBox(shipX + w * 0.08, shipY - h * 0.09, w * 0.14, h * 0.09, [166, 38, 27]); // containers
  fillBox(shipX + w * 0.24, shipY - h * 0.07, w * 0.14, h * 0.07, [216, 164, 60]);
  fillBox(shipX + w * 0.40, shipY - h * 0.12, w * 0.08, h * 0.12, [232, 228, 218]); // bridge tower
  fillBox(shipX + w * 0.43, shipY - h * 0.17, w * 0.02, h * 0.05, [232, 228, 218]);
  // smoke plume rising from the tanker, one connected column
  fillDisc(shipX + w * 0.30, shipY - h * 0.16, h * 0.07, [70, 70, 70]);
  fillDisc(shipX + w * 0.36, shipY - h * 0.24, h * 0.08, [88, 88, 88]);
  fillDisc(shipX + w * 0.42, shipY - h * 0.31, h * 0.06, [105, 105, 105]);
  fillDisc(shipX + w * 0.46, shipY - h * 0.36, h * 0.045, [120, 120, 120]);
  // warship holding the blockade line, right
  const warX = x + w * 0.62;
  const warY = y + h * 0.66;
  fillShape([[warX, warY], [warX + w * 0.32, warY], [warX + w * 0.29, warY + h * 0.08], [warX + w * 0.02, warY + h * 0.08]], [72, 76, 80]);
  fillBox(warX + w * 0.10, warY - h * 0.08, w * 0.10, h * 0.08, [72, 76, 80]);
  fillBox(warX + w * 0.22, warY - h * 0.05, w * 0.04, h * 0.05, [72, 76, 80]);
  strokeLine(warX + w * 0.24, warY - h * 0.05, warX + w * 0.24, warY - h * 0.14, 3, [72, 76, 80]);
  fillDisc(warX + w * 0.24, warY - h * 0.14, 3, [200, 60, 20]); // radar light
  // sea mine, lower centre
  const mineX = x + w * 0.55;
  const mineY = y + h * 0.86;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    strokeLine(mineX, mineY, mineX + Math.cos(a) * 15, mineY + Math.sin(a) * 15, 3, [10, 10, 10]);
  }
  fillDisc(mineX, mineY, 10, [10, 10, 10]);
}

// Kim's train home: a green locomotive and cars crossing a bridge at dawn,
// a red flag flying from the engine.
function sceneTrain(x: number, y: number, w: number, h: number): void {
  shadeDown(x, y, w, h, [198, 214, 224], [232, 228, 214]);
  // mountains behind
  fillShape([[x, y + h * 0.55], [x + w * 0.25, y + h * 0.12], [x + w * 0.52, y + h * 0.55]], [110, 126, 140]);
  fillShape([[x + w * 0.20, y + h * 0.24], [x + w * 0.25, y + h * 0.12], [x + w * 0.31, y + h * 0.26]], [255, 255, 255]);
  fillShape([[x + w * 0.48, y + h * 0.55], [x + w * 0.72, y + h * 0.08], [x + w * 0.98, y + h * 0.55]], [88, 102, 116]);
  fillShape([[x + w * 0.66, y + h * 0.22], [x + w * 0.72, y + h * 0.08], [x + w * 0.79, y + h * 0.24]], [255, 255, 255]);
  // bridge deck and piers
  fillBox(x, y + h * 0.62, w, h * 0.06, [90, 82, 72]);
  fillBox(x + w * 0.14, y + h * 0.68, w * 0.06, h * 0.32, [90, 82, 72]);
  fillBox(x + w * 0.68, y + h * 0.68, w * 0.06, h * 0.32, [90, 82, 72]);
  // locomotive + two cars, dark green with a cream stripe
  const trainY = y + h * 0.38;
  fillBox(x + w * 0.10, trainY, w * 0.80, h * 0.24, [22, 88, 52]);
  fillBox(x + w * 0.10, trainY + h * 0.10, w * 0.80, h * 0.04, [240, 232, 200]);
  for (let i = 0; i < 6; i++) {
    fillBox(x + w * (0.14 + i * 0.12), trainY + h * 0.03, w * 0.06, h * 0.06, [200, 220, 230]);
  }
  // engine front and chimney
  fillBox(x + w * 0.86, trainY - h * 0.06, w * 0.05, h * 0.30, [16, 64, 38]);
  fillDisc(x + w * 0.885, trainY + h * 0.14, h * 0.03, [247, 201, 72]); // headlamp
  // red flag on the engine
  strokeLine(x + w * 0.885, trainY - h * 0.06, x + w * 0.885, trainY - h * 0.20, 2, [40, 40, 40]);
  fillShape([[x + w * 0.885, trainY - h * 0.20], [x + w * 0.885 + 22, trainY - h * 0.17], [x + w * 0.885, trainY - h * 0.14]], [206, 17, 38]);
  // wheels
  for (let i = 0; i < 5; i++) {
    fillDisc(x + w * (0.18 + i * 0.15), y + h * 0.64, 6, [20, 20, 20]);
  }
}

// A parliament building: white columns, a pediment roof and a small
// Israeli flag, for the Israel coalition story.
function sceneParliament(x: number, y: number, w: number, h: number): void {
  fillBox(x, y, w, h, [216, 208, 188]);
  const midX = x + w * 0.5;
  const floorY = y + h;
  // pediment roof
  fillShape([[x + w * 0.12, floorY - h * 0.55], [midX, floorY - h * 0.82], [x + w * 0.88, floorY - h * 0.55]], [246, 242, 232]);
  fillBox(x + w * 0.12, floorY - h * 0.55, w * 0.76, h * 0.04, [246, 242, 232]);
  // columns
  for (let i = 0; i < 5; i++) {
    fillBox(x + w * (0.17 + i * 0.14), floorY - h * 0.51, w * 0.05, h * 0.45, [250, 248, 240]);
  }
  fillBox(x + w * 0.10, floorY - h * 0.06, w * 0.80, h * 0.06, [198, 190, 174]);
  // Israeli flag on a pole, right
  strokeLine(x + w * 0.90, y + h * 0.10, x + w * 0.90, y + h * 0.52, 2, [60, 60, 60]);
  fillBox(x + w * 0.90, y + h * 0.10, 26, 3, [0, 56, 184]);
  fillBox(x + w * 0.90, y + h * 0.10 + 12, 26, 3, [0, 56, 184]);
  // Star of David: two triangles
  const starX = x + w * 0.90 + 13;
  const starY = y + h * 0.10 + 8;
  fillShape([[starX, starY - 5], [starX - 5, starY + 4], [starX + 5, starY + 4]], [0, 56, 184]);
  fillShape([[starX, starY + 5], [starX - 5, starY - 4], [starX + 5, starY - 4]], [0, 56, 184]);
}

// Scales of justice on a courtroom bench, for the ICC trial story.
function sceneScales(x: number, y: number, w: number, h: number): void {
  fillBox(x, y, w, h, [226, 219, 202]);
  const midX = x + w * 0.5;
  const benchY = y + h * 0.88;
  // bench
  fillBox(x + w * 0.08, benchY, w * 0.84, h * 0.08, [90, 70, 52]);
  // post and crossbar
  strokeLine(midX, y + h * 0.14, midX, benchY, 5, [166, 38, 27]);
  strokeLine(midX - w * 0.30, y + h * 0.22, midX + w * 0.30, y + h * 0.22, 4, [166, 38, 27]);
  fillDisc(midX, y + h * 0.12, 6, [166, 38, 27]);
  // left pan
  const leftX = midX - w * 0.30;
  strokeLine(leftX, y + h * 0.22, leftX - w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  strokeLine(leftX, y + h * 0.22, leftX + w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  fillShape([[leftX - w * 0.11, y + h * 0.48], [leftX + w * 0.11, y + h * 0.48], [leftX, y + h * 0.58]], [216, 164, 60]);
  // right pan
  const rightX = midX + w * 0.30;
  strokeLine(rightX, y + h * 0.22, rightX - w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  strokeLine(rightX, y + h * 0.22, rightX + w * 0.08, y + h * 0.48, 2, [120, 112, 96]);
  fillShape([[rightX - w * 0.11, y + h * 0.48], [rightX + w * 0.11, y + h * 0.48], [rightX, y + h * 0.58]], [216, 164, 60]);
}

// Two flags parting: the UAE flag and the Sudan flag, with a gap between
// them, for the UAE quitting the Sudan Quad story.
function sceneFlags(x: number, y: number, w: number, h: number): void {
  fillBox(x, y, w, h, [237, 231, 216]);
  // desert dunes at the bottom
  fillShape([[x, y + h * 0.78], [x + w * 0.30, y + h * 0.62], [x + w * 0.60, y + h * 0.78], [x + w, y + h * 0.66], [x + w, y + h], [x, y + h]], [216, 178, 110]);
  // UAE flag, left
  const uaeX = x + w * 0.08;
  const uaeY = y + h * 0.14;
  const flagW = w * 0.34;
  const flagH = h * 0.34;
  fillBox(uaeX, uaeY, flagW * 0.25, flagH, [200, 16, 46]); // red hoist
  fillBox(uaeX + flagW * 0.25, uaeY, flagW * 0.75, flagH / 3, [0, 122, 61]); // green
  fillBox(uaeX + flagW * 0.25, uaeY + flagH / 3, flagW * 0.75, flagH / 3, [255, 255, 255]);
  fillBox(uaeX + flagW * 0.25, uaeY + (2 * flagH) / 3, flagW * 0.75, flagH / 3, [0, 0, 0]);
  // Sudan flag, right
  const sudX = x + w * 0.58;
  const sudY = y + h * 0.14;
  fillBox(sudX, sudY, flagW, flagH / 3, [215, 0, 0]); // red
  fillBox(sudX, sudY + flagH / 3, flagW, flagH / 3, [255, 255, 255]);
  fillBox(sudX, sudY + (2 * flagH) / 3, flagW, flagH / 3, [0, 0, 0]);
  fillShape([[sudX, sudY], [sudX + flagW * 0.35, sudY + flagH / 2], [sudX, sudY + flagH]], [0, 122, 61]); // green triangle
  // the gap: a grey crack between the flags
  strokeLine(x + w * 0.50, y + h * 0.10, x + w * 0.50, y + h * 0.52, 3, [120, 112, 96]);
}

// A hot ocean: orange sun over waves and a rising red thermometer,
// for the record El Nino story.
function sceneElNino(x: number, y: number, w: number, h: number): void {
  shadeDown(x, y, w, h, [250, 220, 160], [214, 123, 47]);
  // sun with short rays, upper left
  const sunX = x + w * 0.26;
  const sunY = y + h * 0.26;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * 2 * i) / 8;
    strokeLine(sunX + Math.cos(a) * h * 0.20, sunY + Math.sin(a) * h * 0.20,
      sunX + Math.cos(a) * h * 0.27, sunY + Math.sin(a) * h * 0.27, 4, [247, 201, 72]);
  }
  fillDisc(sunX, sunY, h * 0.16, [247, 140, 30]);
  fillDisc(sunX, sunY, h * 0.11, [255, 200, 80]);
  // waves
  fillBox(x, y + h * 0.58, w, h * 0.42, [46, 107, 138]);
  strokeLine(x + w * 0.04, y + h * 0.68, x + w * 0.34, y + h * 0.68, 3, [220, 235, 240]);
  strokeLine(x + w * 0.55, y + h * 0.78, x + w * 0.90, y + h * 0.78, 3, [220, 235, 240]);
  strokeLine(x + w * 0.10, y + h * 0.88, x + w * 0.44, y + h * 0.88, 3, [220, 235, 240]);
  // thermometer, right
  const thX = x + w * 0.72;
  const thY = y + h * 0.16;
  fillBox(thX - 5, thY, 10, h * 0.52, [255, 255, 255]);
  fillBox(thX - 3, thY + h * 0.14, 6, h * 0.38, [200, 30, 20]);
  fillDisc(thX, thY + h * 0.52, 13, [255, 255, 255]);
  fillDisc(thX, thY + h * 0.52, 9, [200, 30, 20]);
  // tick marks
  for (let i = 0; i < 4; i++) {
    fillBox(thX + 6, thY + h * (0.06 + i * 0.10), 8, 2, [60, 60, 60]);
  }
}

// ------------------------------------------------------------------ layout --

const MARGIN = 36;
const CONTENT_W = SIZE - 2 * MARGIN; // 952 content width

function story(
  x: number, y: number, w: number, illoH: number,
  paint: (x: number, y: number, w: number, h: number) => void,
  kicker: string, headline: string, body: string,
  kickerSize: number, headSize: number, headLineH: number,
  bodySize: number, bodyLineH: number, maxBottom: number,
): number {
  paint(x, y, w, illoH);
  let cursorY = y + illoH + 6 + kickerSize;
  drawStr(x, cursorY, kicker, F_SANS_BOLD, kickerSize, ACCENT);
  cursorY += 6;
  cursorY = blockText(x, cursorY, headline, F_SANS_BOLD, headSize, INK_COL, w, headLineH, maxBottom);
  cursorY += 2;
  cursorY = blockText(x, cursorY, body, F_SANS, bodySize, GREY_TXT, w, bodyLineH, maxBottom);
  return cursorY;
}

function main(): void {
  fillBox(0, 0, SIZE, SIZE, PAGE_BG);

  // ---- masthead ----
  fillBox(MARGIN, 24, CONTENT_W, 3, INK_COL);
  fillBox(MARGIN, 30, CONTENT_W, 1, INK_COL);
  drawCentred(100, 'THE WORLD IN ONE DAY', F_SERIF_BOLD, 64, INK_COL);
  drawCentred(136, 'FRIDAY · 4 DECEMBER 2026', F_SANS_BOLD, 30, INK_COL, 5);
  fillBox(MARGIN, 150, CONTENT_W, 1, INK_COL);
  fillBox(MARGIN, 154, CONTENT_W, 3, INK_COL);

  // ---- hero: Strait of Hormuz blockade ----
  const heroY = 168;
  const heroH = 318; // hero block height, ends 486
  sceneHormuz(MARGIN, heroY, 500, heroH);
  const textX = MARGIN + 520;
  const textW = SIZE - MARGIN - textX; // 432
  drawStr(textX, heroY + 20, 'MIDDLE EAST — WAR AT SEA', F_SANS_BOLD, 20, ACCENT);
  let cursorY = blockText(textX, heroY + 36, 'Tehran vows to break Hormuz blockade',
    F_SERIF_BOLD, 46, INK_COL, textW, 52, heroY + heroH);
  cursorY += 10;
  blockText(textX, cursorY, "Iran's navy says breaking through is under way; Tehran warns Gulf terminals could be hit.",
    F_SANS, 24, INK_COL, textW, 30, heroY + heroH);

  // ---- divider ----
  fillBox(MARGIN, 502, CONTENT_W, 1, INK_COL);

  // ---- row 2: Kim's China visit + Israel coalition ----
  const row2Y = 518;
  const row2Bottom = 760;
  story(MARGIN, row2Y, 466, 90, sceneTrain,
    'ASIA — DIPLOMACY',
    'Kim heads home after first state visit to China',
    'Kim Jong Un and Xi Jinping pledged deeper ties.',
    18, 28, 32, 22, 25, row2Bottom);
  story(MARGIN + 486, row2Y, 466, 90, sceneParliament,
    'ISRAEL — POLITICS',
    'Eisenkot nears a government to replace Netanyahu',
    "All six of Bennett's MPs defy him and back Eisenkot before a Dec 6 deadline.",
    18, 28, 32, 22, 25, row2Bottom);

  // ---- row 3: ICC trial + Sudan Quad + El Nino ----
  const row3Y = 772;
  const row3Bottom = 976;
  story(MARGIN, row3Y, 304, 70, sceneScales,
    'JUSTICE — THE HAGUE',
    'Ressa ends testimony in Duterte trial',
    "The judge praises her integrity as Ressa's testimony ends.",
    17, 24, 29, 18, 22, row3Bottom);
  story(MARGIN + 324, row3Y, 304, 70, sceneFlags,
    'AFRICA — DIPLOMACY',
    'UAE quits the Quad group on Sudan',
    'The UAE cites differences over how to reach peace.',
    17, 24, 29, 18, 22, row3Bottom);
  story(MARGIN + 648, row3Y, 304, 70, sceneElNino,
    'CLIMATE — WEATHER',
    'Strongest El Nino ever recorded set to peak',
    'The UN says the record El Nino peaks in December-January.',
    17, 24, 29, 18, 22, row3Bottom);

  // ---- footer ----
  fillBox(MARGIN, 984, CONTENT_W, 1, INK_COL);
  drawCentred(1008, 'Six stories from Friday, 4 December 2026 — as reported that day.', F_SANS, 18, GREY_TXT);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const png = encodePng();
  writeFileSync(join(outDir, 'entry.png'), png);
  if (png.length > 1048576) throw new Error(`entry.png ${png.length} bytes exceeds 1 MiB`);
  console.log(`wrote entry.png ${png.length} bytes 1024x1024`);
}

main();

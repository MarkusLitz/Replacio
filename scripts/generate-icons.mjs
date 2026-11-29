import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, '..', 'public', 'icons');
mkdirSync(iconsDir, { recursive: true });

// CRC32 implementation for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Signed distance to rounded rectangle
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inDist = Math.min(Math.max(qx, qy), 0);
  return outDist + inDist - r;
}

// Signed distance to line segment (for clean anti-aliased vector strokes)
function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.min(1, Math.max(0, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size;

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const px = (x + 0.5) / s;
      const py = (y + 0.5) / s;

      // Rounded square background (Indigo -> Teal gradient)
      const bgDist = sdRoundedBox(px, py, 0.5, 0.5, 0.44, 0.44, 0.21) * s;
      const bgAlpha = Math.min(1, Math.max(0, 0.5 - bgDist));

      if (bgAlpha <= 0) continue;

      const t = (px * 0.6 + py * 0.4);
      let r = Math.round(59 * (1 - t) + 13 * t);   // Indigo-blue to vibrant teal
      let g = Math.round(91 * (1 - t) + 148 * t);
      let b = Math.round(219 * (1 - t) + 136 * t);

      // Stylized "R" + replacement spark/arrow in white
      const stroke = Math.max(1.15 / s, 0.068);
      const dStem = sdSegment(px, py, 0.31, 0.27, 0.31, 0.73) - stroke;
      const dTop = sdSegment(px, py, 0.31, 0.27, 0.52, 0.27) - stroke;
      const dMid = sdSegment(px, py, 0.31, 0.50, 0.52, 0.50) - stroke;
      const dBowl = Math.abs(Math.hypot(px - 0.51, py - 0.385) - 0.115) - stroke;
      const bowlMask = px >= 0.49 ? dBowl : 999;
      const dLeg = sdSegment(px, py, 0.47, 0.50, 0.63, 0.73) - stroke;

      // Small replacement chevron `>` on the right
      const strokeSmall = Math.max(1.0 / s, 0.052);
      const dChev1 = sdSegment(px, py, 0.68, 0.36, 0.77, 0.45) - strokeSmall;
      const dChev2 = sdSegment(px, py, 0.77, 0.45, 0.68, 0.54) - strokeSmall;

      const fgDist = Math.min(dStem, dTop, dMid, bowlMask, dLeg, dChev1, dChev2) * s;
      const fgAlpha = Math.min(1, Math.max(0, 0.5 - fgDist));

      r = Math.round(r * (1 - fgAlpha) + 255 * fgAlpha);
      g = Math.round(g * (1 - fgAlpha) + 255 * fgAlpha);
      b = Math.round(b * (1 - fgAlpha) + 255 * fgAlpha);

      const idx = (y * s + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(iconsDir, `icon-${size}.png`), renderIcon(size));
}
console.log('Generated Replacio icons (16, 32, 48, 128px).');

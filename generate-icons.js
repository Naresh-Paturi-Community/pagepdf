// Generates icons/icon{16,48,128}.png — a blue rounded tile with a white
// "document" and a red dog-ear, evoking a PDF. Pure Node (zlib only).
const zlib = require("zlib");
const fs = require("fs");
const path = require("path");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const t = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(size, pixels) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function draw(size) {
  const px = Buffer.alloc(size * size * 4);
  const set = (x, y, r, g, b, a) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };
  const radius = size * 0.22;
  const inRound = (x, y, x0, y0, x1, y1, rad) => {
    if (x < x0 || y < y0 || x > x1 || y > y1) return false;
    const cx = Math.min(Math.max(x, x0 + rad), x1 - rad);
    const cy = Math.min(Math.max(y, y0 + rad), y1 - rad);
    return (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // background tile (blue gradient)
      if (inRound(x, y, 0, 0, size - 1, size - 1, radius)) {
        const t = y / size;
        set(x, y, Math.round(37 + 60 * t), Math.round(99 + 10 * t), Math.round(235 - 60 * t), 255);
      }
      // white document
      const dx0 = size * 0.28, dy0 = size * 0.2, dx1 = size * 0.72, dy1 = size * 0.8;
      const ear = size * 0.14;
      if (x >= dx0 && x <= dx1 && y >= dy0 && y <= dy1) {
        // cut the top-right dog-ear
        if (x - (dx1 - ear) + (y - dy0) < ear) continue;
        set(x, y, 255, 255, 255, 255);
      }
      // red dog-ear triangle
      if (x >= dx1 - ear && x <= dx1 && y >= dy0 && y <= dy0 + ear) {
        if (x - (dx1 - ear) + (y - dy0) >= ear) set(x, y, 220, 38, 38, 255);
      }
    }
  }
  return px;
}

const outDir = path.join(__dirname, "icons");
fs.mkdirSync(outDir, { recursive: true });
for (const size of [16, 48, 128]) {
  fs.writeFileSync(path.join(outDir, `icon${size}.png`), encodePng(size, draw(size)));
  console.log("wrote icons/icon" + size + ".png");
}

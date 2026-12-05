const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 256;
const BUILD_DIR = path.join(__dirname, '..', 'build');

function makeCrcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
}

const CRC_TABLE = makeCrcTable();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createIconRgbaPixels() {
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
  const cx = SIZE / 2;
  const cy = SIZE / 2;
  const pad = 16;
  const radius = 52;

  function insideRoundedRect(x, y) {
    const min = pad;
    const max = SIZE - pad;
    if (x < min || x > max || y < min || y > max) return false;
    const rx = Math.max(min + radius - x, 0, x - (max - radius));
    const ry = Math.max(min + radius - y, 0, y - (max - radius));
    return rx * rx + ry * ry <= radius * radius;
  }

  // مثلث التشغيل داخل الدائرة الذهبية
  function insidePlayTriangle(x, y) {
    const px = x - cx;
    const py = y - cy;
    // مثلث متجه لليمين مركزه قرب (cx, cy)
    const left = -28;
    const right = 38;
    if (px < left || px > right) return false;
    const t = (px - left) / (right - left);
    const halfH = 42 * (1 - t);
    return Math.abs(py) <= halfH;
  }

  for (let y = 0; y < SIZE; y++) {
    const rowOffset = y * (1 + SIZE * 4);
    raw[rowOffset] = 0; // filter None

    for (let x = 0; x < SIZE; x++) {
      const pxOffset = rowOffset + 1 + x * 4;
      if (!insideRoundedRect(x, y)) {
        raw[pxOffset] = 0;
        raw[pxOffset + 1] = 0;
        raw[pxOffset + 2] = 0;
        raw[pxOffset + 3] = 0;
        continue;
      }

      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // إطار خفيف خارجي
      const isBorder =
        x <= pad + 3 || x >= SIZE - pad - 3 || y <= pad + 3 || y >= SIZE - pad - 3;

      if (dist <= 76 && dist >= 66) {
        // حلقة زرقاء ملكية (#1d4ed8)
        raw[pxOffset] = 29;
        raw[pxOffset + 1] = 78;
        raw[pxOffset + 2] = 216;
        raw[pxOffset + 3] = 255;
      } else if (insidePlayTriangle(x, y)) {
        // رمز التشغيل أزرق ساطع (#3b82f6)
        raw[pxOffset] = 59;
        raw[pxOffset + 1] = 130;
        raw[pxOffset + 2] = 246;
        raw[pxOffset + 3] = 255;
      } else if (isBorder) {
        raw[pxOffset] = 55;
        raw[pxOffset + 1] = 67;
        raw[pxOffset + 2] = 87;
        raw[pxOffset + 3] = 255;
      } else {
        // خلفية داكنة أنيقة (#111622)
        raw[pxOffset] = 17;
        raw[pxOffset + 1] = 22;
        raw[pxOffset + 2] = 34;
        raw[pxOffset + 3] = 255;
      }
    }
  }
  return raw;
}

function buildPngBuffer(rawPixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(rawPixels, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function buildIcoFromPng(pngBuf) {
  // ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes) + PNG payload
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(1, 4); // count = 1

  const entry = Buffer.alloc(16);
  entry[0] = 0; // width 0 => 256px
  entry[1] = 0; // height 0 => 256px
  entry[2] = 0; // color palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // offset = 6 + 16

  return Buffer.concat([header, entry, pngBuf]);
}

function main() {
  fs.mkdirSync(BUILD_DIR, { recursive: true });
  const pixels = createIconRgbaPixels();
  const pngBuffer = buildPngBuffer(pixels);
  const icoBuffer = buildIcoFromPng(pngBuffer);

  const pngPath = path.join(BUILD_DIR, 'icon.png');
  const icoPath = path.join(BUILD_DIR, 'icon.ico');

  fs.writeFileSync(pngPath, pngBuffer);
  fs.writeFileSync(icoPath, icoBuffer);
  console.log(`Generated ${pngPath} (${pngBuffer.length} bytes) and ${icoPath} (${icoBuffer.length} bytes).`);
}

main();

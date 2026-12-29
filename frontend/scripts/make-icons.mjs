// Writes public/icon-192.png and icon-512.png: a white "H" on the accent colour.
// The letter stays inside the central 60%, so the icons are safe to mask.
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const ACCENT = [0x1d, 0x5c, 0x8f];
const WHITE = [0xff, 0xff, 0xff];
// Rectangles as fractions of the icon size: [x0, y0, x1, y1].
const LETTER = [
  [0.28, 0.25, 0.41, 0.75],
  [0.59, 0.25, 0.72, 0.75],
  [0.41, 0.44, 0.59, 0.56],
];

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // RGB

  const rows = Buffer.alloc(size * (1 + size * 3)); // each row starts with filter byte 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inLetter = LETTER.some(
        ([x0, y0, x1, y1]) => x >= x0 * size && x < x1 * size && y >= y0 * size && y < y1 * size,
      );
      rows.set(inLetter ? WHITE : ACCENT, y * (1 + size * 3) + 1 + x * 3);
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), png(size));
}

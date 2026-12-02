// Gera build/icon.png (512x512) sem dependências: quadrado arredondado escuro com grade 3x3 de pontos.
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const S = 512;
const buf = Buffer.alloc(S * S * 4);
const radius = 110;

function inRounded(x, y) {
  const cx = Math.min(Math.max(x, radius), S - 1 - radius);
  const cy = Math.min(Math.max(y, radius), S - 1 - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}
const dots = [];
for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) dots.push([146 + c * 110, 146 + r * 110]);

for (let y = 0; y < S; y++) {
  for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    if (!inRounded(x, y)) { buf[i + 3] = 0; continue; }
    const t = (x + y) / (2 * S);
    let rgb = [Math.round(28 + 20 * t), Math.round(32 + 14 * t), Math.round(48 + 40 * t)];
    for (const [dx, dy] of dots) {
      if ((x - dx) ** 2 + (y - dy) ** 2 <= 34 ** 2) { rgb = [255, 90 + Math.round(60 * t), 80]; break; }
    }
    buf[i] = rgb[0]; buf[i + 1] = rgb[1]; buf[i + 2] = rgb[2]; buf[i + 3] = 255;
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
});
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcTable[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const raw = Buffer.alloc((S * 4 + 1) * S);
for (let y = 0; y < S; y++) { raw[y * (S * 4 + 1)] = 0; buf.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4); }
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
]);
const out = path.join(__dirname, '..', 'build', 'icon.png');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, png);
console.log('icon ->', out);

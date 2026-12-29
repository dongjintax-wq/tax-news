// public/icon.svg와 같은 그림을 휴대폰용 PNG로 만듭니다. 아이콘을 바꿀 때만 실행하세요.
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const G = [20, 83, 45], W = [255, 255, 255];
const RECTS = [[136, 112, 240, 288, W], [168, 152, 176, 36, G], [168, 224, 176, 18, G], [168, 270, 176, 18, G], [168, 316, 110, 18, G]];
const color = (x, y) => RECTS.findLast(([l, t, w, h]) => x >= l && x < l + w && y >= t && y < t + h)?.[4] ?? G;

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
for (const size of [180, 192, 512]) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    raw.set(color(((x + 0.5) * 512) / size, ((y + 0.5) * 512) / size), y * (size * 3 + 1) + 1 + x * 3);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 2;
  writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// public/icons/icon.svg から PNG アイコンを作る: npx tsx scripts/make-icons.mts
import { createCanvas, Image } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icons/icon.svg', import.meta.url));
for (const size of [192, 512]) {
  const c = createCanvas(size, size);
  const img = new Image();
  img.src = svg;
  c.getContext('2d').drawImage(img, 0, 0, size, size);
  writeFileSync(new URL(`../public/icons/icon-${size}.png`, import.meta.url), c.toBuffer('image/png'));
}

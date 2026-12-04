import { createRequire } from 'node:module';
import { setCvImporter } from './src/reader/cv';
const require = createRequire(import.meta.url);
setCvImporter(async () => ({ cv: require('@techstark/opencv-js') }));
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
import { detectEntries } from './src/diary/detectEntries';
const img = await loadImage(process.argv[2]);
const c = createCanvas(img.width, img.height); const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
const d = ctx.getImageData(0, 0, img.width, img.height);
const r = await detectEntries(d.data, img.width, img.height);
if ('error' in r) throw 0;
const e = r.entries[Number(process.argv[4])].image; const o = createCanvas(e.width, e.height); const oc = o.getContext('2d'); const id = oc.createImageData(e.width, e.height);
for (let i = 0; i < e.data.length; i++) { id.data[i*4] = id.data[i*4+1] = id.data[i*4+2] = e.data[i]; id.data[i*4+3] = 255; }
oc.putImageData(id, 0, 0); writeFileSync(process.argv[3], o.toBuffer('image/png'));

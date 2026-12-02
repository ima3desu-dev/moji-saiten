// OpenCV.js を public/opencv/ にコピーする(<script> で読み込むため。git には入れない)
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const src = require.resolve('@techstark/opencv-js/dist/opencv.js');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'opencv', 'opencv.js');
mkdirSync(dirname(out), { recursive: true });
copyFileSync(src, out);
console.log(`copied ${src} -> ${out}`);

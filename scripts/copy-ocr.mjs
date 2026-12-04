// 文字認識(Tesseract.js)の部品と日本語の読み取りデータを public/ocr/ にコピーする(git には入れない)。
// アプリはこれを自分のファイルとして読み込むので、写真もデータも外のサーバーに行かない。
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'ocr');
mkdirSync(out, { recursive: true });
const tjs = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(require.resolve('tesseract.js-core/package.json'));
const jpn = dirname(require.resolve('@tesseract.js-data/jpn/package.json'));
const files = [
  [join(tjs, 'dist', 'worker.min.js'), 'worker.min.js'],
  // LSTM(文字の並びを読む方式)だけを使うので、その3種類(端末に合わせて1つが読まれる)
  ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => [join(core, f), f]),
  // 小さい日本語データ(約2MB)
  [join(jpn, '4.0.0_best_int', 'jpn.traineddata.gz'), 'jpn.traineddata.gz'],
];
for (const [src, name] of files) copyFileSync(src, join(out, name));
console.log(`copied ${files.length} OCR files -> ${out}`);

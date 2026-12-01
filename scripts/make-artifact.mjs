// claude.ai のページ用に、dist-artifact/index.html から本文だけのページ(artifact.html)を作る。
// 使い方: npm run build:artifact
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../dist-artifact/', import.meta.url);
const html = readFileSync(new URL('index.html', dir), 'utf8');
const pick = (re) => (html.match(re) ?? [''])[0];
const out = [
  '<title>もじ さいてん</title>',
  pick(/<link rel="stylesheet"[^>]*>/),
  '<div id="app"></div>',
  pick(/<script type="module"[^>]*><\/script>/),
].join('\n');
writeFileSync(new URL('artifact.html', dir), out + '\n');
console.log(out);

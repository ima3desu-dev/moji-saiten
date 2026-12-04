import type { GrayImage } from '../core/image';
import { loadCv, type CV } from '../reader/cv';
import { DIARY } from './layout';

type Pt = [number, number];

export interface DiaryEntry {
  /** 枠を真上から見た画像(高さ DIARY.entryHeight、日付欄が上) */
  image: GrayImage;
  /** 書く欄の暗い画素の割合(書いてある枠ほど大きい) */
  inked: number;
}

export type DetectEntriesResult = { entries: DiaryEntry[] } | { error: 'no_entries' };

/** 日記のページの写真から、日付ごとの枠を上から順に見つけて、まっすぐに直す */
export async function detectEntries(rgba: Uint8ClampedArray, w: number, h: number): Promise<DetectEntriesResult> {
  const cv = await loadCv();
  const mats: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(m: T) => (mats.push(m), m);
  try {
    const src = keep(cv.matFromArray(h, w, cv.CV_8UC4, rgba));
    const gray = keep(new cv.Mat());
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    const scale = Math.min(1, 2000 / Math.max(w, h));
    const small = keep(new cv.Mat());
    if (scale < 1) cv.resize(gray, small, new cv.Size(Math.round(w * scale), Math.round(h * scale)), 0, 0, cv.INTER_AREA);
    else gray.copyTo(small);

    const quads = findBoxes(cv, small, keep);
    if (!quads.length) return { error: 'no_entries' };

    const entries: { entry: DiaryEntry; center: Pt; down: Pt }[] = [];
    for (const q of quads) {
      const full = q.map(([x, y]) => [x / scale, y / scale] as Pt);
      let corners = orderLongEdgeFirst(full);
      let image = warp(cv, gray, corners, keep);
      if (!headerOnTop(image)) {
        corners = [corners[2], corners[3], corners[0], corners[1]];
        image = warp(cv, gray, corners, keep);
      }
      const center: Pt = [full.reduce((s, p) => s + p[0], 0) / 4, full.reduce((s, p) => s + p[1], 0) / 4];
      const down: Pt = [corners[3][0] - corners[0][0], corners[3][1] - corners[0][1]];
      entries.push({ entry: { image, inked: inkedRatio(image) }, center, down });
    }
    // 用紙の「下」の向き(枠の向きの平均)にそって並べる
    const dx = entries.reduce((s, e) => s + e.down[0], 0);
    const dy = entries.reduce((s, e) => s + e.down[1], 0);
    entries.sort((a, b) => a.center[0] * dx + a.center[1] * dy - (b.center[0] * dx + b.center[1] * dy));
    return { entries: entries.map((e) => e.entry) };
  } finally {
    for (const m of mats) m.delete();
  }
}

/** 細長い長方形の枠(4つの角)を探す。重なるものは大きい方を残す */
function findBoxes(cv: CV, gray: CV, keep: <T extends { delete(): void }>(m: T) => T): Pt[][] {
  const long = Math.max(gray.cols, gray.rows);
  const bin = keep(new cv.Mat());
  // C を大きめにして、裏写りのうすい線は拾わない
  cv.adaptiveThreshold(gray, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, Math.round(long / 20) | 1, 25);
  const contours = keep(new cv.MatVector());
  const hier = keep(new cv.Mat());
  cv.findContours(bin, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
  const minArea = gray.cols * gray.rows * 0.01;
  const found: { quad: Pt[]; area: number; center: Pt; short: number }[] = [];
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    try {
      const area = cv.contourArea(c);
      if (area < minArea) continue;
      const rect = cv.minAreaRect(c);
      const a = Math.max(rect.size.width, rect.size.height);
      const b = Math.min(rect.size.width, rect.size.height);
      if (b <= 0 || a / b < DIARY.minAspect || a / b > DIARY.maxAspect) continue;
      if (area / (a * b) < 0.85) continue;
      // 角の位置を正確にするため、細かい許容から始めて、角が4つになるまでだけゆるめる
      const quad: Pt[] = [];
      const perim = cv.arcLength(c, true);
      for (const f of [0.002, 0.004, 0.007, 0.01, 0.015, 0.02]) {
        const approx = new cv.Mat();
        cv.approxPolyDP(c, approx, f * perim, true);
        const ok = approx.rows === 4 && cv.isContourConvex(approx);
        if (ok) for (let k = 0; k < 4; k++) quad.push([approx.data32S[k * 2], approx.data32S[k * 2 + 1]]);
        approx.delete();
        if (ok) break;
      }
      if (quad.length !== 4) continue;
      found.push({ quad, area, center: [rect.center.x, rect.center.y], short: b });
    } finally {
      c.delete();
    }
  }
  found.sort((p, q) => q.area - p.area);
  const kept: typeof found = [];
  for (const f of found)
    if (!kept.some((k) => Math.hypot(k.center[0] - f.center[0], k.center[1] - f.center[1]) < k.short / 2)) kept.push(f);
  return kept.map((k) => k.quad);
}

/** 4つの角を、長い辺が最初(左上→右上)になるように時計回りに並べる */
function orderLongEdgeFirst(q: Pt[]): Pt[] {
  const cx = q.reduce((s, p) => s + p[0], 0) / 4;
  const cy = q.reduce((s, p) => s + p[1], 0) / 4;
  const cw = [...q].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const len = (i: number) => Math.hypot(cw[(i + 1) % 4][0] - cw[i][0], cw[(i + 1) % 4][1] - cw[i][1]);
  const start = len(0) + len(2) >= len(1) + len(3) ? 0 : 1;
  const ordered = [0, 1, 2, 3].map((k) => cw[(start + k) % 4]);
  // 上の辺が画面の上の方になるほうを先に(さかさまかどうかは、あとで日付欄の位置で決める)
  const topY = (ordered[0][1] + ordered[1][1]) / 2;
  const botY = (ordered[2][1] + ordered[3][1]) / 2;
  return topY <= botY ? ordered : [ordered[2], ordered[3], ordered[0], ordered[1]];
}

function warp(cv: CV, gray: CV, c: Pt[], keep: <T extends { delete(): void }>(m: T) => T): GrayImage {
  const H = DIARY.entryHeight;
  const wTop = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]);
  const wBot = Math.hypot(c[2][0] - c[3][0], c[2][1] - c[3][1]);
  const hL = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]);
  const hR = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]);
  const W = Math.round((H * (wTop + wBot)) / (hL + hR));
  const s = keep(cv.matFromArray(4, 1, cv.CV_32FC2, c.flat()));
  const d = keep(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, W, 0, W, H, 0, H]));
  const M = keep(cv.getPerspectiveTransform(s, d));
  const out = keep(new cv.Mat());
  cv.warpPerspective(gray, out, M, new cv.Size(W, H), cv.INTER_AREA, cv.BORDER_REPLICATE);
  return { width: W, height: H, data: new Uint8Array(out.data) };
}

/**
 * 日付欄が上にある向きか。いちばん濃い線1本ではなく、線の並び全体で決める
 * (実際の紙では、点線のほうが日付欄の線より濃く写ることがある)。
 * 正しい向きなら線は 17%・45%・73% のあたり、さかさまなら 27%・55%・83% のあたりにある。
 */
function headerOnTop(img: GrayImage): boolean {
  const strength = (f: number) => {
    let best = 0;
    for (let y = Math.round(img.height * (f - 0.035)); y < img.height * (f + 0.035); y++) {
      let s = 0;
      for (let x = Math.round(img.width * 0.05); x < img.width * 0.95; x += 2) s += 255 - img.data[y * img.width + x];
      best = Math.max(best, s);
    }
    return best;
  };
  const [h, a, b] = DIARY.lineFracs;
  return strength(h) + strength(a) + strength(b) >= strength(1 - h) + strength(1 - a) + strength(1 - b);
}

/**
 * 書く欄(日付欄の下)にある、字らしいインクの割合。
 * 塗りつぶされた大きな形(イラストなど)は字ではないので数えない。
 */
function inkedRatio(img: GrayImage): number {
  const { width: w, height: h, data } = img;
  const x0 = Math.round(w * 0.02);
  const y0 = Math.round(h * 0.24);
  const rw = Math.round(w * 0.96);
  const rh = Math.round(h * 0.72);
  const sample: number[] = [];
  for (let y = y0; y < y0 + rh; y += 3) for (let x = x0; x < x0 + rw; x += 3) sample.push(data[y * w + x]);
  sample.sort((a, b) => a - b);
  const t = sample[sample.length >> 1] - 70;
  const bin = new Uint8Array(rw * rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) bin[y * rw + x] = data[(y0 + y) * w + x0 + x] < t ? 1 : 0;
  // 塊ごとに、外枠に対する塗りつぶし率を見る
  const seen = new Uint8Array(bin.length);
  let ink = 0;
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i] || seen[i]) continue;
    const stack = [i];
    seen[i] = 1;
    let n = 0, minX = rw, maxX = 0, minY = rh, maxY = 0;
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const px = p % rw, py = (p - px) / rw;
      minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      for (const q of [p - 1, p + 1, p - rw, p + rw]) {
        if (q < 0 || q >= bin.length || seen[q] || !bin[q]) continue;
        if ((q === p - 1 && px === 0) || (q === p + 1 && px === rw - 1)) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
    const fill = n / ((maxX - minX + 1) * (maxY - minY + 1));
    const big = (maxY - minY + 1) > rh * 0.15;
    if (big && fill > 0.55) continue; // 塗りつぶされた形
    if ((maxX - minX + 1) > rw * 0.5) continue; // 横いっぱいの罫線
    ink += n;
  }
  return ink / bin.length;
}

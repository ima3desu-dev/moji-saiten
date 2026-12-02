import type { GrayImage } from '../core/image';
import { MARKER, MARKER_CENTERS, PAGE } from '../sheet/layout';
import { READER_CONFIG as C } from './config';
import { loadCv, type CV } from './cv';

export type DetectFailure = 'markers_not_found' | 'too_blurry' | 'too_small';
/** 補正後の用紙の解像度。細い鉛筆の線を残すため 8px/mm(1680×2376) */
export const SHEET_PX_PER_MM = 8;
export const SHEET_W = PAGE.w * SHEET_PX_PER_MM;
export const SHEET_H = PAGE.h * SHEET_PX_PER_MM;

interface Candidate {
  cx: number;
  cy: number;
  area: number;
  ring: boolean;
}

export type DetectResult = { ok: true; sheet: GrayImage } | { ok: false; reason: DetectFailure };

/** 写真から用紙を見つけ、向きとゆがみを直した濃淡画像(SHEET_W×SHEET_H)を返す */
export async function detectSheet(rgba: Uint8ClampedArray, w: number, h: number): Promise<DetectResult> {
  const cv = await loadCv();
  const mats: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(m: T) => (mats.push(m), m);
  try {
    const src = keep(cv.matFromArray(h, w, cv.CV_8UC4, rgba));
    const gray = keep(new cv.Mat());
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    const scale = Math.min(1, C.maxInputSide / Math.max(w, h));
    const small = keep(new cv.Mat());
    if (scale < 1) cv.resize(gray, small, new cv.Size(Math.round(w * scale), Math.round(h * scale)), 0, 0, cv.INTER_AREA);
    else gray.copyTo(small);

    const cands = findMarkerCandidates(cv, small, keep);
    const corners = pickCorners(cands);
    if (!corners) {
      // マークが見つからないのが手ぶれのせいなら、そう伝える
      const smooth = keep(new cv.Mat());
      cv.GaussianBlur(small, smooth, new cv.Size(5, 5), 0);
      return { ok: false, reason: sharpness(cv, smooth, keep) < C.minInputSharpness ? 'too_blurry' : 'markers_not_found' };
    }

    const widthPx = Math.hypot(corners[1].cx - corners[0].cx, corners[1].cy - corners[0].cy) / scale;
    if (widthPx < C.minSheetWidthPx) return { ok: false, reason: 'too_small' };

    const k = SHEET_PX_PER_MM;
    const srcPts = keep(cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap((c) => [c.cx / scale, c.cy / scale])));
    const m = MARKER_CENTERS;
    const dstPts = keep(
      cv.matFromArray(4, 1, cv.CV_32FC2, [m.tl, m.tr, m.br, m.bl].flatMap((p) => [p.x * k, p.y * k])),
    );
    const M = keep(cv.getPerspectiveTransform(srcPts, dstPts));
    const warped = keep(new cv.Mat());
    cv.warpPerspective(gray, warped, M, new cv.Size(SHEET_W, SHEET_H), cv.INTER_AREA, cv.BORDER_REPLICATE);

    const sheet = { width: SHEET_W, height: SHEET_H, data: new Uint8Array(warped.data) };
    if (edgeWidthMm(sheet) > C.maxEdgeWidthMm) return { ok: false, reason: 'too_blurry' };
    return { ok: true, sheet };
  } finally {
    for (const m of mats) m.delete();
  }
}

/**
 * ぼやけ具合: 印刷された黒いマークの縁が、白から黒に変わるまでの幅(mm)。
 * 紙の白い部分のノイズには左右されない。4つのマークの外側の縁を、何本かの線で測った中央値。
 */
export function edgeWidthMm(sheet: GrayImage): number {
  const K = SHEET_PX_PER_MM;
  const half = (MARKER.size / 2) * K;
  const reach = 2.5 * K; // 縁の内外 2.5mm を見る
  const widths: number[] = [];
  const at = (x: number, y: number) => sheet.data[Math.round(y) * sheet.width + Math.round(x)];
  for (const c of Object.values(MARKER_CENTERS)) {
    const cx = c.x * K;
    const cy = c.y * K;
    for (const off of [-0.25, 0, 0.25]) {
      const o = off * half * 2;
      // 左・右・上・下の縁を、外 → 内の向きに測る
      const dirs: [number, number, number, number][] = [
        [cx - half - reach, cy + o, 1, 0],
        [cx + half + reach, cy + o, -1, 0],
        [cx + o, cy - half - reach, 0, 1],
        [cx + o, cy + half + reach, 0, -1],
      ];
      for (const [x0, y0, dx, dy] of dirs) {
        const n = Math.round(2 * reach);
        const prof: number[] = [];
        for (let i = 0; i <= n; i++) prof.push(at(x0 + dx * i, y0 + dy * i));
        const hi = Math.max(...prof.slice(0, Math.round(reach * 0.6)));
        const lo = Math.min(...prof.slice(Math.round(n - reach * 0.6)));
        if (hi - lo < 60) continue;
        const cross = (f: number) => {
          const t = hi - f * (hi - lo);
          for (let i = 1; i <= n; i++) if (prof[i] <= t) return i - 1 + (prof[i - 1] - t) / Math.max(1e-6, prof[i - 1] - prof[i]);
          return n;
        };
        widths.push((cross(0.8) - cross(0.2)) / K);
      }
    }
  }
  if (widths.length === 0) return Infinity;
  widths.sort((a, b) => a - b);
  return widths[widths.length >> 1];
}

function findMarkerCandidates(cv: CV, gray: CV, keep: <T extends { delete(): void }>(m: T) => T): Candidate[] {
  const long = Math.max(gray.cols, gray.rows);
  const block = (Math.round(long / 8) | 1) + 0;
  const bin = keep(new cv.Mat());
  cv.adaptiveThreshold(gray, bin, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, block, 25);
  const contours = keep(new cv.MatVector());
  const hier = keep(new cv.Mat());
  cv.findContours(bin, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
  const minArea = (long / 250) ** 2; // 小さく写った用紙も候補にして too_small と判定できるように
  const out: Candidate[] = [];
  for (let i = 0; i < contours.size(); i++) {
    const c = contours.get(i);
    try {
      const area = cv.contourArea(c);
      if (area < minArea) continue;
      const approx = new cv.Mat();
      cv.approxPolyDP(c, approx, 0.06 * cv.arcLength(c, true), true);
      const quad = approx.rows === 4 && cv.isContourConvex(approx);
      approx.delete();
      if (!quad) continue;
      const rect = cv.minAreaRect(c);
      const { width: rw, height: rh } = rect.size;
      if (Math.min(rw, rh) / Math.max(rw, rh) < 0.75) continue;
      if (area / (rw * rh) < 0.8) continue;
      // 塗りつぶし率(輪郭の内側だけで数える): 黒い正方形は ほぼ1、中抜き(左上)は約0.75
      const br = cv.boundingRect(c);
      const mask = cv.Mat.zeros(br.height, br.width, cv.CV_8UC1);
      const one = new cv.MatVector();
      one.push_back(c);
      cv.drawContours(mask, one, 0, new cv.Scalar(255), cv.FILLED, cv.LINE_8, new cv.Mat(), 0, new cv.Point(-br.x, -br.y));
      const roi = bin.roi(br);
      const both = new cv.Mat();
      cv.bitwise_and(roi, mask, both);
      const fill = cv.countNonZero(both) / Math.max(1, cv.countNonZero(mask));
      for (const m of [mask, one, roi, both]) m.delete();
      // マス目の向きに合わせて点を取る(fx, fy は辺の長さに対する割合)
      const side = (rw + rh) / 2;
      const ang = (rect.angle * Math.PI) / 180;
      const ink = (fx: number, fy: number) => {
        const x = Math.round(rect.center.x + side * (fx * Math.cos(ang) - fy * Math.sin(ang)));
        const y = Math.round(rect.center.y + side * (fx * Math.sin(ang) + fy * Math.cos(ang)));
        return x >= 0 && y >= 0 && x < bin.cols && y < bin.rows && bin.ucharPtr(y, x)[0] > 0;
      };
      // 中央(中抜き部分)と、その外側の輪の8点
      const center = [[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].filter(([x, y]) => ink(x, y)).length;
      const annulus = [[0.37, 0], [-0.37, 0], [0, 0.37], [0, -0.37], [0.37, 0.37], [-0.37, 0.37], [0.37, -0.37], [-0.37, -0.37]].every(([x, y]) => ink(x, y));
      const solid = fill >= C.markerSolidFill && center === 5 && annulus;
      const ring = fill >= C.markerMinFill && fill < C.markerSolidFill && center === 0 && annulus;
      if (!solid && !ring) continue;
      out.push({ cx: rect.center.x, cy: rect.center.y, area, ring });
    } finally {
      c.delete();
    }
  }
  return out;
}

/** 候補から四隅を選び、[tl, tr, br, bl] の順に並べる。見つからなければ null */
function pickCorners(cands: Candidate[]): Candidate[] | null {
  // 同じ場所の重複(外側と内側の輪郭)をまとめる
  const uniq: Candidate[] = [];
  for (const c of [...cands].sort((a, b) => b.area - a.area)) {
    if (uniq.some((u) => Math.hypot(u.cx - c.cx, u.cy - c.cy) < Math.sqrt(u.area) / 2)) continue;
    uniq.push(c);
  }
  if (uniq.length < 4) return null;
  let best: Candidate[] | null = null;
  let bestArea = 0;
  const pool = uniq.slice(0, 10);
  for (let a = 0; a < pool.length; a++)
    for (let b = a + 1; b < pool.length; b++)
      for (let c = b + 1; c < pool.length; c++)
        for (let d = c + 1; d < pool.length; d++) {
          const four = [pool[a], pool[b], pool[c], pool[d]];
          const areas = four.map((q) => q.area);
          if (Math.min(...areas) / Math.max(...areas) < C.markerAreaRatio) continue;
          if (four.filter((q) => q.ring).length !== 1) continue;
          const ordered = orderClockwise(four);
          if (!pageShaped(ordered)) continue;
          const hull = polygonArea(ordered);
          if (hull > bestArea) {
            bestArea = hull;
            best = ordered;
          }
        }
  if (!best) return null;
  const ringIdx = best.findIndex((q) => q.ring);
  return [...best.slice(ringIdx), ...best.slice(0, ringIdx)];
}

/** 左上(中抜き)から時計回りに並べた4点が、用紙のマーク配置に近い縦横比か */
function pageShaped(ordered: Candidate[]): boolean {
  const i = ordered.findIndex((q) => q.ring);
  const [tl, tr, br, bl] = [0, 1, 2, 3].map((k) => ordered[(i + k) % 4]);
  const d = (a: Candidate, b: Candidate) => Math.hypot(a.cx - b.cx, a.cy - b.cy);
  const wTop = (d(tl, tr) + d(bl, br)) / 2;
  const hSide = (d(tl, bl) + d(tr, br)) / 2;
  const expected = (MARKER_CENTERS.bl.y - MARKER_CENTERS.tl.y) / (MARKER_CENTERS.tr.x - MARKER_CENTERS.tl.x);
  const ratio = hSide / wTop / expected;
  return ratio > 1 - C.pageAspectTolerance && ratio < 1 + C.pageAspectTolerance;
}

function orderClockwise(pts: Candidate[]): Candidate[] {
  const cx = pts.reduce((s, p) => s + p.cx, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.cy, 0) / pts.length;
  // 画像座標(y下向き)で atan2 の昇順 = 時計回り
  return [...pts].sort((p, q) => Math.atan2(p.cy - cy, p.cx - cx) - Math.atan2(q.cy - cy, q.cx - cx));
}

function polygonArea(p: Candidate[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    s += p[i].cx * p[j].cy - p[j].cx * p[i].cy;
  }
  return Math.abs(s) / 2;
}

function sharpness(cv: CV, img: CV, keep: <T extends { delete(): void }>(m: T) => T): number {
  const lap = keep(new cv.Mat());
  cv.Laplacian(img, lap, cv.CV_64F);
  const mean = keep(new cv.Mat());
  const std = keep(new cv.Mat());
  cv.meanStdDev(lap, mean, std);
  return std.doubleAt(0, 0) ** 2;
}

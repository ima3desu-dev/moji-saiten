import type { GrayImage } from '../core/image';
import { MARKER_CENTERS, PAGE } from '../sheet/layout';
import { READER_CONFIG as C } from './config';
import { loadCv, type CV } from './cv';

export type DetectFailure = 'markers_not_found' | 'too_blurry' | 'too_small';
export const SHEET_PX_PER_MM = 4;
export const SHEET_W = PAGE.w * SHEET_PX_PER_MM;
export const SHEET_H = PAGE.h * SHEET_PX_PER_MM;

interface Candidate {
  cx: number;
  cy: number;
  area: number;
  ring: boolean;
}

export type DetectResult = { ok: true; sheet: GrayImage } | { ok: false; reason: DetectFailure };

/** 写真から用紙を見つけ、向きとゆがみを直した 840×1188 の濃淡画像を返す */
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
    if (!corners) return { ok: false, reason: 'markers_not_found' };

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

    if (sharpness(cv, warped, keep) < C.minSharpness) return { ok: false, reason: 'too_blurry' };
    return { ok: true, sheet: { width: SHEET_W, height: SHEET_H, data: new Uint8Array(warped.data) } };
  } finally {
    for (const m of mats) m.delete();
  }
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
      // 輪郭内の塗りつぶし率と中心の明るさ
      const br = cv.boundingRect(c);
      const roi = bin.roi(br);
      const fill = cv.countNonZero(roi) / area;
      const centerInk = bin.ucharPtr(Math.round(rect.center.y), Math.round(rect.center.x))[0] > 0;
      roi.delete();
      if (fill < C.markerMinFill) continue;
      out.push({ cx: rect.center.x, cy: rect.center.y, area, ring: !centerInk });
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

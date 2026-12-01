import type { PracticeSet } from '../data/sets';
import { cellRect, idBitRect, MARKER, MARKER_CENTERS, PAGE, TITLE, ID_BITS } from './layout';
import { encodeSheetId } from './sheetId';

export const MODEL_SCALE = 0.75; // お手本の字はマスの75%
export const PRACTICE_COLS = 4;
const GUIDE = '#c8c8c8';
/**
 * マス中央の十字の補助線は、小さな点の並びにする。
 * 読み取りでは小さな点は「ごみ」として消えるので、補助線の上に書いた鉛筆の線を消さずに済む。
 */
const DOT_GAP = 1.6;
const DOTS = `stroke="#bdbdbd" stroke-width="0.35" stroke-linecap="round" stroke-dasharray="0 ${DOT_GAP}"`;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 印刷用の練習用紙(A4)をSVG文字列で返す */
export function renderSheetSvg(set: PracticeSet, fontFamily = 'Klee One'): string {
  const parts: string[] = [];
  const half = MARKER.size / 2;
  for (const [key, c] of Object.entries(MARKER_CENTERS)) {
    parts.push(
      `<rect data-role="marker" x="${c.x - half}" y="${c.y - half}" width="${MARKER.size}" height="${MARKER.size}" fill="#000"/>`,
    );
    if (key === 'tl') {
      const r = MARKER.ringInner / 2;
      parts.push(`<rect x="${c.x - r}" y="${c.y - r}" width="${MARKER.ringInner}" height="${MARKER.ringInner}" fill="#fff"/>`);
    }
  }
  encodeSheetId(set.id).forEach((bit, i) => {
    if (!bit) return;
    const r = idBitRect(i);
    parts.push(`<rect data-role="idbit" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="#000"/>`);
  });
  // ID 欄の位置が分かるよう、細い枠だけ描く(読み取りには使わない)
  const first = idBitRect(0);
  const last = idBitRect(ID_BITS.count - 1);
  parts.push(
    `<rect x="${first.x - 1}" y="${first.y - 1}" width="${last.x + last.w - first.x + 2}" height="${first.h + 2}" fill="none" stroke="${GUIDE}" stroke-width="0.2"/>`,
  );
  parts.push(
    `<text x="${TITLE.x}" y="${TITLE.y}" font-family="${fontFamily}" font-size="${TITLE.size}" text-anchor="middle" fill="#000">${esc(set.name)}</text>`,
  );

  set.chars.forEach((ch, row) => {
    const m = cellRect(row, 0);
    const fs = m.w * MODEL_SCALE;
    parts.push(`<rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" fill="none" stroke="${GUIDE}" stroke-width="0.3"/>`);
    parts.push(
      `<text data-role="model" x="${m.x + m.w / 2}" y="${m.y + m.h / 2 + fs * 0.38}" font-family="${fontFamily}" font-size="${fs}" text-anchor="middle" fill="#b0b0b0">${esc(ch)}</text>`,
    );
    for (let a = 0; a < PRACTICE_COLS; a++) {
      const r = cellRect(row, a + 1);
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      parts.push(
        `<g data-role="practice"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="none" stroke="${GUIDE}" stroke-width="0.3"/>` +
          `<line x1="${cx}" y1="${r.y + DOT_GAP}" x2="${cx}" y2="${r.y + r.h - DOT_GAP / 2}" ${DOTS}/>` +
          `<line x1="${r.x + DOT_GAP}" y1="${cy}" x2="${r.x + r.w - DOT_GAP / 2}" y2="${cy}" ${DOTS}/></g>`,
      );
    }
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}mm" height="${PAGE.h}mm" viewBox="0 0 ${PAGE.w} ${PAGE.h}">` +
    `<rect width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>` +
    parts.join('') +
    `</svg>`
  );
}

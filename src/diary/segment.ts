import type { BinaryImage } from '../core/image';
import type { Token, TokenKind } from './tokens';

export interface CharBox {
  /** 何行目か(0〜2) */
  row: number;
  /** 行の画像の中での左右の端(px)。字と字のすきまも含む */
  x0: number;
  x1: number;
}

export interface SegmentResult {
  boxes: CharBox[];
  /** 1字あたりの「区切りにくさ」(小さいほどよく合っている) */
  costPerChar: number;
  /** 入力した文章と書いてある量が合っていて、区切りを信じてよいか */
  ok: boolean;
}

/** 字の幅の目安(全角の字 = 1) */
const UNIT: Record<TokenKind, number> = { full: 1, small: 0.7, punct: 0.55 };

export const SEGMENT_CONFIG = {
  /** 行の右のほうで、書いた字からこれ(行の高さの倍)以上はなれたインクは、字ではない(ロゴ・イラスト) */
  trailingGap: 1.6,
  /** 字の間隔(行の高さに対する割合)として、ありえる範囲 */
  minPitch: 0.4,
  maxPitch: 1.6,
  /** 1字の幅として、目安の何倍まで認めるか */
  minWidth: 0.35,
  maxWidth: 2.0,
  /** インクの上で区切ることの重み */
  cutWeight: 3,
  /** 字の範囲にインクがまったくないときの重み(前の字に記号を取られて、空になるのを防ぐ) */
  emptyPenalty: 2,
  /** これより区切りにくければ、文章と書いてある量が合っていないとみなす */
  maxCostPerChar: 0.45,
};

/** 行ごとの、字を書いた範囲(左端〜右端)。右のほうの、はなれたインクは除く */
function writingSpan(col: number[], h: number): [number, number] | null {
  let first = -1;
  let last = -1;
  let gap = 0;
  for (let x = 0; x < col.length; x++) {
    if (col[x] > 0) {
      if (first < 0) first = x;
      else if (gap >= SEGMENT_CONFIG.trailingGap * h) break;
      last = x;
      gap = 0;
    } else if (first >= 0) gap++;
  }
  return first < 0 ? null : [first, last + 1];
}

/**
 * 入力した文章の字を、3行にまたがって順に割り当てて、1字ずつの区切りを決める。
 * 字の幅の目安とのずれと、インクの上で区切ることを損失にした動的計画法。
 */
export function segment(rows: BinaryImage[], tokens: Token[]): SegmentResult {
  const fail: SegmentResult = { boxes: [], costPerChar: Infinity, ok: false };
  const N = tokens.length;
  if (!N) return fail;
  const C = SEGMENT_CONFIG;

  const cols = rows.map((b) => {
    const c = new Array<number>(b.width).fill(0);
    for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) c[x] += b.data[y * b.width + x];
    return c;
  });
  const used = rows
    .map((b, r) => {
      // 列ごとのインクの累積(範囲の中のインクの量をすぐ出すため)
      const acc = new Float64Array(b.width + 1);
      for (let x = 0; x < b.width; x++) acc[x + 1] = acc[x] + cols[r][x];
      return { r, h: b.height, span: writingSpan(cols[r], b.height), col: cols[r], acc };
    })
    .filter((u) => u.span !== null) as { r: number; h: number; span: [number, number]; col: number[]; acc: Float64Array }[];
  if (!used.length) return fail;

  // 書いてある幅の合計と、入力した字の幅の目安の合計から、字の間隔を決める
  const h = used.reduce((s, u) => s + u.h, 0) / used.length;
  const totalWidth = used.reduce((s, u) => s + (u.span[1] - u.span[0]), 0);
  const totalUnits = tokens.reduce((s, t) => s + UNIT[t.kind], 0);
  const pitch = totalWidth / totalUnits;
  if (pitch / h < C.minPitch || pitch / h > C.maxPitch) return fail;

  // 区切りの候補(各行の範囲を step px ごと)
  const step = Math.max(2, Math.round(h / 40));
  const nodes: { row: number; x: number; cut: number }[] = [];
  const rowStart: number[] = [];
  const rowEnd: number[] = [];
  for (const u of used) {
    rowStart.push(nodes.length);
    for (let x = u.span[0]; ; x += step) {
      const xx = Math.min(x, u.span[1]);
      const ink = Math.max(u.col[xx - 1] ?? 0, u.col[xx] ?? 0, u.col[xx + 1] ?? 0) / u.h;
      nodes.push({ row: u.r, x: xx, cut: xx === u.span[1] ? 0 : ink });
      if (xx === u.span[1]) break;
    }
    rowEnd.push(nodes.length - 1);
  }
  const P = nodes.length;
  const dp = new Float64Array((N + 1) * P).fill(Infinity);
  const from = new Int32Array((N + 1) * P).fill(-1);
  dp[rowStart[0]] = 0;

  for (let k = 0; k < N; k++) {
    const e = pitch * UNIT[tokens[k].kind];
    const lo = C.minWidth * e;
    const hi = C.maxWidth * e;
    for (let ri = 0; ri < used.length; ri++) {
      const acc = used[ri].acc;
      for (let a = rowStart[ri]; a < rowEnd[ri]; a++) {
        const base = dp[k * P + a];
        if (base === Infinity) continue;
        const xa = nodes[a].x;
        for (let b = a + 1; b <= rowEnd[ri]; b++) {
          const w = nodes[b].x - xa;
          if (w < lo) continue;
          if (w > hi) break;
          const d = (w - e) / e;
          const empty = acc[nodes[b].x] - acc[xa] === 0 ? C.emptyPenalty : 0;
          const cost = base + d * d + C.cutWeight * nodes[b].cut + empty;
          const idx = (k + 1) * P + b;
          if (cost < dp[idx]) {
            dp[idx] = cost;
            from[idx] = a;
          }
        }
      }
      // 行の右端まで来たら、次の行の左端から続ける
      if (ri + 1 < used.length) {
        const endIdx = (k + 1) * P + rowEnd[ri];
        const nextIdx = (k + 1) * P + rowStart[ri + 1];
        if (dp[endIdx] < dp[nextIdx]) {
          dp[nextIdx] = dp[endIdx];
          from[nextIdx] = -2 - rowEnd[ri]; // 行の変わり目(字は置かない)
        }
      }
    }
  }

  const last = rowEnd[used.length - 1];
  const total = dp[N * P + last];
  if (total === Infinity) return fail;

  // たどりなおして、字ごとの範囲を取り出す
  const boxes: CharBox[] = [];
  let k = N;
  let b = last;
  while (k > 0) {
    const f = from[k * P + b];
    if (f <= -2) {
      b = -2 - f;
      continue;
    }
    boxes.push({ row: nodes[b].row, x0: nodes[f].x, x1: nodes[b].x });
    b = f;
    k--;
  }
  boxes.reverse();
  const costPerChar = total / N;
  return { boxes, costPerChar, ok: costPerChar <= C.maxCostPerChar };
}

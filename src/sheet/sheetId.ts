/**
 * 用紙ID(15マス): [始まり=黒, セットID 9bit(上位から), 検査 4bit, 終わり=黒]
 * 検査 = Σ (k+1)·bit_k mod 16(k はセットIDの上位からの順番)。読み違い1マスは必ず見つかる。
 */
const DATA = 9;
const CHECK = 4;

function checksum(data: boolean[]): number {
  return data.reduce((s, b, k) => s + (b ? k + 1 : 0), 0) % (1 << CHECK);
}

export function encodeSheetId(setId: number): boolean[] {
  if (!Number.isInteger(setId) || setId < 0 || setId >= 1 << DATA) throw new RangeError(`setId out of range: ${setId}`);
  const data: boolean[] = [];
  for (let i = DATA - 1; i >= 0; i--) data.push(((setId >> i) & 1) === 1);
  const c = checksum(data);
  const check: boolean[] = [];
  for (let i = CHECK - 1; i >= 0; i--) check.push(((c >> i) & 1) === 1);
  return [true, ...data, ...check, true];
}

export function decodeSheetId(bits: boolean[]): number | null {
  if (bits.length !== DATA + CHECK + 2 || !bits[0] || !bits[bits.length - 1]) return null;
  const data = bits.slice(1, 1 + DATA);
  const check = bits.slice(1 + DATA, 1 + DATA + CHECK).reduce((v, b) => (v << 1) | (b ? 1 : 0), 0);
  if (checksum(data) !== check) return null;
  return data.reduce((v, b) => (v << 1) | (b ? 1 : 0), 0);
}

/** 以前の用紙(8マス): 上位6bit=セットID、下位2bit=(1の個数 mod 4) */
export function decodeLegacySheetId(bits: boolean[]): number | null {
  if (bits.length !== 8) return null;
  let id = 0;
  for (let i = 0; i < 6; i++) id = (id << 1) | (bits[i] ? 1 : 0);
  const check = (bits[6] ? 2 : 0) | (bits[7] ? 1 : 0);
  return bits.slice(0, 6).filter(Boolean).length % 4 === check ? id : null;
}

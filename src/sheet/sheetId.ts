/** 用紙ID: 上位6bit=セットID(0..63)、下位2bit=(上位6bitの1の個数 mod 4) */
export function encodeSheetId(setId: number): boolean[] {
  if (!Number.isInteger(setId) || setId < 0 || setId > 63) throw new RangeError(`setId out of range: ${setId}`);
  const bits: boolean[] = [];
  for (let i = 5; i >= 0; i--) bits.push(((setId >> i) & 1) === 1);
  const check = bits.filter(Boolean).length % 4;
  bits.push((check & 2) === 2, (check & 1) === 1);
  return bits;
}

export function decodeSheetId(bits: boolean[]): number | null {
  if (bits.length !== 8) return null;
  let id = 0;
  for (let i = 0; i < 6; i++) id = (id << 1) | (bits[i] ? 1 : 0);
  const check = (bits[6] ? 2 : 0) | (bits[7] ? 1 : 0);
  return bits.slice(0, 6).filter(Boolean).length % 4 === check ? id : null;
}

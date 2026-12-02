import { encodeSheetId, decodeSheetId, decodeLegacySheetId } from '../../src/sheet/sheetId';

test('roundtrip_all_ids', () => {
  for (let id = 0; id < 512; id++) {
    const bits = encodeSheetId(id);
    expect(bits).toHaveLength(15);
    expect(bits[0]).toBe(true); // 始まりの印
    expect(bits[14]).toBe(true); // 終わりの印
    expect(decodeSheetId(bits)).toBe(id);
  }
});

test('invalid_checksum_returns_null (any single misread)', () => {
  for (let id = 0; id < 512; id++) {
    for (let i = 0; i < 15; i++) {
      const bits = encodeSheetId(id);
      bits[i] = !bits[i];
      expect(decodeSheetId(bits)).toBeNull();
    }
  }
});

test('most_double_misreads_are_caught', () => {
  let missed = 0;
  let total = 0;
  for (let id = 0; id < 512; id += 7) {
    for (let i = 1; i < 14; i++)
      for (let j = i + 1; j < 14; j++) {
        const bits = encodeSheetId(id);
        bits[i] = !bits[i];
        bits[j] = !bits[j];
        total++;
        if (decodeSheetId(bits) !== null) missed++;
      }
  }
  expect(missed / total).toBeLessThan(0.05);
});

test('wrong_length_returns_null', () => {
  expect(decodeSheetId([true, false])).toBeNull();
});

test('legacy_8_square_ids_still_decode', () => {
  // 以前の用紙: 上位6bit=セットID、下位2bit=(1の個数 mod 4)
  const legacy = (id: number) => {
    const b = [5, 4, 3, 2, 1, 0].map((k) => ((id >> k) & 1) === 1);
    const c = b.filter(Boolean).length % 4;
    return [...b, (c & 2) === 2, (c & 1) === 1];
  };
  for (let id = 0; id < 16; id++) expect(decodeLegacySheetId(legacy(id))).toBe(id);
  const bad = legacy(9);
  bad[7] = !bad[7];
  expect(decodeLegacySheetId(bad)).toBeNull();
});

import { encodeSheetId, decodeSheetId } from '../../src/sheet/sheetId';

test('roundtrip_all_ids', () => {
  for (let id = 0; id < 64; id++) {
    const bits = encodeSheetId(id);
    expect(bits).toHaveLength(8);
    expect(decodeSheetId(bits)).toBe(id);
  }
});

test('invalid_checksum_returns_null', () => {
  for (let id = 0; id < 64; id++) {
    for (let i = 0; i < 8; i++) {
      const bits = encodeSheetId(id);
      bits[i] = !bits[i];
      expect(decodeSheetId(bits)).toBeNull();
    }
  }
});

test('wrong_length_returns_null', () => {
  expect(decodeSheetId([true, false])).toBeNull();
});

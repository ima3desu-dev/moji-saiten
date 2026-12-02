// @vitest-environment jsdom
import { renderSheetSvg } from '../../src/sheet/renderSheet';
import { encodeSheetId } from '../../src/sheet/sheetId';
import { getSet } from '../../src/data/sets';

const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

test('has_four_markers_and_id_bits', () => {
  const set = getSet(9)!;
  const doc = parse(renderSheetSvg(set));
  expect(doc.querySelectorAll('[data-role="marker"]')).toHaveLength(4);
  expect(doc.querySelectorAll('[data-role="idbit"]')).toHaveLength(encodeSheetId(9).filter(Boolean).length);
});

test('has_model_chars_in_order', () => {
  const set = getSet(6)!;
  const doc = parse(renderSheetSvg(set));
  const chars = [...doc.querySelectorAll('[data-role="model"]')].map((e) => e.textContent);
  expect(chars).toEqual(set.chars);
});

test('practice_cell_count', () => {
  const set = getSet(6)!;
  const doc = parse(renderSheetSvg(set));
  expect(doc.querySelectorAll('[data-role="practice"]')).toHaveLength(set.chars.length * 4);
});

test('short_set_renders_fewer_rows', () => {
  const set = getSet(5)!;
  expect(set.chars).toHaveLength(6);
  const doc = parse(renderSheetSvg(set));
  expect(doc.querySelectorAll('[data-role="model"]')).toHaveLength(6);
});

test('is_a4_svg_with_title', () => {
  const svg = renderSheetSvg(getSet(0)!);
  expect(svg).toContain('width="210mm"');
  expect(svg).toContain('height="297mm"');
  expect(svg).toContain('ひらがな 1');
});

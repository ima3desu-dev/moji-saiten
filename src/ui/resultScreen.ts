import type { BinaryImage } from '../core/image';
import { getSet } from '../data/sets';
import type { CellImage } from '../reader/readSheet';
import { ADVICE_TEXT } from '../scoring/advice';
import { addHistory, previousCharScore, previousSetTotal } from '../store/history';
import type { AppContext, Route } from './app';
import { button, h } from './dom';

function thumb(b: BinaryImage): HTMLImageElement | HTMLSpanElement {
  const c = document.createElement('canvas');
  c.width = b.width;
  c.height = b.height;
  const g = c.getContext('2d')!;
  const img = g.createImageData(b.width, b.height);
  for (let i = 0; i < b.data.length; i++) {
    const v = b.data[i] ? 40 : 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return h('img', { src: c.toDataURL(), alt: '', class: 'thumb' });
}

const diffText = (now: number | null, prev: number | null) => {
  if (now == null || prev == null) return '';
  const d = now - prev;
  return d > 0 ? `前回より +${d}点!` : d === 0 ? '前回と おなじ' : 'つぎは がんばろう';
};

export function resultScreen(ctx: AppContext, route: Extract<Route, { name: 'result' }>): HTMLElement {
  const { result, cells } = route.outcome;
  const set = getSet(result.setId)!;
  const pid = ctx.profileId!;
  const prevTotal = previousSetTotal(ctx.kv, pid, set.id, route.at);
  const prevChars = result.chars.map((c) => previousCharScore(ctx.kv, pid, c.char, route.at));
  addHistory(ctx.kv, {
    at: route.at,
    profileId: pid,
    setId: set.id,
    total: result.total,
    chars: result.chars.map((c) => ({ char: c.char, score: c.score })),
  });

  const cellsByRow = (row: number) => cells.filter((c: CellImage) => c.row === row);
  return h(
    'main',
    { class: 'screen' },
    h('div', { class: 'top' }, h('h1', {}, 'けっか'), button('ホーム', () => ctx.go({ name: 'home' }), 'link')),
    h('p', { class: 'set-name' }, set.name),
    h(
      'div',
      { class: 'total' },
      h('span', { 'data-testid': 'total' }, result.total == null ? '—' : String(result.total)),
      h('span', { class: 'unit' }, '点'),
    ),
    h('p', { class: 'diff' }, diffText(result.total, prevTotal)),
    ctx.kv.persistent ? null : h('p', { class: 'note small' }, 'この きろくは のこりません'),
    h(
      'ol',
      { class: 'chars' },
      ...result.chars.map((c, i) =>
        h(
          'li',
          { class: 'char-row', 'data-testid': 'char-row' },
          h('span', { class: 'model' }, c.char),
          h(
            'div',
            { class: 'cells' },
            ...cellsByRow(c.row).map((cell, k) =>
              h(
                'figure',
                {},
                cell.empty ? h('span', { class: 'thumb empty' }) : thumb(cell.ink),
                h('figcaption', {}, c.cells[k]?.empty ? '—' : String(c.cells[k]?.total ?? '')),
              ),
            ),
          ),
          h(
            'div',
            { class: 'char-score' },
            h('strong', {}, c.score == null ? '未記入' : `${c.score}点`),
            h('span', { class: 'diff small' }, diffText(c.score, prevChars[i])),
            c.advice ? h('p', { class: 'advice' }, ADVICE_TEXT[c.advice]) : null,
          ),
        ),
      ),
    ),
    button('もう一度 さいてんする', () => ctx.go({ name: 'capture' }), 'secondary'),
    button('きろく', () => ctx.go({ name: 'history' }), 'secondary'),
  );
}

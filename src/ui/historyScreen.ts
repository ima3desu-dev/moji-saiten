import { getSet } from '../data/sets';
import { DIARY_SET_ID } from './diaryScreen';
import { listHistory } from '../store/history';
import type { AppContext } from './app';
import { button, h } from './dom';

export function historyScreen(ctx: AppContext): HTMLElement {
  const items = ctx.profileId ? listHistory(ctx.kv, ctx.profileId) : [];
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  return h(
    'main',
    { class: 'screen' },
    h('div', { class: 'top' }, h('h1', {}, 'きろく'), button('ホーム', () => ctx.go({ name: 'home' }), 'link')),
    items.length === 0 ? h('p', { class: 'note' }, 'まだ きろくが ないよ') : null,
    h(
      'ul',
      { class: 'history' },
      ...items.map((e) =>
        h(
          'li',
          { 'data-testid': 'history-item' },
          h('span', { class: 'date' }, fmt(e.at)),
          h('span', { class: 'name' }, e.setId === DIARY_SET_ID ? 'にっき' : (getSet(e.setId)?.name ?? '')),
          h('span', { class: 'bar', style: `--v:${e.total ?? 0}`, 'aria-hidden': 'true' }),
          h('strong', {}, e.total == null ? '—' : `${e.total}点`),
        ),
      ),
    ),
  );
}

import { PRACTICE_SETS } from '../data/sets';
import { previousSetTotal } from '../store/history';
import { listProfiles } from '../store/profiles';
import type { AppContext } from './app';
import { button, h } from './dom';

export function homeScreen(ctx: AppContext): HTMLElement {
  const name = listProfiles(ctx.kv).find((p) => p.id === ctx.profileId)?.name ?? '';
  const now = new Date().toISOString();
  const group = (title: string, from: number, to: number) =>
    h(
      'section',
      { class: 'card' },
      h('h2', {}, title),
      h(
        'div',
        { class: 'grid' },
        ...PRACTICE_SETS.filter((s) => s.id >= from && s.id <= to).map((s) => {
          const prev = ctx.profileId ? previousSetTotal(ctx.kv, ctx.profileId, s.id, now) : null;
          const b = button(s.name, () => ctx.go({ name: 'print', setId: s.id }), 'set');
          b.setAttribute('aria-label', s.name);
          b.append(h('span', { class: 'chars', 'aria-hidden': 'true' }, s.chars.join('')));
          if (prev != null) b.append(h('span', { class: 'prev', 'aria-hidden': 'true' }, `前回 ${prev}点`));
          return b;
        }),
      ),
    );
  return h(
    'main',
    { class: 'screen' },
    h('div', { class: 'top' }, h('h1', {}, `${name} さん`), button('だれ?', () => ctx.go({ name: 'profiles' }), 'link')),
    button('さいてんする', () => ctx.go({ name: 'capture' }), 'primary big'),
    h('p', { class: 'note' }, 'れんしゅうする セットを えらぶと、ようしを いんさつ できるよ'),
    group('ひらがな', 0, 5),
    group('1年の 漢字', 6, 15),
    button('きろく', () => ctx.go({ name: 'history' }), 'secondary'),
  );
}

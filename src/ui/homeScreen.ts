import type { PracticeSet } from '../data/sets';
import { setPicker } from './setPicker';
import { previousSetTotal } from '../store/history';
import { listProfiles } from '../store/profiles';
import type { AppContext } from './app';
import { button, h } from './dom';

export function homeScreen(ctx: AppContext): HTMLElement {
  const name = listProfiles(ctx.kv).find((p) => p.id === ctx.profileId)?.name ?? '';
  const now = new Date().toISOString();
  const prev = (s: PracticeSet) => {
    const p = ctx.profileId ? previousSetTotal(ctx.kv, ctx.profileId, s.id, now) : null;
    return p == null ? null : h('span', { class: 'prev', 'aria-hidden': 'true' }, `前回 ${p}点`);
  };
  // ひらがなと1年は開いておく。ほかの学年は、ひらくとセットが出る
  const picker = setPicker((s) => ctx.go({ name: 'print', setId: s.id }), new Set(['hiragana', 'g1']), prev);
  return h(
    'main',
    { class: 'screen' },
    h('div', { class: 'top' }, h('h1', {}, `${name} さん`), button('だれ?', () => ctx.go({ name: 'profiles' }), 'link')),
    button('さいてんする', () => ctx.go({ name: 'capture' }), 'primary big'),
    button('にっきを さいてん', () => ctx.go({ name: 'diary' }), 'secondary big'),
    h('p', { class: 'note' }, 'れんしゅうする セットを えらぶと、ようしを いんさつ できるよ'),
    picker,
    button('きろく', () => ctx.go({ name: 'history' }), 'secondary'),
  );
}

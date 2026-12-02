import { GROUPS, setsInGroup, type PracticeSet } from '../data/sets';
import { button, h } from './dom';

/**
 * 練習セットを、ひらがな・学年ごとに開け閉めできるまとまりで並べる。
 * open: 最初から開いておくグループ。extra: ボタンに足す表示(前回の点数など)
 */
export function setPicker(
  onPick: (s: PracticeSet) => void,
  open: Set<string>,
  extra?: (s: PracticeSet) => Node | null,
): HTMLElement {
  return h(
    'div',
    { class: 'stack' },
    ...GROUPS.map((g) => {
      const sets = setsInGroup(g.key);
      const d = h(
        'details',
        { class: 'card group', open: open.has(g.key) },
        h('summary', {}, h('span', { class: 'group-label' }, g.label), h('span', { class: 'count' }, `${sets.length}まい`)),
        h(
          'div',
          { class: 'grid' },
          ...sets.map((s) => {
            const b = button(s.name, () => onPick(s), 'set');
            b.setAttribute('aria-label', s.name);
            b.append(h('span', { class: 'chars', 'aria-hidden': 'true' }, s.chars.join('')));
            const e = extra?.(s);
            if (e) b.append(e);
            return b;
          }),
        ),
      );
      return d;
    }),
  );
}

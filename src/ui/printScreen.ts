import { getSet } from '../data/sets';
import { renderSheetSvg } from '../sheet/renderSheet';
import { groupPdfPath, sheetPdfPath } from '../sheet/sheetPdf';
import { GROUPS, setsInGroup } from '../data/sets';
import type { AppContext } from './app';
import { button, h } from './dom';

export function printScreen(ctx: AppContext, setId: number): HTMLElement {
  const set = getSet(setId)!;
  const sheet = h('div', { class: 'sheet' });
  sheet.innerHTML = renderSheetSvg(set);
  return h(
    'main',
    { class: 'screen print-screen' },
    h('div', { class: 'top no-print' }, h('h1', {}, set.name), button('もどる', () => ctx.go({ name: 'home' }), 'link')),
    h('p', { class: 'note no-print' }, 'いんさつの 大きさは 100%(じっすう)に してね。白黒でも だいじょうぶ。'),
    // PDF は A4 の大きさが正確に出るので、スマホからの印刷はこちらがおすすめ
    h('a', { class: 'btn primary big no-print', href: sheetPdfPath(set.id), target: '_blank', rel: 'noopener' }, 'PDFで いんさつ'),
    import.meta.env.MODE === 'artifact'
      ? null
      : button('この画面を いんさつ', () => window.print(), 'secondary no-print'),
    h(
      'a',
      { class: 'link no-print', href: groupPdfPath(set.group), target: '_blank', rel: 'noopener' },
      `${GROUPS.find((g) => g.key === set.group)!.label}の ぜんぶの ようし(${setsInGroup(set.group).length}まい)の PDF`,
    ),
    sheet,
  );
}

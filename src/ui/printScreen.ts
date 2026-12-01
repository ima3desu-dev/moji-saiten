import { getSet } from '../data/sets';
import { renderSheetSvg } from '../sheet/renderSheet';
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
    // claude.ai のページの中からは印刷できないので、その版では印刷用 PDF を案内する
    import.meta.env.MODE === 'artifact'
      ? h('p', { class: 'note no-print' }, 'この ページからは いんさつ できません。おうちの人に「いんさつ用 PDF」から この ようしを いんさつ してもらってね。')
      : button('ようしを いんさつ', () => window.print(), 'primary big no-print'),
    sheet,
  );
}

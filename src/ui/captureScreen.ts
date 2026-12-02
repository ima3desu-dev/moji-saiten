import { gradePhoto } from '../app/gradePhoto';
import { PRACTICE_SETS } from '../data/sets';
import type { RetakeReason } from '../app/gradePhoto';
import type { AppContext } from './app';
import { button, h } from './dom';
import { fileToRgba } from './photo';

const RETAKE: Record<RetakeReason, string> = {
  no_ink: '字が 見つからなかったよ。こく 書くか、明るい ところで とってね',
  markers_not_found: '4つの ■ が ぜんぶ うつるように とってね',
  too_blurry: 'ぶれているよ。スマホを うごかさずに とってね',
  too_small: 'もう少し 近づいて とってね',
};

export function captureScreen(ctx: AppContext): HTMLElement {
  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const choose = h('div', { class: 'stack' });
  let photo: { rgba: Uint8ClampedArray; width: number; height: number } | null = null;

  const grade = async (forcedSetId?: number) => {
    if (!photo) return;
    status.textContent = 'さいてん中…';
    status.className = 'status busy';
    choose.replaceChildren();
    await new Promise((r) => setTimeout(r, 30)); // 表示を先に更新する
    try {
      const o = await gradePhoto(photo.rgba, photo.width, photo.height, ctx.scorer, forcedSetId);
      if (o.kind === 'ok') {
        ctx.go({ name: 'result', outcome: o, at: new Date().toISOString() });
        return;
      }
      status.className = 'status warn';
      if (o.kind === 'retake') {
        status.textContent = RETAKE[o.reason];
      } else {
        status.textContent = 'どの ようしか わからなかったよ。えらんでね';
        choose.append(...PRACTICE_SETS.map((s) => button(s.name, () => grade(s.id), 'secondary')));
      }
    } catch (e) {
      console.error(e);
      status.className = 'status warn';
      status.textContent = 'うまく よみこめなかったよ。もう一度 とってね';
    }
  };

  const onFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    status.textContent = 'しゃしんを よみこみ中…';
    try {
      photo = await fileToRgba(file);
    } catch {
      status.textContent = 'しゃしんを よみこめなかったよ';
      return;
    }
    await grade();
  };

  const cam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', id: 'cam', class: 'visually-hidden', onchange: onFile });
  const lib = h('input', { type: 'file', accept: 'image/*', id: 'lib', class: 'visually-hidden', onchange: onFile });
  return h(
    'main',
    { class: 'screen' },
    h('div', { class: 'top' }, h('h1', {}, 'さいてんする'), button('もどる', () => ctx.go({ name: 'home' }), 'link')),
    h('p', { class: 'note' }, 'ようし ぜんたいと、4すみの ■ が うつるように とってね'),
    // claude.ai のページの中ではカメラを直接ひらけないので、とった写真をえらんでもらう
    ...(import.meta.env.MODE === 'artifact'
      ? [
          h('p', { class: 'note' }, 'さきに スマホの カメラで ようしを とってから、「しゃしんを えらぶ」で その しゃしんを えらんでね。'),
          lib,
          h('label', { for: 'lib', class: 'btn primary big' }, 'しゃしんを えらぶ'),
        ]
      : [
          cam,
          h('label', { for: 'cam', class: 'btn primary big' }, 'カメラで とる'),
          lib,
          h('label', { for: 'lib', class: 'btn secondary' }, 'アルバムから えらぶ'),
        ]),
    status,
    choose,
  );
}

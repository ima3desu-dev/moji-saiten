import type { GrayImage } from '../core/image';
import { detectEntries, type DiaryEntry } from '../diary/detectEntries';
import { gradeDiaryEntry, type DiaryResult } from '../diary/gradeDiary';
import { ADVICE_TEXT } from '../scoring/advice';
import { addHistory, previousSetTotal } from '../store/history';
import type { AppContext } from './app';
import { button, h } from './dom';
import { fileToRgba } from './photo';
import { readDiaryText } from '../diary/ocr';
import { createBrowserRecognizer } from './ocrBrowser';

const recognize = createBrowserRecognizer();

/** 記録の中で、日記の結果を表す番号(練習セットの番号とは重ならない) */
export const DIARY_SET_ID = -1;

/** 濃淡画像を表示用の canvas にする */
function grayCanvas(img: GrayImage): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  const d = g.createImageData(img.width, img.height);
  for (let i = 0; i < img.data.length; i++) {
    d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = img.data[i];
    d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** 空の部分(null)を除いて並べなおす */
const fill = (el: HTMLElement, ...parts: (Node | string | null | undefined)[]) =>
  el.replaceChildren(...parts.filter((p): p is Node | string => p != null));

const scoreColor = (s: number | null) => (s == null ? '#9a948a' : s >= 85 ? '#2f8f5b' : s >= 70 ? '#d08a1f' : '#c0462a');

/** 書いてある枠が1つだけはっきりしていれば、その番号 */
function autoPick(entries: DiaryEntry[]): number | null {
  const sorted = entries.map((e, i) => [e.inked, i] as const).sort((a, b) => b[0] - a[0]);
  if (!sorted.length || sorted[0][0] < 0.003) return null;
  if (sorted.length > 1 && sorted[0][0] < sorted[1][0] * 3) return null;
  return sorted[0][1];
}

export function diaryScreen(ctx: AppContext): HTMLElement {
  const root = h('main', { class: 'screen' });
  let entries: DiaryEntry[] = [];
  let picked: number | null = null;
  let text = '';

  const status = h('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const body = h('div', { class: 'stack' });

  const header = () =>
    h('div', { class: 'top' }, h('h1', {}, 'にっきを さいてん'), button('もどる', () => ctx.go({ name: 'home' }), 'link'));

  const onFile = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    status.className = 'status busy';
    status.textContent = 'しゃしんを よみこみ中…';
    await new Promise((r) => setTimeout(r, 30));
    try {
      const photo = await fileToRgba(file);
      const r = await detectEntries(photo.rgba, photo.width, photo.height);
      if ('error' in r) {
        status.className = 'status warn';
        status.textContent = '日記の 枠が 見つからなかったよ。ページ全体か、1日分を まっすぐ とってね';
        return;
      }
      entries = r.entries;
      picked = autoPick(entries);
      status.className = 'status';
      status.textContent = '';
      showChoose();
    } catch (err) {
      console.error(err);
      status.className = 'status warn';
      status.textContent = 'しゃしんを よみこめなかったよ';
    }
  };

  const showCapture = () => {
    const cam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', id: 'diary-cam', class: 'visually-hidden', onchange: onFile });
    const lib = h('input', { type: 'file', accept: 'image/*', id: 'diary-lib', class: 'visually-hidden', onchange: onFile });
    const artifact = import.meta.env.MODE === 'artifact';
    body.replaceChildren(
      h('p', { class: 'note' }, '日記の ページ全体か、1日分の 枠を まっすぐ とってね。1日分を 大きく とると、よく 読めるよ。'),
      ...(artifact ? [] : [cam, h('label', { for: 'diary-cam', class: 'btn primary big' }, 'カメラで とる')]),
      lib,
      h('label', { for: 'diary-lib', class: `btn ${artifact ? 'primary big' : 'secondary'}` }, artifact ? 'しゃしんを えらぶ' : 'アルバムから えらぶ'),
    );
  };

  const showChoose = (message = '', fromOcr = false) => {
    const list = h('div', { class: 'stack entries' });
    entries.forEach((e, i) => {
      const b = h(
        'button',
        {
          type: 'button',
          class: 'entry',
          'data-testid': 'diary-entry',
          'aria-pressed': String(picked === i),
          'aria-label': `${i + 1}つめの 日`,
          onclick: () => {
            picked = i;
            showChoose();
          },
        },
        grayCanvas(e.image),
      );
      list.append(b);
    });
    const area = h('textarea', { id: 'diary-text', rows: 4, placeholder: 'きょうは、こうえんで あそびました。' }) as HTMLTextAreaElement;
    area.value = text;
    area.addEventListener('input', () => (text = area.value));
    const go = button('さいてんする', () => void grade(), 'primary big');
    // 写真から文章の下書きを読み取る(まちがいは人が直す)
    const read = button('しゃしんから 読み取る', async () => {
      if (picked == null) return showChoose('書いた 日を えらんでね');
      read.disabled = true;
      status.className = 'status busy';
      status.textContent = '読み取り中…(はじめては 少し 時間が かかるよ)';
      try {
        text = await readDiaryText(entries[picked], recognize);
        status.className = 'status';
        status.textContent = '';
        showChoose(text ? '' : '字を 読み取れなかったよ。文章を 入れてね', !!text);
      } catch (err) {
        console.error(err);
        status.className = 'status warn';
        status.textContent = 'うまく 読み取れなかったよ。文章を 入れてね';
        read.disabled = false;
      }
    }, 'secondary');
    fill(
      body,
      h('p', { class: 'note' }, picked == null ? '書いた 日を えらんでね' : `${picked + 1}つめの 日を さいてんするよ`),
      list,
      h('label', { for: 'diary-text', class: 'label' }, '書いた 文章'),
      h('p', { class: 'note small' }, 'その 日に 書いた 文章を、そのまま 入れてね(「、。」も 入れてね)'),
      // claude.ai のページ版には文字認識の部品を置かないので、読み取りは公開版(GitHub Pages)だけ
      import.meta.env.MODE === 'artifact' ? null : read,
      fromOcr ? h('p', { class: 'status warn' }, 'しゃしんから 読み取ったよ。まちがっている ところを なおしてね') : null,
      area,
      message ? h('p', { class: 'status warn' }, message) : null,
      go,
      button('しゃしんを とりなおす', showCapture, 'secondary'),
    );
  };

  const grade = async () => {
    if (picked == null) return showChoose('書いた 日を えらんでね');
    if (!text.trim()) return showChoose('文章を 入れてね');
    status.className = 'status busy';
    status.textContent = 'さいてん中…';
    await new Promise((r) => setTimeout(r, 30));
    const g = await gradeDiaryEntry(entries[picked], text, ctx.scorer, ctx.glyphs);
    status.className = 'status';
    status.textContent = '';
    if (g.kind === 'mismatch') return showChoose('書いてある 字の 数と 文章が あわないみたい。文章を たしかめてね');
    if (g.kind === 'empty') return showChoose('この 日には 字が 見つからなかったよ。ほかの 日を えらんでね');
    showResult(entries[picked], g.result);
  };

  const showResult = (entry: DiaryEntry, r: DiaryResult) => {
    const at = new Date().toISOString();
    const pid = ctx.profileId!;
    const prev = previousSetTotal(ctx.kv, pid, DIARY_SET_ID, at);
    addHistory(ctx.kv, {
      at,
      profileId: pid,
      setId: DIARY_SET_ID,
      total: r.total,
      chars: r.chars.filter((c) => c.score != null).map((c) => ({ char: c.char, score: c.score })),
    });
    // 写真に、字ごとの区切りと点数の色を重ねる
    const canvas = grayCanvas(entry.image);
    const g = canvas.getContext('2d')!;
    g.lineWidth = Math.max(3, entry.image.height / 120);
    for (const c of r.chars) {
      g.strokeStyle = scoreColor(c.score);
      g.strokeRect(c.rect.x + 2, c.rect.y + 4, c.rect.w - 4, c.rect.h - 8);
    }
    const worst = r.chars.filter((c) => c.score != null).sort((a, b) => a.score! - b.score!).slice(0, 5);
    const metric = (label: string, v: number | null) =>
      h(
        'div',
        { class: 'metric', 'data-testid': 'diary-metric' },
        h('span', {}, label),
        h('strong', {}, v == null ? '—' : String(v)),
        h('span', { class: 'bar', style: `--v:${v ?? 0}`, 'aria-hidden': 'true' }),
      );
    const diff = r.total != null && prev != null ? (r.total > prev ? `前回より +${r.total - prev}点!` : r.total === prev ? '前回と おなじ' : 'つぎは がんばろう') : '';
    fill(
      body,
      h('div', { class: 'total' }, h('span', { 'data-testid': 'diary-total' }, r.total == null ? '—' : String(r.total)), h('span', { class: 'unit' }, '点')),
      h('p', { class: 'diff' }, diff),
      h('div', { class: 'entry-result' }, canvas),
      h('div', { class: 'metrics card' }, metric('大きさが そろっている', r.metrics.size), metric('行に そって まっすぐ', r.metrics.line), metric('字と 字の 間', r.metrics.spacing)),
      ...r.advice.map((a) => h('p', { class: 'advice-line' }, a)),
      worst.length ? h('h2', {}, 'がんばりたい 字') : null,
      h(
        'ol',
        { class: 'chars' },
        ...worst.map((c) =>
          h(
            'li',
            { class: 'char-row' },
            h('span', { class: 'model' }, c.char),
            h('div', { class: 'cells' }, h('figure', {}, c.ink ? grayCanvasOfInk(c.ink) : h('span', { class: 'thumb empty' }))),
            h('div', { class: 'char-score' }, h('strong', {}, `${c.score}点`), c.advice ? h('p', { class: 'advice' }, ADVICE_TEXT[c.advice]) : null),
          ),
        ),
      ),
      h('h2', {}, '字ごとの 点数'),
      h(
        'div',
        { class: 'chips' },
        ...r.chars.map((c) =>
          h('span', { class: 'chip', 'data-testid': 'diary-char', style: `--c:${scoreColor(c.score)}` }, c.char, h('small', {}, c.score == null ? '' : String(c.score))),
        ),
      ),
      ctx.kv.persistent ? null : h('p', { class: 'note small' }, 'この きろくは のこりません'),
      button('文章を なおす', () => showChoose(), 'secondary'),
      button('ほかの 日を さいてん', () => ((picked = null), (text = ''), showChoose()), 'secondary'),
    );
  };

  showCapture();
  root.append(header(), status, body);
  return root;
}

function grayCanvasOfInk(ink: { width: number; height: number; data: Uint8Array }): HTMLImageElement {
  const c = document.createElement('canvas');
  c.width = ink.width;
  c.height = ink.height;
  const g = c.getContext('2d')!;
  const d = g.createImageData(ink.width, ink.height);
  for (let i = 0; i < ink.data.length; i++) {
    const v = ink.data[i] ? 40 : 255;
    d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v;
    d.data[i * 4 + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return h('img', { src: c.toDataURL(), alt: '', class: 'thumb' });
}

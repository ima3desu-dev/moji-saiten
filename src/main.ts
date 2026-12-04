import './ui/style.css';
import { setCvImporter } from './reader/cv';
import { createBrowserGlyphRenderer } from './scoring/glyph';
import { createImageCompareScorer } from './scoring/imageCompareScorer';
import { listProfiles } from './store/profiles';
import { createSafeStorage } from './store/storage';
import type { AppContext, Route } from './ui/app';
import { captureScreen } from './ui/captureScreen';
import { diaryScreen } from './ui/diaryScreen';
import { historyScreen } from './ui/historyScreen';
import { homeScreen } from './ui/homeScreen';
import { printScreen } from './ui/printScreen';
import { profileScreen } from './ui/profileScreen';
import { resultScreen } from './ui/resultScreen';

// OpenCV は必要になったときに <script> で読み込む(public/opencv/opencv.js)。
// バンドルすると、モジュールの名前空間に OpenCV 自身の then が混ざり、import が終わらなくなるため。
setCvImporter(
  () =>
    new Promise((resolve, reject) => {
      const s = document.createElement('script');
      // claude.ai のページ版は、許可された CDN から読み込む(バージョンは package.json と同じに固定)
      s.src =
        import.meta.env.MODE === 'artifact'
          ? 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js'
          : new URL('opencv/opencv.js', document.baseURI).href;
      s.async = true;
      s.onload = () => resolve({ cv: (window as unknown as { cv: unknown }).cv });
      s.onerror = () => reject(new Error('opencv.js を読み込めませんでした'));
      document.head.append(s);
    }),
);

let storage: Storage | undefined;
try {
  storage = window.localStorage;
} catch {
  storage = undefined;
}

const app = document.getElementById('app')!;
const glyphs = createBrowserGlyphRenderer('Klee One');
const ctx: AppContext = {
  kv: createSafeStorage(storage),
  scorer: createImageCompareScorer(glyphs),
  glyphs,
  profileId: null,
  go(route: Route) {
    const screen = render(route);
    app.replaceChildren(screen);
    window.scrollTo(0, 0);
  },
};

function render(route: Route): HTMLElement {
  if (route.name !== 'profiles' && !ctx.profileId) return profileScreen(ctx);
  switch (route.name) {
    case 'profiles':
      return profileScreen(ctx);
    case 'home':
      return homeScreen(ctx);
    case 'print':
      return printScreen(ctx, route.setId);
    case 'capture':
      return captureScreen(ctx);
    case 'result':
      return resultScreen(ctx, route);
    case 'diary':
      return diaryScreen(ctx);
    case 'history':
      return historyScreen(ctx);
  }
}

async function start() {
  // お手本フォントの読み込みを待つ(採点でお手本を描くため)
  try {
    await document.fonts.load('48px "Klee One"', '山');
  } catch {
    /* フォントがなくても画面は出す */
  }
  // 1人だけなら選択画面を飛ばす。2人以上なら選択画面(最後に使った子を目立たせる)
  const profiles = listProfiles(ctx.kv);
  if (profiles.length === 1) ctx.profileId = profiles[0].id;
  ctx.go(ctx.profileId ? { name: 'home' } : { name: 'profiles' });
}
void start();

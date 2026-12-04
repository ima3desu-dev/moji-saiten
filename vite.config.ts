import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// mode 'artifact': claude.ai のページとして公開する版(service worker を使えないので PWA なし)
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'artifact' ? [] : [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'もじ さいてん',
        short_name: 'もじさいてん',
        description: '書いた字を 写真で さいてんする れんしゅうアプリ',
        lang: 'ja',
        display: 'standalone',
        background_color: '#fbf7ef',
        theme_color: '#e2683c',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // OpenCV.js(約10MB)とお手本フォントも端末に保存し、オフラインで採点できるようにする
        globPatterns: ['**/*.{js,css,html,ttf,png,svg}'],
        // 文字認識の部品(約12MB)は最初には保存せず、はじめて使ったときに保存する
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: /\/ocr\//,
            handler: 'CacheFirst',
            options: { cacheName: 'ocr', expiration: { maxEntries: 10 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
        // 印刷用 PDF を開くのもページの移動なので、アプリの画面に置き換えない(サーバーから PDF を取る)
        navigateFallbackDenylist: [/\/sheets\//],
      },
    }),
  ],
}));

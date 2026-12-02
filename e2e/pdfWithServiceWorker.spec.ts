import { test, expect } from '@playwright/test';

// オフライン用の service worker が動いていても、印刷用 PDF のリンクを開くと PDF が返ること
// (アプリの画面に置き換わってはいけない)
test('PDF link opens the PDF even when the service worker controls the page', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  // service worker を通るナビゲーションで PDF を開き、返ってきた中身の種類を記録する
  // (service worker が返した応答も、ネットワークからの応答も、ここで見える)
  const types: string[] = [];
  context.on('response', (r) => {
    if (/sheets\/g1\.pdf$/.test(r.url())) types.push(r.headers()['content-type'] ?? '');
  });
  await page.evaluate(() => window.open('sheets/g1.pdf', '_blank'));
  await expect.poll(() => types.length, { timeout: 15000 }).toBeGreaterThan(0);
  // アプリの画面(text/html)ではなく、PDF が返ること
  expect(types[0]).toContain('pdf');
});

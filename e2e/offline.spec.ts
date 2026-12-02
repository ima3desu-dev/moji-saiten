import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const photo = fileURLToPath(new URL('./fixtures/neat-photo.jpg', import.meta.url));

test('works offline after first visit', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return !!reg.active;
  });
  // service worker がページを制御するまで待つ(初回は再読み込みが必要)
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: '+ ついか' }).click();
  await page.getByLabel('なまえ').fill('たろう');
  await page.getByRole('button', { name: 'とうろく' }).click();
  await page.getByRole('button', { name: 'たろう' }).click();
  await page.getByRole('button', { name: 'さいてんする' }).click();
  await page.locator('input[type=file]').first().setInputFiles(photo);
  await expect(page.getByTestId('total')).toHaveText(/^\d+$/, { timeout: 45000 });
});

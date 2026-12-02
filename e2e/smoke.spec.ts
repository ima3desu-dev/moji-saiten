import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const photo = fileURLToPath(new URL('./fixtures/neat-photo.jpg', import.meta.url));

async function addChild(page: Page, name: string) {
  await page.getByRole('button', { name: '+ ついか' }).click();
  await page.getByLabel('なまえ').fill(name);
  await page.getByRole('button', { name: 'とうろく' }).click();
}

test('profiles, print, grade, history', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'だれが れんしゅうする?' })).toBeVisible();
  await addChild(page, 'たろう');
  await addChild(page, 'はなこ');
  await page.getByRole('button', { name: 'たろう' }).click();
  await expect(page.getByRole('heading', { name: /たろう/ })).toBeVisible();

  // 印刷画面
  await page.getByRole('button', { name: '1年 漢字 1', exact: true }).click();
  await expect(page.locator('[data-role=marker]')).toHaveCount(4);
  await page.getByRole('button', { name: 'もどる' }).click();

  // 採点
  await page.getByRole('button', { name: 'さいてんする' }).click();
  await page.locator('input[type=file]').first().setInputFiles(photo);
  await expect(page.getByTestId('total')).toHaveText(/^\d+$/, { timeout: 45000 });
  await expect(page.getByTestId('char-row')).toHaveCount(8);
  await expect(page.getByText('1年 漢字 1', { exact: true })).toBeVisible();

  // 記録
  await page.getByRole('button', { name: 'きろく' }).click();
  await expect(page.getByTestId('history-item')).toHaveCount(1);

  // もう一人に切り替えると記録は0件
  await page.getByRole('button', { name: 'ホーム' }).click();
  await page.getByRole('button', { name: 'だれ?' }).click();
  await page.getByRole('button', { name: 'はなこ' }).click();
  await page.getByRole('button', { name: 'きろく' }).click();
  await expect(page.getByTestId('history-item')).toHaveCount(0);
});

test('no horizontal scroll at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  await addChild(page, 'たろう');
  await page.getByRole('button', { name: 'たろう' }).click();
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(360);
});

test('home groups sets by grade up to 6th', async ({ page }) => {
  await page.goto('/');
  await addChild(page, 'たろう');
  await page.getByRole('button', { name: 'たろう' }).click();
  for (const label of ['ひらがな', '1年の 漢字', '2年の 漢字', '3年の 漢字', '4年の 漢字', '5年の 漢字', '6年の 漢字'])
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  // 閉じている学年は、ひらくとセットが出る
  await expect(page.getByRole('button', { name: '6年 漢字 24', exact: true })).toBeHidden();
  await page.getByText('6年の 漢字', { exact: true }).click();
  await expect(page.getByRole('button', { name: '6年 漢字 24', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '6年 漢字 24', exact: true }).click();
  await expect(page.locator('[data-role=model]')).toHaveCount(7); // 191字 = 8×23 + 7
});

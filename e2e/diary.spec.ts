import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const photo = fileURLToPath(new URL('./fixtures/diary-photo.jpg', import.meta.url));
const TEXT = 'きょうは、こうえんでともだちとあそびました。とても楽しかったです。';

test('grade a diary entry from a photo and typed text', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ ついか' }).click();
  await page.getByLabel('なまえ', { exact: true }).fill('たろう');
  await page.getByRole('button', { name: 'とうろく' }).click();
  await page.getByRole('button', { name: 'たろう', exact: true }).click();

  await page.getByRole('button', { name: 'にっきを さいてん' }).click();
  await page.locator('#diary-lib').setInputFiles(photo);
  // 4つの枠が並び、書いてある2つ目が選ばれている
  await expect(page.getByTestId('diary-entry')).toHaveCount(4, { timeout: 45000 });
  await expect(page.getByTestId('diary-entry').nth(1)).toHaveAttribute('aria-pressed', 'true');

  await page.getByLabel('書いた 文章').fill(TEXT);
  await page.getByRole('button', { name: 'さいてんする' }).click();
  await expect(page.getByTestId('diary-total')).toHaveText(/^\d+$/, { timeout: 45000 });
  await expect(page.getByTestId('diary-char')).toHaveCount([...TEXT].length);
  await expect(page.getByTestId('diary-metric')).toHaveCount(3);

  // 文章をまちがえたら、採点せずに知らせる
  await page.getByRole('button', { name: '文章を なおす' }).click();
  await page.getByLabel('書いた 文章').fill('きょうは');
  await page.getByRole('button', { name: 'さいてんする' }).click();
  await expect(page.getByText('字の 数と 文章が あわない')).toBeVisible();

  // 記録に日記が残る
  await page.getByRole('button', { name: 'もどる' }).click();
  await page.getByRole('button', { name: 'きろく' }).click();
  await expect(page.getByTestId('history-item')).toHaveCount(1);
  await expect(page.getByText('にっき')).toBeVisible();
});

test('reads a draft of the diary text from the photo (OCR) and grades after checking', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ ついか' }).click();
  await page.getByLabel('なまえ', { exact: true }).fill('はなこ');
  await page.getByRole('button', { name: 'とうろく' }).click();
  await page.getByRole('button', { name: 'はなこ', exact: true }).click();
  await page.getByRole('button', { name: 'にっきを さいてん' }).click();
  await page.locator('#diary-lib').setInputFiles(photo);
  await expect(page.getByTestId('diary-entry')).toHaveCount(4, { timeout: 45000 });

  await page.getByRole('button', { name: 'しゃしんから 読み取る' }).click();
  // 下書きが入る(合成した日記なので、ほぼ読める)
  await expect(page.getByLabel('書いた 文章')).toHaveValue(/こうえん/, { timeout: 60000 });
  await expect(page.getByText('まちがっている ところを なおしてね')).toBeVisible();

  // 人が正しい文章に直してから採点する
  await page.getByLabel('書いた 文章').fill(TEXT);
  await page.getByRole('button', { name: 'さいてんする' }).click();
  await expect(page.getByTestId('diary-total')).toHaveText(/^\d+$/, { timeout: 45000 });
});

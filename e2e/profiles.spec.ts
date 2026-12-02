import { test, expect, type Page } from '@playwright/test';

async function addChild(page: Page, name: string) {
  await page.getByRole('button', { name: '+ ついか' }).click();
  await page.getByLabel('なまえ', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'とうろく' }).click();
}

test('rename and delete a child without browser dialogs', async ({ page }) => {
  // ブラウザのダイアログ(prompt/confirm)を使わないこと
  page.on('dialog', (d) => {
    throw new Error(`unexpected dialog: ${d.type()}`);
  });
  await page.goto('/');
  await addChild(page, 'たろう');
  await addChild(page, 'はなこ');
  await page.getByRole('button', { name: 'へんしゅう' }).click();

  await page.getByLabel('たろう の なまえ', { exact: true }).fill('たろ');
  await page.getByRole('button', { name: 'たろう の なまえを ほぞん' }).click();

  await page.getByRole('button', { name: 'はなこ を けす' }).click();
  await expect(page.getByText('はなこ と その きろくを けしますか?')).toBeVisible();
  await page.getByRole('button', { name: 'けす', exact: true }).click();

  await page.getByRole('button', { name: 'おわり' }).click();
  await expect(page.getByRole('button', { name: 'たろ', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'はなこ' })).toHaveCount(0);
});

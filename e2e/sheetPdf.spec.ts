import { test, expect } from '@playwright/test';

test('print screen links to the set PDF', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ ついか' }).click();
  await page.getByLabel('なまえ', { exact: true }).fill('a');
  await page.getByRole('button', { name: 'とうろく' }).click();
  await page.getByRole('button', { name: 'a', exact: true }).click();
  await page.getByRole('button', { name: '1年 漢字 1', exact: true }).click();
  const link = page.getByRole('link', { name: 'PDFで いんさつ' });
  await expect(link).toBeVisible();
  const href = await link.getAttribute('href');
  const res = await request.get(new URL(href!, page.url()).href);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('pdf');
  await expect(page.getByRole('link', { name: /ぜんぶの ようし/ })).toBeVisible();
});

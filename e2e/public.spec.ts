import { expect, test } from '@playwright/test';

test('public checkout opens without any authoring corpus', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Buổi học hôm nay' })).toBeVisible();
  await page.goto('./#/mocks');
  await expect(page.getByText('Chưa có đề thi phát hành', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu thi' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Chưa có đề thi phát hành', { exact: true })).toBeVisible();
});

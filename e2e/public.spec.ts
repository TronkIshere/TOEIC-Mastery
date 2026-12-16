import { expect, test } from '@playwright/test';

test('public checkout opens without any authoring corpus', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('heading', { name: 'Buổi học hôm nay' })).toBeVisible();
  await page.getByRole('link', { name: 'Phân tích một câu' }).click();
  await expect(page.getByRole('heading', { name: 'Từ loại và vai trò cú pháp' })).toBeVisible();
  const patterns = page.getByLabel('Mẫu mệnh đề');
  await expect(patterns.locator('option')).toHaveText(['SV', 'SVO', 'SVC', 'SVA', 'SVOO', 'SVOC', 'SVOA']);
  await patterns.selectOption('SVOA');
  await page.locator('summary', { hasText: 'beside the intake desk' }).press('Space');
  await expect(page.getByText('A · Thành phần chỉ nơi chốn')).toBeVisible();
  await page.goto('./#/mocks');
  const examStatus = page.getByRole('heading', { name: 'Đề thi thử đang được kiểm định' });
  await expect(examStatus).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu thi' })).toHaveCount(0);
  await page.reload();
  await expect(examStatus).toBeVisible();
  await page.getByRole('link', { name: 'Xem bài mẫu và cấu trúc đề' }).click();
  await expect(page.getByRole('heading', { name: 'Cách tự học với bài mẫu' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ETS · Tài nguyên luyện thi' })).toBeVisible();
});

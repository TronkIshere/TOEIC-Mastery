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

test('opens an approved lesson under a navigation-only chapter', async ({ page }) => {
  await page.route('**/content/manifest.json', route => route.fulfill({ json: {
    version: 'learning-fixture', scope: 'learning', status: 'published', skills: [], mocks: [], vocabNodes: [],
  } }));
  await page.route('**/content/releases/learning-fixture/curriculum.json', route => route.fulfill({ json: [
    { id: 'h0016', code: null, title: 'Phần học mẫu', ordinal: 16, level: 1, parentId: null,
      hasLesson: false, assessmentPolicy: 'container' },
    { id: 'h0065', code: '3.1', title: '3.1 Hiện tại đơn', ordinal: 65, level: 2, parentId: 'h0016',
      assessmentPolicy: 'learn-only' },
  ] }));
  await page.route('**/content/releases/learning-fixture/lessons/h0065.json', route => route.fulfill({ json: [
    { id: 'b0066', kind: 'paragraph', text: 'Ví dụ chỉ dùng để kiểm thử tuyến bài học.' },
  ] }));
  const unpublishedLessonRequests: string[] = [];
  page.on('request', request => { if (request.url().endsWith('/lessons/h0016.json')) unpublishedLessonRequests.push(request.url()); });
  await page.goto('./#/learn/h0016');
  await expect(page.getByRole('heading', { name: 'Phần học mẫu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đánh dấu đã học' })).toHaveCount(0);
  await page.getByRole('link', { name: '3.1 Hiện tại đơn', exact: true }).last().click();
  await expect(page.getByText('Ví dụ chỉ dùng để kiểm thử tuyến bài học.')).toBeVisible();
  expect(unpublishedLessonRequests).toEqual([]);
  await expect(page.getByRole('link', { name: 'Luyện áp dụng' })).toHaveCount(0);
});

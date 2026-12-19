import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('finds theory passages and resumes a bookmarked lesson', async ({ page }) => {
  await page.goto('./#/learn/3.5');
  const outline = page.getByRole('navigation', { name: 'Mục nhanh trong bài' });
  await outline.getByRole('button', { name: 'Đối chiếu' }).click();
  const body = page.getByRole('region', { name: 'Nội dung lý thuyết' });
  await expect(body.locator(':focus')).toContainText('has delivered');
  const query = page.getByRole('searchbox', { name: 'Tìm trong bài' });
  await query.fill('da khép lại');
  await expect(body.getByRole('status')).toHaveText('1 đoạn hoặc bảng phù hợp');
  await expect(body.getByText(/We worked there every summer/)).toBeVisible();
  await expect(body.getByText(/has delivered/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Nguồn Word · 3.5' }).click();
  await expect(query).toHaveValue('');
  await expect(body.locator(':focus')).toContainText('V2');
  await expect(page.getByRole('heading', { name: 'Mục tiêu bài học' })).toBeVisible();
  await expect(page.locator('#lesson-examples [lang="en"]')).toHaveCount(2);
  await expect(page.locator('#lesson-trap')).toContainText('did dùng drop off');
  await query.fill('zz-no-lesson-word');
  await expect(body.getByRole('status')).toHaveText('Không tìm thấy trong bài.');
  await query.clear();
  const bookmark = page.getByRole('button', { name: /[Ll]ưu dấu trang/ });
  await bookmark.click();
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true');
  await page.goto('./#/learn');
  await page.getByText('Các mục đã đánh dấu (1)').click();
  await expect(page.getByRole('link', { name: '3.5 Quá khứ đơn', exact: true })).toBeVisible();
  await page.getByRole('link', { name: /Đọc tiếp · 3.5/ }).click();
  await page.getByRole('link', { name: /Mục tiếp · 3.6/ }).click();
  await expect(page.getByRole('heading', { name: '3.6 Quá khứ tiếp diễn' })).toBeVisible();
  await page.goto('./#/learn/32A.1');
  const table = page.getByRole('table', { name: /Bảng tham khảo trong 32A.1/ });
  await expect(table.getByRole('row')).toHaveCount(36);
  await page.getByRole('searchbox', { name: 'Tìm trong bài' }).fill('acceptable terms');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table.getByRole('cell', { name: 'acceptance', exact: true })).toBeVisible();
  await table.getByRole('button', { name: 'accept', exact: true }).click();
  await expect(table.getByRole('button', { name: 'accept', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(table.getByRole('row')).toHaveCount(3);
  await page.goto('./#/learn/32A');
  await page.getByRole('searchbox', { name: 'Tìm trong tất cả họ từ' }).fill('widely available');
  await expect(page.getByRole('link', { name: /Nguồn Word.*32A.7/ })).toBeVisible();
});

test('40B plays a local demonstration and keeps the transcript accessible', async ({ page }) => {
  await page.goto('./#/learn/40B.5');
  const section = page.locator('#lesson-audio');
  await expect(section.getByRole('heading', { name: 'Nghe minh họa' })).toBeVisible();
  await expect(section.getByRole('table', { name: 'Lịch tàu trong đoạn hội thoại' })).toContainText('9:40');
  const audio = section.locator('audio');
  await expect(audio).toHaveAttribute('src', /^\/TOEIC-Mastery\/media\/theory-40b\/.+\.mp3$/);
  await audio.evaluate((element: HTMLAudioElement) => element.load());
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.duration)).toBeGreaterThan(5);
  await section.getByText('Lời thoại và bản dịch', { exact: true }).click();
  await expect(section.getByText(/Nina arrives at nine thirty/)).toBeVisible();
  await expect(section.getByText(/Nina đến lúc chín giờ rưỡi/)).toBeVisible();
});

test('starts practice from a chapter and keeps the selected scope', async ({ page }) => {
  await page.goto('./#/learn/3');
  await page.getByRole('link', { name: 'Luyện theo chương' }).click();
  const topic = page.getByLabel('Chuyên đề');
  await expect(topic.locator('option')).toHaveCount(12);
  await expect(topic.locator('option[value="articles"]')).toHaveCount(0);
  await topic.selectOption('tense-present-perfect');
  await expect(page.getByRole('link', { name: /Mười hai thì/ })).toBeVisible();
  await page.reload();
  await expect(topic).toHaveValue('tense-present-perfect');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByRole('radio')).toHaveCount(4);
});

test('past-simple lesson, first check, persisted error and result', async ({ page }) => {
  await page.goto('./#/learn/3.5');
  await expect(page.getByRole('heading', { name: '3.5 Quá khứ đơn' })).toBeVisible();
  await page.getByRole('link', { name: 'Luyện áp dụng' }).click();
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  const options = page.getByRole('radio');
  await expect(options).toHaveCount(4);
  const answer = page.getByRole('radio', { name: /A\. will review/ });
  await answer.focus();
  await page.keyboard.press('Space');
  await expect(answer).toBeChecked();
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText('Chưa đúng · Đáp án B')).toBeVisible();
  await expect(page.getByText(/Hôm qua, điều phối viên/)).toBeVisible();
  await page.reload();
  await expect(answer).toBeChecked();
  await expect(page.getByText('Chưa đúng · Đáp án B')).toBeVisible();
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Xác nhận nộp' }).click();
  await expect(page.getByRole('heading', { name: 'Kết quả buổi học' })).toBeVisible();
  await page.getByRole('link', { name: 'Sổ lỗi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'TENSE_CLOSED_PAST' })).toBeVisible();
  await page.getByLabel('Ghi chú').fill('Xác định mốc quá khứ.');
  await page.getByRole('button', { name: 'Lưu ghi chú' }).click();
  await expect(page.getByText('Đã lưu ghi chú.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Ghi chú')).toHaveValue('Xác định mốc quá khứ.');
});

test('structure test withholds answer requests until submission', async ({ page }) => {
  const paths: string[] = [];
  page.on('request', request => { if (request.url().includes('/answers/')) paths.push(request.url()); });
  await page.goto('./#/structure?mode=structure-test&skill=structure-svoc');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  const option = page.getByRole('radio').first();
  await option.click();
  await expect(option).toBeChecked();
  await expect(page.getByRole('button', { name: 'Kiểm tra', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Lời giải' })).toHaveCount(0);
  expect(paths).toHaveLength(0);
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận nộp' }).click();
  await expect(page.getByRole('heading', { name: 'Kết quả buổi học' })).toBeVisible();
  expect(paths).toHaveLength(1);
});

test('mobile vocabulary, empty exam gate and accessibility scan', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('./#/vocabulary?node=h1416');
  await page.getByLabel('Tìm từ hoặc nghĩa').fill('applicant');
  await page.getByText('applicant', { exact: true }).click();
  await page.getByRole('button', { name: 'Đã nhớ' }).click();
  await expect(page.getByText(/Ôn tiếp/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(a11y.violations).toEqual([]);
  await page.goto('./#/mocks/mock-01/setup');
  await expect(page.getByText('Chưa sẵn sàng', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu thi' })).toHaveCount(0);
});

test('topic test expires after background time and rejects further responses', async ({ page }) => {
  await page.clock.install();
  await page.goto('./#/tests?skill=tense-past-simple');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByLabel('Giới hạn thời gian').selectOption('5');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByRole('timer')).toBeVisible();
  await page.clock.fastForward(285_000);
  await expect(page.getByRole('timer')).toContainText(/0:1[0-5]/);
  await page.reload();
  await expect(page.getByRole('timer')).toContainText(/0:1[0-5]/);
  await page.clock.fastForward(20_000);
  await expect(page.getByRole('heading', { name: 'Kết quả buổi học' })).toBeVisible();
  await expect(page.getByRole('paragraph').filter({ hasText: 'Bỏ trống' })).toHaveText('1 Bỏ trống');
  await expect(page.getByRole('radio')).toHaveCount(0);
});

test('exports a backup and restores lesson progress into a new browser context', async ({ page, browser }, testInfo) => {
  await page.goto('./#/learn/3.5');
  await page.getByRole('button', { name: 'Đánh dấu đã học' }).click();
  await expect(page.getByRole('button', { name: 'Đã học xong' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Đã học xong' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('navigation', { name: 'Cây giáo trình' }).locator('[aria-current=page]')).toContainText('Đã học');
  await page.getByRole('link', { name: 'Cài đặt', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất bản sao lưu' }).click();
  const backup = await pending;
  const path = testInfo.outputPath('backup.json');
  await backup.saveAs(path);

  const fresh = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  try {
    const restored = await fresh.newPage();
    await restored.goto('./#/settings');
    await restored.getByLabel('Chọn bản sao để nhập').setInputFiles(path);
    await expect(restored.getByText(/1 bài học/)).toBeVisible();
    await restored.getByRole('button', { name: 'Hợp nhất bản sao lưu' }).click();
    await expect(restored.getByText('Đã nhập 1 mục. 0 phiên xung đột giữ bản trên thiết bị.')).toBeVisible();
    await restored.goto('./#/learn/3.5');
    await expect(restored.getByRole('button', { name: 'Đã học xong' })).toHaveAttribute('aria-pressed', 'true');
  } finally { await fresh.close(); }
});

test('structure practice grades selected spans independently', async ({ page }) => {
  await page.goto('./#/structure?mode=structure-practice&skill=structure-svoc');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await page.getByLabel('The committee').selectOption('subject');
  await expect(page.getByLabel('The committee')).toHaveValue('subject');
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText('Chưa đúng · 1/4 cụm đúng')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Chưa đúng · 1/4 cụm đúng')).toBeVisible();
});

test('dashboard and Word tables fit key viewport widths', async ({ page }) => {
  for (const width of [360, 768, 1366, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./#/');
    await expect(page.getByRole('heading', { name: 'Buổi học hôm nay' })).toBeVisible();
    await expect(page.getByText('Bản biên tập cục bộ · Nội dung nháp', { exact: false })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.goto('./#/learn/4A.2');
    await expect(page.getByRole('table').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

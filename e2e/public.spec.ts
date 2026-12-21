import { expect, test, type Locator } from '@playwright/test';

async function expectCenteredLoader(status: Locator) {
  await expect(status).toBeVisible();
  const offset = await status.locator('[aria-hidden]').evaluate(el => {
    const box = el.getBoundingClientRect();
    return Math.max(Math.abs(box.left + box.width / 2 - document.documentElement.clientWidth / 2),
      Math.abs(box.top + box.height / 2 - document.documentElement.clientHeight / 2));
  });
  expect(offset).toBeLessThan(1);
}

test('shows a circular loader until the curriculum is ready', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  let resume!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  await page.route('**/study/curriculum.json', async route => {
    await pending;
    await route.continue();
  });
  await page.goto('./', { waitUntil: 'commit' });
  const status = page.getByRole('status').filter({ hasText: 'Đang tải…' });
  try {
    await expectCenteredLoader(status);
    await expect(status.locator('[aria-hidden]')).toHaveCSS('animation-name', 'spin');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(status.locator('[aria-hidden]')).toHaveCSS('animation-name', 'none');
  } finally {
    resume();
  }
  await expect(page.getByRole('heading', { name: 'Tiến độ nội dung' })).toBeVisible();
  await expect(status).toHaveCount(0);
});

test('centers a single loader during navigation, lessons, vocabulary and mock setup', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.goto('./');
  const status = page.locator('.page-loader');
  const link = (name: string) => page.getByRole('link', { name, exact: true });
  const check = async (path: string, trigger: Locator) => {
    let resume!: () => void;
    const pending = new Promise<void>(resolve => { resume = resolve; });
    await page.route(path, async route => {
      await pending;
      await route.continue();
    });
    try {
      await Promise.all([page.waitForRequest(path), trigger.click()]);
      await expectCenteredLoader(status);
    } finally {
      resume();
    }
    await expect(status).toHaveCount(0);
    await page.unroute(path);
  };
  await expect(link('Xem bài 3.5 Quá khứ đơn')).toBeVisible();
  await check('**/study/lessons/*.json', link('Xem bài 3.5 Quá khứ đơn'));
  await check('**/_next/static/chunks/pages/progress-*.js', link('Thống kê'));
  await check('**/study/vocab/*.json', link('Từ vựng'));
  await link('Thi thử').click();
  await check('**/study/mocks/mock-01/exam.json', link('Chuẩn bị thi').first());
  await expect(page.getByRole('button', { name: 'Kiểm tra tài nguyên' })).toBeVisible();
});

test('recovers once when a deployed practice module fails to load', async ({ page }) => {
  let requests = 0;
  await page.route('**/_next/static/chunks/pages/practice-*.js', async route => {
    if (++requests === 1) await route.abort('failed');
    else await route.continue();
  });
  await page.goto('./practice/?skill=tense-past-simple');
  await expect(page.getByRole('combobox', { name: 'Chuyên đề', exact: true })).toHaveValue('tense-past-simple');
  expect(requests).toBe(2);
  const url = new URL(page.url());
  expect(url.pathname).toMatch(/\/practice\/$/);
  expect(url.searchParams.get('skill')).toBe('tense-past-simple');
});

test('exports lesson HTML, preserves old bookmarks and reloads without a hash', async ({ page, request }) => {
  const html = await request.get('./learn/3.5/');
  expect(html.ok()).toBe(true);
  const source = (await html.text()).replace(/<script[^>]*>[\s\S]*?<\/script>/g, '');
  expect(source).toContain('3.5 Quá khứ đơn');
  expect(source).toMatch(/rel="canonical" href="https:[^"]+\/learn\/3\.5\/"/);
  await page.goto('./#/learn/3.5');
  await expect(page).toHaveURL(/\/learn\/3\.5\/$/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Lưu dấu trang' })).toBeVisible();
  await page.goto('./#/practice?skill=tense-past-simple');
  await expect(page.getByRole('combobox', { name: 'Chuyên đề', exact: true })).toHaveValue('tense-past-simple');
  expect(new URL(page.url()).hash).toBe('');
});

test('public checkout opens without any authoring corpus', async ({ page }) => {
  await page.route('**/study/manifest.json', route => route.fulfill({ status: 404 }));
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Buổi học hôm nay' })).toBeVisible();
  await page.getByRole('region', { name: 'Lộ trình hôm nay' }).getByRole('link', { name: /Phân tích câu/ }).click();
  await expect(page.getByRole('heading', { name: 'Từ loại và vai trò cú pháp' })).toBeVisible();
  const patterns = page.getByLabel('Mẫu mệnh đề');
  await expect(patterns.locator('option')).toHaveText(['SV', 'SVO', 'SVC', 'SVA', 'SVOO', 'SVOC', 'SVOA']);
  await patterns.selectOption('SVOA');
  await page.locator('summary', { hasText: 'beside the intake desk' }).press('Space');
  await expect(page.getByText('A · Thành phần chỉ nơi chốn')).toBeVisible();
  await page.goto('./mocks/');
  const examStatus = page.getByRole('heading', { name: 'Đề thi thử đang được kiểm định' });
  await expect(examStatus).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu thi' })).toHaveCount(0);
  await page.reload();
  await expect(examStatus).toBeVisible();
  await page.getByRole('link', { name: 'Xem bài mẫu và cấu trúc đề' }).click();
  await expect(page.getByRole('heading', { name: 'Cách tự học với bài mẫu' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ETS · Tài nguyên luyện thi' })).toBeVisible();
});

test('opens lesson patterns, cues and paired translations on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [slug, pattern] of [
    ['9.5', 'Stop + V-ing'], ['20', 'Dispatch'], ['h2905', 'In stock'],
    ['40H.2', 'Only + S'], ['60', 'cập nhật toàn bộ'],
  ]) {
    await page.goto(`./learn/${slug}/`);
    const nav = page.getByRole('navigation', { name: 'Mục học', exact: true });
    await expect(nav).toBeVisible();
    await expect(page.locator('#lesson-pattern')).toContainText(pattern);
    await nav.getByRole('button', { name: 'Cách dùng', exact: true }).click();
    await expect(page.locator('#lesson-usage')).toBeFocused();
    await nav.getByRole('button', { name: 'Dấu hiệu nhận biết' }).click();
    await expect(page.locator('#lesson-cues')).toBeFocused();
    await nav.getByRole('button', { name: 'Ví dụ Anh–Việt' }).click();
    await expect(page.locator('#lesson-examples')).toBeFocused();
    await expect(page.locator('#lesson-examples li [lang=en]')).toHaveCount(2);
    await expect(page.locator('#lesson-examples li p')).toHaveCount(4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});

test('offers bilingual formulas for every tense and compares sentence patterns', async ({ page, request }) => {
  for (let i = 1; i <= 12; i++) {
    const response = await request.get(`./learn/3.${i}/`);
    expect(response.ok()).toBe(true);
    const html = (await response.text()).replace(/<script[^>]*>[\s\S]*?<\/script>/g, '');
    for (const label of ['Công thức câu', 'Khẳng định', 'Phủ định', 'Nghi vấn', 'Nghĩa tiếng Việt']) {
      expect(html).toContain(label);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./learn/3/');
  await page.getByText('Tra nhanh công thức 12 thì').click();
  const overview = page.locator('details').filter({ hasText: 'Tra nhanh công thức 12 thì' });
  await expect(overview.getByRole('link')).toHaveCount(12);
  await overview.getByRole('link', { name: '3.12 Tương lai hoàn thành tiếp diễn' }).click();
  await page.getByRole('button', { name: 'Công thức câu', exact: true }).click();
  const formulas = page.getByRole('region', { name: 'Công thức câu' });
  await expect(formulas).toBeFocused();
  await expect(formulas.locator('[lang="en"]')).toHaveCount(3);
  await expect(formulas).toContainText('Will + S + have + been + V-ing?');
  await page.getByLabel('So sánh với').selectOption({ label: '3.5 Quá khứ đơn' });
  await expect(page.getByText('Nghi vấn · Did + S + V?', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goto('./learn/3.1/');
  await expect(formulas.locator('[lang="en"]')).toHaveCount(6);
  await expect(formulas).toContainText('Am/Is/Are + S + …?');
});

test('public study library shows the lesson, audio and mock progress', async ({ page }) => {
  await page.goto('./');
  const brand = page.getByRole('link', { name: 'English 900 Study Lab', exact: true });
  await expect(brand.locator('img')).toHaveJSProperty('naturalWidth', 64);
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(icon).toBeTruthy();
  await expect(brand.locator('img')).toHaveAttribute('src', icon!);
  await expect(page.getByRole('heading', { name: 'Tiến độ nội dung' })).toBeVisible();
  await expect(page.getByText('364 bài đã mở trên web')).toBeVisible();
  const overall = page.getByRole('progressbar', { name: 'Toàn bộ website' });
  await expect(overall).toHaveAttribute('aria-valuemax', '35751');
  await expect(overall).toHaveText('0,000%');
  await expect(page.getByRole('progressbar', { name: 'Câu bổ sung' })).toHaveAttribute('aria-valuemax', '610');
  await expect(page.getByRole('progressbar', { name: 'Câu thi thử' })).toHaveAttribute('aria-valuemax', '4000');
  await page.getByRole('link', { name: 'Xem bài 3.5 Quá khứ đơn' }).click();
  await expect(page.getByRole('heading', { name: '3.5 Quá khứ đơn' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dòng thời gian của 12 thì' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ví dụ đối chiếu' })).toBeVisible();
  await expect(page.getByText('The courier dropped off the samples at noon yesterday.', { exact: true })).toBeVisible();
  await brand.click();
  await expect(page.getByRole('heading', { name: 'Tiến độ nội dung' })).toBeVisible();
  await page.goto('./learn/40B.5/');
  const audio = page.locator('#lesson-audio audio');
  await expect(audio).toHaveAttribute('src', /\/study\/audio\/h3145\.mp3$/);
  expect((await page.request.get(await audio.getAttribute('src') ?? '')).ok()).toBe(true);
  await page.goto('./mocks/');
  await expect(page.getByText('Đã biên soạn 200 câu')).toHaveCount(20);
  await expect(page.getByRole('link', { name: 'Chuẩn bị thi' })).toHaveCount(20);
  for (const form of ['mock-01', 'mock-03', 'mock-05', 'mock-20']) {
    await page.goto(`./mocks/${form}/setup/`);
    await expect(page.getByRole('button', { name: 'Kiểm tra tài nguyên' })).toBeVisible();
  }
  await page.goto('./sources/');
  await expect(page.getByText(/28\.510 câu luyện và kiểm tra · 20 đề có thể làm bài/)).toBeVisible();
});

test('browses and filters all 93 main topics, including structure and listening on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const topics = page.getByRole('region', { name: 'Tiến độ từng chuyên đề' });
  await expect(topics.getByRole('listitem')).toHaveCount(5);
  await topics.getByRole('button', { name: 'Xem tất cả 93 chuyên đề' }).click();
  await expect(topics.getByRole('listitem')).toHaveCount(93);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await topics.getByLabel('Lọc tiến độ chuyên đề').selectOption('complete');
  await expect(topics.getByText('Không có chuyên đề phù hợp.')).toBeVisible();
  await topics.getByLabel('Lọc tiến độ chuyên đề').selectOption('new');
  await topics.getByLabel('Tìm chuyên đề').fill('mau cau sv');
  await topics.getByRole('link', { name: /^Kiểm tra · Mẫu câu SV ·/ }).click();
  const chosenTopic = page.getByRole('combobox', { name: 'Chuyên đề', exact: true });
  await expect(chosenTopic).toHaveValue('structure-sv');
  await expect(page.getByText('100 câu khả dụng.')).toBeVisible();
  await page.goto('./');
  await topics.getByLabel('Tìm chuyên đề').fill('part 3');
  await topics.getByRole('link', { name: /^Luyện · Part 3/ }).click();
  await expect(chosenTopic).toHaveValue('part-3');
  await expect(page.getByText('200 câu khả dụng.')).toBeVisible();
});

test('chapter progress follows lesson marks, navigation headings and the next unread lesson', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const chapters = page.getByRole('region', { name: 'Tiến độ từng chương', exact: true });
  await chapters.getByRole('button', { name: 'Xem tất cả 85 chương' }).click();
  await expect(chapters.getByRole('listitem')).toHaveCount(85);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await chapters.getByLabel('Lọc theo phần giáo trình').selectOption('h0016');
  await expect(chapters.getByRole('listitem')).toHaveCount(3);
  await expect(chapters.getByRole('listitem').filter({ hasText: '2. Lộ trình thực hành' })).toContainText('Chưa học 4 bài');
  await chapters.getByLabel('Lọc theo phần giáo trình').selectOption('h0062');
  await chapters.getByLabel('Tìm chương').fill('muoi hai thi');
  const row = chapters.getByRole('listitem').filter({ hasText: '3. Mười hai thì' });
  await expect(row).toContainText('Đã học 0/13 bài');
  await row.getByRole('link', { name: 'Bắt đầu' }).click();
  await page.getByRole('button', { name: 'Đánh dấu đã học' }).click();
  await expect(page.getByRole('article')).toContainText('Chưa học 12 bài');
  await page.goto('./learn/');
  await page.reload();
  await chapters.getByLabel('Lọc tiến độ chương').selectOption('active');
  await expect(row).toContainText('Đã học 1/13 bài');
  await expect(row).toContainText('7,692%');
  await row.getByRole('link', { name: 'Học tiếp' }).click();
  await expect(page.getByRole('heading', { name: '3.1 Hiện tại đơn', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Đánh dấu đã học' }).click();
  await expect(page.getByRole('article')).toContainText('Chưa học 11 bài');
  await page.getByRole('button', { name: 'Đã học xong' }).click();
  await expect(page.getByRole('article')).toContainText('Chưa học 12 bài');
  await page.goto('./');
  await expect(row).toContainText('Đã học 1/13 bài');
});

test('public lesson completion survives reload independently of bookmarks', async ({ page }) => {
  await page.goto('./learn/3.1/');
  await page.getByRole('button', { name: 'Lưu dấu trang' }).click();
  await expect(page.getByRole('button', { name: 'Đã lưu dấu trang' })).toBeVisible();
  await page.getByRole('button', { name: 'Đánh dấu đã học' }).click();
  await expect(page.getByRole('button', { name: 'Đã học xong' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Cây giáo trình' }).locator('[aria-current=page]')).toContainText('Đã học');
  await page.goto('./');
  await expect(page.getByRole('progressbar', { name: 'Toàn bộ website' })).toHaveText('0,003%');
  await expect(page.getByRole('progressbar', { name: 'Câu chuyên đề' })).toHaveText('0,000%');
  await page.goto('./progress/');
  await expect(page.getByText('Bài đã đánh dấu học xong').locator('..')).toContainText('1');
  await page.goto('./learn/3.1/');
  await page.getByRole('button', { name: 'Đã học xong' }).click();
  await expect(page.getByRole('button', { name: 'Đánh dấu đã học' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đã lưu dấu trang' })).toBeVisible();
});

test('public vocabulary numbers the Word topics from one', async ({ page }) => {
  await page.goto('./vocabulary/');
  const topics = page.getByLabel('Chủ đề');
  await expect(topics.locator('option')).toHaveCount(34);
  await expect(topics.locator('option').first()).toHaveText('1. Tuyển dụng và nhân sự');
  await expect(page.getByText('40 mục trong bộ lọc')).toBeVisible();
  await page.getByLabel('Tìm từ hoặc nghĩa trong chủ đề').fill('ứng viên');
  const entry = page.locator('summary').filter({ has: page.getByText('applicant', { exact: true }) });
  await expect(entry.getByText('ứng viên', { exact: true })).toBeVisible();
  await expect(page.getByText('screen applicants', { exact: true })).toBeHidden();
  await entry.click();
  await expect(page.getByText('screen applicants', { exact: true })).toBeVisible();
  await entry.click();
  await expect(entry.getByText('ứng viên', { exact: true })).toBeVisible();
});

test('flips a filtered vocabulary card and reports the new word on the dashboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const awards = page.getByRole('region', { name: 'Huy hiệu học tập' });
  await expect(awards.getByRole('listitem')).toHaveCount(8);
  await expect(awards).toContainText('0/32 thành tựu');
  await page.getByRole('link', { name: 'Đánh dấu từ đã thuộc' }).click();
  await page.getByRole('button', { name: 'Lật thẻ', exact: true }).click();
  const deck = page.getByRole('region', { name: 'Lật thẻ từ vựng' });
  await deck.getByRole('button', { name: 'Thẻ tiếp' }).click();
  await expect(deck).toContainText('Thẻ 2 / 40');
  await page.getByLabel('Tìm từ hoặc nghĩa trong chủ đề').fill('applicant');
  await expect(deck).toContainText('Thẻ 1 /');
  const face = deck.getByRole('button', { name: /Lật xem nghĩa/ });
  await expect(face).toHaveAccessibleName(/applicant/);
  await face.click();
  await expect(deck.getByRole('button', { name: /Lật về mặt trước/ })).toHaveAccessibleName(/ứng viên/);
  await deck.getByRole('button', { name: 'Đã thuộc', exact: true }).click();
  await expect(deck.getByRole('button', { name: 'Bỏ dấu đã thuộc' })).toBeVisible();
  const toast = page.locator('.achievement-toast');
  await expect(toast).toContainText('Từ đầu tiên');
  await toast.getByRole('button', { name: 'Đóng thông báo thành tựu' }).click();
  await expect(toast).toHaveCount(0);
  await page.getByRole('button', { name: 'Về danh sách' }).click();
  await expect(page.getByLabel('Đã thuộc applicant', { exact: true })).toBeChecked();
  await page.getByRole('link', { name: 'English 900 Study Lab' }).click();
  await expect(page.getByText('Tiến bộ từ lần xem trước').locator('..')).toContainText('Từ vựng đã thuộc · 0 → 1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('link', { name: 'Xem bài 3.5 Quá khứ đơn' }).click();
  await page.getByRole('button', { name: 'Đánh dấu đã học' }).click();
  await expect(page.getByRole('button', { name: 'Đã học xong' })).toBeVisible();
  await expect(toast).toContainText('Khởi đầu');
  await toast.getByRole('button').click();
  await page.getByRole('link', { name: 'English 900 Study Lab' }).click();
  await expect(awards.getByRole('listitem').first()).toContainText('Đã đạt');
  await expect(toast).toHaveCount(0);
  await expect(awards).toContainText('2/32 thành tựu');
  await awards.getByRole('button', { name: /^Đã đạt/ }).click();
  await expect(awards.getByRole('listitem')).toHaveCount(2);
  await expect(awards.getByRole('list')).toContainText('Từ đầu tiên');
  await awards.getByRole('button', { name: /^Chưa đạt/ }).click();
  await expect(awards.getByRole('listitem')).toHaveCount(30);
  await awards.getByRole('button', { name: /^Tất cả/ }).click();
  await expect(awards.getByRole('listitem')).toHaveCount(32);
  await expect(page.getByText('Tiến bộ từ lần xem trước').locator('..')).not.toContainText('Từ vựng đã thuộc');
});

test('dashboard animations wait for the row and replay on return', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('./');
  const awards = page.getByRole('region', { name: 'Huy hiệu học tập' });
  await expect(awards).toBeVisible();
  const bar = page.getByRole('progressbar', { name: 'Câu luyện', exact: true }).locator('.bar-fill');
  const badge = awards.getByRole('listitem').first();
  await expect(bar).toHaveCSS('animation-name', 'none');
  await bar.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(bar).toHaveCSS('animation-name', 'grow-x');
  await expect(badge).toHaveCSS('animation-name', 'none');
  await badge.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(badge).toHaveCSS('animation-name', 'enter-view');
  await expect(bar).toHaveCSS('animation-name', 'none');
  await bar.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(bar).toHaveCSS('animation-name', 'grow-x');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(bar).toHaveCSS('animation-name', 'none');
});

test('waits for the vocabulary track and replays the fill on demand', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('./vocabulary/');
  const mark = page.getByLabel('Đã thuộc applicant', { exact: true });
  await mark.click();
  await expect(mark).toBeChecked();
  await page.goto('./');
  const track = page.getByRole('progressbar', { name: 'Từ vựng đã thuộc' });
  await expect(track).toHaveAttribute('aria-valuenow', '1');
  const replay = page.getByRole('button', { name: 'Phát lại hiệu ứng Từ vựng đã thuộc' });
  await track.evaluate(el => {
    el.closest('.replay-chart')!.addEventListener('animationstart', event => {
      if ((event as AnimationEvent).animationName === 'grow-x') {
        const chart = event.currentTarget as HTMLElement;
        chart.dataset.starts = String(Number(chart.dataset.starts ?? 0) + 1);
      }
    });
    window.scrollBy(0, el.getBoundingClientRect().top - innerHeight - 4);
  });
  await expect(page.getByRole('link', { name: 'Từ vựng đã thuộc', exact: true })).toBeInViewport();
  await expect(track).not.toBeInViewport();
  await expect(track.locator('.bar-fill')).toHaveCSS('animation-name', 'none');
  await track.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(track.locator('..')).toHaveAttribute('data-starts', '1');
  await replay.click();
  await expect(track.locator('..')).toHaveAttribute('data-starts', '2');
  await expect(track).toHaveAttribute('aria-valuenow', '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(replay).toBeHidden();
  await expect(track.locator('.bar-fill')).toHaveCSS('animation-name', 'none');
});

test('reload waits for loading to finish and replays a chart scrolled up from the bottom edge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('./');
  await expect(page.locator('.activity-plot')).toBeVisible();
  let resume!: () => void;
  const pending = new Promise<void>(resolve => { resume = resolve; });
  await page.route('**/study/vocab-index.json', async route => {
    await pending;
    await route.continue();
  });
  const day = page.locator('.activity-bar').last();
  const track = page.getByRole('progressbar', { name: 'Từ vựng đã thuộc' });
  const fill = track.locator('.bar-fill');
  try {
    await Promise.all([page.waitForRequest('**/study/vocab-index.json'), page.reload()]);
    await expect(page.locator('.page-loader')).toBeVisible();
    await expect(day).toHaveCSS('animation-name', 'none');
  } finally {
    resume();
  }
  await expect(day).toHaveCSS('animation-name', 'grow-y');
  await expect(track).toBeInViewport();
  await expect(fill).toHaveCSS('animation-name', 'none');
  const distance = await track.evaluate(el => el.getBoundingClientRect().top - innerHeight / 2);
  await page.mouse.wheel(0, distance);
  await expect(fill).toHaveCSS('animation-name', 'grow-x');
  await page.mouse.wheel(0, -distance);
  await expect(fill).toHaveCSS('animation-name', 'none');
  await expect(track).toBeInViewport();
  await page.mouse.wheel(0, distance);
  await expect(fill).toHaveCSS('animation-name', 'grow-x');
  await page.setViewportSize({ width: 850, height: 230 });
  await page.locator('.activity-plot').evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(day).toHaveCSS('animation-name', 'grow-y');
});

test('replays rings and daily plots without losing day selection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('./');
  const overall = page.getByRole('progressbar', { name: 'Toàn bộ website' });
  await overall.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - innerHeight + 50));
  await expect(overall).toBeInViewport();
  await expect(overall).toHaveCSS('animation-name', 'none');
  await overall.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(overall).toHaveCSS('animation-name', 'sweep');

  const replay = async (label: string, selector: string, animation: string) => {
    const button = page.getByRole('button', { name: `Phát lại hiệu ứng ${label}`, exact: true });
    const visual = button.locator('..').locator(selector).first();
    await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await expect(visual).toHaveCSS('animation-name', animation);
    const original = await visual.elementHandle();
    await button.click();
    await expect.poll(() => original.evaluate(el => el.isConnected)).toBe(false);
    await expect(visual).toHaveCSS('animation-name', animation);
  };
  await replay('Toàn bộ website', '.sweep', 'sweep');
  await replay('Câu chuyên đề', '.sweep', 'sweep');
  await replay('Mục tiêu hôm nay', '.draw', 'draw');
  await page.goto('./progress/');
  await replay('Tỷ lệ đúng', '.draw', 'draw');
  await replay('Mục tiêu hôm nay', '.bar-fill', 'grow-x');
  await page.getByRole('button', { name: '14 ngày', exact: true }).click();
  const plot = page.locator('.activity-plot');
  const day = plot.getByRole('button').first();
  await expect(plot.getByRole('button')).toHaveCount(14);
  for (const selector of ['.activity-bar', 'svg.trace']) {
    if (selector === 'svg.trace') await page.getByRole('button', { name: 'Tỷ lệ đúng', exact: true }).click();
    const original = await plot.locator(selector).first().elementHandle();
    await day.click();
    await expect(day).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => original.evaluate(el => el.isConnected)).toBe(false);
    await expect(plot.locator(selector).first()).toHaveCSS('animation-name', selector === 'svg.trace' ? 'trace' : 'grow-y');
  }
});

test('replays chart motion with one answer on reload and navigation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('./practice/?skill=tense-past-simple');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText(/Đúng · Đáp án|Chưa đúng · Đáp án/)).toBeVisible();
  const verify = async (statistics: boolean) => {
    const column = page.locator('.activity-bar').last();
    await expect(column).toHaveCSS('animation-name', 'grow-y');
    await expect.poll(() => column.evaluate(el => el.clientHeight)).toBeGreaterThan(40);
    if (statistics) {
      await expect(page.locator('[aria-labelledby="accuracy"] .draw').last()).toHaveCSS('animation-name', 'draw');
      await expect(page.locator('[aria-labelledby="accuracy"] .bar-fill')).toHaveCSS('animation-name', 'grow-x');
      await expect(page.locator('[aria-labelledby="accuracy"]')).toContainText('1/20 câu');
    } else {
      await expect(page.locator('main .draw').first()).toHaveCSS('animation-name', 'draw');
      await expect(page.getByRole('progressbar', { name: 'Toàn bộ website' })).toHaveText('0,000%');
    }
  };
  for (const statistics of [false, true]) {
    await page.getByRole('link', { name: statistics ? 'Thống kê' : 'Trang chủ', exact: true }).click();
    await verify(statistics);
    await page.reload();
    await verify(statistics);
  }
  await page.getByRole('link', { name: 'Trang chủ', exact: true }).click();
  await verify(false);
});

test('saves chart speed, previews it and applies it to home and statistics', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./settings/');
  const speed = page.getByRole('group', { name: 'Tốc độ hiệu ứng biểu đồ' });
  const preview = page.locator('.chart-preview .bar-fill');
  const motion = page.getByRole('checkbox', { name: /Hiệu ứng chuyển động/ });
  await expect(speed.getByRole('radio', { name: 'Bình thường' })).toBeChecked();
  await expect(preview).toHaveCSS('animation-duration', '1.45s');
  await speed.getByText('Chậm', { exact: true }).click();
  await expect(preview).toHaveCSS('animation-duration', '2.03s');
  await page.reload();
  await expect(speed.getByRole('radio', { name: 'Chậm' })).toBeChecked();
  await motion.click();
  await expect(speed.getByRole('radio', { name: 'Nhanh' })).toBeDisabled();
  await expect(preview).toBeHidden();
  await motion.click();
  await expect(preview).toHaveCSS('animation-duration', '2.03s');
  await page.goto('./');
  await expect(page.locator('main .draw').first()).toHaveCSS('animation-duration', '2.03s');
  await page.goto('./settings/');
  await speed.getByText('Nhanh', { exact: true }).click();
  await expect(preview).toHaveCSS('animation-duration', '1.015s');
  await page.goto('./progress/');
  await expect(page.locator('[aria-labelledby="accuracy"] .draw').first()).toHaveCSS('animation-duration', '1.015s');
  const plot = page.locator('.activity-plot');
  await plot.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await expect(plot.locator('.activity-bar').first()).toHaveCSS('animation-duration', '0.91s');
});

test('respects reduced motion and the saved display setting without disabling card flips', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./vocabulary/');
  await page.getByRole('button', { name: 'Lật thẻ', exact: true }).click();
  const inner = page.locator('.flip-inner');
  await expect(inner).toHaveCSS('transition-duration', '0.36s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(inner).toHaveCSS('transition-duration', '0s');
  await page.getByRole('button', { name: /Lật xem nghĩa/ }).click();
  await expect(page.getByRole('button', { name: /Lật về mặt trước/ })).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./settings/');
  const motion = page.getByRole('checkbox', { name: /Hiệu ứng chuyển động/ });
  await motion.click();
  await expect(motion).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Hiệu ứng chuyển động/ })).not.toBeChecked();
  await page.goto('./');
  await expect(page.locator('.activity-bar').first()).toHaveCSS('animation-name', 'none');
});

test('tracks each vocabulary deck and opens its mastered and remaining cards on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const decks = page.getByRole('region', { name: 'Tiến độ từng chủ đề từ vựng' });
  await decks.getByRole('button', { name: 'Xem tất cả 34 chủ đề' }).click();
  await expect(decks.getByRole('listitem')).toHaveCount(34);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await decks.getByLabel('Tìm chủ đề từ vựng').fill('tuyen dung');
  const first = decks.getByRole('listitem').filter({ hasText: '1. Tuyển dụng và nhân sự' });
  await expect(first).toContainText('Đã thuộc 0/40');
  await first.getByRole('link', { name: 'Chưa thuộc 40' }).click();
  const filter = page.getByRole('combobox', { name: 'Mức độ ghi nhớ' });
  await expect(filter).toHaveValue('unmastered');
  const mark = page.getByRole('checkbox', { name: 'Đã thuộc applicant', exact: true });
  await mark.click();
  await expect(page.getByText('39 mục trong bộ lọc')).toBeVisible();
  await expect(mark).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Đã thuộc onboarding', exact: true }).click();
  await expect(page.getByText('Đã thuộc 2/40', { exact: true })).toBeVisible();
  await page.goto('./');
  await page.reload();
  await expect(first.getByText('5,000%')).toBeVisible();
  await expect(first).toContainText('Chưa thuộc 38');
  await expect(decks.getByRole('listitem').nth(1)).toContainText('Đã thuộc 0/40');
  await decks.getByLabel('Lọc tiến độ từ vựng').selectOption('active');
  await expect(decks.getByRole('listitem')).toHaveCount(1);
  await first.getByRole('link', { name: 'Đã thuộc 2/40' }).click();
  await expect(filter).toHaveValue('mastered');
  await expect(page.getByText('2 mục trong bộ lọc', { exact: true })).toBeVisible();
  await mark.click();
  await expect(page.getByText('Đã thuộc 1/40', { exact: true })).toBeVisible();
  await filter.selectOption('unmastered');
  await expect(mark).toBeVisible();
  await expect(mark).not.toBeChecked();
  await page.goto('./');
  await expect(first).toContainText('Chưa thuộc 39');
});

test('marks words, quizzes only marked cards and updates the dashboard after submission', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./vocabulary/quiz/');
  await expect(page.getByText('Chưa có từ đã thuộc')).toBeVisible();
  await page.getByRole('link', { name: 'Chọn từ trong kho' }).click();
  const mark = page.getByRole('checkbox', { name: 'Đã thuộc applicant', exact: true });
  await mark.click();
  await expect(mark).toBeChecked();
  await page.reload();
  await expect(mark).toBeChecked();
  await page.getByLabel('Mức độ ghi nhớ').selectOption('mastered');
  await expect(page.getByText('1 mục trong bộ lọc')).toBeVisible();
  await page.goto('./');
  const bar = page.getByRole('progressbar', { name: 'Từ vựng đã thuộc' });
  await expect(bar).toHaveAttribute('aria-valuenow', '1');
  await expect(bar).toHaveAttribute('aria-valuemax', '2877');
  await expect(page.getByRole('progressbar', { name: 'Toàn bộ website' })).toHaveText('0,003%');
  await page.getByRole('link', { name: 'Kiểm tra từ đã thuộc', exact: true }).click();
  await page.getByRole('button', { name: 'Trộn và bắt đầu' }).click();
  await expect(page.getByText('applicant', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(4);
  await page.getByRole('radio', { name: 'ứng viên', exact: true }).check();
  await page.getByRole('button', { name: 'Nộp bài' }).click();
  await expect(page.getByText('Đúng 1/1 câu')).toBeVisible();
  await expect(page.getByText('Chính xác tuyệt đối!')).toBeVisible();
  await page.getByRole('link', { name: 'Xem tiến độ' }).click();
  await expect(page.getByText('Lần kiểm tra từ gần nhất đúng 1/1')).toBeVisible();
  await page.goto('./vocabulary/');
  await mark.click();
  await expect(mark).not.toBeChecked();
  await page.goto('./');
  await expect(bar).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByRole('link', { name: 'Đánh dấu từ đã thuộc' })).toBeVisible();
});

test('public study practice saves an answer and opens its explanation', async ({ page }) => {
  await page.goto('./practice/?skill=tense-past-simple');
  await expect(page.getByLabel('Chuyên đề')).toHaveValue('tense-past-simple');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  const option = page.getByRole('radio').first();
  await option.click();
  await expect(option).toBeChecked();
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText(/Đúng · Đáp án|Chưa đúng · Đáp án/)).toBeVisible();
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận nộp', exact: true }).click();
  await expect(page).toHaveURL(/\/results\/\?id=/);
  await page.goto('./');
  await expect(page.getByRole('progressbar', { name: 'Câu luyện', exact: true })).toHaveAttribute('aria-valuenow', '1');
  await expect(page.getByRole('progressbar', { name: 'Câu chuyên đề' })).toHaveText('0,004%');
  await expect(page.getByRole('progressbar', { name: 'Toàn bộ website' })).toHaveText('0,003%');
  await page.getByLabel('Lọc tiến độ chuyên đề').selectOption('active');
  const row = page.getByRole('region', { name: 'Tiến độ từng chuyên đề' }).getByRole('listitem').filter({ hasText: 'Quá khứ đơn' });
  await expect(row).toContainText('Còn tổng cộng 299 câu');
  await expect(row).toContainText('Còn 100 câu');
  await row.getByRole('link', { name: 'Luyện · Quá khứ đơn · 1/200 câu, còn 199 câu' }).click();
  await expect(page.getByText(/199 câu khả dụng/)).toBeVisible();
  const pending = page.getByLabel('Chỉ lấy nhóm còn câu chưa làm');
  await expect(pending).toBeChecked();
  await pending.click();
  await expect(pending).not.toBeChecked();
  await expect(page.getByText('200 câu khả dụng.')).toBeVisible();
  await page.goto('./vocabulary/');
  await expect(page.getByText('onboarding', { exact: true })).toBeVisible();
});

test('shows the answer milestone on results and does not replay it on reload', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./practice/?skill=tense-past-simple');
  await page.getByLabel('Số câu').selectOption('20');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  for (let i = 1; i <= 20; i++) {
    await expect(page.getByText(`Câu ${i} / 20`, { exact: true })).toBeVisible();
    await page.getByRole('radio').first().click();
    if (i < 20) await page.getByRole('button', { name: 'Câu tiếp', exact: true }).click();
  }
  const toast = page.locator('.achievement-toast');
  await expect(toast).toHaveCount(0);
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận nộp', exact: true }).click();
  await expect(page).toHaveURL(/\/results\/\?id=/);
  await expect(toast).toContainText('Khởi động');
  await expect(toast).toHaveCSS('animation-name', 'unlock');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Kết quả buổi học' })).toBeVisible();
  await expect(toast).toHaveCount(0);
});

test('opens complete Present Simple practice and a separate test', async ({ page }) => {
  await page.goto('./practice/?skill=tense-present-simple');
  await expect(page.getByText('200 câu khả dụng.')).toBeVisible();
  await page.getByLabel('Số câu').selectOption('200');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByText('Câu 1 / 200', { exact: true })).toBeVisible();
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText(/Đúng · Đáp án|Chưa đúng · Đáp án/)).toBeVisible();
  await page.getByRole('button', { name: 'Câu 200, bỏ trống', exact: true }).click();
  await expect(page.getByText('Câu 200 / 200', { exact: true })).toBeVisible();

  await page.goto('./tests/?skill=tense-present-simple');
  await expect(page.getByText(/100 câu khả dụng/)).toBeVisible();
  await page.getByLabel('Số câu').selectOption('100');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByText('Câu 1 / 100', { exact: true })).toBeVisible();
  await page.getByRole('radio').first().click();
  await expect(page.getByText(/Đúng · Đáp án|Chưa đúng · Đáp án/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận nộp', exact: true }).click();
  await expect(page).toHaveURL(/\/results\/\?id=/);
  await page.goto('./');
  await expect(page.getByRole('progressbar', { name: 'Câu luyện', exact: true })).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByRole('progressbar', { name: 'Câu kiểm tra', exact: true })).toHaveAttribute('aria-valuenow', '1');
  await page.reload();
  const first = page.getByRole('region', { name: 'Tiến độ từng chuyên đề' }).getByRole('listitem').first();
  await expect(first).toContainText('Hiện tại đơn');
  await expect(first).toContainText('Còn 200 câu');
  await first.getByRole('link', { name: 'Kiểm tra · Hiện tại đơn · 1/100 câu, còn 99 câu' }).click();
  await expect(page.getByText(/99 câu khả dụng/)).toBeVisible();
});

test('opens practice and a separate check from the first Word vocabulary topic', async ({ page }) => {
  await page.goto('./vocabulary/?node=h1416');
  await page.getByRole('link', { name: 'Luyện 200 câu' }).click();
  await expect(page.getByLabel('Chuyên đề')).toHaveValue('vocab-15');
  await expect(page.getByText('200 câu khả dụng.')).toBeVisible();
  await expect(page.getByLabel('Số câu')).toHaveValue('200');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByText('Câu 1 / 200', { exact: true })).toBeVisible();
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.getByText(/Đúng · Đáp án|Chưa đúng · Đáp án/)).toBeVisible();

  await page.goto('./vocabulary/?node=h1416');
  await page.getByRole('link', { name: 'Kiểm tra 100 câu' }).click();
  await expect(page.getByLabel('Chuyên đề')).toHaveValue('vocab-15');
  await expect(page.getByText(/100 câu khả dụng/)).toBeVisible();
  await expect(page.getByLabel('Số câu')).toHaveValue('100');
});

test('offers each of the seven core sentence patterns for independent checks', async ({ page }) => {
  await page.goto('./structure/?mode=structure-test&skill=structure-svoc');
  await expect(page.getByLabel('Chuyên đề')).toHaveValue('structure-svoc');
  for (const id of ['sv', 'svo', 'svc', 'sva', 'svoo', 'svoc', 'svoa', 'lab', 'patterns']) {
    await expect(page.getByLabel('Chuyên đề').locator(`option[value="structure-${id}"]`)).toHaveCount(1);
  }
  await expect(page.getByText(/100 câu khả dụng/)).toBeVisible();
  await page.getByLabel('Số câu').selectOption('100');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByText('Câu 1 / 100', { exact: true })).toBeVisible();
});

test('shows 200 practice and 100 separate check items in the seven completed Word topics', async ({ page }) => {
  for (const skill of ['polysemy', 'word-family', 'irregular-verbs', 'vocab-32l', 'paraphrase', 'pos-noun', 'pos-adjective']) {
    await page.goto(`./practice/?skill=${skill}`);
    await expect(page.getByLabel('Chuyên đề')).toHaveValue(skill);
    await expect(page.getByText('200 câu khả dụng.')).toBeVisible();
    await expect(page.getByLabel('Số câu').locator('option[value="200"]')).toHaveCount(1);
    await page.goto(`./tests/?skill=${skill}`);
    await expect(page.getByLabel('Chuyên đề')).toHaveValue(skill);
    await expect(page.getByText(/100 câu khả dụng/)).toBeVisible();
    await expect(page.getByLabel('Số câu').locator('option[value="100"]')).toHaveCount(1);
  }
  await page.getByLabel('Số câu').selectOption('100');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByText('Câu 1 / 100', { exact: true })).toBeVisible();
  await page.getByRole('radio').first().click();
  await expect(page.getByText(/Đúng · Đáp án|Chưa đúng · Đáp án/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Nộp bài', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận nộp', exact: true }).click();
  await expect(page).toHaveURL(/\/results\/\?id=/);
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
  await page.goto('./learn/h0016/');
  await expect(page.getByRole('heading', { name: 'Phần học mẫu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đánh dấu đã học' })).toHaveCount(0);
  await page.getByRole('article').getByRole('link', { name: '3.1 Hiện tại đơn 0/1 bài', exact: true }).click();
  await expect(page.getByText('Ví dụ chỉ dùng để kiểm thử tuyến bài học.')).toBeVisible();
  expect(unpublishedLessonRequests).toEqual([]);
  await expect(page.getByRole('link', { name: 'Luyện áp dụng' })).toHaveCount(0);
});

test('review highlights the cited text in both documents and shows a readable table', async ({ page }) => {
  const prefix = '**/content/releases/reading-fixture';
  await page.route('**/content/manifest.json', route => route.fulfill({ json: {
    version: 'reading-fixture', status: 'published', mocks: [], vocabNodes: [],
    skills: [{ id: 'part-7', title: 'Bài đọc kiểm thử', kind: 'reading', approved: 1, target: 300,
      draftPractice: 0, draftTest: 0, families: 1, nodeIds: [] }],
  } }));
  await page.route(`${prefix}/curriculum.json`, route => route.fulfill({ json: [] }));
  await page.route(`${prefix}/questions/part-7.json`, route => route.fulfill({ json: {
    questions: [{ id: 'q-synthetic-reading', skill: 'part-7', family: 'reading-test', revision: 1, nodeIds: [],
      pool: 'practice', status: 'published', type: 'toeic-mcq', part: 7, stimulusId: 'synthetic-pair',
      stem: 'What should the visitor take?', options: [{ id: 'A', text: 'The receipt' }, { id: 'B', text: 'The key' }] }],
    stimuli: { 'synthetic-pair': { id: 'synthetic-pair', kind: 'reading',
      documents: [{ id: 'A', title: 'Booking', text: 'The visitor chose counter B.' },
        { id: 'B', title: 'Instructions', text: 'Show the receipt at counter B.' }],
      visualTable: { title: 'Counter hours', headers: ['Counter', 'Hours'], rows: [['B', '09:00–16:00']] },
    } },
  } }));
  await page.route(`${prefix}/answers/part-7.json`, route => route.fulfill({ json: {
    'q-synthetic-reading': { answerId: 'A', rationale: { A: 'Quầy B yêu cầu biên nhận.', B: 'Không có yêu cầu về chìa khóa.' },
      correctReasonVi: 'Dùng thông tin từ cả hai tài liệu.', ruleVi: 'Đối chiếu thông tin.',
      recognitionTipVi: 'Tìm tên quầy.', evidence: 'Quầy B', documentEvidence: {
        A: ['chose counter B'], B: ['Show the receipt'],
      } },
  } }));
  await page.goto('./skills/reading/');
  await page.getByLabel('Số câu').selectOption('1');
  await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Counter hours' })).toBeVisible();
  await expect(page.locator('mark')).toHaveCount(0);
  await page.getByRole('radio').first().click();
  await page.getByRole('button', { name: 'Kiểm tra', exact: true }).click();
  await expect(page.locator('mark').filter({ hasText: 'chose counter B' })).toBeVisible();
  await expect(page.locator('mark').filter({ hasText: 'Show the receipt' })).toBeVisible();
  await page.reload();
  await expect(page.locator('mark')).toHaveCount(2);
});

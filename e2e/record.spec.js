import { expect, test } from '@playwright/test';

const day = (m, d) => (Date.UTC(2026, m - 1, d) - Date.UTC(2026, 1, 20)) / 864e5;
const pick = (page, d) => page.locator('#record input').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input')); }, d);

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error; });
  await page.goto('/');
  await expect(page.locator('#start')).toBeEnabled();
});

test('가로로 넘치는 곳이 없다', async ({ page }) => {
  await page.getByRole('button', { name: '293일 기록' }).click();
  expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('#record').scrollWidth) - innerWidth)).toBeLessThanOrEqual(0);
});

test('날짜를 넘기면 그날의 기록을 읽어 준다', async ({ page }) => {
  await page.getByRole('button', { name: '293일 기록' }).click();
  await pick(page, day(4, 8));
  await expect(page.locator('[data-r="date"]')).toHaveText('2026. 4. 8');
  await expect(page.locator('[data-r="ships"]')).toHaveText('3척');
  await expect(page.locator('#record input')).toHaveAttribute('aria-valuetext', /닫힌 날, 휴전 발표/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-r="date"]')).toHaveText('2026. 4. 9');
});

test('고른 날부터 작품이 시작된다', async ({ page }) => {
  await page.getByRole('button', { name: '293일 기록' }).click();
  await pick(page, day(6, 22));
  await page.getByRole('button', { name: '이날부터 보기' }).click();
  await expect(page.locator('body')).toHaveClass(/playing/);
  await expect(page.locator('#date')).toHaveText(/2026\. (6\. (2[2-9]|30)|7\. \d+)$/);
});

test('기록을 보는 동안 시계가 멈춘다', async ({ page }) => {
  await page.getByRole('button', { name: '배 띄우기' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '293일 기록' }).click();
  const before = await page.locator('#date').textContent();
  await page.waitForTimeout(3000);
  expect(await page.locator('#date').textContent()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/recording/);
});

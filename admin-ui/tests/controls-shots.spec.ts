// 生成表单控件截图（不参与 CI）：SHOTS_DIR=... npx playwright test tests/controls-shots.spec.ts
import { test, type Page } from '@playwright/test';
import { vpsAlerts, vpsFetch } from './vps-fixture';

const DIR = process.env.SHOTS_DIR;
test.skip(!DIR, '只在生成截图时运行');

async function setup(page: Page, theme: string) {
  await page.addInitScript((t) => {
    localStorage.setItem('XBOARD_ACCESS_TOKEN', JSON.stringify({ value: 'Bearer x', time: Date.now(), expire: Date.now() + 86400000 }));
    localStorage.setItem('XBOARD_ADMIN_NEXT_THEME', t);
  }, theme);
  await page.route('**/api/v2/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v2', '').replace(/^\/admin/, '');
    const data = path === '/vps/fetch' ? vpsFetch() : path === '/alert/fetch' ? vpsAlerts : path === '/user/info' ? { email: 'admin@example.com', is_admin: true } : true;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data }) });
  });
}

async function openEdit(page: Page) {
  await page.goto('/assets/admin-next/#/vps');
  await page.locator('.vps-card').first().waitFor();
  await page.locator('.vps-card').first().getByRole('button', { name: /的操作/ }).click({ force: true });
  await page.getByRole('menuitem', { name: '编辑' }).click();
  await page.locator('.modal').waitFor();
  await page.waitForTimeout(300);
}

for (const [theme, label] of [['soft', '活泼柔和'], ['classic', '企业经典'], ['dark', '暗色科技']] as const) {
  test(`控件截图 ${label} @mobile`, async ({ page, isMobile }) => {
    await setup(page, theme);
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    if (isMobile && theme === 'classic') return;
    const pre = isMobile ? '手机-' : '';
    await openEdit(page);
    await page.screenshot({ path: `${DIR}/${pre}编辑表单-${label}.png` });
    const cycle = page.locator('.modal label:has-text("计费周期") [data-part=trigger]');
    await cycle.scrollIntoViewIfNeeded();
    await cycle.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${DIR}/${pre}下拉-${label}.png` });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const date = page.locator('.modal label:has-text("到期日") [data-part=trigger]');
    await date.scrollIntoViewIfNeeded();
    await date.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${DIR}/${pre}日期-${label}.png` });
  });
}

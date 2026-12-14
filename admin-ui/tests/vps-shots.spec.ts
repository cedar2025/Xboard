// 生成 VPS 资产页截图（不参与 CI）：SHOTS_DIR=... npx playwright test tests/vps-shots.spec.ts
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

for (const [theme, label] of [['soft', '活泼柔和'], ['classic', '企业经典'], ['dark', '暗色科技']] as const) {
  test(`截图 ${label} @mobile`, async ({ page, isMobile }) => {
    await setup(page, theme);
    if (isMobile) {
      if (theme !== 'soft') return;
      await page.goto('/assets/admin-next/#/vps');
      await page.locator('.vps-card').first().waitFor();
      await page.screenshot({ path: `${DIR}/手机-列表-${label}.png` });
      await page.screenshot({ path: `${DIR}/手机-列表长图-${label}.png`, fullPage: true });
      await page.locator('.vps-card').first().getByRole('button', { name: /的操作/ }).click();
      await page.getByRole('menuitem', { name: '编辑' }).click();
      await page.locator('.modal').waitFor();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${DIR}/手机-编辑-${label}.png` });
      return;
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/assets/admin-next/#/vps');
    await page.locator('.vps-card').first().waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/列表-${label}.png`, fullPage: true });
    await page.getByRole('button', { name: '添加 VPS' }).click();
    await page.locator('.modal').waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/新增表单-${label}.png` });
    await page.keyboard.press('Escape');
    await page.goto('/assets/admin-next/#/alerts');
    await page.getByText('台 VPS').first().waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${DIR}/告警中心-${label}.png` });
  });
}

import { test, expect } from '@playwright/test';

// Android: telegram.org не открылся, данные входа есть только в ссылке, по которой Telegram открыл приложение
test('Telegram-приложение входит по данным из ссылки, если скрипт Telegram не загрузился', async ({ page }) => {
  const API = 'http://localhost:8787';
  const init = await (await page.request.get(`${API}/dev/init?id=777001&name=Ильдар`)).text();
  let blocked = 0;
  await page.route(/telegram\.org/, (r) => { blocked++; return r.abort(); });
  await page.addInitScript((api) => { localStorage.setItem('api-override', api); }, API);
  await page.goto(`/app/#tgWebAppData=${encodeURIComponent(init)}&tgWebAppPlatform=android&tgWebAppVersion=8.0`);
  expect(blocked).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(() => (window as unknown as { Telegram?: { WebApp?: { initData?: string } } }).Telegram?.WebApp?.initData ?? '')).toContain('hash=');
  await page.getByRole('button', { name: /Мои/ }).first().click();
  await expect(page.getByText('Мои записи на игры')).toBeVisible();
  await expect(page.getByText('Откройте приложение из Telegram')).toHaveCount(0);
});

import { test, expect, type Page } from '@playwright/test';

// эти проверки идут через окно заполнения
test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem('fill-mode', 'modal')); });
async function noOverflow(page: Page, where: string) {
  const [cw, sw] = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
  expect(sw, `горизонтальная прокрутка: ${where}`).toBeLessThanOrEqual(cw + 1);
}

test('лист: заполнение в окне, редактор страницы, заклинания, чарник, PDF', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.getByRole('button', { name: /D&D 5e/ }).click();
  await expect(page.getByRole('button', { name: 'Изменить страницу Биография' })).toBeVisible();
  await page.screenshot({ path: 'e2e/shots/01-bio.png' }); await noOverflow(page, 'bio');
  const blk = (label: string) => page.locator(`.bw[data-label="${label}"]`).first();
  const save = () => page.getByRole('button', { name: 'Сохранить' }).click();
  // имя: касание блока открывает окно, страница не меняется до «Сохранить»
  await blk('Имя персонажа').click();
  await page.getByLabel('Что вписать').fill('Гордрик Каменный');
  await page.screenshot({ path: 'e2e/shots/02-fill-modal.png' });
  await save();
  await expect(blk('Имя персонажа').locator('input')).toHaveValue('Гордрик Каменный');
  // размер шрифта текстового блока — кнопками A− A+ рядом с Ж К Ч
  const area = blk('Внешность').locator('.area');
  const fs0 = await area.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const lbl = blk('Внешность').locator('.blk-label');
  const l0 = await lbl.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  await blk('Внешность').click();
  await page.getByRole('button', { name: 'Больше шрифт' }).click();
  await page.getByRole('button', { name: 'Больше шрифт' }).click();
  await page.getByRole('button', { name: 'Больше шрифт' }).click();
  await page.getByRole('button', { name: 'Меньше шрифт' }).click();
  await save();
  expect(await area.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThan(fs0);
  expect(await lbl.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBe(l0);
  await page.screenshot({ path: 'e2e/shots/05-font-buttons.png' });
  // характеристика и автонавык
  await blk('Сила').scrollIntoViewIfNeeded(); await blk('Сила').click();
  await page.getByLabel('Значение').fill('16');
  await save();
  await expect(blk('Сила').locator('.abx-mod')).toHaveValue('+3');
  await expect(blk('Сила').locator('.abx-row', { hasText: 'Атлетика' }).locator('.abx-val')).toHaveValue('+3');
  // отмена ничего не меняет
  await blk('Сила').click(); await page.getByLabel('Значение').fill('8');
  await page.getByRole('button', { name: 'Отмена' }).click();
  await expect(blk('Сила').locator('.abx-mod')).toHaveValue('+3');

  // редактор страницы «Биография»
  await page.getByRole('button', { name: 'Изменить страницу Биография' }).click();
  const goals = blk('Цели'), tasks = blk('Задачи');
  await goals.scrollIntoViewIfNeeded();
  const t0 = (await tasks.boundingBox())!;
  await goals.click();
  await expect(goals).toHaveClass(/sel/);
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  const hb = (await page.locator('.bw.sel .handle-r').boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
  await page.mouse.move(hb.x + 40, hb.y + hb.height / 2, { steps: 6 }); await page.mouse.up();
  const t1 = (await tasks.boundingBox())!;
  expect(t1.x).toBeGreaterThan(t0.x + 20);
  expect(t1.x + t1.width).toBeCloseTo(t0.x + t0.width, 0);
  await page.screenshot({ path: 'e2e/shots/03-border.png' }); await noOverflow(page, 'layout');
  // удалить «Цели» — «Задачи» занимают всю ширину
  await page.getByRole('button', { name: 'Удалить блок' }).click();
  await expect(goals).toHaveCount(0);
  const name = (await blk('Имя персонажа').boundingBox())!;
  const t2 = (await tasks.boundingBox())!;
  expect(Math.abs(t2.x - name.x)).toBeLessThan(2);
  await page.getByRole('button', { name: 'Отменить' }).click();
  await expect(goals).toHaveCount(1);
  await page.getByRole('button', { name: 'Готово' }).first().click();

  // заклинания через окно блока
  await blk('Заговоры').scrollIntoViewIfNeeded(); await blk('Заговоры').click();
  await page.getByRole('button', { name: 'Добавить заклинания' }).click();
  await page.getByPlaceholder('Название (по-английски или по-русски)').fill('огненный');
  await page.getByRole('button', { name: 'Добавить: Огненный снаряд' }).click();
  await page.getByRole('button', { name: 'Готово' }).last().click();
  await save();
  await blk('Заклинания').scrollIntoViewIfNeeded(); await blk('Заклинания').click();
  await page.getByRole('button', { name: 'Добавить заклинания' }).click();
  await page.getByPlaceholder('Название (по-английски или по-русски)').fill('огненный шар');
  await page.getByRole('button', { name: 'Добавить: Огненный шар' }).first().click();
  await page.getByPlaceholder('Название (по-английски или по-русски)').fill('щит');
  await page.getByRole('button', { name: 'Добавить: Щит', exact: true }).click();
  await page.getByRole('button', { name: 'Своё заклинание' }).click();
  await page.locator('label:has-text("Название") input').last().fill('Удар грома клуба');
  await page.locator('textarea').last().fill('Своё описание заклинания для проверки чарника.');
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await page.getByRole('button', { name: 'Готово' }).last().click();
  await save();
  await expect(page.locator('.sp-name', { hasText: 'Огненный шар' })).toBeVisible();
  await page.locator('.sb-col .sp-card').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'e2e/shots/04-spellbook.png' }); await noOverflow(page, 'spellbook');
  await expect(page.locator('.sb-col .sp-card')).toHaveCount(4);
  // кружки спасбросков от смерти
  await blk('Спасброски от смерти').scrollIntoViewIfNeeded(); await blk('Спасброски от смерти').click();
  await page.getByRole('button', { name: 'Успехи 1' }).click();
  await save();
  await expect(blk('Спасброски от смерти').locator('.circ.on')).toHaveCount(1);
  // сохранение переживает перезагрузку
  await page.waitForTimeout(800);
  await page.reload();
  await expect(blk('Имя персонажа').locator('input')).toHaveValue('Гордрик Каменный', { timeout: 15000 });
  // PDF
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: 'e2e/shots/sheet.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  expect(errors).toEqual([]);
});

test('два пальца масштабируют страницу и не трогают блоки', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /D&D 5e/ }).click();
  const portrait = page.locator('.bw').filter({ has: page.locator('.blk-image') }).first();
  await portrait.scrollIntoViewIfNeeded();
  const css = () => portrait.evaluate((e) => (e as HTMLElement).style.cssText);
  const s0 = await css();
  const p0 = (await portrait.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, pts: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
  await touch('touchStart', [{ x: p0.x + 40, y: p0.y + 40 }]);
  await touch('touchStart', [{ x: p0.x + 40, y: p0.y + 40 }, { x: p0.x + 120, y: p0.y + 120 }]);
  await touch('touchMove', [{ x: p0.x + 10, y: p0.y + 10 }, { x: p0.x + 160, y: p0.y + 170 }]);
  await page.waitForTimeout(500);
  await touch('touchMove', [{ x: p0.x, y: p0.y }, { x: p0.x + 180, y: p0.y + 200 }]);
  await touch('touchEnd', []);
  await page.waitForTimeout(200);
  expect(await css()).toBe(s0);
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
});

test('заполнение прямо на листе', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('./');
  await page.getByRole('button', { name: /D&D 5e/ }).click();
  const name = page.locator('.bw[data-label="Имя персонажа"] input').first();
  await name.click(); await name.fill('Гордрик');
  await expect(page.getByLabel('Что вписать')).toHaveCount(0);
  const cls = page.locator('.bw[data-label="Класс"] input').first();
  await cls.click(); await cls.fill('Волшебник');
  await page.getByRole('button', { name: 'Отменить' }).click();
  await expect(page.locator('.bw[data-label="Класс"] input').first()).toHaveValue('');
  await expect(page.locator('.bw[data-label="Имя персонажа"] input').first()).toHaveValue('Гордрик');
  await ctx.close();
});

test('на листе: характеристики и владение без окон, курсор там, где ткнули, панель над блоком, масштаб двумя пальцами', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await page.getByRole('button', { name: /D&D 5e/ }).click();
  const blk = (label: string) => page.locator(`.bw[data-label="${label}"]`).first();
  const lvl = blk('Уровень').locator('input');
  await lvl.tap(); await lvl.fill('1');
  // характеристика: значение вписывается прямо в лист, модификатор и навыки считаются сами
  await blk('Сила').scrollIntoViewIfNeeded();
  const score = page.getByLabel('Сила, число');
  await score.tap(); await score.fill('16');
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await expect(blk('Сила').locator('input.abx-mod')).toHaveValue('+3');
  await expect(blk('Сила').locator('.abx-row', { hasText: 'Атлетика' }).locator('input.abx-val')).toHaveValue('+3');
  // кружок владения: касание — владение, ещё касание — компетентность, ещё — снято. Окно не открывается
  const dot = page.getByRole('button', { name: 'Владение: Атлетика' });
  await dot.tap();
  await expect(dot).toHaveClass(/on/);
  await expect(blk('Сила').locator('.abx-row', { hasText: 'Атлетика' }).locator('input.abx-val')).toHaveValue('+5');
  await dot.tap();
  await expect(dot).toHaveClass(/exp/);
  await expect(blk('Сила').locator('.abx-row', { hasText: 'Атлетика' }).locator('input.abx-val')).toHaveValue('+7');
  await dot.tap();
  await expect(dot).not.toHaveClass(/on/);
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  // владения: просто кружки, касание — почернел, ещё касание — снят; рядом окошко для своих
  await blk('Владения').scrollIntoViewIfNeeded();
  const shield = blk('Владения').getByRole('button', { name: 'Щиты' });
  await shield.tap(); await expect(shield).toHaveClass(/on/);
  await shield.tap(); await expect(shield).not.toHaveClass(/on/);
  await shield.tap();
  await expect(blk('Владения').locator('input')).toHaveCount(0);
  await expect(blk('Другие владения')).toBeVisible();
  await blk('Владения').screenshot({ path: 'e2e/shots/i3-profs.png' });
  await page.screenshot({ path: 'e2e/shots/i0-main.png' });
  // синий курсор
  expect(await score.evaluate((e) => getComputedStyle(e).caretColor)).toBe('rgb(29, 111, 224)');

  // текст: курсор встаёт туда, куда ткнули, а не в конец
  const notes = blk('Внешность');
  await notes.scrollIntoViewIfNeeded();
  await notes.locator('.area').tap();
  const ta = notes.locator('textarea');
  await ta.fill('Шрам через **левую** бровь и седая прядь');
  await ta.evaluate((e: HTMLTextAreaElement) => e.blur());
  const word = notes.locator('.rt b');
  await expect(word).toHaveText('левую', { useInnerText: true });
  const wb = (await word.boundingBox())!;
  await page.touchscreen.tap(wb.x + 1, wb.y + wb.height / 2);
  const pos = await ta.evaluate((e: HTMLTextAreaElement) => e.selectionStart);
  expect(pos).toBeGreaterThanOrEqual(12); expect(pos).toBeLessThanOrEqual(14);   // перед «левую», а не в конце (40)
  // Ж К Ч и A− A+ — маленькая полупрозрачная панель над блоком, строки не закрывает
  const bar = page.locator('.fmt-float');
  await expect(bar).toBeVisible();
  const bb = (await bar.boundingBox())!, nb = (await notes.boundingBox())!;
  expect(bb.y + bb.height).toBeLessThanOrEqual(nb.y + 1);
  expect(bb.height).toBeLessThan(26);
  await expect(bar.getByRole('button', { name: 'Жирный' })).toHaveCount(0);
  // Ж К Ч — только при выделении, над выделенным текстом
  await expect(page.getByRole('button', { name: 'Жирный' })).toHaveCount(0);
  await ta.evaluate((e: HTMLTextAreaElement) => { e.setSelectionRange(0, 4); document.dispatchEvent(new Event('selectionchange')); });
  const sel = page.locator('.fmt-sel');
  await expect(sel.getByRole('button', { name: 'Жирный' })).toBeVisible();
  const sb = (await sel.boundingBox())!, tb = (await ta.boundingBox())!;
  expect(sb.y + sb.height).toBeLessThanOrEqual(tb.y + 4);   // над первой строкой, где выделение
  expect(await sel.evaluate((e) => Number(getComputedStyle(e).opacity))).toBeLessThan(0.7);
  await sel.getByRole('button', { name: 'Курсив' }).tap();
  await expect(ta).toHaveValue(/^\*Шрам\*/);
  // выделение снято — панель исчезает
  await ta.evaluate((e: HTMLTextAreaElement) => { e.setSelectionRange(3, 3); document.dispatchEvent(new Event('selectionchange')); });
  await expect(sel).toHaveCount(0);
  await page.screenshot({ path: 'e2e/shots/i1-inline.png' });

  // касание поля лист не увеличивает; щипок двумя пальцами — увеличивает, лист под пальцами остаётся
  const pg = page.locator('.page').first();
  const w0 = (await pg.boundingBox())!.width;
  await ta.evaluate((e: HTMLTextAreaElement) => e.blur());
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, pts: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
  await touch('touchStart', [{ x: 150, y: 400 }, { x: 240, y: 400 }]);
  await touch('touchMove', [{ x: 110, y: 400 }, { x: 280, y: 400 }]);
  await touch('touchMove', [{ x: 60, y: 400 }, { x: 330, y: 400 }]);
  await touch('touchEnd', []);
  await page.waitForTimeout(300);
  const w1 = (await pg.boundingBox())!.width;
  expect(w1).toBeGreaterThan(w0 * 2.5);
  await page.screenshot({ path: 'e2e/shots/i2-zoom.png' });
  expect(errors).toEqual([]);
  await ctx.close();
});

test('редактор страницы: закреплённый блок не выделяется, свободный двигается стрелками и меняет размер с любой стороны', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /D&D 5e/ }).click();
  await page.getByRole('button', { name: 'Изменить страницу Биография' }).click();
  // портрет закреплён
  const portrait = page.locator('.bw[data-label="Портрет"]').first();
  await portrait.click();
  await expect(portrait).not.toHaveClass(/sel/);
  await expect(page.getByText('Этот блок закреплён')).toBeVisible();
  // «Цели» свободны
  const goals = page.locator('.bw[data-label="Цели"]').first();
  await goals.click();
  await expect(goals).toHaveClass(/sel/);
  await expect(goals.locator('.handle')).toHaveCount(4);
  const box = async () => (await goals.boundingBox())!;
  const b0 = await box();
  await page.getByRole('button', { name: 'Уменьшить слева' }).click();
  await page.getByRole('button', { name: 'Уменьшить слева' }).click();
  const b1 = await box();
  expect(b1.x).toBeGreaterThan(b0.x); expect(b1.width).toBeLessThan(b0.width);
  await page.getByRole('button', { name: 'Сдвинуть влево' }).click();
  const b2 = await box();
  expect(b2.x).toBeLessThan(b1.x); expect(Math.abs(b2.width - b1.width)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Увеличить слева' }).click();
  expect((await box()).width).toBeGreaterThan(b2.width);
  await page.getByRole('button', { name: '5 мм' }).click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Сдвинуть вниз' }).click();
  await expect(page.getByText('Дальше некуда')).toBeVisible();
});

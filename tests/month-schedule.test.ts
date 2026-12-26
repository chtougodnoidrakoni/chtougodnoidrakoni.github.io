import { describe, expect, it, vi } from 'vitest';
import { localDB } from '../worker/src/local-db';
import { monthDays, monthShift, overlap, publishMonth, type MonthGame } from '../worker/src/month';
import { wizard } from '../worker/src/wizard';
import { handle, type Env, type Game } from '../worker/src/index';

const now = Date.parse('2026-12-26T14:00:00+04:00');
const base: MonthGame = { title: 'Приключение', starts_at: '2027-01-02T18:00:00+04:00', duration_min: 240, room: 'red', master_name: 'Катя', master_username: 'kate', setting: '', system: 'D&D 2014', level: '', price: '1500 ₽', seats: 6, image_id: null, description: '' };

describe('Месячное расписание', () => {
  it('календарь учитывает високосный год и переход через Новый год', () => {
    expect(monthDays('2028-02')).toHaveLength(29);
    expect(monthDays('2027-02')).toHaveLength(28);
    expect(monthShift('2026-12', 1)).toBe('2027-01');
  });
  it('пересечения по комнате или мастеру блокируют весь месяц; соседние слоты допустимы', async () => {
    const db = localDB();
    const next = { ...base, starts_at: '2027-01-02T22:00:00+04:00' };
    expect(overlap(base, next)).toBe(false);
    expect(overlap(base, { ...base, room: 'green' })).toBe(true);
    expect(overlap(base, { ...base, room: 'green', master_name: 'Настя', master_username: 'nastya' })).toBe(false);
    await expect(publishMonth(db, '2027-01', [base, { ...base, title: 'Конфликт' }], 'admin', now)).rejects.toThrow('Пересечение');
    expect((await db.prepare('SELECT COUNT(*) AS n FROM games').first<{ n: number }>())?.n).toBe(0);
    expect(await publishMonth(db, '2027-01', [base, next], 'admin', now)).toBe(2);
    await expect(publishMonth(db, '2027-01', [{ ...base, title: 'Повтор' }], 'admin', now)).rejects.toThrow('Пересечение');
    expect((await db.prepare('SELECT COUNT(*) AS n FROM games').first<{ n: number }>())?.n).toBe(2);
  });
  it('бот: только админ, повтор дат, пауза, публикация в общую базу', async () => {
    const env: Env = { DB: localDB(), BOT_TOKEN: 'test', ADMIN_USERNAMES: 'admin', MASTERS: 'Катя:kate' };
    const mock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true })));
    try {
      const from = { id: 1, username: 'admin', first_name: 'Admin' };
      const sent: { text: string; extra?: Record<string, unknown> }[] = [];
      const send = async (_to: number | string, text: string, extra?: Record<string, unknown>) => { sent.push({ text, extra }); };
      let id = 0;
      const msg = (text: string) => wizard(env, { message: { chat: { id: 1 }, from, text } }, send, 'https://test', now);
      const click = async (data: string) => {
        const markup = sent.at(-1)?.extra?.reply_markup as { inline_keyboard: { callback_data: string }[][] };
        expect(markup.inline_keyboard.flat().some(x => x.callback_data === data)).toBe(true);
        expect(await wizard(env, { callback_query: { id: String(++id), from, data, message: { chat: { id: 1 }, message_id: id } } }, send, 'https://test', now)).toBe(true);
      };
      expect(await wizard(env, { message: { chat: { id: 9 }, from: { id: 9, username: 'player', first_name: 'P' }, text: '/schedule' } }, send, 'https://test', now)).toBe(false);
      await msg('/schedule'); await click('month'); await click('mo:2027-01'); await click('d:2027-01-02');
      await click('t:18:00'); await click('du:240'); await click('r:red'); await click('m:kate'); await msg('Приключение'); await click('s:D&D 2014');
      await click('skip'); await click('skip'); await click('skip'); await click('n:6'); await click('p:1500 ₽'); await click('skip');
      await click('repeat'); await click('weekly'); await click('repeat_ok');
      expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM games').first<{ n: number }>())?.n).toBe(0);
      await click('reviewmonth'); await click('keep_month'); await msg('/schedule'); await click('publishmonth');
      const games = (await env.DB.prepare('SELECT * FROM games ORDER BY starts_at').all<Game>()).results;
      expect(games).toHaveLength(5); expect(games[0]?.price).toBe('1500 ₽'); expect(games.at(-1)?.starts_at).toBe('2027-01-30T18:00:00+04:00');
      const response = await handle(new Request('https://test/api/games'), env, { waitUntil() {} }, send, now);
      expect(response.status).toBe(200); expect((await response.json() as { games: Game[] }).games).toHaveLength(5);
    } finally { mock.mockRestore(); }
  });
});

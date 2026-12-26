import type { DB, Game } from './index';

export type MonthGame = Pick<Game, 'title' | 'starts_at' | 'duration_min' | 'room' | 'master_name' | 'master_username' | 'setting' | 'system' | 'level' | 'price' | 'seats' | 'image_id' | 'description'>;
export const MAX_MONTH_GAMES = 80;
const TZ = 4 * 3600000;
export const localDay = (ms: number) => new Date(ms + TZ).toISOString().slice(0, 10);
export const monthDays = (month: string): string[] => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const start = new Date(month + '-01T12:00:00Z');
  const end = new Date(start); end.setUTCMonth(end.getUTCMonth() + 1);
  return Array.from({ length: Math.round((+end - +start) / 86400000) }, (_, i) => new Date(+start + i * 86400000).toISOString().slice(0, 10));
};
export const monthShift = (month: string, delta: number): string => {
  const d = new Date(month + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + delta); return d.toISOString().slice(0, 7);
};
export const monthLabel = (month: string) => new Date(month + '-01T12:00:00Z').toLocaleDateString('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const normalized = (s: string) => s.trim().replace(/^@/, '').toLowerCase();
export function overlap(a: MonthGame, b: MonthGame): boolean {
  const x = Date.parse(a.starts_at), y = Date.parse(b.starts_at);
  if (!(x < y + b.duration_min * 60000 && y < x + a.duration_min * 60000)) return false;
  const au = normalized(a.master_username), bu = normalized(b.master_username);
  const an = normalized(a.master_name), bn = normalized(b.master_name);
  return a.room === b.room || (!!au && !!bu ? au === bu : !!an && an === bn);
}
export function conflictIn(games: MonthGame[], existing: MonthGame[] = []): [MonthGame, MonthGame] | undefined {
  for (let i = 0; i < games.length; i++) {
    const g = games[i]!;
    const other = [...existing, ...games.slice(0, i)].find((x) => overlap(g, x));
    if (other) return [g, other];
  }
}
export async function publishMonth(db: DB, month: string, games: MonthGame[], username: string, now: number): Promise<number> {
  const days = new Set(monthDays(month));
  if (!games.length || games.length > MAX_MONTH_GAMES || !days.size) throw new Error('В черновике должно быть от 1 до 80 игр.');
  for (const g of games) {
    const ms = Date.parse(g.starts_at);
    if (!Number.isFinite(ms) || ms <= now || !days.has(localDay(ms)) || !g.title.trim() ||
        !['red', 'green'].includes(g.room) || !Number.isInteger(g.duration_min) || g.duration_min < 1 || g.duration_min > 1440 ||
        !Number.isInteger(g.seats) || g.seats < 1 || g.seats > 30) throw new Error('Есть игра с неверными данными или уже прошедшим временем.');
  }
  const first = Math.min(...games.map(g => Date.parse(g.starts_at)));
  const last = Math.max(...games.map(g => Date.parse(g.starts_at) + g.duration_min * 60000));
  const existing = (await db.prepare("SELECT * FROM games WHERE status = 'open' AND julianday(starts_at) < julianday(?) AND julianday(starts_at) + duration_min / 1440.0 > julianday(?)")
    .bind(new Date(last).toISOString(), new Date(first).toISOString()).all<Game>()).results;
  const pair = conflictIn(games, existing);
  if (pair) throw new Error('Пересечение по комнате или мастеру: «' + pair[0].title + '» и «' + pair[1].title + '» (' + localDay(Date.parse(pair[0].starts_at)) + ').');
  // D1 batch is transactional. The NOT NULL guard also aborts the entire batch if
  // a parallel writer books a room/master after the precheck.
  const sql = `INSERT INTO games(title, starts_at, duration_min, room, master_name, master_username, setting, system, level, price, seats, image_id, description, created_by, created_at)
    VALUES (CASE WHEN EXISTS (SELECT 1 FROM games WHERE status = 'open'
      AND unixepoch(starts_at) < unixepoch(?2) + ?3 * 60
      AND unixepoch(starts_at) + duration_min * 60 > unixepoch(?2)
      AND (room = ?4 OR (CASE WHEN trim(master_username) <> '' AND trim(?6) <> ''
        THEN lower(trim(master_username,' @')) = lower(trim(?6,' @'))
        ELSE trim(?5) <> '' AND lower(trim(master_name)) = lower(trim(?5)) END)))
      THEN NULL ELSE ?1 END, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)`;
  await db.batch(games.map(g => db.prepare(sql).bind(g.title, g.starts_at, g.duration_min, g.room, g.master_name, g.master_username, g.setting, g.system, g.level, g.price, g.seats, g.image_id, g.description, username, new Date(now).toISOString())));
  return games.length;
}

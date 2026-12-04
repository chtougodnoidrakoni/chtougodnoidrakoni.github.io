/**
 * Повторно отправляет игроку сообщение о записи на игру (как при записи администратором).
 * Берёт строку из запроса к D1 (файл JSON от wrangler), шлёт через Bot API. Ровно одна найденная запись, иначе ничего не шлёт.
 */
import { readFileSync } from 'node:fs';
import { signedText } from '../worker/src/flavor';

const out = JSON.parse(readFileSync(process.argv[2]!, 'utf8'));
const rows: any[] = (Array.isArray(out) ? out[0] : out).results ?? [];
if (rows.length !== 1) {
  console.log(`Найдено записей: ${rows.length}. Нужна ровно одна, ничего не отправляю.`);
  for (const r of rows) console.log(`- ${r.name} → ${r.title} ${r.starts_at}`);
  process.exit(1);
}
const r = rows[0];
const first = String(r.name || 'друг').split(/\s+/)[0]!;
const text = signedText(r, first, true);
const reply_markup = { inline_keyboard: [
  [{ text: '💬 Перейти в чат клуба', url: 'https://t.me/+cSbK-QVx9Uk4ZDUy' }],
  [{ text: '🐉 Открыть приложение', web_app: { url: `https://chtougodnoidrakoni.github.io/app/#game/${r.game_id}` } }],
] };
const res = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ chat_id: r.user_id, text, parse_mode: 'HTML', reply_markup, link_preview_options: { is_disabled: true } }),
});
const j: any = await res.json();
console.log(j.ok ? `Отправлено: ${r.name} → ${r.title}` : `Ошибка Telegram: ${j.description}`);
console.log('---\n' + text);
if (!j.ok) process.exit(1);

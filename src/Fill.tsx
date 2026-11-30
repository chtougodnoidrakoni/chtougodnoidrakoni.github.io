/**
 * Окно заполнения блока. Открывается касанием блока на странице.
 * Всё пишется здесь крупными полями, на странице ничего не прыгает. «Сохранить» переносит текст в лист.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, Trash2, ImagePlus } from 'lucide-react';
import { useStore } from './store';
import { abilityMod, autoItem, autoStat, calcSheet, cocBase, COC_FORMULAS, COC_JOBS, cocPools, keyOf, plusSign, signed, slotRows, slotsFor, spellOf, BLOCK_NAMES, type Block, type CheckItem } from './model';
import { FmtBar } from './rich';
import { CPR_KEY, downscale } from './blocks';

const base = 'px-3 rounded-xl bg-moss-deep border border-moss-light text-cream outline-none focus:border-sand';
const box = `w-full ${base}`;
const In = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={`${box} h-12 ${p.className ?? ''}`} />;
const Area = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={`${box} py-3 leading-relaxed ${p.className ?? ''}`} />;
const L = ({ t, children }: { t: string; children: ReactNode }) => <label className="block"><div className="text-xs text-cream/60 mb-1 px-1">{t}</div>{children}</label>;
const Ring = ({ on, onClick, label }: { on: boolean; onClick: () => void; label?: string }) => (
  <button type="button" aria-label={label} onClick={onClick} className={`w-8 h-8 flex-none rounded-full border-2 ${on ? 'bg-sand border-sand-light' : 'border-cream/50'}`} />
);

/** Поле записей с кнопками Ж К Ч. */
function RichArea({ value, onChange, rows, placeholder, onSize, size }: { value: string; onChange: (v: string) => void; rows: number; placeholder?: string; onSize?: (d: number) => void; size?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2"><FmtBar target={ref} onChange={onChange} onSize={onSize} />{size !== undefined && <span className="text-xs text-cream/55">шрифт {size} pt</span>}</div>
      <textarea ref={ref} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`${box} py-3 leading-relaxed`} />
    </div>
  );
}
/** Владение и компетентность: два кружка. Компетентность удваивает бонус мастерства. */
const ProfRings = ({ it, up, title }: { it: CheckItem; up: (p: Partial<CheckItem>) => void; title: string }) => (
  <div className="flex gap-1.5 flex-none">
    <Ring on={!!it.checked || !!it.exp} onClick={() => up(it.checked || it.exp ? { checked: false, exp: false } : { checked: true })} label={`Владение: ${title}`} />
    <button type="button" aria-label={`Компетентность: ${title}`} onClick={() => up(it.exp ? { exp: false } : { exp: true, checked: true })}
      className={`w-8 h-8 flex-none rounded-full border-2 grid place-items-center text-[11px] font-bold ${it.exp ? 'bg-sand border-sand-light text-moss-deep' : 'border-cream/30 text-cream/40'}`}>×2</button>
  </div>
);

export function FillModal() {
  const { sheet, filling, fill, updateBlock, spellMap, edit } = useStore();
  const src = sheet?.pages.flatMap((p) => p.blocks).find((b) => b.id === filling);
  const [d, setD] = useState<Block | undefined>(src);
  useEffect(() => { setD(src ? structuredClone(src) : undefined); }, [filling]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!sheet) return null;
  const set = (patch: Partial<Block>) => setD((x) => (x ? { ...x, ...patch } : x));
  const save = () => { if (d) { const k = keyOf(d); const v = (k === 'init' || k === 'spell:atk') && d.value ? plusSign(d.value) : d.value; updateBlock(d.id, { ...d, value: v }, true); } fill(undefined); };
  const calc = d ? calcSheet({ ...sheet, pages: sheet.pages.map((p) => ({ ...p, blocks: p.blocks.map((b) => (b.id === d.id ? d : b)) })) }) : undefined;

  const body = (b: Block): ReactNode => {
    switch (b.type) {
      case 'title': case 'field': {
        const auto = b.type === 'field' ? autoStat(b, calc!) : '';
        return <L t={auto ? `Что вписать (если пусто — ${auto}, посчитано само)` : 'Что вписать'}><In value={b.value ?? ''} placeholder={auto} onChange={(e) => set({ value: e.target.value })} autoFocus={!auto} /></L>;
      }
      case 'text': {
        const ts = b.textSize ?? b.fontSize;
        const onSize = (dd: number) => set({ textSize: Math.min(16, Math.max(5, Math.round((ts + dd) * 2) / 2)) });
        if (b.parts?.length) return b.parts.map((title, i) => (
          <div key={i} className="grid gap-2">
            <L t={`Заголовок колонки ${i + 1}`}><In value={title} onChange={(e) => set({ parts: b.parts!.map((x, j) => (j === i ? e.target.value : x)) })} /></L>
            <RichArea rows={7} value={b.values?.[i] ?? ''} placeholder={title} onSize={onSize} size={ts} onChange={(v) => set({ values: b.parts!.map((_, j) => (j === i ? v : b.values?.[j] ?? '')) })} />
          </div>
        ));
        return <L t="Текст"><RichArea rows={12} value={b.value ?? ''} onSize={onSize} size={ts} onChange={(v) => set({ value: v })} /></L>;
      }
      case 'image':
        return (
          <div className="grid gap-3">
            {b.src && <img src={b.src} alt="" className="w-full max-h-[45vh] object-contain rounded-xl bg-black/20" />}
            <label className="h-12 rounded-xl bg-moss border border-moss-light inline-flex items-center justify-center gap-2 cursor-pointer"><ImagePlus size={18} />{b.src ? 'Заменить картинку' : 'Выбрать картинку'}
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) set({ src: await downscale(f, 900) }); }} />
            </label>
            {b.src && <button className="h-12 rounded-xl border border-red-400/60 text-red-300" onClick={() => set({ src: undefined })}>Убрать картинку</button>}
          </div>
        );
      case 'ability':
        return (
          <div className="grid grid-cols-2 gap-3">
            <L t="Значение"><In inputMode="numeric" value={b.score ?? ''} placeholder="10" onChange={(e) => set({ score: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })} className="text-2xl text-center" /></L>
            <L t="Модификатор (считается сам)"><In value={b.mod ?? ''} placeholder={abilityMod(b.score ?? '') || '±'} onChange={(e) => set({ mod: e.target.value })} className="text-2xl text-center" /></L>
          </div>
        );
      case 'track': {
        return (
          <div className="grid gap-3">
            <L t={`Текущее значение (0–${b.count ?? 20})`}><In inputMode="numeric" value={b.value ?? ''} onChange={(e) => set({ value: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })} className="text-2xl text-center" autoFocus /></L>
            <L t="До какого числа шкала"><In inputMode="numeric" value={String(b.count ?? 20)} onChange={(e) => set({ count: Math.max(1, Math.min(99, parseInt(e.target.value || '1', 10))) })} className="text-center" /></L>
            <div className="text-xs text-cream/55 px-1">На листе это число будет обведено кружком. На распечатке можно просто зачёркивать числа ручкой.</div>
          </div>
        );
      }
      case 'stat': {
        const auto = autoStat(b, calc!);
        if (keyOf(b) === 'hd') {
          const m = (b.value || auto).match(/^\s*(\d+)\s*[кkdд]\s*(\d+)/i);
          const n = m ? m[1]! : '', die = m ? Number(m[2]) : 0;
          const put = (nn: string, dd: number) => set({ value: dd ? `${nn || 1}к${dd}` : nn });
          return (
            <div className="grid gap-3">
              <L t="Сколько костей"><In inputMode="numeric" value={n} placeholder="1" onChange={(e) => put(e.target.value.replace(/\D/g, '').slice(0, 2), die || 8)} className="text-2xl text-center" /></L>
              <div><div className="text-xs text-cream/60 mb-1 px-1">Кость</div>
                <div className="grid grid-cols-4 gap-2">{[6, 8, 10, 12].map((x) => <button key={x} type="button" onClick={() => put(n, x)} className={`h-12 rounded-xl border text-lg ${die === x ? 'bg-sand text-moss-deep border-sand font-semibold' : 'border-moss-light text-cream'}`}>к{x}</button>)}</div>
              </div>
              {auto && <div className="text-xs text-cream/55 px-1">По классу и уровню выходит {auto}. {b.value && <button type="button" className="underline text-sand-light" onClick={() => set({ value: '' })}>Считать само</button>}</div>}
            </div>
          );
        }
        return <L t={auto ? `Число (если пусто — ${auto}, посчитано само)` : 'Число'}><In value={b.value ?? ''} placeholder={auto} onChange={(e) => set({ value: e.target.value })} className="text-2xl text-center" autoFocus={!auto} /></L>;
      }
      case 'abilityx': {
        const mod = abilityMod(b.score ?? '');
        const skillRow = (it: NonNullable<Block['save']>, up: (p: Partial<NonNullable<Block['save']>>) => void, title: string) => {
          const a = autoItem(it, calc!.mods, calc!.prof);
          return (
            <div className="flex items-center gap-3 py-1.5 border-b border-moss-light/30">
              <ProfRings it={it} up={up} title={title} />
              <div className="flex-1 min-w-0 leading-tight">{title}</div>
              <input className={`${base} flex-none h-10 text-center`} style={{ width: 64 }} value={it.value ?? ''} placeholder={a === undefined ? '—' : signed(a)} onChange={(e) => up({ value: e.target.value })} />
            </div>
          );
        };
        return (
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">
              <L t="Значение"><In inputMode="numeric" value={b.score ?? ''} placeholder="10" onChange={(e) => set({ score: e.target.value.replace(/[^\d]/g, '').slice(0, 2) })} className="text-2xl text-center" /></L>
              <L t="Модификатор (считается сам)"><In value={b.mod ?? ''} placeholder={mod || '±'} onChange={(e) => set({ mod: e.target.value })} className="text-2xl text-center" /></L>
            </div>
            <div className="text-xs text-cream/60 px-1">Кружок — владение (+ бонус мастерства). «×2» — компетентность, бонус мастерства удваивается. Число считается само, можно вписать своё.</div>
            <div>
              {b.save && skillRow(b.save, (p) => set({ save: { ...b.save!, ...p } }), 'Спасбросок')}
              {(b.items ?? []).map((it, i) => <div key={i}>{skillRow(it, (p) => set({ items: b.items!.map((x, j) => (j === i ? { ...x, ...p } : x)) }), it.name)}</div>)}
            </div>
          </div>
        );
      }
      case 'pctstat': {
        const n = parseInt(b.value ?? '', 10);
        return (
          <div className="grid gap-2">
            <L t="Значение, %"><In inputMode="numeric" value={b.value ?? ''} onChange={(e) => set({ value: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} className="text-2xl text-center" autoFocus /></L>
            <div className="text-sm text-cream/60 px-1">Половина: <b className="text-cream">{Number.isNaN(n) ? '—' : Math.floor(n / 2)}</b> · пятая часть: <b className="text-cream">{Number.isNaN(n) ? '—' : Math.floor(n / 5)}</b> — считаются сами.</div>
          </div>
        );
      }
      case 'pctlist': case 'sumlist': {
        const sum = b.type === 'sumlist';
        const coc = !sum && (sheet.system ?? 'dnd') === 'coc';
        const cs = sheet.coc ?? {};
        const setCoc = (patch: Partial<NonNullable<typeof sheet.coc>>) => useStore.getState().commit((x) => ({ ...x, coc: { ...x.coc, ...patch } }));
        const pools = coc ? cocPools(sheet, calc!.vals) : undefined;
        const spentP = calc!.vals['coc:profSpent'] ?? 0, spentL = calc!.vals['coc:persSpent'] ?? 0;
        const cap = coc && !cs.free;
        return (
          <div className="grid gap-1">
            {coc && (
              <div className="rounded-xl border border-sand/40 bg-moss-deep p-3 mb-2 grid gap-2">
                <div className="text-sm text-sand-light">Очки навыков</div>
                <label className="block"><div className="text-xs text-cream/60 mb-1">Род занятий</div>
                  <input list="coc-jobs" className={`${base} w-full h-10`} value={cs.job ?? ''} placeholder="Выберите или впишите" onChange={(e) => { const job = e.target.value; const f = COC_JOBS.find(([j]) => j === job)?.[1]; setCoc({ job, ...(f ? { formula: f } : {}) }); useStore.getState().commit((x) => ({ ...x, pages: x.pages.map((pg) => ({ ...pg, blocks: pg.blocks.map((bb) => (bb.key === 'coc:job' ? { ...bb, value: job } : bb)) })) })); }} />
                  <datalist id="coc-jobs">{COC_JOBS.map(([j]) => <option key={j} value={j} />)}</datalist>
                </label>
                <label className="block"><div className="text-xs text-cream/60 mb-1">Формула профессиональных очков</div>
                  <select className={`${base} w-full h-10`} value={pools?.formula?.id ?? ''} onChange={(e) => setCoc({ formula: e.target.value })}><option value="">— выберите —</option>{COC_FORMULAS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
                </label>
                <label className="flex items-center gap-2"><span className="text-xs text-cream/60 flex-1">Дополнительные очки от хранителя</span>
                  <input inputMode="numeric" className={`${base} w-20 h-10 text-center`} value={cs.bonus ? String(cs.bonus) : ''} placeholder="0" onChange={(e) => setCoc({ bonus: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) || undefined })} />
                </label>
                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-lg bg-moss-dark p-2"><div className="text-[11px] text-cream/55">Профессия</div><div className={`text-lg ${pools?.prof !== undefined && spentP > pools.prof ? 'text-[#e39a8f]' : 'text-cream'}`}>{pools?.prof !== undefined ? `${pools.prof - spentP} из ${pools.prof}` : '—'}</div></div>
                  <div className="rounded-lg bg-moss-dark p-2"><div className="text-[11px] text-cream/55">Личные интересы (ИНТ×2)</div><div className={`text-lg ${pools?.pers !== undefined && spentL > pools.pers ? 'text-[#e39a8f]' : 'text-cream'}`}>{pools?.pers !== undefined ? `${pools.pers - spentL} из ${pools.pers}` : '—'}</div></div>
                </div>
                {(pools?.prof === undefined || pools?.pers === undefined) && <p className="text-xs text-cream/55">Чтобы считались очки, впишите на листе характеристики и выберите род занятий.</p>}
                <p className="text-xs text-cream/55">Кнопка «П» у навыка — навык профессии: вложенное в него идёт из очков профессии, остальное — из личных интересов. «Мифы Ктулху» за очки не покупаются.</p>
                <label className="flex items-center gap-2 text-xs text-cream/70"><input type="checkbox" className="w-5 h-5 accent-[#aa9173]" checked={!!cs.free} onChange={(e) => setCoc({ free: e.target.checked })} />Создание закончено — снять ограничение (для развития навыков)</label>
              </div>
            )}
            <div className="text-xs text-cream/60 px-1">{sum ? 'Впишите уровень навыка. База = характеристика + уровень, считается сама.' : 'Серым показана база навыка — она уже стоит на листе. Впишите итоговый процент, если вкладывали очки; половина и пятая часть посчитаются сами. Кружок — отметка успешного применения для развития.'}</div>
            {(b.items ?? []).map((it, i) => {
              const up = (patch: Partial<typeof it>) => set({ items: b.items!.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              if (it.sub === '#') return <div key={i} className="text-xs uppercase tracking-wider text-sand-light pt-3 px-1">{it.name}</div>;
              const cb = sum ? undefined : cocBase(it.sub, calc!.vals);
              const n0 = parseInt(it.value ?? '', 10);
              const n = Number.isNaN(n0) && cb !== undefined ? cb : n0;
              const stat = sum ? calc!.vals[`cpr:${CPR_KEY[it.sub ?? ''] ?? ''}`] : undefined;
              return (
                <div key={i} className="flex items-center gap-2 py-1.5 border-b border-moss-light/30">
                  {!sum && <Ring on={!!it.checked} onClick={() => up({ checked: !it.checked })} label={`Отметка: ${it.name}`} />}
                  {coc && !it.name.startsWith('Мифы') && <button aria-label={`Навык профессии: ${it.name}`} onClick={() => up({ occ: !it.occ })} className={`w-8 h-8 shrink-0 rounded-lg border text-xs font-bold ${it.occ ? 'bg-sand text-moss-deep border-sand' : 'border-moss-light text-cream/50'}`}>П</button>}
                  <input className={`${base} flex-1 min-w-0 h-10`} value={it.name} onChange={(e) => up({ name: e.target.value })} aria-label="Навык" />
                  {sum && <span className="text-cream/50 text-sm w-12 text-center">{it.sub}</span>}
                  <input inputMode="numeric" className={`${base} flex-none h-10 text-center`} style={{ width: 56 }} value={it.value ?? ''} placeholder={sum ? 'ур.' : cb !== undefined ? String(cb) : '%'} onChange={(e) => {
                    let v = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                    if (cap && v && !it.name.startsWith('Мифы')) {
                      const total = it.occ ? pools?.prof : pools?.pers;
                      if (total !== undefined) {
                        const spent = it.occ ? spentP : spentL; const bse = cb ?? 0;
                        const mine = Math.max(0, (Number.isNaN(n0) ? bse : n0) - bse);
                        const maxV = Math.min(99, bse + (total - (spent - mine)));
                        if (parseInt(v, 10) > maxV) { v = String(Math.max(bse, maxV)); useStore.getState().say(`Больше нельзя: в навык помещается максимум ${maxV}% — очков ${it.occ ? 'профессии' : 'личных интересов'} не хватает`); }
                      }
                    }
                    up({ value: v });
                  }} />
                  <span className="text-xs text-cream/60 w-14 text-right">{sum ? (stat !== undefined ? `= ${stat + (Number.isNaN(n) ? 0 : n)}` : '') : Number.isNaN(n) ? '' : `${Math.floor(n / 2)} / ${Math.floor(n / 5)}`}</span>
                </div>
              );
            })}
            <button className="h-11 mt-2 rounded-xl bg-moss border border-moss-light inline-flex items-center justify-center gap-2" onClick={() => set({ items: [...(b.items ?? []), { name: 'Навык', sub: sum ? 'ИНТ' : undefined }] })}><Plus size={18} />Навык</button>
          </div>
        );
      }
      case 'checklist':
        if (b.plain) return (
          <div className="grid gap-1">
            {(b.items ?? []).map((it, i) => (
              <div key={i} className="flex items-center gap-3 py-1.5 border-b border-moss-light/30">
                <Ring on={!!it.checked} label={it.name} onClick={() => set({ items: b.items!.map((x, j) => (j === i ? { ...x, checked: !x.checked } : x)) })} />
                <input className={`${base} flex-1 min-w-0 h-10`} value={it.name} onChange={(e) => set({ items: b.items!.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} aria-label="Владение" />
              </div>
            ))}
          </div>
        );
        return (
          <div className="grid gap-1.5">
            <div className="text-xs text-cream/60 px-1">Кружок — владение (+ бонус мастерства). «×2» — компетентность, бонус удваивается. Число считается само, можно вписать своё.</div>
            {(b.items ?? []).map((it, i) => {
              const a = autoItem(it, calc!.mods, calc!.prof);
              const up = (patch: Partial<typeof it>) => set({ items: b.items!.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              return (
                <div key={i} className="flex items-center gap-3 py-1.5 border-b border-moss-light/30">
                  <ProfRings it={it} up={up} title={it.name} />
                  <div className="flex-1 min-w-0 leading-tight">{it.name}{it.sub && <span className="text-cream/50 text-sm"> {it.sub}</span>}</div>
                  <input inputMode="text" className={`${base} flex-none h-10 text-center`} style={{ width: 64 }} value={it.value ?? ''} placeholder={a === undefined ? '—' : signed(a)} onChange={(e) => up({ value: e.target.value })} />
                </div>
              );
            })}
          </div>
        );
      case 'circles': {
        const auto = !!b.rows && /ячейк/i.test(b.label) && slotsFor(calc!) !== undefined;
        const rows = slotRows(b, calc!);
        const own = (fn: (x: typeof rows) => typeof rows) => set({ rows: fn(rows), manual: true });
        return <>
          {/ячейк/i.test(b.label) && (auto && !b.manual
            ? <div className="text-xs text-cream/60 px-1">Ячейки посчитаны сами по классу и уровню. Тратить их удобнее на листе. Если у вас другое количество — поправьте кнопками − и +.</div>
            : <div className="text-xs text-cream/60 px-1 flex items-center gap-2 flex-wrap">{b.manual ? 'Количество ячеек задано вручную.' : 'Впишите на первой странице класс и уровень — ячейки посчитаются сами.'}{b.manual && slotsFor(calc!) !== undefined && <button type="button" className="underline text-sand-light" onClick={() => set({ manual: false })}>Считать по классу и уровню</button>}</div>)}
          {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2 flex-wrap py-1.5 border-b border-moss-light/30">
            <div className="w-20 flex-none">{r.name}</div>
            <button type="button" aria-label={`Убрать ячейку: ${r.name}`} className="w-8 h-8 flex-none rounded-lg bg-moss border border-moss-light text-sand-light" onClick={() => own((rs) => rs.map((x, j) => (j === i ? { ...x, count: Math.max(0, x.count - 1), filled: Math.min(x.filled, Math.max(0, x.count - 1)) } : x)))}>−</button>
            <button type="button" aria-label={`Добавить ячейку: ${r.name}`} className="w-8 h-8 flex-none rounded-lg bg-moss border border-moss-light text-sand-light" onClick={() => own((rs) => rs.map((x, j) => (j === i ? { ...x, count: Math.min(12, x.count + 1) } : x)))}>+</button>
            {Array.from({ length: r.count }, (_, k) => <Ring key={k} on={k < r.filled} label={`${r.name} ${k + 1}`} onClick={() => set({ rows: (b.rows ?? []).map((x, j) => (j === i ? { ...x, filled: k < r.filled ? k : k + 1 } : x)) })} />)}
          </div>
        ))}
        </>;
      }
      case 'table': {
        const cols = b.columns ?? [];
        const cells = b.cells ?? [];
        const setCell = (r: number, c: number, v: string) => set({ cells: cells.map((row, ri) => (ri === r ? cols.map((_, ci) => (ci === c ? v : row[ci] ?? '')) : row)) });
        return (
          <div className="grid gap-2">
            <div className="overflow-x-auto -mx-1 px-1">
              <table className="border-separate border-spacing-1" style={{ minWidth: cols.length * 96 }}>
                <thead><tr>{cols.map((c, i) => <th key={i} className="text-xs text-cream/60 font-normal text-left px-1">{c}</th>)}</tr></thead>
                <tbody>{cells.map((row, r) => <tr key={r}>{cols.map((_, c) => <td key={c}><input className={`${box} h-11 px-2`} value={row[c] ?? ''} onChange={(e) => setCell(r, c, e.target.value)} /></td>)}</tr>)}</tbody>
              </table>
            </div>
            <button className="h-11 rounded-xl bg-moss border border-moss-light inline-flex items-center justify-center gap-2" onClick={() => set({ cells: [...cells, cols.map(() => '')] })}><Plus size={18} />Строка</button>
          </div>
        );
      }
      case 'spells': {
        const list = sheet.spells.map((s) => ({ s, sp: spellOf(s, spellMap) })).filter((x) => x.sp && x.sp.lvl >= (b.minLevel ?? 0) && x.sp.lvl <= (b.maxLevel ?? 9))
          .sort((a, z) => a.sp!.lvl - z.sp!.lvl || (a.sp!.ru ?? a.sp!.name).localeCompare(z.sp!.ru ?? z.sp!.name, 'ru'));
        return (
          <div className="grid gap-2">
            <button className="h-12 rounded-xl bg-gradient-to-b from-sand-light to-sand text-moss-deep font-semibold inline-flex items-center justify-center gap-2"
              onClick={() => useStore.setState({ picker: { min: b.minLevel ?? 0, max: b.maxLevel ?? 9 } } as never)}><Plus size={18} />Добавить заклинания</button>
            {!list.length && <div className="text-sm text-cream/50 text-center py-3">Пока пусто</div>}
            {list.map(({ s, sp }) => (
              <div key={s.key} className="flex items-center gap-3 py-1">
                <Ring on={s.prepared} label="Подготовлено" onClick={() => edit((sh) => ({ ...sh, spells: sh.spells.map((x) => (x.key === s.key ? { ...x, prepared: !x.prepared } : x)) }))} />
                <div className="flex-1 min-w-0">{sp!.ru ?? sp!.name}<span className="text-cream/50 text-sm"> · {sp!.lvl || 'заговор'}</span></div>
                <button className="w-10 h-10 grid place-items-center text-red-300" aria-label="Убрать" onClick={() => edit((sh) => ({ ...sh, spells: sh.spells.filter((x) => x.key !== s.key) }))}><Trash2 size={18} /></button>
              </div>
            ))}
            <div className="text-xs text-cream/50 px-1">Кружок — заклинание подготовлено. Отметки и список сохраняются сразу.</div>
          </div>
        );
      }
      default: return null;
    }
  };

  return (
    <AnimatePresence>
      {d && (
        <motion.div className="fixed inset-0 z-50 no-print bg-moss-dark flex flex-col" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ duration: 0.18 }}>
          <div className="safe-top border-b border-moss-light/60">
            <div className="max-w-xl mx-auto h-14 px-2 flex items-center gap-2">
              <button className="h-11 px-3 text-cream/80" onClick={() => fill(undefined)}>Отмена</button>
              <div className="flex-1 text-center font-display-sc text-lg text-sand-light truncate">{d.label || BLOCK_NAMES[d.type]}</div>
              <button className="h-11 px-4 rounded-xl bg-gradient-to-b from-sand-light to-sand text-moss-deep font-semibold" onClick={save}>Сохранить</button>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-xl mx-auto p-4 grid gap-4 pb-24">
              <L t="Название блока"><In value={d.label} onChange={(e) => set({ label: e.target.value })} /></L>
              {body(d)}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

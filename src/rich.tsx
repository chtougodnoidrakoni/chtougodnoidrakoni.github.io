/**
 * Записи с простым оформлением: **жирный**, *курсив*, __подчёркнутый__.
 * В тексте лежат пометки, на листе и в PDF — уже оформленный текст.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function renderRich(src: string): string {
  return esc(src)
    .replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>')
    .replace(/__([\s\S]+?)__/g, '<u>$1</u>')
    .replace(/(^|[^*])\*(?!\s)([^*\n]+?)\*(?!\*)/g, '$1<i>$2</i>');
}
/** Убирает пометки — для мест, где оформление не показывается. */
export const plainRich = (s: string) => s.replace(/\*\*([\s\S]+?)\*\*/g, '$1').replace(/__([\s\S]+?)__/g, '$1').replace(/(^|[^*])\*([^*\n]+?)\*/g, '$1$2');

export type Mark = '**' | '*' | '__';
/** Оборачивает выделение пометкой; повторное нажатие на уже оформленное снимает её. */
export function applyMark(el: HTMLTextAreaElement, mark: Mark, onChange: (v: string) => void) {
  const v = el.value, a = el.selectionStart, z = el.selectionEnd, n = mark.length;
  const sel = v.slice(a, z);
  let next: string, ca: number, cz: number;
  if (v.slice(a - n, a) === mark && v.slice(z, z + n) === mark && !(mark === '*' && (v[a - n - 1] === '*' || v[z + n] === '*'))) {
    next = v.slice(0, a - n) + sel + v.slice(z + n); ca = a - n; cz = z - n;
  } else {
    next = v.slice(0, a) + mark + sel + mark + v.slice(z); ca = a + n; cz = z + n;
  }
  onChange(next);
  requestAnimationFrame(() => { el.focus(); el.setSelectionRange(ca, cz); });
}

/**
 * То же оформление, но пометки остаются в тексте скрытыми: тогда textContent блока совпадает с исходником
 * и место касания пальцем точно переводится в позицию курсора в поле.
 */
export function renderRichKeep(src: string): string {
  const mk = (m: string) => `<span class="mk">${m}</span>`;
  return esc(src)
    .replace(/\*\*([\s\S]+?)\*\*/g, (_, t) => `<b>${mk('**')}${t}${mk('**')}</b>`)
    .replace(/__([\s\S]+?)__/g, (_, t) => `<u>${mk('__')}${t}${mk('__')}</u>`)
    .replace(/(^|[^*>])\*(?!\s)([^*\n<]+?)\*(?!\*)/g, (_, p, t) => `${p}<i>${mk('*')}${t}${mk('*')}</i>`);
}

/** Позиция в исходном тексте под пальцем (или null, если браузер не умеет). */
function offsetAt(root: HTMLElement, x: number, y: number): number | null {
  const d = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
  let node: Node | null = null, off = 0;
  if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(x, y); if (p) { node = p.offsetNode; off = p.offset; } }
  else if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); if (r) { node = r.startContainer; off = r.startOffset; } }
  if (!node || !root.contains(node)) return null;
  const pre = document.createRange();
  pre.selectNodeContents(root);
  try { pre.setEnd(node, off); } catch { return null; }
  // textContent включает скрытые пометки, поэтому длина = позиция в исходнике
  const frag = pre.cloneContents(); const div = document.createElement('div'); div.appendChild(frag);
  return (div.textContent ?? '').length;
}

export function FmtBar({ target, onChange, className, onSize, marks = true, style: barStyle }: { target: RefObject<HTMLTextAreaElement | null>; onChange: (v: string) => void; className?: string; onSize?: (d: number) => void; marks?: boolean; style?: CSSProperties }) {
  const keep = { onPointerDown: (e: React.PointerEvent) => e.preventDefault(), onMouseDown: (e: React.MouseEvent) => e.preventDefault() };
  const btn = (mark: Mark, label: string, style: CSSProperties, title: string) => (
    <button type="button" aria-label={title} title={title} style={style} {...keep}
      onClick={() => target.current && applyMark(target.current, mark, onChange)}>{label}</button>
  );
  return (
    <div className={`fmt-bar no-print ${className ?? ''}`} style={barStyle}>
      {onSize && <>
        <button type="button" aria-label="Меньше шрифт" title="Меньше шрифт" {...keep} onClick={() => onSize(-0.5)}>A−</button>
        <button type="button" aria-label="Больше шрифт" title="Больше шрифт" {...keep} onClick={() => onSize(0.5)}>A+</button>
        {marks && <i className="fmt-sep" />}
      </>}
      {marks && <>
        {btn('**', 'Ж', { fontWeight: 800 }, 'Жирный')}
        {btn('*', 'К', { fontStyle: 'italic' }, 'Курсив')}
        {btn('__', 'Ч', { textDecoration: 'underline' }, 'Подчёркнутый')}
      </>}
    </div>
  );
}

/** Координаты символа pos внутри textarea (относительно её левого верхнего угла, с учётом прокрутки) — через зеркальный div. */
function caretXY(ta: HTMLTextAreaElement, pos: number): { x: number; y: number } {
  const cs = getComputedStyle(ta);
  const m = document.createElement('div');
  for (const k of ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textTransform', 'wordSpacing', 'textIndent', 'tabSize'] as const) (m.style as unknown as Record<string, string>)[k] = cs[k] as string;
  Object.assign(m.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', top: '0', left: '-9999px' });
  m.textContent = ta.value.slice(0, pos);
  const sp = document.createElement('span'); sp.textContent = ta.value.slice(pos) || '.'; m.appendChild(sp);
  document.body.appendChild(m);
  const r = { x: sp.offsetLeft, y: sp.offsetTop - ta.scrollTop };
  m.remove();
  return r;
}

/**
 * Текст на странице листа: показывает оформление, по касанию превращается в поле.
 * Курсор встаёт ровно туда, куда ткнули, а маленькая панель (шрифт, Ж К Ч) висит над блоком и строки не закрывает.
 */
export function RichText({ value, editable, onChange, className, style, onSize }: { value: string; editable: boolean; onChange: (v: string) => void; className?: string; style?: CSSProperties; onSize?: (d: number) => void }) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const scroll = useRef(0);
  const [host, setHost] = useState<HTMLElement | null>(null);
  // Ж К Ч — только когда выделен текст, над выделением
  const [sel, setSel] = useState<{ x: number; y: number } | null>(null);
  const track = () => {
    const ta = ref.current; if (!ta || !host) return;
    if (ta.selectionStart === ta.selectionEnd || document.activeElement !== ta) { setSel(null); return; }
    const c = caretXY(ta, ta.selectionStart);
    const tr = ta.getBoundingClientRect(), hr = host.getBoundingClientRect();
    const k = host.offsetWidth ? hr.width / host.offsetWidth : 1;   // масштаб щипком во время жеста
    setSel({ x: Math.max(0, (tr.left - hr.left) / k + c.x), y: (tr.top - hr.top) / k + c.y });
  };
  useEffect(() => {
    if (!editing) { setSel(null); return; }
    const on = () => track();
    document.addEventListener('selectionchange', on);
    return () => document.removeEventListener('selectionchange', on);
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    setHost(el.closest('.bw') as HTMLElement | null);
    el.focus({ preventScroll: true });
    const pos = caret.current ?? el.value.length;
    el.setSelectionRange(pos, pos);
    el.scrollTop = scroll.current;
  }, [editing]);
  if (editable && editing) return (
    <>
      {host && onSize && createPortal(<FmtBar target={ref} onChange={onChange} onSize={onSize} marks={false} className="fmt-float" />, host)}
      {host && sel && createPortal(<FmtBar target={ref} onChange={(v) => { onChange(v); setSel(null); }} className="fmt-sel" style={{ left: sel.x, top: sel.y }} />, host)}
      <textarea ref={ref} className={className} style={style} value={value} onBlur={() => setEditing(false)} onSelect={track} onKeyUp={track} onPointerUp={track} onScroll={track} onChange={(e) => onChange(e.target.value)} />
    </>
  );
  return <div className={`${className ?? ''} rt`} style={style}
    onClick={editable ? (e) => { const root = e.currentTarget; caret.current = offsetAt(root, e.clientX, e.clientY); scroll.current = root.scrollTop; setEditing(true); } : undefined}
    dangerouslySetInnerHTML={{ __html: renderRichKeep(value) }} />;
}

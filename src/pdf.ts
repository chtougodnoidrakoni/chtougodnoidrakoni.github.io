/**
 * PDF прямо в приложении, без системной печати Safari.
 * Каждая страница листа рисуется в картинку ~300 dpi и кладётся на лист A4.
 * Системная печать на iPhone часто молчит, а с экрана «Домой» не работает вовсе.
 */
import { getFontEmbedCSS, toCanvas, toJpeg } from 'html-to-image';
import { PDFDocument } from 'pdf-lib';

const A4 = { w: 595.28, h: 841.89 }; // в пунктах
const TARGET_PX = 2480; // ширина страницы в пикселях (≈300 dpi, как при обычной печати)

const skip = (n: HTMLElement) => !(n.classList?.contains('no-print') || n.classList?.contains('fs-ctl') || n.classList?.contains('handle'));

// WebKit может пропустить вложенный img при растеризации SVG.
// Рисуем портреты напрямую с тем же кадрированием, что и object-fit: cover.
async function capturePage(page: HTMLElement, options: NonNullable<Parameters<typeof toCanvas>[1]>) {
  const portraits = [...page.querySelectorAll<HTMLImageElement>('.blk-image img')];
  if (!portraits.length) return toJpeg(page, options);
  await Promise.all(portraits.map(image => image.decode()));
  const canvas = await toCanvas(page, {
    ...options,
    filter: node => skip(node) && !portraits.some(image => image === node),
  });
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Не удалось создать изображение страницы');
    const bounds = page.getBoundingClientRect();
    const sx = canvas.width / bounds.width, sy = canvas.height / bounds.height;
    for (const image of portraits) {
      const box = image.getBoundingClientRect();
      const x = (box.left - bounds.left) * sx, y = (box.top - bounds.top) * sy;
      const w = box.width * sx, h = box.height * sy;
      if (!(w > 0 && h > 0 && image.naturalWidth && image.naturalHeight)) {
        throw new Error('Не удалось загрузить портрет');
      }
      const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
      const sw = w / scale, sh = h / scale;
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, parseFloat(getComputedStyle(image).borderTopLeftRadius) || 0);
      else ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.drawImage(image, (image.naturalWidth - sw) / 2, (image.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
      ctx.restore();
    }
    return canvas.toDataURL('image/jpeg', options.quality);
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function buildPdf(onProgress: (done: number, total: number) => void): Promise<Uint8Array> {
  const pages = [...document.querySelectorAll<HTMLElement>('.page')];
  if (!pages.length) throw new Error('Нет страниц');
  await document.fonts?.ready;
  const fontEmbedCSS = await getFontEmbedCSS(pages[0]!);
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages.length; i++) {
    const node = pages[i]!;
    // Safari рисует страницу в экранном размере и потом растягивает картинку: тонкие линии
    // и маленькие кружки округляются до пикселей и выходят кривыми. Поэтому на время снимка
    // увеличиваем сам лист до печатного размера (≈12 точек на мм) и снимаем его 1:1.
    const prevU = node.style.getPropertyValue('--u');
    node.style.setProperty('--u', `${TARGET_PX / 210}px`);
    node.classList.add('pdf-shot');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const w = node.offsetWidth, h = node.offsetHeight;
    const opts = { pixelRatio: 1, width: w, height: h, canvasWidth: w, canvasHeight: h, quality: 0.93, backgroundColor: '#ffffff', fontEmbedCSS, filter: skip, cacheBust: false,
      style: { boxShadow: 'none', margin: '0', transform: 'none', position: 'relative', ['-webkit-text-size-adjust' as string]: '100%' } };
    // Safari иногда отдаёт пустую картинку с первого раза — первый проход прогревает
    let url: string;
    try {
      if (i === 0) await toJpeg(node, opts).catch(() => undefined);
      url = await capturePage(node, opts);
    } finally {
      if (prevU) node.style.setProperty('--u', prevU); else node.style.removeProperty('--u');
      node.classList.remove('pdf-shot');
    }
    const img = await pdf.embedJpg(await (await fetch(url)).arrayBuffer());
    pdf.addPage([A4.w, A4.h]).drawImage(img, { x: 0, y: 0, width: A4.w, height: A4.h });
    onProgress(i + 1, pages.length);
  }
  return pdf.save();
}

/** Отдать файл: на телефоне — «Поделиться» (Файлы, Telegram, печать), на компьютере и по просьбе — сразу скачивание.
 * На компьютере «Поделиться» не нужен: в Windows он открывает пустое окно «Не удалось показать все способы…». */
export async function sharePdf(bytes: Uint8Array, name: string, download = false) {
  const file = new File([bytes as Uint8Array<ArrayBuffer>], `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Лист персонажа'}.pdf`, { type: 'application/pdf' });
  const phone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!download && phone && navigator.canShare?.({ files: [file] })) {
    // только файл: заголовок или текст iPhone сохраняет рядом отдельным .txt
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * PDF прямо в приложении, без системной печати Safari.
 * Каждая страница листа рисуется в картинку ~300 dpi и кладётся на лист A4.
 * Системная печать на iPhone часто молчит, а с экрана «Домой» не работает вовсе.
 */
import { getFontEmbedCSS, toJpeg } from 'html-to-image';
import { PDFDocument } from 'pdf-lib';

const A4 = { w: 595.28, h: 841.89 }; // в пунктах
const TARGET_PX = 2480; // ширина страницы в пикселях (≈300 dpi, как при обычной печати)

const skip = (n: HTMLElement) => !(n.classList?.contains('no-print') || n.classList?.contains('fs-ctl') || n.classList?.contains('handle'));

// Safari/WebKit иногда пропускает вложенные img при растеризации SVG.
// QR и портреты встраиваем поверх JPEG отдельными PNG-объектами PDF.
async function captureImages(page: HTMLElement, pdf: PDFDocument) {
  const images = [...page.querySelectorAll<HTMLImageElement>('.blk-qr img, .blk-image img')];
  if (!images.length) return [];
  await Promise.all(images.map(image => image.decode()));
  const bounds = page.getBoundingClientRect();
  if (!(bounds.width > 0 && bounds.height > 0)) throw new Error('Не удалось измерить страницу');
  const result = [];
  for (const image of images) {
    const box = image.getBoundingClientRect();
    const nw = image.naturalWidth, nh = image.naturalHeight;
    if (!(box.width > 0 && box.height > 0 && nw > 0 && nh > 0)) {
      throw new Error('Не удалось загрузить изображение листа');
    }
    let left = box.left - bounds.left, top = box.top - bounds.top;
    let w = box.width, h = box.height;
    let bytes: ArrayBuffer;
    if (image.closest('.blk-qr')) {
      // QR: учитываем object-fit: contain и сохраняем исходный PNG без JPEG-сжатия.
      const fit = Math.min(w / nw, h / nh);
      left += (w - nw * fit) / 2;
      top += (h - nh * fit) / 2;
      w = nw * fit; h = nh * fit;
      const response = await fetch(image.currentSrc || image.src);
      if (!response.ok) throw new Error('Не удалось получить QR-код');
      bytes = await response.arrayBuffer();
    } else {
      // Портрет: обрезаем по object-fit: cover в небольшом отдельном canvas,
      // а не рисуем на огромном canvas всей страницы (важно для iPhone).
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(w / bounds.width * TARGET_PX));
      canvas.height = Math.max(1, Math.round(h / bounds.height * TARGET_PX * A4.h / A4.w));
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Не удалось создать изображение портрета');
        const cw = canvas.width, ch = canvas.height;
        const fit = Math.max(cw / nw, ch / nh);
        const sw = cw / fit, sh = ch / fit;
        const cssRadius = parseFloat(getComputedStyle(image).borderTopLeftRadius) || 0;
        const radius = Math.max(0, Math.min(cw / 2, ch / 2, cssRadius * cw / Math.max(1, image.offsetWidth)));
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(0, 0, cw, ch, radius);
        else {
          ctx.moveTo(radius, 0);
          ctx.arcTo(cw, 0, cw, ch, radius);
          ctx.arcTo(cw, ch, 0, ch, radius);
          ctx.arcTo(0, ch, 0, 0, radius);
          ctx.arcTo(0, 0, cw, 0, radius);
          ctx.closePath();
        }
        ctx.clip();
        ctx.drawImage(image, (nw - sw) / 2, (nh - sh) / 2, sw, sh, 0, 0, cw, ch);
        const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
          blob => blob ? resolve(blob) : reject(new Error('Не удалось сохранить портрет')), 'image/png'));
        bytes = await png.arrayBuffer();
      } finally {
        canvas.width = canvas.height = 0;
      }
    }
    result.push({
      image, png: await pdf.embedPng(bytes),
      x: left / bounds.width * A4.w,
      y: A4.h - (top + h) / bounds.height * A4.h,
      width: w / bounds.width * A4.w,
      height: h / bounds.height * A4.h,
    });
  }
  return result;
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
    let overlays: Awaited<ReturnType<typeof captureImages>> = [];
    const hidden: { image: HTMLImageElement; value: string; priority: string }[] = [];
    try {
      overlays = await captureImages(node, pdf);
      // Не удаляем картинки из flex-разметки: иначе подписи и рамки сместятся.
      for (const { image } of overlays) {
        hidden.push({ image, value: image.style.getPropertyValue('visibility'), priority: image.style.getPropertyPriority('visibility') });
        image.style.setProperty('visibility', 'hidden', 'important');
      }
      if (i === 0) await toJpeg(node, opts).catch(() => undefined);
      url = await toJpeg(node, opts);
    } finally {
      for (const { image, value, priority } of hidden) {
        if (value) image.style.setProperty('visibility', value, priority);
        else image.style.removeProperty('visibility');
      }
      if (prevU) node.style.setProperty('--u', prevU); else node.style.removeProperty('--u');
      node.classList.remove('pdf-shot');
    }
    const img = await pdf.embedJpg(await (await fetch(url)).arrayBuffer());
    const pdfPage = pdf.addPage([A4.w, A4.h]);
    pdfPage.drawImage(img, { x: 0, y: 0, width: A4.w, height: A4.h });
    for (const { png, x, y, width, height } of overlays) {
      pdfPage.drawImage(png, { x, y, width, height });
    }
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

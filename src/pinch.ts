/**
 * Масштаб листа только двумя пальцами.
 * Браузеру масштабировать запрещено (иначе Safari сам увеличивает лист при касании поля и лист «уезжает»),
 * поэтому щипок обрабатываем сами: во время жеста — быстрое CSS-увеличение, по окончании — настоящий
 * пересчёт размеров в миллиметрах (текст остаётся чётким), и под пальцами остаётся то же место листа.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

export const ZOOM_MIN = 1, ZOOM_MAX = 3;
const clamp = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

export function usePinchZoom(main: RefObject<HTMLElement | null>, enabled = true) {
  const [zoom, setZoom] = useState(1);
  const zr = useRef(1); zr.current = zoom;
  const fix = useRef<null | (() => void)>(null);

  useEffect(() => { const f = fix.current; fix.current = null; f?.(); }, [zoom]);

  useEffect(() => {
    if (!enabled) return;
    let g: null | { d0: number; z0: number; r: number; ox: number; oy: number; mx: number; my: number; top: number; left: number } = null;
    const dist = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const content = () => main.current?.firstElementChild as HTMLElement | null;
    const start = (e: TouchEvent) => {
      const el = main.current;
      if (e.touches.length !== 2 || !el || !el.contains(e.target as Node)) return;
      const rect = el.getBoundingClientRect();
      const mx = (e.touches[0]!.clientX + e.touches[1]!.clientX) / 2, my = (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2;
      g = { d0: dist(e.touches), z0: zr.current, r: 1, ox: mx - rect.left + el.scrollLeft, oy: my - rect.top, mx, my, top: rect.top + window.scrollY, left: rect.left };
      const c = content(); if (c) { c.style.transformOrigin = `${g.ox}px ${g.oy}px`; c.style.willChange = 'transform'; }
      (document.activeElement as HTMLElement | null)?.blur?.();
      e.preventDefault();
    };
    const move = (e: TouchEvent) => {
      if (!g) return;
      e.preventDefault();
      if (e.touches.length < 2) return;
      g.r = clamp(g.z0 * dist(e.touches) / g.d0) / g.z0;
      const c = content(); if (c) c.style.transform = `scale(${g.r})`;
    };
    const end = (e: TouchEvent) => {
      if (!g || e.touches.length >= 2) return;
      const s = g; g = null;
      const c = content(); if (c) { c.style.transform = ''; c.style.willChange = ''; }
      const nz = clamp(s.z0 * s.r);
      if (Math.abs(nz - s.z0) < 0.01) return;
      const r = nz / s.z0;
      fix.current = () => {
        const el = main.current; if (!el) return;
        el.scrollLeft = Math.max(0, s.ox * r - (s.mx - s.left));
        window.scrollTo({ top: Math.max(0, s.top + s.oy * r - s.my), behavior: 'instant' as ScrollBehavior });
      };
      setZoom(nz);
    };
    // Safari: свой жест масштаба браузера гасим полностью
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('touchstart', start, { passive: false });
    document.addEventListener('touchmove', move, { passive: false });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', end);
    document.addEventListener('gesturestart', stop);
    document.addEventListener('gesturechange', stop);
    return () => {
      document.removeEventListener('touchstart', start); document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', end);
      document.removeEventListener('gesturestart', stop); document.removeEventListener('gesturechange', stop);
    };
  }, [enabled, main]);
  return { zoom, setZoom };
}

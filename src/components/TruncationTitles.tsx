'use client';

import { useEffect } from 'react';

/**
 * Anything cut off with "…" gets its full text as a hover tooltip. One
 * delegated listener, so every current and future list is covered. Elements
 * that (or whose ancestors) already have a title are left alone.
 */
export default function TruncationTitles() {
  useEffect(() => {
    const onOver = (e: MouseEvent) => {
      let el = e.target as HTMLElement | null;
      for (let depth = 0; el && el !== document.body && depth < 4; depth++, el = el.parentElement) {
        if (el.title || el.closest('[title]')) return;
        const cs = getComputedStyle(el);
        const clampedLines = cs.webkitLineClamp !== 'none' && cs.webkitLineClamp !== '';
        const cutWide = cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1;
        const cutTall = clampedLines && el.scrollHeight > el.clientHeight + 1;
        if (cutWide || cutTall) {
          const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
          if (text) el.title = text;
          return;
        }
      }
    };
    document.addEventListener('mouseover', onOver, { passive: true });
    return () => document.removeEventListener('mouseover', onOver);
  }, []);
  return null;
}

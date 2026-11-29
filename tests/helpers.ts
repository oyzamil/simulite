export function mount<T extends HTMLElement = HTMLElement>(html: string): T {
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  document.body.appendChild(wrap);
  return wrap.firstElementChild as T;
}

export function record(el: Element, types: string[]) {
  const log: { type: string; e: any }[] = [];
  for (const type of types) el.addEventListener(type, (e) => log.push({ type, e }));
  return log;
}

/** Fake layout: jsdom has none. Pair with `layout: true`. */
export function stubRect(el: Element, r: { left: number; top: number; width: number; height: number }) {
  (el as any).getBoundingClientRect = () => ({
    ...r,
    right: r.left + r.width,
    bottom: r.top + r.height,
    x: r.left,
    y: r.top,
    toJSON() {},
  });
}

export function mockCdp() {
  const calls: any[] = [];
  return {
    calls,
    adapter: {
      mouse: async (e: any) => void calls.push(['mouse', e]),
      insertText: async (t: string) => void calls.push(['text', t]),
    },
  };
}

import { afterEach } from 'vitest';
import { resetConfig } from '../src';
afterEach(() => {
  document.body.innerHTML = '';
  resetConfig();
});

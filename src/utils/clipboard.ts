import type { Win } from '../types';
import { winOf } from './dom';
import { fire } from './events';

export interface ClipboardData {
  text?: string;
  html?: string;
  files?: File[];
}

export function makeDataTransfer(win: Win, d: ClipboardData): DataTransfer {
  const Ctor = (win as unknown as { DataTransfer?: new () => DataTransfer }).DataTransfer;
  if (!Ctor) throw new Error('DataTransfer unavailable');
  const dt = new Ctor();
  if (d.text !== undefined) dt.setData('text/plain', d.text);
  if (d.html !== undefined) dt.setData('text/html', d.html);
  for (const f of d.files ?? []) dt.items.add(f);
  return dt;
}

/**
 * Dispatch a paste event. Returns true when something handled it (called preventDefault),
 * which is what rich editors (Lexical, ProseMirror, Draft) do. Synthetic events never get the browser's own default paste.
 */
export function dispatchPaste(el: Element, d: ClipboardData): boolean {
  const dt = makeDataTransfer(winOf(el), d);
  return !fire(el, 'paste', { clipboardData: dt });
}

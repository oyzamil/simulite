import type { Point, Target, Win } from '../types';

export function winOf(node: Node): Win {
  const doc = node.nodeType === 9 ? (node as Document) : node.ownerDocument;
  return (doc?.defaultView ?? globalThis) as Win;
}

/** jsdom / happy-dom have no layout engine. */
export function detectLayout(win: Win): boolean {
  const ua = win.navigator?.userAgent ?? '';
  return !/jsdom|happy-?dom/i.test(ua);
}

/** Selector lookup. `a >>> b` pierces open shadow roots. */
export function resolveTarget(target: Target, root?: ParentNode): Element | null {
  if (typeof target !== 'string') return target;
  const scopeRoot: ParentNode | undefined =
    root ?? (typeof document !== 'undefined' ? document : undefined);
  if (!scopeRoot) throw new Error('No document available to resolve selector');
  let scope: ParentNode | null = scopeRoot;
  let found: Element | null = null;
  for (const part of target.split('>>>').map((s) => s.trim())) {
    if (!scope) return null;
    found = scope.querySelector(part);
    if (!found) return null;
    scope = found.shadowRoot;
  }
  return found;
}

export function isDisabled(el: Element): boolean {
  try {
    if (el.matches(':disabled')) return true;
  } catch {
    /* selector unsupported */
  }
  return (el as HTMLButtonElement).disabled === true;
}

function hasArea(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.width > 0 || r.height > 0;
}

export function notActionable(el: Element, layout: boolean, win: Win): string | null {
  if (!el.isConnected) return 'element is detached';
  if (isDisabled(el)) return 'element is disabled';
  const style = win.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return 'element is not visible';
  if (layout && style.display !== 'contents' && !hasArea(el)) return 'element has no size';
  return null;
}

export function getPoint(el: Element, pos?: { x: number; y: number }): Point {
  const r = el.getBoundingClientRect();
  return {
    x: r.left + (pos ? pos.x : r.width / 2),
    y: r.top + (pos ? pos.y : r.height / 2),
  };
}

const NON_TEXT = new Set(['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'image', 'range', 'color']);

export function isTextControl(el: Element): el is HTMLInputElement | HTMLTextAreaElement {
  if (el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && !NON_TEXT.has((el as HTMLInputElement).type);
}

export function isEditable(el: Element): boolean {
  const v = el.getAttribute('contenteditable');
  return v !== null && v !== 'false';
}

export function ancestorsAndSelf(el: Element): Element[] {
  const chain: Element[] = [];
  let node: Node | null = el;
  while (node) {
    if (node.nodeType === 1) chain.push(node as Element);
    const parent: Node | null = node.parentNode;
    node = parent ?? ((node as unknown as { host?: Node }).host ?? null);
    if (node && node.nodeType === 11) node = (node as ShadowRoot).host;
  }
  return chain.reverse(); // root → el
}

/** Select all text in a text control or editable element. */
export function selectAll(el: Element, win: Win): void {
  if (isTextControl(el)) {
    el.select?.();
    return;
  }
  const sel = win.getSelection?.();
  if (sel && el.ownerDocument.createRange) {
    const r = el.ownerDocument.createRange();
    r.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(r);
  }
}

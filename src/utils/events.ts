import type { Modifiers, Point, Win } from '../types';
import { winOf } from './dom';

const NON_BUBBLING = new Set(['mouseenter', 'mouseleave', 'pointerenter', 'pointerleave', 'focus', 'blur']);

function ctorFor(win: Win, type: string): typeof Event {
  const w = win as any;
  if (/^pointer/.test(type)) return w.PointerEvent ?? w.MouseEvent ?? w.Event;
  if (/^(click|dblclick|contextmenu|auxclick|mouse)/.test(type)) return w.MouseEvent ?? w.Event;
  if (/^touch/.test(type)) return w.TouchEvent ?? w.Event;
  if (/^key/.test(type)) return w.KeyboardEvent ?? w.Event;
  if (/^(focus|blur)/.test(type)) return w.FocusEvent ?? w.Event;
  if (type === 'input' || type === 'beforeinput') return w.InputEvent ?? w.Event;
  if (type === 'wheel') return w.WheelEvent ?? w.Event;
  return w.Event;
}

/** Dispatch a synthetic event. Returns false if a handler called preventDefault. */
export function fire(target: Node, type: string, init: Record<string, unknown> = {}): boolean {
  const win = winOf(target);
  const Ctor = ctorFor(win, type);
  const base = { bubbles: !NON_BUBBLING.has(type), cancelable: true, composed: true, ...init };
  let ev: Event;
  try {
    ev = new Ctor(type, { ...base, view: win } as EventInit);
  } catch {
    // Some DOM impls (jsdom under test runners) reject `view`. Retry without it.
    ev = new Ctor(type, base as EventInit);
  }
  return target.dispatchEvent(ev);
}

export function modifierInit(m?: Modifiers) {
  return { ctrlKey: !!m?.ctrl, shiftKey: !!m?.shift, altKey: !!m?.alt, metaKey: !!m?.meta };
}

export function mouseInit(p: Point, button: number, pressed: boolean, detail: number, mods?: Modifiers) {
  const buttons = pressed ? (button === 0 ? 1 : button === 1 ? 4 : 2) : 0;
  return {
    clientX: p.x,
    clientY: p.y,
    screenX: p.x,
    screenY: p.y,
    button,
    buttons,
    detail,
    ...modifierInit(mods),
  };
}

export function pointerInit(p: Point, button: number, pressed: boolean, mods?: Modifiers) {
  return {
    ...mouseInit(p, button, pressed, 0, mods),
    pointerId: 1,
    pointerType: 'mouse',
    isPrimary: true,
    width: 1,
    height: 1,
    pressure: pressed ? 0.5 : 0,
  };
}

export function touchInit(el: Element, p: Point, ended = false, mods?: Modifiers) {
  const w = winOf(el) as any;
  let list: unknown[] = [];
  try {
    list = [
      new w.Touch({
        identifier: 1,
        target: el,
        clientX: p.x,
        clientY: p.y,
        pageX: p.x,
        pageY: p.y,
        screenX: p.x,
        screenY: p.y,
      }),
    ];
  } catch {
    /* Touch ctor unavailable (jsdom) → empty lists */
  }
  return {
    touches: ended ? [] : list,
    targetTouches: ended ? [] : list,
    changedTouches: list,
    ...modifierInit(mods),
  };
}

const KEYS: Record<string, { code: string; keyCode: number }> = {
  Enter: { code: 'Enter', keyCode: 13 },
  ' ': { code: 'Space', keyCode: 32 },
  ContextMenu: { code: 'ContextMenu', keyCode: 93 },
  Tab: { code: 'Tab', keyCode: 9 },
};

export function keyInit(key: string, mods?: Modifiers) {
  const k = KEYS[key] ?? { code: key.length === 1 ? `Key${key.toUpperCase()}` : key, keyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0 };
  return { key, code: k.code, keyCode: k.keyCode, which: k.keyCode, ...modifierInit(mods) };
}

export function focusEl(el: Element): void {
  const h = el as HTMLElement;
  if (typeof h.focus === 'function') h.focus({ preventScroll: true });
}

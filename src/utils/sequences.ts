import type { Modifiers, Point } from '../types';
import { ancestorsAndSelf } from './dom';
import { fire, focusEl, keyInit, mouseInit, pointerInit, touchInit } from './events';

export interface At {
  el: Element;
  p: Point;
  mods?: Modifiers;
}

export function pointerEnter({ el, p, mods }: At): void {
  const chain = ancestorsAndSelf(el);
  fire(el, 'pointerover', pointerInit(p, 0, false, mods));
  for (const n of chain) fire(n, 'pointerenter', pointerInit(p, 0, false, mods));
  mouseEnter({ el, p, mods });
  fire(el, 'pointermove', pointerInit(p, 0, false, mods));
  fire(el, 'mousemove', mouseInit(p, 0, false, 0, mods));
}

export function mouseEnter({ el, p, mods }: At): void {
  const chain = ancestorsAndSelf(el);
  fire(el, 'mouseover', mouseInit(p, 0, false, 0, mods));
  for (const n of chain) fire(n, 'mouseenter', mouseInit(p, 0, false, 0, mods));
}

export function pointerLeave({ el, p, mods }: At): void {
  const chain = ancestorsAndSelf(el).reverse();
  fire(el, 'pointerout', pointerInit(p, 0, false, mods));
  for (const n of chain) fire(n, 'pointerleave', pointerInit(p, 0, false, mods));
  mouseLeave({ el, p, mods });
}

export function mouseLeave({ el, p, mods }: At): void {
  const chain = ancestorsAndSelf(el).reverse();
  fire(el, 'mouseout', mouseInit(p, 0, false, 0, mods));
  for (const n of chain) fire(n, 'mouseleave', mouseInit(p, 0, false, 0, mods));
}

export function pointerDown(t: At, button = 0, detail = 1): void {
  fire(t.el, 'pointerdown', pointerInit(t.p, button, true, t.mods));
  const ok = fire(t.el, 'mousedown', mouseInit(t.p, button, true, detail, t.mods));
  if (ok && button === 0) focusEl(t.el);
}

export function pointerUp(t: At, button = 0, detail = 1): void {
  fire(t.el, 'pointerup', pointerInit(t.p, button, false, t.mods));
  fire(t.el, 'mouseup', mouseInit(t.p, button, false, detail, t.mods));
}

export function mouseDown(t: At, button = 0, detail = 1): void {
  const ok = fire(t.el, 'mousedown', mouseInit(t.p, button, true, detail, t.mods));
  if (ok && button === 0) focusEl(t.el);
}

export function mouseUp(t: At, button = 0, detail = 1): void {
  fire(t.el, 'mouseup', mouseInit(t.p, button, false, detail, t.mods));
}

/** `click` for primary button, `auxclick` otherwise. */
export function clickEvent(t: At, button = 0, detail = 1): void {
  fire(t.el, button === 0 ? 'click' : 'auxclick', mouseInit(t.p, button, false, detail, t.mods));
}

export function pointerClick(t: At, detail = 1): void {
  pointerEnter(t);
  pointerDown(t, 0, detail);
  pointerUp(t, 0, detail);
  clickEvent(t, 0, detail);
}

export function mouseClick(t: At, detail = 1): void {
  mouseEnter(t);
  fire(t.el, 'mousemove', mouseInit(t.p, 0, false, 0, t.mods));
  mouseDown(t, 0, detail);
  mouseUp(t, 0, detail);
  clickEvent(t, 0, detail);
}

export function touchStart(t: At): void {
  fire(t.el, 'touchstart', touchInit(t.el, t.p, false, t.mods));
}

export function touchEnd(t: At): void {
  fire(t.el, 'touchend', touchInit(t.el, t.p, true, t.mods));
}

/** Touch tap + the compat mouse events browsers emit after it. */
export function touchTap(t: At, detail = 1): void {
  touchStart(t);
  touchEnd(t);
  fire(t.el, 'mousemove', mouseInit(t.p, 0, false, 0, t.mods));
  mouseDown(t, 0, detail);
  mouseUp(t, 0, detail);
  clickEvent(t, 0, detail);
}

/** Key press; synthetic keys never activate natively, so fire `click` ourselves when asked. */
export function keyPress(el: Element, key: string, mods?: Modifiers, thenClick = false): boolean {
  focusEl(el);
  const init = keyInit(key, mods);
  const ok = fire(el, 'keydown', init);
  if (key === 'Enter') fire(el, 'keypress', init);
  fire(el, 'keyup', init);
  if (ok && thenClick) {
    clickEvent({ el, p: { x: 0, y: 0 }, mods });
  }
  return ok;
}

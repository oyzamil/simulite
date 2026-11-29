import { normalize } from '../core/args';
import { runAction } from '../core/engine';
import { resolveTarget } from '../utils/dom';
import type { ActionSpec, BaseOptions, SimuliteResult, Target } from '../types';
import { cdpPress } from '../utils/cdp';
import { fire } from '../utils/events';
import { clickEvent, keyPress, pointerClick } from '../utils/sequences';
import { at } from './click';

export type CheckMethod = 'click' | 'pointer' | 'label' | 'keyboard' | 'property' | 'cdp';
export type CheckOptions = BaseOptions<CheckMethod>;

function isBox(el: Element): el is HTMLInputElement {
  return el.tagName === 'INPUT' && ['checkbox', 'radio'].includes((el as HTMLInputElement).type);
}

/** Native checkbox/radio, or ARIA checkbox/switch/radio via aria-checked. */
export function getChecked(el: Element): boolean {
  return isBox(el) ? el.checked : el.getAttribute('aria-checked') === 'true';
}

function labelFor(el: Element): Element | null {
  const wrapping = el.closest('label');
  if (wrapping) return wrapping;
  const id = el.getAttribute('id');
  if (!id) return null;
  const root = el.getRootNode() as Document | ShadowRoot;
  return root.querySelector?.(`label[for="${CSS.escape(id)}"]`) ?? null;
}

function makeSpec(name: string, desired: boolean): ActionSpec<CheckOptions> {
  return {
    name,
    skipIf: (el) => getChecked(el) === desired,
    defaultVerify: (el) => getChecked(el) === desired,
    methods: [
      {
        name: 'click',
        run: ({ el }) => {
          const h = el as HTMLElement;
          if (typeof h.click !== 'function') throw new Error('element has no click()');
          h.click();
        },
      },
      { name: 'pointer', run: (ctx) => pointerClick(at(ctx)) },
      {
        name: 'label',
        supports: (el) => !!labelFor(el),
        run: (ctx) => clickEvent({ ...at(ctx), el: labelFor(ctx.el)! }),
      },
      { name: 'keyboard', run: ({ el, opts }) => void keyPress(el, ' ', opts.modifiers, true) },
      {
        name: 'property',
        supports: isBox,
        run: ({ el }) => {
          (el as HTMLInputElement).checked = desired;
          fire(el, 'input');
          fire(el, 'change');
        },
      },
      { name: 'cdp', cdp: true, run: (ctx) => cdpPress(ctx, 'left', 1) },
    ],
  };
}

const checkSpec = makeSpec('check', true);
const uncheckSpec = makeSpec('uncheck', false);

export function check(target: Target, options?: CheckOptions): Promise<SimuliteResult>;
export function check(options: CheckOptions & { target: Target }): Promise<SimuliteResult>;
export function check(a: Target | CheckOptions, b?: CheckOptions): Promise<SimuliteResult> {
  return runAction(checkSpec, normalize(a, b));
}

export function uncheck(target: Target, options?: CheckOptions): Promise<SimuliteResult>;
export function uncheck(options: CheckOptions & { target: Target }): Promise<SimuliteResult>;
export function uncheck(a: Target | CheckOptions, b?: CheckOptions): Promise<SimuliteResult> {
  return runAction(uncheckSpec, normalize(a, b));
}

export function toggle(target: Target, options?: CheckOptions): Promise<SimuliteResult>;
export function toggle(options: CheckOptions & { target: Target }): Promise<SimuliteResult>;
export function toggle(a: Target | CheckOptions, b?: CheckOptions): Promise<SimuliteResult> {
  const opts = normalize(a, b);
  const el = opts.target === undefined ? null : resolveTarget(opts.target, opts.root);
  // Desired = opposite of current. Missing element → run check to get the failure result.
  const next = el ? !getChecked(el) : true;
  return runAction(next ? checkSpec : uncheckSpec, { ...opts, target: el ?? opts.target });
}

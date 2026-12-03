import { isTarget } from '../core/args';
import { runAction } from '../core/engine';
import { sleep } from '../core/sleep';
import { SimuliteError } from '../errors';
import type { ActionSpec, BaseOptions, SimuliteResult, Target } from '../types';
import { cdpModifiers } from '../utils/cdp';
import { fire, focusEl, keyInit } from '../utils/events';
import { isPrintable, keyInfo, parseCombo } from '../utils/keys';

export type PressMethod = 'event' | 'cdp';
export interface PressOptions extends BaseOptions<PressMethod> {
  /** `Enter`, `Escape`, `a`, or a combo like `Ctrl+Shift+Enter`. */
  key?: string;
  /** Hold time in ms between keydown and keyup. */
  duration?: number;
  /** Focus the element first. Default true. */
  focus?: boolean;
}

function resolve(o: PressOptions) {
  if (!o.key) throw new Error('press needs a key');
  const { key, modifiers } = parseCombo(o.key);
  return { key, mods: { ...modifiers, ...o.modifiers } };
}

/**
 * Synthetic key events never trigger the browser's own default (typing, form submit).
 * This works on pages that listen for keys: chat boxes that send on Enter, shortcuts, editors.
 * For real typing use `fill`. For real input use method 'cdp'.
 */
export const pressSpec: ActionSpec<PressOptions> = {
  name: 'press',
  methods: [
    {
      name: 'event',
      run: async (ctx) => {
        const { key, mods } = resolve(ctx.opts);
        if (ctx.opts.focus !== false) focusEl(ctx.el);
        const init = keyInit(key, mods);
        const go = fire(ctx.el, 'keydown', init);
        if (go && (key === 'Enter' || isPrintable(key, mods))) fire(ctx.el, 'keypress', init);
        if (ctx.opts.duration) await sleep(ctx.opts.duration, ctx.opts.signal);
        fire(ctx.el, 'keyup', init);
      },
    },
    {
      name: 'cdp',
      cdp: true,
      run: async (ctx) => {
        const send = ctx.cdp!.key?.bind(ctx.cdp);
        if (!send) throw new Error('adapter has no key(). Use createCdpAdapter from simulite/cdp');
        const { key, mods } = resolve(ctx.opts);
        if (ctx.opts.focus !== false) focusEl(ctx.el);
        const info = keyInfo(key);
        const text = key === 'Enter' ? '\r' : isPrintable(key, mods) ? key : undefined;
        const modifiers = cdpModifiers(mods);
        await send({ type: 'keyDown', key: info.key, code: info.code, text, windowsVirtualKeyCode: info.keyCode, modifiers });
        if (ctx.opts.duration) await sleep(ctx.opts.duration, ctx.opts.signal);
        await send({ type: 'keyUp', key: info.key, code: info.code, windowsVirtualKeyCode: info.keyCode, modifiers });
      },
    },
  ],
};

export function press(target: Target, key: string, options?: PressOptions): Promise<SimuliteResult>;
export function press(options: PressOptions & { target: Target; key: string }): Promise<SimuliteResult>;
export function press(a: Target | PressOptions, b?: string, c?: PressOptions): Promise<SimuliteResult> {
  const opts: PressOptions = isTarget(a) ? { ...c, target: a, key: b } : a;
  if (!opts.key) throw new SimuliteError('press: key is required');
  return runAction(pressSpec, opts);
}

import type { Modifiers } from '../types';

export interface KeyInfo {
  key: string;
  code: string;
  keyCode: number;
}

const NAMED: Record<string, { code: string; keyCode: number }> = {
  Enter: { code: 'Enter', keyCode: 13 },
  Tab: { code: 'Tab', keyCode: 9 },
  Escape: { code: 'Escape', keyCode: 27 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  Delete: { code: 'Delete', keyCode: 46 },
  Insert: { code: 'Insert', keyCode: 45 },
  ' ': { code: 'Space', keyCode: 32 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
  ContextMenu: { code: 'ContextMenu', keyCode: 93 },
};

const ALIASES: Record<string, string> = {
  return: 'Enter',
  esc: 'Escape',
  space: ' ',
  spacebar: ' ',
  del: 'Delete',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  pgup: 'PageUp',
  pgdn: 'PageDown',
  menu: 'ContextMenu',
};

/** `enter`, `Esc`, `ArrowDown`, `a`, `7`. Names are case-insensitive. Single characters keep their case. */
export function keyInfo(raw: string): KeyInfo {
  const lower = raw.toLowerCase();
  const name = ALIASES[lower] ?? Object.keys(NAMED).find((k) => k.toLowerCase() === lower);
  if (name) return { key: name, ...NAMED[name]! };
  if (/^f([1-9]|1[0-2])$/i.test(raw)) {
    const n = Number(raw.slice(1));
    return { key: `F${n}`, code: `F${n}`, keyCode: 111 + n };
  }
  if (raw.length === 1) {
    if (/[a-z]/i.test(raw)) return { key: raw, code: `Key${raw.toUpperCase()}`, keyCode: raw.toUpperCase().charCodeAt(0) };
    if (/\d/.test(raw)) return { key: raw, code: `Digit${raw}`, keyCode: raw.charCodeAt(0) };
    return { key: raw, code: '', keyCode: raw.charCodeAt(0) };
  }
  return { key: raw, code: raw, keyCode: 0 };
}

const MOD: Record<string, keyof Modifiers> = {
  ctrl: 'ctrl', control: 'ctrl',
  shift: 'shift',
  alt: 'alt', option: 'alt',
  meta: 'meta', cmd: 'meta', command: 'meta', win: 'meta', super: 'meta',
};

/** `"Ctrl+Shift+Enter"` → key + modifiers. `"Ctrl++"` means Ctrl and the plus key. */
export function parseCombo(combo: string): { key: string; modifiers: Modifiers } {
  let key = combo;
  let rest = '';
  if (combo.length > 1) {
    if (combo.endsWith('++')) {
      key = '+';
      rest = combo.slice(0, -2);
    } else {
      const i = combo.lastIndexOf('+');
      if (i > 0) {
        key = combo.slice(i + 1);
        rest = combo.slice(0, i);
      }
    }
  }
  const modifiers: Modifiers = {};
  for (const part of rest.split('+').filter(Boolean)) {
    const m = MOD[part.toLowerCase()];
    if (!m) throw new Error(`Unknown modifier "${part}" in "${combo}"`);
    modifiers[m] = true;
  }
  return { key, modifiers };
}

/** Does this key put a character in a text field (so `keypress` and a CDP `char` apply)? */
export const isPrintable = (key: string, m?: Modifiers) => key.length === 1 && !m?.ctrl && !m?.meta;

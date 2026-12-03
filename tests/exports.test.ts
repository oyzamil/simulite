import { describe, expect, it } from 'vitest';
import simulite, * as named from '../src';

describe('exports', () => {
  it('default object has all actions', () => {
    for (const k of ['click', 'dblclick', 'dbclick', 'rightclick', 'longpress', 'hover', 'unhover', 'fill', 'clear', 'focus', 'blur', 'press', 'paste', 'check', 'uncheck', 'toggle', 'waitFor', 'retry', 'sleep', 'configure']) {
      expect(typeof (simulite as any)[k]).toBe('function');
    }
  });
  it('named exports match default members', () => {
    expect(named.click).toBe(simulite.click);
    expect(named.dbclick).toBe(simulite.dbclick);
  });
});

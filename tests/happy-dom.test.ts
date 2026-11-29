// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { check, click, fill, hover } from '../src';

it('click + fill + check + hover work in happy-dom', async () => {
  document.body.innerHTML = '<button id="b">x</button><input id="i"><input id="c" type="checkbox">';
  let n = 0;
  document.getElementById('b')!.addEventListener('click', () => n++);
  expect((await click('#b', { method: 'pointer', strict: true })).ok).toBe(true);
  expect(n).toBe(1);
  expect((await fill('#i', 'hd')).ok).toBe(true);
  expect((document.getElementById('i') as HTMLInputElement).value).toBe('hd');
  expect((await check('#c')).ok).toBe(true);
  expect((await hover('#b')).ok).toBe(true);
});

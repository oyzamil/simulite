# simulite

Simulate web events with automatic multi-method fallbacks.

Every action ships several ways to do the same thing. If one fails (throws, element not actionable, or your `verify` says no), simulite tries the next. Lock it down with `strict: true`.

Works in real browsers, jsdom, happy-dom, and extension content scripts. Optional trusted events through Chrome DevTools Protocol.

```bash
npm i simulite
```

```ts
import simulite from 'simulite';
import { click, dblclick, longpress, fill, check } from 'simulite';

await simulite.click('#buy');                       // auto cascade
await click('#buy', { method: 'pointer' });         // try 'pointer' first, then the rest
await click('#buy', { method: 'pointer', strict: true }); // only 'pointer'
await click({ target: '#buy', method: 'event' });   // object form

await longpress('#card', { duration: 800 });
await fill('#email', 'a@b.co', { delay: 20, method: 'typing' });
await check('#terms');
await focus('#email', { caret: 'end' });   // or { select: true }
await blur('#email');
```

Every call returns `{ ok, method, attempts, target }`. Nothing fails silently.

```ts
const r = await click('#buy', { verify: () => document.body.classList.contains('open') });
r.ok;        // true
r.method;    // 'pointer'  (first method where verify passed)
r.attempts;  // [{ method: 'native', ok: false, error: 'verify failed' }, ...]
```

## Actions and methods

Order = cascade order. Pass `method` (name or array) to move names to the front.

| Action | Methods |
| --- | --- |
| `click` | `native` `pointer` `mouse` `event` `topmost` `touch` `keyboard` `semantic` `cdp` |
| `dblclick` (`dbclick`) | `sequence` `native` `event` `touch` `cdp` |
| `rightclick` | `sequence` `event` `keyboard` `cdp` |
| `longpress` | `pointer` `mouse` `touch` `cdp`  (`duration`, default 500) |
| `hover` / `unhover` | `pointer` `mouse` `event` `cdp`  (`duration` dwell) |
| `fill` / `clear` | `native-setter` `typing` `exec-command` `beforeinput` `paste` `direct` `content-editable` `cdp`  (`delay`, `newline`) |
| `press` | `event` `cdp`  (`key`, `duration`, `focus`) |
| `paste` | `event` `insert` `cdp`  (`text`, `html`, `files`, `replace`) |
| `focus` | `native` `pointer` `event` `tab` `cdp`  (`select`, `caret`, `preventScroll`) |
| `blur` | `native` `event` `tab` |
| `check` / `uncheck` / `toggle` | `click` `pointer` `label` `keyboard` `property` `cdp` |

Also: `waitFor(selector | fn)`, `retry(fn)`, `sleep(ms)`, `configure(defaults)`.

`fill`, `check`/`uncheck`, `focus` and `blur` verify the result by default, so the cascade really kicks in (React-controlled inputs, swallowed clicks, ARIA checkboxes).

## Rich-text editors (WhatsApp, Slack, Notion-like)

Editors built on Lexical, ProseMirror or Draft own their DOM. Setting `textContent` or `value` is ignored or overwritten, and a newline in the text breaks them. simulite goes in through the doors they do accept:

```ts
import { fill, paste, press } from 'simulite';

await fill(box, 'line one\nline two');                       // cascade: exec-command → beforeinput → paste → …
await fill(box, text, { delay: [40, 140] });                 // type like a person, random pause per key
await fill(box, text, { method: 'paste', strict: true });    // multi-line in one go
await fill(box, text, { newline: 'paragraph' });             // Enter instead of Shift+Enter between lines
await paste(box, { files: [file] });                         // image / document into chat apps
await press(box, 'Enter');                                   // chat box that sends on Enter
await press(box, 'Ctrl+Shift+K');
```

- `exec-command`: `document.execCommand`. The browser fires real `beforeinput`/`input`, the editor handles them. Newlines go through `insertLineBreak` / `insertParagraph`.
- `beforeinput`: dispatches the event itself. Editors like Lexical handle it. If nobody handles it nothing changed, the method fails, the cascade moves on.
- `paste`: dispatches a `paste` event with the text (and `html`, `files`). Works where the editor reads `clipboardData`.
- `typing` on editors: char by char with `keydown`/`keyup`. Slow, so it only runs when you pass `delay` or ask for it by name.
- `content-editable` (raw `textContent`) stays last. It breaks framework state.
- Default verify for editors ignores whitespace, because editors split text into paragraphs. Inputs compare exactly.
- `press` events are untrusted. They do not type or submit by themselves. For real key input use method `cdp` (adapter from `simulite/cdp` has `key()`).

## Options (all actions)

| Option | Meaning |
| --- | --- |
| `method` | Name or ordered array. Tried first. |
| `strict` | Only the requested method(s). |
| `verify(el)` | Success check after each method. Falsy → next method. |
| `duration` | Hold (`longpress`) or dwell (`hover`) in ms. |
| `delay` | Ms between keystrokes (`fill`, `typing`). |
| `retries`, `interval`, `timeout` | Extra rounds, ms between rounds, total cap. Selector not found yet? Retry covers it. |
| `signal` | `AbortSignal`. Aborts stop everything, no fallback. |
| `position` | `{x, y}` from element top-left. Default center. |
| `modifiers` | `{ctrl, shift, alt, meta}` |
| `force` | Skip actionability checks (attached, enabled, visible). |
| `cdp` | Trusted-event adapter. Enables `cdp` method. |
| `layout` | Override layout detection. |
| `throw` | Throw `SimuliteError` (with `.result`) instead of returning `ok: false`. |
| `debug` | `console.debug` each attempt. |
| `root` | Root for selector lookup. |

`focus` verifies `activeElement === el` (shadow-root aware). Already focused → `noop`. `blur` is the inverse. The `event` methods only fire listeners and do not move real focus, so pass `verify: () => true` to accept them.

Important: with no `verify`, the first method that does not throw wins. JS cannot know if a page "reacted". Pass `verify` when you need the cascade to judge success.

Selectors pierce open shadow roots: `'#host >>> button'`.

## Environments

- **Browser**: all methods.
- **jsdom / happy-dom**: auto-detected. No layout, so `topmost` is skipped and coordinates are 0.
- **Content scripts**: events dispatch from the isolated world. `isTrusted` is always `false` for synthetic events. For trusted events use `simulite/cdp`.

## Trusted events (CDP)

Needs `"debugger"` permission. Chrome shows a "debugging this browser" banner while attached.

```ts
// background.ts
import { registerCdpHandler } from 'simulite/cdp';
registerCdpHandler();

// content-script.ts
import { configure, click } from 'simulite';
import { createBridgedAdapter } from 'simulite/cdp';
configure({ cdp: createBridgedAdapter() });
await click('#buy', { method: 'cdp', strict: true });
```

Other backends (Playwright `CDPSession`, raw WebSocket): `createCdpAdapter(send)`.

Limit: coordinates are top-frame viewport coordinates. Elements inside iframes need an offset (not handled yet).

## License

MIT

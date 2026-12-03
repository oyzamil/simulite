import type { CdpAdapter } from '../types';

declare const chrome: any;

export type CdpSend = (method: string, params?: Record<string, unknown>) => Promise<unknown>;

/** Wrap any CDP `send` function (Playwright CDPSession, chrome.debugger, WebSocket...) as an adapter. */
export function createCdpAdapter(send: CdpSend): CdpAdapter {
  return {
    async mouse(e) {
      await send('Input.dispatchMouseEvent', {
        type: e.type,
        x: e.x,
        y: e.y,
        button: e.button ?? 'none',
        buttons: e.buttons ?? 0,
        clickCount: e.clickCount ?? 0,
        modifiers: e.modifiers ?? 0,
      });
    },
    async insertText(text) {
      await send('Input.insertText', { text });
    },
    async key(e) {
      await send('Input.dispatchKeyEvent', {
        type: e.type,
        key: e.key,
        code: e.code,
        text: e.text,
        windowsVirtualKeyCode: e.windowsVirtualKeyCode,
        modifiers: e.modifiers ?? 0,
      });
    },
  };
}

const attached = new Set<number>();

/** Background / service worker side. Needs the "debugger" permission. Shows Chrome's debugging banner. */
export function chromeDebuggerSender(tabId: number): CdpSend {
  const target = { tabId };
  return async (method, params) => {
    if (!attached.has(tabId)) {
      try {
        await chrome.debugger.attach(target, '1.3');
      } catch (e) {
        if (!/already attached/i.test(String((e as Error)?.message ?? e))) throw e;
      }
      attached.add(tabId);
    }
    return chrome.debugger.sendCommand(target, method, params);
  };
}

export async function detachCdp(tabId: number): Promise<void> {
  attached.delete(tabId);
  await chrome.debugger.detach({ tabId });
}

const CHANNEL = '__simulite_cdp__';

/** Content script side: forwards CDP calls to the background via runtime messaging. */
export function createRuntimeSender(): CdpSend {
  return async (method, params) => {
    const res = await chrome.runtime.sendMessage({ [CHANNEL]: true, method, params });
    if (!res?.ok) throw new Error(res?.error ?? 'CDP bridge failed');
    return res.result;
  };
}

/** Background side: answers createRuntimeSender() calls for the sender's tab. Returns an unsubscribe fn. */
export function registerCdpHandler(): () => void {
  const listener = (msg: any, sender: any, sendResponse: (r: unknown) => void) => {
    if (!msg?.[CHANNEL]) return undefined;
    const tabId = sender?.tab?.id;
    if (typeof tabId !== 'number') {
      sendResponse({ ok: false, error: 'no sender tab' });
      return undefined;
    }
    chromeDebuggerSender(tabId)(msg.method, msg.params).then(
      (result) => sendResponse({ ok: true, result }),
      (e) => sendResponse({ ok: false, error: String(e?.message ?? e) }),
    );
    return true; // async response
  };
  chrome.runtime.onMessage.addListener(listener);
  return () => chrome.runtime.onMessage.removeListener(listener);
}

/** Content script convenience: adapter backed by the background bridge. */
export function createBridgedAdapter(): CdpAdapter {
  return createCdpAdapter(createRuntimeSender());
}

export type { CdpAdapter, CdpKeyEvent, CdpMouseEvent } from '../types';

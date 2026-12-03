import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chromeDebuggerSender, createBridgedAdapter, createCdpAdapter, detachCdp, registerCdpHandler } from '../src/cdp';

describe('createCdpAdapter', () => {
  it('maps mouse + insertText to CDP methods with defaults', async () => {
    const send = vi.fn().mockResolvedValue({});
    const a = createCdpAdapter(send);
    await a.mouse({ type: 'mousePressed', x: 1, y: 2, button: 'left', clickCount: 1 });
    await a.insertText('hi');
    expect(send).toHaveBeenNthCalledWith(1, 'Input.dispatchMouseEvent', {
      type: 'mousePressed', x: 1, y: 2, button: 'left', buttons: 0, clickCount: 1, modifiers: 0,
    });
    expect(send).toHaveBeenNthCalledWith(2, 'Input.insertText', { text: 'hi' });
  });
});

describe('createCdpAdapter key', () => {
  it('maps key events to Input.dispatchKeyEvent', async () => {
    const send = vi.fn().mockResolvedValue({});
    await createCdpAdapter(send).key!({ type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
    expect(send).toHaveBeenCalledWith('Input.dispatchKeyEvent', {
      type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13, modifiers: 0,
    });
  });
});

describe('chrome bridge', () => {
  let listeners: Function[];
  let chromeMock: any;
  beforeEach(() => {
    listeners = [];
    chromeMock = {
      debugger: {
        attach: vi.fn().mockResolvedValue(undefined),
        detach: vi.fn().mockResolvedValue(undefined),
        sendCommand: vi.fn().mockResolvedValue({ done: true }),
      },
      runtime: {
        // content script → background: invoke registered listener like Chrome would
        sendMessage: (msg: any) =>
          new Promise((resolve) => {
            for (const l of listeners) if (l(msg, { tab: { id: 7 } }, resolve) === true) return;
          }),
        onMessage: {
          addListener: (l: Function) => listeners.push(l),
          removeListener: (l: Function) => (listeners = listeners.filter((x) => x !== l)),
        },
      },
    };
    (globalThis as any).chrome = chromeMock;
  });
  afterEach(async () => {
    await detachCdp(7).catch(() => {});
    delete (globalThis as any).chrome;
  });

  it('chromeDebuggerSender attaches once then sends', async () => {
    const send = chromeDebuggerSender(7);
    await send('Input.insertText', { text: 'a' });
    await send('Input.insertText', { text: 'b' });
    expect(chromeMock.debugger.attach).toHaveBeenCalledTimes(1);
    expect(chromeMock.debugger.sendCommand).toHaveBeenCalledWith({ tabId: 7 }, 'Input.insertText', { text: 'b' });
  });

  it('tolerates "already attached"', async () => {
    chromeMock.debugger.attach.mockRejectedValueOnce(new Error('Another debugger is already attached'));
    await expect(chromeDebuggerSender(7)('Page.enable')).resolves.toBeDefined();
  });

  it('content script → background roundtrip', async () => {
    const off = registerCdpHandler();
    const adapter = createBridgedAdapter();
    await adapter.mouse({ type: 'mouseMoved', x: 3, y: 4 });
    expect(chromeMock.debugger.sendCommand).toHaveBeenCalledWith({ tabId: 7 }, 'Input.dispatchMouseEvent', expect.objectContaining({ type: 'mouseMoved', x: 3, y: 4 }));
    off();
    expect(listeners).toHaveLength(0);
  });

  it('bridge surfaces background errors', async () => {
    chromeMock.debugger.sendCommand.mockRejectedValueOnce(new Error('denied'));
    registerCdpHandler();
    await expect(createBridgedAdapter().insertText('x')).rejects.toThrow('denied');
  });
});

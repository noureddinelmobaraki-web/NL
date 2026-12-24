import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BRIDGE_ACK_TIMEOUT_MS,
  DESKTOP_MAX_BRIDGE_BYTES,
  MOBILE_MAX_BRIDGE_BYTES,
  createCraftBridgeClient,
} from '../services/craftBridgeClient';

function makeMockIframe() {
  return {
    contentWindow: {
      postMessage: vi.fn(),
    },
  } as unknown as HTMLIFrameElement;
}

describe('craftBridgeClient', () => {
  const TARGET_ORIGIN = 'https://broad-block-7bd7.nordinegb2018.workers.dev';

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('rejects untrusted origins and wrong message sources', () => {
    const iframe = makeMockIframe();
    const onReady = vi.fn();
    const client = createCraftBridgeClient({
      getIframe: () => iframe,
      targetOrigin: TARGET_ORIGIN,
      onReady,
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:ready' },
        origin: 'https://evil.example',
        source: iframe.contentWindow as MessageEventSource,
      }),
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:ready' },
        origin: TARGET_ORIGIN,
        source: window,
      }),
    );
    expect(client.isReady()).toBe(false);
    expect(onReady).not.toHaveBeenCalled();

    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:ready', bridgeVersion: 1 },
        origin: TARGET_ORIGIN,
        source: iframe.contentWindow as MessageEventSource,
      }),
    );
    expect(client.isReady()).toBe(true);
    expect(onReady).toHaveBeenCalledTimes(1);
    client.dispose();
  });

  it('enforces 25MB mobile and 100MB desktop byte caps', async () => {
    const iframe = makeMockIframe();
    const client = createCraftBridgeClient({
      getIframe: () => iframe,
      targetOrigin: TARGET_ORIGIN,
      isMobile: true,
    });
    expect(client.getMaxBytes()).toBe(MOBILE_MAX_BRIDGE_BYTES);

    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:ready' },
        origin: TARGET_ORIGIN,
        source: iframe.contentWindow as MessageEventSource,
      }),
    );

    const oversizedFile = {
      size: MOBILE_MAX_BRIDGE_BYTES + 1,
      type: 'image/png',
      arrayBuffer: vi.fn(),
    } as unknown as File;

    const res = await client.sendImportFile({ name: 'huge.png', file: oversizedFile });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('size_cap_exceeded');
    expect(res.fallbackToTierA).toBe(true);
    expect(oversizedFile.arrayBuffer).not.toHaveBeenCalled();
    client.dispose();

    const desktopClient = createCraftBridgeClient({
      getIframe: () => iframe,
      targetOrigin: TARGET_ORIGIN,
      isMobile: false,
    });
    expect(desktopClient.getMaxBytes()).toBe(DESKTOP_MAX_BRIDGE_BYTES);
    desktopClient.dispose();
  });

  it('transfers ArrayBuffer, resolves on ACK, and falls back after 1500ms timeout', async () => {
    const iframe = makeMockIframe();
    const client = createCraftBridgeClient({
      getIframe: () => iframe,
      targetOrigin: TARGET_ORIGIN,
    });
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:ready' },
        origin: TARGET_ORIGIN,
        source: iframe.contentWindow as MessageEventSource,
      }),
    );

    const ackPromise = client.sendImportFile({ name: 'note.txt', text: 'hello' });
    const postSpy = iframe.contentWindow!.postMessage as unknown as ReturnType<typeof vi.fn>;
    expect(postSpy).toHaveBeenCalledTimes(1);
    const [msg, origin, transfer] = postSpy.mock.calls[0];
    expect(origin).toBe(TARGET_ORIGIN);
    expect(msg.type).toBe('nl-craft:import-file');
    expect(msg.buffer).toBeInstanceOf(ArrayBuffer);
    expect(transfer).toEqual([msg.buffer]);

    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:import-ack', requestId: msg.requestId, ok: true },
        origin: TARGET_ORIGIN,
        source: iframe.contentWindow as MessageEventSource,
      }),
    );
    await expect(ackPromise).resolves.toMatchObject({ ok: true, reason: 'accepted', fallbackToTierA: false });

    const timeoutPromise = client.sendImportFile({ name: 'slow.txt', text: 'wait' });
    vi.advanceTimersByTime(DEFAULT_BRIDGE_ACK_TIMEOUT_MS);
    await expect(timeoutPromise).resolves.toMatchObject({ ok: false, reason: 'timeout', fallbackToTierA: true });
    client.dispose();
  });

  it('resolves pending requests as disposed and forwards valid export-capture buffers', async () => {
    const iframe = makeMockIframe();
    const onExportCapture = vi.fn();
    const client = createCraftBridgeClient({
      getIframe: () => iframe,
      targetOrigin: TARGET_ORIGIN,
      onExportCapture,
    });
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:ready' },
        origin: TARGET_ORIGIN,
        source: iframe.contentWindow as MessageEventSource,
      }),
    );

    const pending = client.sendImportFile({ name: 'a.txt', text: 'data' });
    const exportBuf = new ArrayBuffer(8);
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'nl-craft:export-capture', name: 'out.png', mimeType: 'image/png', buffer: exportBuf },
        origin: TARGET_ORIGIN,
        source: iframe.contentWindow as MessageEventSource,
      }),
    );
    expect(onExportCapture).toHaveBeenCalledTimes(1);

    client.dispose();
    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'disposed', fallbackToTierA: true });
  });
});

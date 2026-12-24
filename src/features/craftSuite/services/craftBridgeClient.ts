/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Progressive Tier B postMessage bridge client for NL Craft Suite iframes.
 * Supports Transferable ArrayBuffer imports with strict origin/source validation,
 * mobile/desktop byte caps, and automatic 1.5s ACK fallback to Tier A (CraftHandoffTray).
 */

export const MOBILE_MAX_BRIDGE_BYTES = 25 * 1024 * 1024;
export const DESKTOP_MAX_BRIDGE_BYTES = 100 * 1024 * 1024;
export const DEFAULT_BRIDGE_ACK_TIMEOUT_MS = 1500;

export type CraftBridgeStatus = 'unavailable' | 'connecting' | 'ready' | 'fallback';

export interface CraftBridgeReadyMessage {
  readonly type: 'nl-craft:ready';
  readonly app?: string;
  readonly bridgeVersion?: number;
  readonly capabilities?: readonly string[];
}

export interface CraftBridgeErrorMessage {
  readonly type: 'nl-craft:error';
  readonly requestId?: string;
  readonly code: string;
  readonly message: string;
}

export interface CraftBridgeImportAckMessage {
  readonly type: 'nl-craft:import-ack';
  readonly requestId: string;
  readonly ok: boolean;
  readonly reason?: string;
}

export interface CraftBridgeExportCaptureMessage {
  readonly type: 'nl-craft:export-capture';
  readonly requestId?: string;
  readonly name: string;
  readonly mimeType: string;
  readonly buffer: ArrayBuffer;
}

export type CraftBridgeInboundMessage =
  | CraftBridgeReadyMessage
  | CraftBridgeErrorMessage
  | CraftBridgeImportAckMessage
  | CraftBridgeExportCaptureMessage;

export interface CraftBridgeImportPayload {
  readonly name: string;
  readonly mimeType?: string;
  readonly file?: File;
  readonly text?: string;
}

export type CraftBridgeImportReason =
  | 'accepted'
  | 'timeout'
  | 'error'
  | 'not_ready'
  | 'size_cap_exceeded'
  | 'empty_payload'
  | 'disposed';

export interface CraftBridgeImportResult {
  readonly ok: boolean;
  readonly reason: CraftBridgeImportReason;
  readonly fallbackToTierA: boolean;
  readonly maxBytes?: number;
  readonly detail?: string;
}

export interface CraftBridgeClientOptions {
  readonly getIframe: () => HTMLIFrameElement | null;
  readonly targetOrigin: string;
  readonly ackTimeoutMs?: number;
  readonly isMobile?: boolean;
  readonly onReady?: (msg: CraftBridgeReadyMessage) => void;
  readonly onError?: (msg: CraftBridgeErrorMessage) => void;
  readonly onExportCapture?: (msg: CraftBridgeExportCaptureMessage) => void;
}

export interface CraftBridgeClient {
  readonly isReady: () => boolean;
  readonly getMaxBytes: () => number;
  readonly sendImportFile: (payload: CraftBridgeImportPayload) => Promise<CraftBridgeImportResult>;
  readonly dispose: () => void;
}

function detectMobileViewport(override?: boolean): boolean {
  if (typeof override === 'boolean') return override;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(max-width: 767px)').matches;
  } catch {
    return false;
  }
}

function normalizeOrigin(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.origin === 'null') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function isBridgeMessage(data: unknown): data is CraftBridgeInboundMessage {
  if (typeof data !== 'object' || data === null) return false;
  const candidate = data as { type?: unknown };
  return typeof candidate.type === 'string' && candidate.type.startsWith('nl-craft:');
}

export function createCraftBridgeClient(
  options: CraftBridgeClientOptions,
): CraftBridgeClient {
  const expectedOrigin = normalizeOrigin(options.targetOrigin);
  const ackTimeoutMs =
    typeof options.ackTimeoutMs === 'number' && options.ackTimeoutMs > 0
      ? options.ackTimeoutMs
      : DEFAULT_BRIDGE_ACK_TIMEOUT_MS;

  let ready = false;
  let disposed = false;
  let seq = 0;

  interface PendingRequest {
    readonly timerId: number;
    readonly resolve: (result: CraftBridgeImportResult) => void;
  }

  const pending = new Map<string, PendingRequest>();

  const resolvePending = (requestId: string, result: CraftBridgeImportResult): void => {
    const entry = pending.get(requestId);
    if (!entry) return;
    pending.delete(requestId);
    if (typeof window !== 'undefined') {
      window.clearTimeout(entry.timerId);
    }
    entry.resolve(result);
  };

  const handleMessage = (event: MessageEvent): void => {
    if (disposed || !expectedOrigin) return;
    if (event.origin !== expectedOrigin) return;
    const iframe = options.getIframe();
    if (!iframe?.contentWindow || event.source !== iframe.contentWindow) return;
    if (!isBridgeMessage(event.data)) return;

    const msg = event.data;
    switch (msg.type) {
      case 'nl-craft:ready':
        ready = true;
        options.onReady?.(msg);
        break;
      case 'nl-craft:import-ack':
        if (typeof msg.requestId === 'string') {
          resolvePending(msg.requestId, {
            ok: Boolean(msg.ok),
            reason: msg.ok ? 'accepted' : 'error',
            fallbackToTierA: !msg.ok,
            detail: msg.reason,
          });
        }
        break;
      case 'nl-craft:error':
        if (typeof msg.requestId === 'string') {
          resolvePending(msg.requestId, {
            ok: false,
            reason: 'error',
            fallbackToTierA: true,
            detail: msg.message,
          });
        }
        options.onError?.(msg);
        break;
      case 'nl-craft:export-capture':
        if (msg.buffer instanceof ArrayBuffer) {
          options.onExportCapture?.(msg);
        }
        break;
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('message', handleMessage);
  }

  const getMaxBytes = (): number =>
    detectMobileViewport(options.isMobile)
      ? MOBILE_MAX_BRIDGE_BYTES
      : DESKTOP_MAX_BRIDGE_BYTES;

  const sendImportFile = async (
    payload: CraftBridgeImportPayload,
  ): Promise<CraftBridgeImportResult> => {
    if (disposed) {
      return { ok: false, reason: 'disposed', fallbackToTierA: true };
    }
    const iframe = options.getIframe();
    if (!ready || !expectedOrigin || !iframe?.contentWindow) {
      return { ok: false, reason: 'not_ready', fallbackToTierA: true };
    }

    const maxBytes = getMaxBytes();
    let buffer: ArrayBuffer;
    let mimeType = payload.mimeType || payload.file?.type || 'application/octet-stream';

    if (payload.file) {
      if (payload.file.size > maxBytes) {
        return {
          ok: false,
          reason: 'size_cap_exceeded',
          fallbackToTierA: true,
          maxBytes,
        };
      }
      buffer = await payload.file.arrayBuffer();
    } else if (typeof payload.text === 'string' && payload.text.length > 0) {
      const encoded = new TextEncoder().encode(payload.text);
      if (encoded.byteLength > maxBytes) {
        return {
          ok: false,
          reason: 'size_cap_exceeded',
          fallbackToTierA: true,
          maxBytes,
        };
      }
      const copy = new Uint8Array(encoded.byteLength);
      copy.set(encoded);
      buffer = copy.buffer;
      mimeType = payload.mimeType || 'text/plain;charset=utf-8';
    } else {
      return { ok: false, reason: 'empty_payload', fallbackToTierA: true };
    }

    if (disposed) {
      return { ok: false, reason: 'disposed', fallbackToTierA: true };
    }

    const requestId = `nl-craft-${++seq}-${Date.now()}`;
    return new Promise<CraftBridgeImportResult>((resolve) => {
      const timerId = window.setTimeout(() => {
        resolvePending(requestId, {
          ok: false,
          reason: 'timeout',
          fallbackToTierA: true,
        });
      }, ackTimeoutMs);

      pending.set(requestId, { timerId, resolve });

      try {
        iframe.contentWindow?.postMessage(
          {
            type: 'nl-craft:import-file',
            requestId,
            name: payload.name,
            mimeType,
            sizeBytes: buffer.byteLength,
            buffer,
          },
          expectedOrigin,
          [buffer],
        );
      } catch (err) {
        resolvePending(requestId, {
          ok: false,
          reason: 'error',
          fallbackToTierA: true,
          detail: err instanceof Error ? err.message : 'postMessage_failed',
        });
      }
    });
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    ready = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('message', handleMessage);
    }
    for (const requestId of Array.from(pending.keys())) {
      resolvePending(requestId, {
        ok: false,
        reason: 'disposed',
        fallbackToTierA: true,
      });
    }
  };

  return {
    isReady: () => ready && !disposed,
    getMaxBytes,
    sendImportFile,
    dispose,
  };
}

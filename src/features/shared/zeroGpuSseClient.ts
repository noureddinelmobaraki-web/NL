/**
 * Shared SSE Stream Consumer for the Unified Unbroken ZeroGPU Keepalive Engine.
 *
 * Parses `event: heartbeat`, `event: status`, `event: result`, and `event: error` frames
 * emitted by `streamGradioJobWithKeepalive` in `cloudflare/worker.js`.
 */

import type { ZeroGpuHeartbeatInfo } from './zeroGpuBatchQueue';

export interface ZeroGpuSseErrorPayload {
  ok?: boolean;
  status?: string;
  error?: string;
  message?: string;
  detail?: string;
  adminDetail?: string;
  attempts?: Array<{
    provider?: string;
    space?: string;
    tokenSlot?: number;
    status?: number;
    reason?: string;
    elapsedMs?: number;
  }>;
}

export class ZeroGpuSseError extends Error {
  readonly code: string;
  readonly detail: string;
  readonly adminDetail: string;
  readonly attempts: ZeroGpuSseErrorPayload['attempts'];

  constructor(payload: ZeroGpuSseErrorPayload) {
    const msg =
      payload.message ||
      payload.detail ||
      payload.adminDetail ||
      'تعذّر إتمام التوليد عبر المسار السحابي.';
    super(msg);
    this.name = 'ZeroGpuSseError';
    this.code = payload.error || 'zerogpu_stream_error';
    this.detail = payload.detail || payload.adminDetail || msg;
    this.adminDetail = payload.adminDetail || payload.detail || msg;
    this.attempts = payload.attempts;
  }
}

export function isSseContentType(response: Response): boolean {
  const ct = (response.headers.get('Content-Type') || '').toLowerCase();
  return ct.includes('text/event-stream');
}

export async function consumeZeroGpuSseResponse<TResult>(
  response: Response,
  options?: {
    onHeartbeat?: (info: ZeroGpuHeartbeatInfo) => void;
    signal?: AbortSignal;
  },
): Promise<TResult> {
  if (!response.body) {
    throw new ZeroGpuSseError({
      error: 'empty_sse_body',
      message: 'لم يتم استلام تدفق البيانات من الخادم.',
      detail: 'Empty SSE response body',
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = 'message';
  let dataLines: string[] = [];
  let finalResult: TResult | null = null;
  let hasResult = false;
  let streamError: ZeroGpuSseError | null = null;

  const onAbort = () => {
    try {
      void reader.cancel();
    } catch {
      /* ignore */
    }
  };
  if (options?.signal) {
    if (options.signal.aborted) {
      onAbort();
      const abortErr = new Error('Stream aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    options.signal.addEventListener('abort', onAbort, { once: true });
  }

  const flushFrame = () => {
    if (dataLines.length === 0) {
      currentEvent = 'message';
      return;
    }
    const rawData = dataLines.join('\n').trim();
    const evtName = (currentEvent || 'message').toLowerCase();
    currentEvent = 'message';
    dataLines = [];

    if (!rawData) return;

    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      return;
    }

    if (evtName === 'heartbeat' || evtName === 'status') {
      const stage = String(parsed.stage || 'generating');
      const elapsedMs = Number(parsed.elapsedMs) || 0;
      const rawSlot = parsed.tokenSlot ?? parsed.slot;
      const tokenSlot =
        typeof rawSlot === 'number' && Number.isFinite(rawSlot) ? rawSlot : undefined;
      const space = typeof parsed.space === 'string' ? parsed.space : undefined;
      options?.onHeartbeat?.({ elapsedMs, stage, tokenSlot, space });
      return;
    }

    if (evtName === 'result') {
      finalResult = parsed as unknown as TResult;
      hasResult = true;
      return;
    }

    if (evtName === 'error') {
      streamError = new ZeroGpuSseError(parsed as unknown as ZeroGpuSseErrorPayload);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        if (buffer.trim()) {
          for (const line of buffer.split(/\r?\n/)) {
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }
          flushFrame();
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line === '') {
          flushFrame();
          if (hasResult || streamError) {
            try {
              await reader.cancel();
            } catch {
              /* ignore */
            }
            break;
          }
          continue;
        }
        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }

      if (hasResult || streamError) {
        break;
      }
    }
  } finally {
    if (options?.signal) {
      options.signal.removeEventListener('abort', onAbort);
    }
    try {
      reader.releaseLock();
    } catch {
      /* ignore */
    }
  }

  if (options?.signal?.aborted) {
    const abortErr = new Error('Stream aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (streamError) {
    throw streamError;
  }

  if (hasResult) {
    return finalResult as TResult;
  }

  throw new ZeroGpuSseError({
    error: 'sse_ended_without_result',
    message: 'انتهى الاتصال قبل اكتمال التوليد، يرجى المحاولة مجدداً.',
    detail: 'SSE stream closed before emitting a result event',
  });
}

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createZeroGpuBatchQueue,
  formatZeroGpuStageAr,
} from '../zeroGpuBatchQueue';
import {
  consumeZeroGpuSseResponse,
  ZeroGpuSseError,
} from '../zeroGpuSseClient';

function loadWorkerPureHelpers(): {
  selectGradioEndpointFromInfo: (
    info: Record<string, unknown>,
    baseUrl: string,
    preferredNames?: string[],
    options?: { isTextToSong?: boolean },
  ) => string;
  clampFreeZeroGpuVideoParams: (args: {
    modelId?: string;
    width?: number;
    height?: number;
    durationSec?: number;
    aspectRatio?: string;
    isProToken?: boolean;
  }) => {
    width: number;
    height: number;
    durationSec: number;
    appliedClamp: { width: number; height: number; duration: number } | null;
  };
} {
  const src = readFileSync(resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
  const startMarker = 'export function clampFreeZeroGpuVideoParams(';
  const endMarker = 'async function discoverGradioSpaceEndpoint(';
  const startIdx = src.indexOf(startMarker);
  const endIdx = src.indexOf(endMarker, startIdx);
  if (startIdx < 0 || endIdx < 0) {
    throw new Error('Could not locate pure ZeroGPU helper functions in cloudflare/worker.js');
  }
  const snippet = src
    .slice(startIdx, endIdx)
    .replace(/export function /g, 'function ');
  const factory = new Function(
    `${snippet}\nreturn { clampFreeZeroGpuVideoParams, selectGradioEndpointFromInfo };`,
  );
  return factory();
}

describe('ZeroGPU Unified SSE Keepalive Engine, Worker Fixes & Batch Queue', () => {
  it('enforces maxConcurrent = 2, isolates parameters, isolates single-job failures, and supports per-job cancellation', async () => {
    const queue = createZeroGpuBatchQueue({ maxConcurrent: 2 });
    expect(queue.getMaxConcurrent()).toBe(2);

    let activeCount = 0;
    let peakActiveCount = 0;
    const queuedPositions: Record<string, number[]> = {};
    const completedIds: string[] = [];
    const failedIds: string[] = [];
    const cancelledIds: string[] = [];

    const mutablePayload = { prompt: 'initial prompt', nested: { steps: 8 } };
    let capturedJob1Prompt = '';

    const resolvers: Record<string, () => void> = {};

    const job1 = queue.enqueue({
      id: 'job_1',
      modelId: 'model_a',
      params: mutablePayload,
      onComplete: () => completedIds.push('job_1'),
      onError: () => failedIds.push('job_1'),
      run: async ({ params }) => {
        activeCount += 1;
        peakActiveCount = Math.max(peakActiveCount, activeCount);
        capturedJob1Prompt = params.prompt;
        await new Promise<void>((res) => {
          resolvers.job_1 = res;
        });
        activeCount -= 1;
        throw new Error('Simulated Space quota failure on job_1');
      },
    });

    // Mutate caller payload right after enqueue to verify deep-clone isolation
    mutablePayload.prompt = 'mutated after enqueue';

    const job2 = queue.enqueue({
      id: 'job_2',
      modelId: 'model_b',
      params: { prompt: 'job 2' },
      onComplete: () => completedIds.push('job_2'),
      onCancel: () => cancelledIds.push('job_2'),
      run: async ({ signal }) => {
        activeCount += 1;
        peakActiveCount = Math.max(peakActiveCount, activeCount);
        await new Promise<void>((res, rej) => {
          signal.addEventListener('abort', () => rej(new Error('Aborted')), { once: true });
          resolvers.job_2 = res;
        });
        activeCount -= 1;
        return 'ok_2';
      },
    });

    const job3 = queue.enqueue({
      id: 'job_3',
      modelId: 'model_c',
      params: { prompt: 'job 3' },
      onQueued: (pos) => {
        queuedPositions.job_3 = [...(queuedPositions.job_3 || []), pos];
      },
      onComplete: () => completedIds.push('job_3'),
      run: async () => {
        activeCount += 1;
        peakActiveCount = Math.max(peakActiveCount, activeCount);
        await new Promise((res) => setTimeout(res, 15));
        activeCount -= 1;
        return 'ok_3';
      },
    });

    const job4 = queue.enqueue({
      id: 'job_4',
      modelId: 'model_d',
      params: { prompt: 'job 4' },
      onQueued: (pos) => {
        queuedPositions.job_4 = [...(queuedPositions.job_4 || []), pos];
      },
      onCancel: () => cancelledIds.push('job_4'),
      run: async () => 'should_not_run',
    });

    const job5 = queue.enqueue({
      id: 'job_5',
      modelId: 'model_e',
      params: { prompt: 'job 5' },
      onQueued: (pos) => {
        queuedPositions.job_5 = [...(queuedPositions.job_5 || []), pos];
      },
      onComplete: () => completedIds.push('job_5'),
      run: async () => {
        activeCount += 1;
        peakActiveCount = Math.max(peakActiveCount, activeCount);
        await new Promise((res) => setTimeout(res, 15));
        activeCount -= 1;
        return 'ok_5';
      },
    });

    // Wait a tick so jobs 1 & 2 enter their run() body
    await new Promise((res) => setTimeout(res, 10));
    expect(peakActiveCount).toBe(2);
    expect(queuedPositions.job_3?.[0]).toBe(3);
    expect(queuedPositions.job_4?.[0]).toBe(4);
    expect(queuedPositions.job_5?.[0]).toBe(5);
    expect(capturedJob1Prompt).toBe('initial prompt');

    // Cancel queued job_4 before it ever starts
    expect(queue.cancel('job_4')).toBe(true);
    expect(cancelledIds).toContain('job_4');

    // Trigger job_1 failure and cancel running job_2; job_3 and job_5 MUST still complete!
    resolvers.job_1?.();
    expect(queue.cancel('job_2')).toBe(true);
    activeCount -= 1; // job_2 aborted while awaiting

    const settled = await Promise.allSettled([
      job1.promise,
      job2.promise,
      job3.promise,
      job4.promise,
      job5.promise,
    ]);

    expect(settled[0].status).toBe('rejected');
    expect(settled[1].status).toBe('rejected');
    expect(settled[2]).toEqual({ status: 'fulfilled', value: 'ok_3' });
    expect(settled[3].status).toBe('rejected');
    expect(settled[4]).toEqual({ status: 'fulfilled', value: 'ok_5' });

    expect(peakActiveCount).toBeLessThanOrEqual(2);
    expect(failedIds).toEqual(['job_1']);
    expect(cancelledIds).toEqual(['job_4', 'job_2']);
    expect(completedIds).toEqual(['job_3', 'job_5']);
    expect(formatZeroGpuStageAr('queued', 0, undefined, 3)).toBe('في الطابور (#3)...');
  });

  it('parses SSE heartbeat, status, result, and error events cleanly', async () => {
    const encoder = new TextEncoder();
    const ssePayload = [
      'event: status\ndata: {"stage":"connecting","elapsedMs":0}\n\n',
      'event: heartbeat\ndata: {"stage":"generating","elapsedMs":10000,"space":"Lightricks/LTX-2.5","tokenSlot":3}\n\n',
      'event: status\ndata: {"stage":"retrying_token","slot":4,"elapsedMs":15000}\n\n',
      'event: result\ndata: {"ok":true,"status":"completed","videoUrl":"https://worker.example/media.mp4"}\n\n',
    ].join('');

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(ssePayload));
        controller.close();
      },
    });
    const res = new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });

    const heartbeats: Array<{ stage: string; elapsedMs: number; tokenSlot?: number }> = [];
    const result = await consumeZeroGpuSseResponse<{ ok: boolean; videoUrl: string }>(res, {
      onHeartbeat: (info) => heartbeats.push(info),
    });

    expect(result).toEqual({
      ok: true,
      status: 'completed',
      videoUrl: 'https://worker.example/media.mp4',
    });
    expect(heartbeats).toHaveLength(3);
    expect(heartbeats[1]).toMatchObject({
      stage: 'generating',
      elapsedMs: 10000,
      tokenSlot: 3,
    });
    expect(heartbeats[2]).toMatchObject({
      stage: 'retrying_token',
      tokenSlot: 4,
    });

    const errStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            'event: error\ndata: {"ok":false,"error":"zerogpu_stream_exhausted","detail":"All 8 tokens cooled down","attempts":[{"space":"TestSpace","status":429,"reason":"quota"}]}\n\n',
          ),
        );
        controller.close();
      },
    });
    const errRes = new Response(errStream, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
    await expect(consumeZeroGpuSseResponse(errRes)).rejects.toBeInstanceOf(ZeroGpuSseError);
  });

  it('excludes /handle_create_sample_wrapper and /retake_process_func for ACE-Step Spaces in worker endpoint discovery', () => {
    const { selectGradioEndpointFromInfo } = loadWorkerPureHelpers();

    const aceStepV15Info = {
      named_endpoints: {
        '/handle_create_sample_wrapper': {
          parameters: [{ parameter_name: 'prompt' }],
          returns: [{ component: 'Audio' }],
        },
        '/retake_process_func': {
          parameters: [{ parameter_name: 'audio' }],
          returns: [{ component: 'Audio' }],
        },
        '/repaint_audio': {
          parameters: [{ parameter_name: 'audio' }],
          returns: [{ component: 'Audio' }],
        },
        '/generation_wrapper': {
          parameters: [{ parameter_name: 'tags' }, { parameter_name: 'lyrics' }],
          returns: [{ component: 'Audio' }],
        },
      },
    };

    const chosenV15 = selectGradioEndpointFromInfo(
      aceStepV15Info,
      'https://ace-step-ace-step-v1-5.hf.space',
      ['/generate', '/infer'],
      { isTextToSong: true },
    );
    expect(chosenV15).toBe('/generation_wrapper');

    const aceStepV1Info = {
      named_endpoints: {
        '/retake_process_func': {
          parameters: [{ parameter_name: 'audio' }],
          returns: [{ component: 'Audio' }],
        },
        '/edit_audio_func': {
          parameters: [{ parameter_name: 'audio' }],
          returns: [{ component: 'Audio' }],
        },
        '/predict': {
          parameters: [{ parameter_name: 'prompt' }, { parameter_name: 'lyrics' }],
          returns: [{ component: 'Audio' }],
        },
      },
    };

    const chosenV1 = selectGradioEndpointFromInfo(
      aceStepV1Info,
      'https://ace-step-ace-step.hf.space',
      ['/generate', '/infer'],
      { isTextToSong: true },
    );
    expect(chosenV1).toBe('/predict');
  });

  it('clamps LTX-2.5 1472x832 / 5s down to <= 768x512 (multiples of 32) and <= 3s on Free ZeroGPU, and <= 4s on Turbo & Wan 2.2', () => {
    const { clampFreeZeroGpuVideoParams } = loadWorkerPureHelpers();

    const ltx25 = clampFreeZeroGpuVideoParams({
      modelId: 'ltx_2_5',
      width: 1472,
      height: 832,
      durationSec: 5,
    });
    expect(ltx25.width).toBeLessThanOrEqual(768);
    expect(ltx25.height).toBeLessThanOrEqual(512);
    expect(ltx25.width % 32).toBe(0);
    expect(ltx25.height % 32).toBe(0);
    expect(ltx25.durationSec).toBeLessThanOrEqual(3);
    expect(ltx25.appliedClamp).toEqual({
      width: ltx25.width,
      height: ltx25.height,
      duration: ltx25.durationSec,
    });

    const turbo = clampFreeZeroGpuVideoParams({
      modelId: 'ltx_2_turbo',
      width: 1280,
      height: 720,
      durationSec: 8,
    });
    expect(turbo.width).toBe(768);
    expect(turbo.height).toBe(512);
    expect(turbo.durationSec).toBe(4);

    const wan = clampFreeZeroGpuVideoParams({
      modelId: 'wan_2_2_ti2v_5b',
      width: 1024,
      height: 640,
      durationSec: 6,
    });
    expect(wan.width).toBe(768);
    expect(wan.height).toBe(512);
    expect(wan.durationSec).toBe(4);
  });

  it('preserves MiniMax H3-Image 4K Space config and removes the 13500ms Gradio SSE abort timeout in worker.js', () => {
    const workerSrc = readFileSync(resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('function streamGradioJobWithKeepalive(');
    expect(workerSrc).toContain('https://minimaxai-minimax-h3-image.hf.space');
    expect(workerSrc).toContain('id: "song_generation_levo"');
    expect(workerSrc).toContain('spaceId: "tencent/SongGeneration"');
    expect(workerSrc).toContain('id: "wan_2_2_ti2v_5b"');
    expect(workerSrc).toContain('spaceId: "zerogpu-aoti/wan2-2-fp8da-aoti-faster"');
    expect(workerSrc).not.toContain('jobPayload.eventId,\n          hfToken,\n          13500,');
  });
});

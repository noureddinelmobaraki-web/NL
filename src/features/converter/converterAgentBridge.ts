/**
 * AI Agent Bridge for /converter.
 * Routes structured natural-language commands through `streamStudioChat`
 * (`model: 'nemotron-3-ultra-550b'`, `thinkingMode: 'off'`, `personaMode: false`, `temperature: 0.1`)
 * and routes custom FFmpeg pipelines through `requestAiConversionPlan` + `sanitizeFfmpegArgs`.
 * Zero file bytes ever leave the browser.
 */

import { streamStudioChat } from '../chat/chatClient';
import type { ChatMessage } from '../chat/chatTypes';
import type { ConvertAiPlan, ConverterQueueItem } from './converter.types';
import { requestAiConversionPlan } from './converterAiClient';
import { sanitizeFfmpegArgs } from './ffmpegSanitizer';
import {
  buildFullConverterAgentPrompt,
  parseAndValidateAgentAction,
  type ConverterAgentAction,
  type ConverterAgentRuntimeState,
} from './agent/converterAgentContext';

export interface RunConverterAgentCommandParams {
  command: string;
  state: ConverterAgentRuntimeState;
  adminEmail?: string | null;
  signal?: AbortSignal;
  onStreamPreview?: (partialText: string) => void;
}

export async function runConverterAgentCommand(
  params: RunConverterAgentCommandParams
): Promise<ConverterAgentAction> {
  const { systemPrompt, userMessage } = buildFullConverterAgentPrompt(
    params.command,
    params.state
  );

  const syntheticMessages: ChatMessage[] = [
    {
      id: `conv-agent-${Date.now()}`,
      role: 'user',
      content: userMessage,
      createdAt: Date.now(),
    },
  ];

  const streamResult = await streamStudioChat({
    model: 'nemotron-3-ultra-550b',
    thinkingMode: 'off',
    personaMode: false,
    temperature: 0.1,
    systemPrompt,
    messages: syntheticMessages,
    adminEmail: params.adminEmail ?? undefined,
    signal: params.signal,
    callbacks: {
      onToken: (content) => {
        params.onStreamPreview?.(content);
      },
    },
  });

  return parseAndValidateAgentAction(streamResult.content);
}

export async function resolveCustomFfmpegPlan(
  instruction: string,
  queue: ConverterQueueItem[],
  signal?: AbortSignal
): Promise<ConvertAiPlan> {
  const plan = await requestAiConversionPlan(instruction, queue, signal);
  if (plan.engine === 'ffmpeg' && Array.isArray(plan.ffmpegArgs)) {
    plan.ffmpegArgs = sanitizeFfmpegArgs(plan.ffmpegArgs);
  }
  return plan;
}

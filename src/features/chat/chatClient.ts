/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Stateless client for NL `Chat` Studio:
 * - Streaming SSE completions via `POST /studio/chat` (NVIDIA NIM, Groq, Workers AI)
 * - In-chat image intent detection & multi-turn editing via `/studio/text-assist` + `/studio/image`
 * - Client-side image compression and safe text/subtitle attachment reading
 */

import { generateStudioImage } from '../aiImages/aiImagesClient';
import type { AiImageTierId } from '../aiImages/aiImagesTypes';
import { runStudioTextAssist } from '../studioAssist/textAssistClient';
import { WORKER_STUDIO_BASE } from '../../config/studioWorker';
import {
  ALLOWED_TEXT_ATTACHMENT_EXTS,
  CHAT_IMAGE_ASPECTS,
  type ChatAttachment,
  type ChatGeneratedImage,
  type ChatImageAspectOption,
  type ChatImageTierOption,
  type ChatMessage,
  type ChatModelFailoverInfo,
  type ChatModelId,
  type ChatThinkingMode,
  type RaceThoughtStream,
} from './chatTypes';

export interface StreamChatCallbacks {
  onModelResolved?: (modelId: string) => void;
  onToken?: (content: string, reasoning: string) => void;
  onRaceThoughtsUpdate?: (
    thoughts: RaceThoughtStream[],
    winningSlotIndex?: number,
    winningProvider?: string,
  ) => void;
  onModelFailover?: (info: ChatModelFailoverInfo) => void;
}

export interface StreamChatResult {
  content: string;
  reasoning: string;
  modelUsed: string;
  raceThoughts?: RaceThoughtStream[];
  winningSlotIndex?: number;
  winningProvider?: string;
  modelFailover?: ChatModelFailoverInfo;
}

interface ThinkParserState {
  inThink: boolean;
  carry: string;
}

const THINK_OPEN = '<think>';
const THINK_CLOSE = '</think>';

function longestPartialSuffix(text: string, tag: string): number {
  const maxCheck = Math.min(text.length, tag.length - 1);
  for (let len = maxCheck; len >= 1; len--) {
    if (text.endsWith(tag.slice(0, len))) return len;
  }
  return 0;
}

/**
 * Splits streaming text chunks that may contain `<think>...</think>` blocks into
 * clean visible content and reasoning deltas without breaking across chunk boundaries.
 */
function consumeThinkChunk(
  chunk: string,
  state: ThinkParserState,
): { visibleDelta: string; reasoningDelta: string } {
  let buf = state.carry + chunk;
  state.carry = '';
  let visibleDelta = '';
  let reasoningDelta = '';

  while (buf.length > 0) {
    if (!state.inThink) {
      const openIdx = buf.indexOf(THINK_OPEN);
      if (openIdx === -1) {
        const tailLen = longestPartialSuffix(buf, THINK_OPEN);
        visibleDelta += buf.slice(0, buf.length - tailLen);
        state.carry = buf.slice(buf.length - tailLen);
        break;
      }
      visibleDelta += buf.slice(0, openIdx);
      buf = buf.slice(openIdx + THINK_OPEN.length);
      state.inThink = true;
    } else {
      const closeIdx = buf.indexOf(THINK_CLOSE);
      if (closeIdx === -1) {
        const tailLen = longestPartialSuffix(buf, THINK_CLOSE);
        reasoningDelta += buf.slice(0, buf.length - tailLen);
        state.carry = buf.slice(buf.length - tailLen);
        break;
      }
      reasoningDelta += buf.slice(0, closeIdx);
      buf = buf.slice(closeIdx + THINK_CLOSE.length);
      state.inThink = false;
    }
  }

  return { visibleDelta, reasoningDelta };
}

type ApiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface ApiChatMessage {
  role: 'user' | 'assistant';
  content: string | ApiContentPart[];
}

export function buildApiMessagesPayload(messages: ChatMessage[]): ApiChatMessage[] {
  const out: ApiChatMessage[] = [];
  for (const msg of messages) {
    if (msg.error && !msg.content.trim()) continue;
    const textPieces: string[] = [];
    if (msg.content.trim()) textPieces.push(msg.content.trim());

    if (msg.attachments?.length) {
      for (const att of msg.attachments) {
        if (att.kind === 'text' && att.textContent?.trim()) {
          textPieces.push(`\n\n[File: ${att.name}]\n${att.textContent.slice(0, 50000)}`);
        }
      }
    }

    if (msg.generatedImages?.length && msg.role === 'assistant') {
      const imgSummary = msg.generatedImages
        .map((img) => `[Generated image: ${img.enhancedPrompt || img.prompt}]`)
        .join('\n');
      textPieces.push(imgSummary);
    }

    const combinedText = textPieces.join('\n').trim();
    const imageAtts = (msg.attachments || []).filter(
      (att) => att.kind === 'image' && typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:image/'),
    );

    if (msg.role === 'user' && imageAtts.length > 0) {
      const parts: ApiContentPart[] = [];
      parts.push({ type: 'text', text: combinedText || 'حلّل هذه الصورة بالتفصيل.' });
      for (const img of imageAtts.slice(0, 4)) {
        if (img.dataUrl) {
          parts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
        }
      }
      out.push({ role: 'user', content: parts });
    } else if (combinedText) {
      out.push({ role: msg.role, content: combinedText });
    }
  }
  return out;
}

export async function streamStudioChat(params: {
  messages: ChatMessage[];
  model: ChatModelId;
  thinkingMode?: ChatThinkingMode;
  systemPrompt?: string;
  personaMode?: boolean;
  adminEmail?: string;
  temperature?: number;
  signal?: AbortSignal;
  callbacks?: StreamChatCallbacks;
}): Promise<StreamChatResult> {
  const apiMessages = buildApiMessagesPayload(params.messages);
  if (apiMessages.length === 0) {
    throw new Error('يرجى كتابة رسالة أو إرفاق ملف قبل الإرسال.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.adminEmail?.trim()) {
    headers['X-NL-Admin-Email'] = params.adminEmail.trim();
  }

  const res = await fetch(`${WORKER_STUDIO_BASE}/studio/chat`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: params.model,
      thinkingMode: params.thinkingMode || 'off',
      messages: apiMessages,
      systemPrompt: params.systemPrompt?.trim() || undefined,
      ...(params.personaMode === false ? { personaMode: false } : {}),
      stream: true,
      temperature: typeof params.temperature === 'number' ? params.temperature : 0.6,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    throw new Error('أعد المحاولة لاحقاً');
  }

  let resolvedModel = (res.headers.get('X-Chat-Model') || params.model).trim();
  params.callbacks?.onModelResolved?.(resolvedModel);

  const contentType = (res.headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
    };
    const msg = data?.choices?.[0]?.message;
    const rawContent = String(msg?.content || '');
    const thinkState: ThinkParserState = { inThink: false, carry: '' };
    const parsed = consumeThinkChunk(rawContent, thinkState);
    const content = (parsed.visibleDelta + (thinkState.inThink ? '' : thinkState.carry)).trim();
    const reasoning = (
      String(msg?.reasoning_content || '') +
      parsed.reasoningDelta +
      (thinkState.inThink ? thinkState.carry : '')
    ).trim();
    params.callbacks?.onToken?.(content, reasoning);
    return { content, reasoning, modelUsed: resolvedModel };
  }

  if (!res.body) {
    throw new Error('أعد المحاولة لاحقاً');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const thinkState: ThinkParserState = { inThink: false, carry: '' };
  let buffer = '';
  let content = '';
  let reasoning = '';
  const raceThoughtsMap = new Map<number, RaceThoughtStream>();
  let winningSlotIndex: number | undefined;
  let winningProvider: string | undefined;
  let modelFailover: ChatModelFailoverInfo | undefined;
  let streamErrorMessage: string | null = null;

  const snapshotRaceThoughts = (): RaceThoughtStream[] =>
    Array.from(raceThoughtsMap.values())
      .sort((a, b) => a.slotIndex - b.slotIndex)
      .map((item) => ({
        ...item,
        isWinner: winningSlotIndex !== undefined ? item.slotIndex === winningSlotIndex : undefined,
      }));

  const processEventLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const dataStr = trimmed.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') return;

    try {
      const parsed = JSON.parse(dataStr) as {
        type?: string;
        slotIndex?: number;
        provider?: string;
        model?: string;
        unifiedModelId?: string;
        fromModel?: string;
        toModel?: string;
        delta?: string;
        message?: string;
        detail?: string;
        choices?: Array<{
          delta?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null };
          message?: { content?: string | null; reasoning_content?: string | null };
        }>;
      };

      if (parsed.type === 'race_thought') {
        const slotIndex = typeof parsed.slotIndex === 'number' ? parsed.slotIndex : 0;
        const deltaText = typeof parsed.delta === 'string' ? parsed.delta : '';
        if (!deltaText) return;
        const existing = raceThoughtsMap.get(slotIndex);
        if (existing) {
          existing.text += deltaText;
          if (parsed.provider && !existing.provider) existing.provider = parsed.provider;
        } else {
          raceThoughtsMap.set(slotIndex, {
            slotIndex,
            model: parsed.model || resolvedModel,
            text: deltaText,
            ...(parsed.provider ? { provider: parsed.provider } : {}),
          });
        }
        params.callbacks?.onRaceThoughtsUpdate?.(
          snapshotRaceThoughts(),
          winningSlotIndex,
          winningProvider,
        );
        return;
      }

      if (parsed.type === 'race_winner') {
        if (typeof parsed.slotIndex === 'number') {
          winningSlotIndex = parsed.slotIndex;
        }
        if (typeof parsed.unifiedModelId === 'string' && parsed.unifiedModelId.trim()) {
          resolvedModel = parsed.unifiedModelId.trim();
          params.callbacks?.onModelResolved?.(resolvedModel);
        }
        if (typeof parsed.provider === 'string' && parsed.provider.trim()) {
          winningProvider = parsed.provider.trim();
        }
        if (raceThoughtsMap.size > 0) {
          params.callbacks?.onRaceThoughtsUpdate?.(
            snapshotRaceThoughts(),
            winningSlotIndex,
            winningProvider,
          );
        }
        return;
      }

      if (parsed.type === 'model_failover') {
        if (parsed.fromModel && parsed.toModel) {
          modelFailover = { fromModel: parsed.fromModel, toModel: parsed.toModel };
          resolvedModel = parsed.toModel;
          params.callbacks?.onModelResolved?.(resolvedModel);
          params.callbacks?.onModelFailover?.(modelFailover);
        }
        return;
      }

      if (parsed.type === 'done') {
        if (typeof parsed.unifiedModelId === 'string' && parsed.unifiedModelId.trim()) {
          resolvedModel = parsed.unifiedModelId.trim();
          params.callbacks?.onModelResolved?.(resolvedModel);
        }
        return;
      }

      if (parsed.type === 'error') {
        const baseMsg = parsed.message || 'أعد المحاولة لاحقاً';
        streamErrorMessage = parsed.detail ? `${baseMsg} (${parsed.detail})` : baseMsg;
        return;
      }

      if (parsed.type === 'delta' && typeof parsed.delta === 'string' && parsed.delta) {
        const split = consumeThinkChunk(parsed.delta, thinkState);
        content += split.visibleDelta;
        reasoning += split.reasoningDelta;
        params.callbacks?.onToken?.(content, reasoning);
        return;
      }

      const delta = parsed?.choices?.[0]?.delta ?? parsed?.choices?.[0]?.message;
      if (!delta) return;

      const reasonChunk =
        (typeof delta.reasoning_content === 'string' ? delta.reasoning_content : '') +
        (typeof (delta as { reasoning?: string | null }).reasoning === 'string'
          ? (delta as { reasoning?: string | null }).reasoning || ''
          : '');
      if (reasonChunk) {
        reasoning += reasonChunk;
      }
      if (typeof delta.content === 'string' && delta.content) {
        const split = consumeThinkChunk(delta.content, thinkState);
        content += split.visibleDelta;
        reasoning += split.reasoningDelta;
      }
      params.callbacks?.onToken?.(content, reasoning);
    } catch {
      // Ignore malformed SSE partial frames
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      processEventLine(line);
    }
  }

  if (buffer.trim()) {
    processEventLine(buffer);
  }

  if (thinkState.carry) {
    if (thinkState.inThink) reasoning += thinkState.carry;
    else content += thinkState.carry;
    params.callbacks?.onToken?.(content, reasoning);
  }

  if (streamErrorMessage && !content.trim()) {
    throw new Error(streamErrorMessage);
  }

  const finalThoughts = raceThoughtsMap.size > 0 ? snapshotRaceThoughts() : undefined;
  if (!reasoning.trim() && finalThoughts && winningSlotIndex !== undefined) {
    const winThought = finalThoughts.find((t) => t.slotIndex === winningSlotIndex);
    if (winThought?.text.trim()) {
      reasoning = winThought.text.trim();
    }
  }

  return {
    content: content.trim(),
    reasoning: reasoning.trim(),
    modelUsed: resolvedModel,
    raceThoughts: finalThoughts,
    winningSlotIndex,
    winningProvider,
    modelFailover,
  };
}

export interface DetectedImageIntent {
  shouldGenerateImage: boolean;
  isEdit: boolean;
}

const IMAGE_CREATE_RE =
  /(?:^|\s)(?:ارسم|أرسم|أنشئ\s+صورة|انشئ\s+صورة|اصنع\s+صورة|ولّد\s+صورة|ولد\s+صورة|صمّم\s+(?:صورة|غلاف|بوستر|شعار)|صمم\s+(?:صورة|غلاف|بوستر|شعار)|تخيّل\s+صورة|تخيل\s+صورة|generate\s+(?:an?\s+)?image|create\s+(?:an?\s+)?image|draw\s+(?:me\s+)?|paint\s+(?:me\s+)?|make\s+(?:an?\s+)?(?:image|picture|photo|artwork|cover)|render\s+(?:an?\s+)?image)(?=\s|$|[.!؟?,])/i;

const IMAGE_EDIT_RE =
  /(?:عدّل\s+الصورة|عدل\s+الصورة|عدّلها|اجعلها|اجعله|غيّر\s+(?:الألوان|الالوان|الخلفية|الإضاءة|الاضاءة|السماء|الوقت)|غير\s+(?:الألوان|الالوان|الخلفية|الإضاءة|الاضاءة)|أضف\s+(?:مطر|ضباب|إضاءة|تأثير)|edit\s+(?:the\s+|this\s+)?image|change\s+(?:the\s+)?(?:background|colors?|lighting|style|sky)|make\s+it\s+(?:night|dark|black\s+and\s+white|monochrome|noir|brighter)|turn\s+it\s+(?:into|to))/i;

const TEXT_QUESTION_ONLY_RE =
  /(?:اشرح|اكتب\s+كود|برمج|ترجم|صحّح|لخّص|استخرج\s+النص|اقرأ\s+النص|\b(?:ocr|explain|code|debug|summarize|translate)\b)/i;

export function detectImageIntent(
  promptText: string,
  options: {
    imageModeEnabled: boolean;
    editingTargetImage: ChatGeneratedImage | null;
    hasPriorGeneratedImage: boolean;
    hasAttachedImage: boolean;
  },
): DetectedImageIntent {
  if (options.editingTargetImage) {
    return { shouldGenerateImage: true, isEdit: true };
  }
  if (options.imageModeEnabled) {
    return {
      shouldGenerateImage: true,
      isEdit: options.hasAttachedImage || (options.hasPriorGeneratedImage && IMAGE_EDIT_RE.test(promptText)),
    };
  }
  const clean = promptText.trim();
  if (!clean) return { shouldGenerateImage: false, isEdit: false };

  if (options.hasAttachedImage && !IMAGE_EDIT_RE.test(clean)) {
    return { shouldGenerateImage: false, isEdit: false };
  }
  if (TEXT_QUESTION_ONLY_RE.test(clean) && !IMAGE_CREATE_RE.test(clean)) {
    return { shouldGenerateImage: false, isEdit: false };
  }
  if (IMAGE_CREATE_RE.test(clean)) {
    return { shouldGenerateImage: true, isEdit: false };
  }
  if ((options.hasPriorGeneratedImage || options.hasAttachedImage) && IMAGE_EDIT_RE.test(clean)) {
    return { shouldGenerateImage: true, isEdit: true };
  }
  return { shouldGenerateImage: false, isEdit: false };
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const mime = blob.type || 'image/png';
  return `data:${mime};base64,${btoa(binary)}`;
}

export function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = /data:([^;]+);base64/i.exec(header || '');
  const mime = mimeMatch?.[1] || 'image/png';
  const binary = atob(base64 || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}

export async function orchestrateInChatImage(params: {
  prompt: string;
  aspectId: ChatImageAspectOption['id'];
  tierId: ChatImageTierOption['id'];
  sourceImageDataUrl?: string;
  previousPrompt?: string;
  signal?: AbortSignal;
}): Promise<ChatGeneratedImage> {
  const aspect = CHAT_IMAGE_ASPECTS.find((a) => a.id === params.aspectId) ?? CHAT_IMAGE_ASPECTS[0];
  const isEdit = Boolean(params.sourceImageDataUrl);

  const assistInput =
    isEdit && params.previousPrompt
      ? `Previous image prompt: ${params.previousPrompt}\nRequested edit: ${params.prompt}`
      : params.prompt;

  let enhancedPrompt = params.prompt.trim();
  try {
    const assist = await runStudioTextAssist({
      action: 'enhance_image_prompt',
      text: assistInput,
      quality: 'fast',
      signal: params.signal,
    });
    if (assist.text) {
      enhancedPrompt = assist.text;
    }
  } catch {
    // Keep user prompt directly if enhancer is rate-limited
  }

  const effectiveTier: AiImageTierId = isEdit ? 'edit_multi_ultra' : params.tierId;
  const cleanRefBase64 = params.sourceImageDataUrl
    ? params.sourceImageDataUrl.replace(/^data:[^;]+;base64,/, '').trim()
    : '';

  const fastSteps = isEdit ? 16 : params.tierId === 'instant' ? 4 : 18;

  let result;
  try {
    result = await generateStudioImage({
      prompt: enhancedPrompt,
      tier: effectiveTier,
      width: aspect.width,
      height: aspect.height,
      steps: fastSteps,
      enhancePrompt: false,
      ...(isEdit && cleanRefBase64 ? { referenceImages: [cleanRefBase64] } : {}),
      signal: params.signal,
    });
  } catch (primaryErr) {
    if (params.signal?.aborted) throw primaryErr;
    // Automatic resilient fallback to ultra-fast Cloudflare flux-1-schnell so in-chat image creation never fails
    result = await generateStudioImage({
      prompt: enhancedPrompt,
      tier: 'instant',
      width: aspect.width,
      height: aspect.height,
      steps: 4,
      enhancePrompt: false,
      signal: params.signal,
    });
  }

  const dataUrl = await blobToDataUrl(result.blob);
  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    dataUrl,
    prompt: params.prompt.trim(),
    enhancedPrompt,
    aspectId: aspect.id,
    width: aspect.width,
    height: aspect.height,
    seed: result.seed,
    tierId: result.usedTier,
    isEdit,
  };
}

export async function readAttachmentFile(file: File): Promise<ChatAttachment> {
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const lowerName = file.name.toLowerCase();

  if (file.type.startsWith('image/')) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1400;
          let w = img.naturalWidth || img.width || 1024;
          let h = img.naturalHeight || img.height || 1024;
          if (w > maxDim || h > maxDim) {
            const scale = maxDim / Math.max(w, h);
            w = Math.max(64, Math.round(w * scale));
            h = Math.max(64, Math.round(h * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            reject(new Error('CANVAS_UNAVAILABLE'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.88);
          URL.revokeObjectURL(url);
          resolve(compressed);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('تعذر قراءة ملف الصورة المختار.'));
      };
      img.src = url;
    });

    return {
      id,
      kind: 'image',
      name: file.name,
      mimeType: 'image/jpeg',
      size: file.size,
      dataUrl,
    };
  }

  const hasAllowedExt = ALLOWED_TEXT_ATTACHMENT_EXTS.some((ext) => lowerName.endsWith(ext));
  if (hasAllowedExt || file.type.startsWith('text/')) {
    const textContent = (await file.text()).slice(0, 60000);
    return {
      id,
      kind: 'text',
      name: file.name,
      mimeType: file.type || 'text/plain',
      size: file.size,
      textContent,
    };
  }

  throw new Error('نوع الملف غير مدعوم. يمكنك إرفاق صور أو ملفات نصية وبرمجية (.txt, .md, .json, .ts, .py, .srt, .lrc).');
}

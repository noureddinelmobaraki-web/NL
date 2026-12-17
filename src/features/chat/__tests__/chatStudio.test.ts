/**
 * @vitest-environment jsdom
 */
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROOTS } from '../../../components/launcher/graph.config';
import { LAUNCHER } from '../../../components/launcher/launcher.config';
import { PAGE_META, buildNotchDestinations } from '../../../components/notch/notch.constants';
import { buildNlUrl, parseNlLocation } from '../../../utils/nlRouter';
import { detectImageIntent, orchestrateInChatImage, streamStudioChat } from '../chatClient';
import {
  addMemoryItem,
  formatMemoriesForSystemPrompt,
  loadMemoryState,
} from '../chatMemory';
import {
  BUILTIN_CHAT_SKILLS,
  composeEffectiveSystemPrompt,
  extractMentionedSkills,
} from '../chatSkills';
import {
  clearAllConversations,
  deriveConversationTitle,
  exportConversationToMarkdown,
  groupConversationsByDate,
  loadAllConversations,
  loadDefaultThinkingMode,
  saveConversation,
  saveDefaultThinkingMode,
} from '../chatStorage';
import {
  CHAT_MODELS,
  normalizeChatModelId,
  type ChatConversation,
  type ChatModelFailoverInfo,
  type RaceThoughtStream,
} from '../chatTypes';
import { MarkdownRenderer } from '../components/MarkdownRenderer';

describe('NL Chat Studio — Routing, Registry, Streaming, Image Orchestration & Local Storage', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('routes /NL/chat and legacy query views (?view=chat, ?view=ai-chat, ?chat=1)', () => {
    const chatUrl = buildNlUrl({ page: 'chat' });
    expect(chatUrl).toMatch(/\/chat$/);
    expect(parseNlLocation({ pathname: chatUrl, search: '', hash: '' }).page).toBe('chat');
    expect(parseNlLocation({ pathname: '/', search: '?view=chat', hash: '' }).page).toBe('chat');
    expect(parseNlLocation({ pathname: '/', search: '?view=ai-chat', hash: '' }).page).toBe('chat');
    expect(parseNlLocation({ pathname: '/', search: '?chat=1', hash: '' }).page).toBe('chat');
  });

  it('registers Chat under Entertainment -> Tools and Dynamic Island destinations', () => {
    const entGraph = ROOTS.find((r) => r.id === 'ent');
    const toolsGraph = entGraph?.children?.find((b) => b.id === 'tools');
    const chatNode = toolsGraph?.children?.find((c) => c.id === 'chat');
    expect(chatNode).toBeTruthy();
    expect(chatNode?.action).toEqual({ kind: 'open', handler: 'openChat' });

    const entConfig = LAUNCHER.find((c) => c.id === 'ent');
    const toolsConfig =
      entConfig && entConfig.kind === 'two-level'
        ? entConfig.branches.find((b) => b.id === 'tools')
        : undefined;
    expect(toolsConfig?.items.some((i) => i.id === 'chat')).toBe(true);

    expect(PAGE_META.chat.accent).toBe('#ffffff');
    const noop = () => {};
    const dests = buildNotchDestinations({
      pageKey: 'chat',
      goHome: noop,
      goto: () => noop,
      isGamesOpen: false,
      openGames: noop,
      closeGames: noop,
      isMoviesOpen: false,
      openMovies: noop,
      closeMovies: noop,
      isTvOpen: false,
      openTv: noop,
      closeTv: noop,
      isRetroOpen: false,
      openRetro: noop,
      closeRetro: noop,
      isXpOpen: false,
      openXp: noop,
      closeXp: noop,
      isMusicOpen: false,
      openMusic: noop,
      closeMusic: noop,
      isAccountsOpen: false,
      openAccounts: noop,
      closeAccounts: noop,
      isLiquidGlassOpen: false,
      liquidGlassMode: 'orbs',
      openLiquidGlass: noop,
      closeLiquidGlass: noop,
      isChatOpen: true,
      openChat: noop,
      closeChat: noop,
    });
    const chatDest = dests.find((d) => d.id === 'chat');
    expect(chatDest?.href).toMatch(/\/chat$/);
    expect(chatDest?.isActive).toBe(true);
  });

  it('exposes all 13 deduplicated unified models and maps legacy model IDs seamlessly', () => {
    const ids = CHAT_MODELS.map((m) => m.id);
    expect(ids).toEqual([
      'auto',
      'nemotron-3-ultra-550b',
      'deepseek-v4-flash',
      'gemini-3.8-flash',
      'gemma-4-31b',
      'glm-flash',
      'kimi-k2-pro',
      'gpt-oss-120b',
      'qwen-3.8',
      'llama-4-scout',
      'llama-3.3-70b',
      'mistral-large',
      'nemotron-vl-vision',
    ]);
    expect(normalizeChatModelId('gemini:gemini-3.8-flash')).toBe('gemini-3.8-flash');
    expect(normalizeChatModelId('gemini-4-hydrogen')).toBe('gemini-3.8-flash');
    expect(normalizeChatModelId('groq:qwen/qwen3.8-27b')).toBe('qwen-3.8');
    expect(normalizeChatModelId('nvidia/nemotron-3.5-parse')).toBe('nemotron-vl-vision');
    expect(normalizeChatModelId('unknown-model-xyz')).toBe('auto');
  });

  it('accurately detects image creation and conversational follow-up edit intents', () => {
    expect(
      detectImageIntent('ارسم لي مدينة عربية مستقبلية ليلاً', {
        imageModeEnabled: false,
        editingTargetImage: null,
        hasPriorGeneratedImage: false,
        hasAttachedImage: false,
      }),
    ).toEqual({ shouldGenerateImage: true, isEdit: false });

    expect(
      detectImageIntent('اجعلها في الليل بألوان أبيض وأسود', {
        imageModeEnabled: false,
        editingTargetImage: null,
        hasPriorGeneratedImage: true,
        hasAttachedImage: false,
      }),
    ).toEqual({ shouldGenerateImage: true, isEdit: true });

    expect(
      detectImageIntent('اشرح لي كيفية عمل React Hooks', {
        imageModeEnabled: false,
        editingTargetImage: null,
        hasPriorGeneratedImage: true,
        hasAttachedImage: false,
      }),
    ).toEqual({ shouldGenerateImage: false, isEdit: false });
  });

  it('parses SSE streaming responses including <think> reasoning tags and X-Chat-Model', async () => {
    const encoder = new TextEncoder();
    const sseChunks = [
      'data: {"choices":[{"delta":{"reasoning_content":"Step 1: "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"<think>check edge</think>مرحباً "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"بك!"}}]}\n\n',
      'data: [DONE]\n\n',
    ];

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of sseChunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'X-Chat-Model': 'mistralai/mistral-large-4-1t-a52b',
        },
      }),
    );

    let lastVisible = '';
    let lastReasoning = '';
    const result = await streamStudioChat({
      model: 'auto',
      messages: [{ id: 'u1', role: 'user', content: 'مرحبا', createdAt: 1 }],
      callbacks: {
        onToken: (c, r) => {
          lastVisible = c;
          lastReasoning = r;
        },
      },
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.modelUsed).toBe('mistralai/mistral-large-4-1t-a52b');
    expect(result.content).toBe('مرحباً بك!');
    expect(result.reasoning).toBe('Step 1: check edge');
    expect(lastVisible).toBe('مرحباً بك!');
    expect(lastReasoning).toBe('Step 1: check edge');
  });

  it('orchestrates in-chat image generation and multi-turn editing via /studio/text-assist + /studio/image', async () => {
    const fakePngBytes = new Uint8Array(128).fill(7);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch');
    fetchSpy.mockClear();
    fetchSpy
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, action: 'enhance_image_prompt', text: 'Noir car in rain night lighting' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(fakePngBytes, {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'X-Studio-Image-Tier': 'edit_multi_ultra',
            'X-Image-Seed': '4242',
          },
        }),
      );

    const img = await orchestrateInChatImage({
      prompt: 'اجعلها بالليل تحت المطر',
      aspectId: '16:9',
      tierId: 'nextgen_ultra',
      sourceImageDataUrl: 'data:image/png;base64,AAAA',
      previousPrompt: 'Classic black car',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/studio/text-assist');
    expect(String(fetchSpy.mock.calls[1][0])).toContain('/studio/image');
    const secondBody = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body || '{}')) as {
      tier?: string;
      referenceImages?: string[];
    };
    expect(secondBody.tier).toBe('edit_multi_ultra');
    expect(secondBody.referenceImages).toEqual(['AAAA']);
    expect(img.seed).toBe(4242);
    expect(img.isEdit).toBe(true);
    expect(img.dataUrl).toMatch(/^data:/);
  });

  it('persists conversations strictly in local browser storage, groups by date, and exports Markdown', async () => {
    const now = new Date('2026-11-29T15:00:00Z').getTime();
    const convToday: ChatConversation = {
      id: 'c_today',
      title: deriveConversationTitle('اختبار محادثة اليوم'),
      createdAt: now - 1000,
      updatedAt: now - 500,
      modelId: 'auto',
      systemPrompt: '',
      messages: [
        { id: 'm1', role: 'user', content: 'مرحبا', createdAt: now - 900 },
        { id: 'm2', role: 'assistant', content: 'أهلاً بك', modelUsed: 'auto', createdAt: now - 500 },
      ],
    };

    await saveConversation(convToday);
    const loaded = await loadAllConversations();
    expect(loaded.length).toBe(1);
    expect(loaded[0].id).toBe('c_today');

    const groups = groupConversationsByDate(
      [
        convToday,
        { ...convToday, id: 'c_older', updatedAt: now - 12 * 24 * 60 * 60 * 1000 },
      ],
      now,
    );
    expect(groups.map((g) => g.key)).toEqual(['today', 'older']);

    const md = exportConversationToMarkdown(convToday);
    expect(md).toContain('# اختبار محادثة اليوم');
    expect(md).toContain('أهلاً بك');

    await clearAllConversations();
    expect((await loadAllConversations()).length).toBe(0);
  });

  it('renders Markdown safely without injecting raw HTML or javascript: links', () => {
    const html = renderToStaticMarkup(
      createElement(MarkdownRenderer, {
        content:
          '# Title\n\n[Bad](javascript:alert(1)) and [Good](https://example.com)\n\n```ts\nconst x = 1;\n```',
      }),
    );
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('Bad)');
    expect(html).toContain('href="https://example.com/"');
    expect(html).toContain('const');
  });

  it('supports built-in Skills, @skill mentions, Persistent Memory, Thinking Mode, and Worker HF Vault sync', () => {
    expect(BUILTIN_CHAT_SKILLS.length).toBeGreaterThanOrEqual(6);
    const { matchedSkills, cleanedPrompt } = extractMentionedSkills(
      'ساعدني في @engineer لكتابة اختبار سريع',
      [...BUILTIN_CHAT_SKILLS],
    );
    expect(matchedSkills.length).toBe(1);
    expect(matchedSkills[0].slug).toBe('engineer');
    expect(cleanedPrompt).not.toContain('@engineer');

    const initialMem = loadMemoryState();
    addMemoryItem(initialMem, 'أفضّل الردود المختصرة بالعربية', 'preference');
    const memState = loadMemoryState();
    expect(memState.enabled).toBe(true);
    expect(memState.items.length).toBe(1);

    const memBlock = formatMemoriesForSystemPrompt(memState);
    expect(memBlock).toContain('أفضّل الردود المختصرة بالعربية');

    const composed = composeEffectiveSystemPrompt({
      baseSystemPrompt: 'قاعدة أساسية',
      activeSkills: [BUILTIN_CHAT_SKILLS[0]],
      memoryBlock: memBlock,
    });
    expect(composed).toContain('قاعدة أساسية');
    expect(composed).toContain('أفضّل الردود المختصرة بالعربية');

    expect(loadDefaultThinkingMode()).toBe('off');
    saveDefaultThinkingMode('deep');
    expect(loadDefaultThinkingMode()).toBe('deep');

    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');
    expect(workerSrc).toContain('/studio/vault/chat');
    expect(workerSrc).toContain('gemini:gemini-3.8-flash');
    expect(workerSrc).toContain('deriveSafeVaultUserKey');
  });

  it('streams multi-provider race_thought, race_winner, model_failover, and enforces zero-leakage errors', async () => {
    const encoder = new TextEncoder();
    const sseEvents = [
      'data: {"type":"race_thought","slotIndex":0,"model":"nemotron-3-ultra-550b","delta":"Thinking A..."}\n\n',
      'data: {"type":"race_thought","slotIndex":1,"model":"nemotron-3-ultra-550b","delta":"Thinking B..."}\n\n',
      'data: {"type":"model_failover","fromModel":"nemotron-3-ultra-550b","toModel":"gemini-3.8-flash"}\n\n',
      'data: {"type":"race_winner","slotIndex":1,"unifiedModelId":"gemini-3.8-flash"}\n\n',
      'data: {"type":"delta","delta":"السلام الصات! ","unifiedModelId":"gemini-3.8-flash"}\n\n',
      'data: {"type":"delta","delta":"مرحباً بك ف NL.","unifiedModelId":"gemini-3.8-flash"}\n\n',
      'data: {"type":"done","unifiedModelId":"gemini-3.8-flash"}\n\n',
      'data: [DONE]\n\n',
    ];

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of sseEvents) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream',
          'X-Chat-Model': 'nemotron-3-ultra-550b',
        },
      }),
    );

    let capturedThoughts: RaceThoughtStream[] = [];
    let capturedWinner: number | undefined;
    let capturedFailover: ChatModelFailoverInfo | undefined;

    const result = await streamStudioChat({
      model: 'nemotron-3-ultra-550b',
      messages: [{ id: 'u1', role: 'user', content: 'واش الصات؟', createdAt: 1 }],
      callbacks: {
        onRaceThoughtsUpdate: (thoughts, winner) => {
          capturedThoughts = thoughts;
          capturedWinner = winner;
        },
        onModelFailover: (info) => {
          capturedFailover = info;
        },
      },
    });

    expect(result.content).toBe('السلام الصات! مرحباً بك ف NL.');
    expect(result.modelUsed).toBe('gemini-3.8-flash');
    expect(capturedThoughts).toHaveLength(2);
    expect(capturedWinner).toBe(1);
    expect(capturedThoughts[1].isWinner).toBe(true);
    expect(capturedThoughts[0].isWinner).toBe(false);
    expect(capturedThoughts[0].provider).toBeUndefined();
    expect(capturedFailover).toEqual({
      fromModel: 'nemotron-3-ultra-550b',
      toModel: 'gemini-3.8-flash',
    });

    // Zero-leakage check: HTTP 502 / 429 from worker surfaces ONLY calm Arabic retry message
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'chat_all_models_failed', detail: 'Groq 429 quota' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(
      streamStudioChat({
        model: 'auto',
        messages: [{ id: 'u2', role: 'user', content: 'test', createdAt: 2 }],
      }),
    ).rejects.toThrow('أعد المحاولة لاحقاً');
  });

  it('wires all 11 providers, parallel race abort, cooldowns, and server-side NL Persona middleware in cloudflare/worker.js', () => {
    const workerSrc = fs.readFileSync(path.resolve(process.cwd(), 'cloudflare/worker.js'), 'utf8');

    // All 11 provider endpoints & secrets
    expect(workerSrc).toContain('https://router.requesty.ai/v1/chat/completions');
    expect(workerSrc).toContain('https://openrouter.ai/api/v1/chat/completions');
    expect(workerSrc).toContain('HTTP-Referer');
    expect(workerSrc).toContain('https://api.z.ai/api/paas/v4/chat/completions');
    expect(workerSrc).toContain('https://ai-gateway.vercel.sh/v1/chat/completions');
    expect(workerSrc).toContain('https://ai-gateway.kilo.ai/api/v1/chat/completions');
    expect(workerSrc).toContain('https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions');
    expect(workerSrc).toContain('https://integrate.api.nvidia.com/v1/chat/completions');
    expect(workerSrc).toContain('https://api.groq.com/openai/v1/chat/completions');
    expect(workerSrc).toContain('https://gen.pollinations.ai/v1/chat/completions');
    expect(workerSrc).toContain('REQUESTY_API_KEY');
    expect(workerSrc).toContain('OPENROUTER_API_KEY');
    expect(workerSrc).toContain('ZAI_API_KEY');
    expect(workerSrc).toContain('VERCEL_AI_GATEWAY_KEY');
    expect(workerSrc).toContain('KILO_GATEWAY_API_KEY');
    expect(workerSrc).toContain('DASHSCOPE_API_KEY');

    // Racing engine, winner lock, abortLosers, cooldown durations, and zero-leakage
    expect(workerSrc).toContain('function handleUnifiedModelRaceStream(');
    expect(workerSrc).toContain('STUDIO_CHAT_MAX_CONCURRENT_RACERS = 3');
    expect(workerSrc).toContain('abortLosers(slotIndex)');
    expect(workerSrc).toContain('if (statusOrMs === 429) cooldownMs = 65_000');
    expect(workerSrc).toContain('else if (statusOrMs === 402 || statusOrMs === 401 || statusOrMs === 403) cooldownMs = 300_000');
    expect(workerSrc).toContain('else if (statusOrMs >= 500) cooldownMs = 20_000');
    expect(workerSrc).toContain('message: "أعد المحاولة لاحقاً"');

    // Server-side NL Persona + site knowledge middleware gated by Admin check
    expect(workerSrc).toContain('const isAdminCaller = isAuthorizedPoemAudioAdmin(request, env)');
    expect(workerSrc).toContain('const useNlPersona = !(body?.personaMode === false && isAdminCaller)');
    expect(workerSrc).toContain('const matchedSections = routeSiteKnowledgeByQuery(lastUserText, 2)');
    expect(workerSrc).toContain('[NL_SITE_CONTEXT]');
    expect(workerSrc).toContain('content: systemPrompt.trim().slice(0, 12000)');

    // Dec 2026 LLM gateway repair & upgrade assertions
    expect(workerSrc).not.toContain('models.github.ai/inference');
    expect(workerSrc).not.toContain('github-gpt-4.1-mini');
    expect(workerSrc).toContain('https://api.sambanova.ai/v1/chat/completions');
    expect(workerSrc).toContain('SAMBANOVA_API_KEY');
    expect(workerSrc).toContain('gemini-4-hydrogen');
    expect(workerSrc).toContain('z-ai/glm-5.3-flash');
    expect(workerSrc).toContain('@cf/zai-org/glm-5.3');
    expect(workerSrc).toContain('@cf/google/gemma-4-26b-a4b-it');
    expect(workerSrc).toContain('nvidia/nemotron-3-ultra-550b-a55b:free');
    expect(workerSrc).toContain('google/gemma-4-31b-it:free');
    expect(workerSrc).toContain('@cf/moonshotai/kimi-k2.6');
    expect(workerSrc).toContain('qwen/qwen4-35b-a3b');

    // Editorial Cloud Render GitHub Actions integration remains intact
    expect(workerSrc).toContain('editorialCloudGitHub: Boolean(env.GITHUB_TOKEN)');
  });
});

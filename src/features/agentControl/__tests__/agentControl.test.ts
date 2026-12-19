/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  AgentActionDispatcher,
  CINEMA_AGENT_COMMAND_EVENT,
  CLICK_CONTROL_ALLOWLIST,
  findPreferredInputTarget,
  findVisibleElement,
  isAllowedClickControlId,
  normalizeSearchText,
  readVisibleWorkspaceSnapshot,
  registerAgentMacro,
  resolveCanonicalPageTarget,
  resolveTabForPage,
  isForbiddenTarget,
  type AgentRuntimeContext,
  type CinemaAgentCommandDetail,
} from '../index';
import { buildLiveSetupPayload } from '../../call/callTypes';
import {
  AGENT_PLAYBACK_GRACE_MS,
  getAgentPlaybackGraceRemainingMs,
  markAgentInitiatedPlayback,
  resetAgentPlaybackGrace,
  scheduleGracefulMediaPlaybackEnd,
} from '../../call/callQuotaGuard';

function createMockRuntime(overrides: Partial<AgentRuntimeContext> = {}): AgentRuntimeContext {
  return {
    getCurrentPage: () => 'call',
    getIsCallOpen: () => true,
    isCallSessionActive: () => true,
    minimizeCallToFloating: vi.fn(),
    navigateTo: vi.fn(),
    openLiquidGlass: vi.fn(),
    openArt: vi.fn(),
    setArtTab: vi.fn(),
    openProfile: vi.fn(),
    returnToWelcome: vi.fn(),
    openGlobalSearch: vi.fn(),
    closeGlobalSearch: vi.fn(),
    onAgentInitiatedPlayback: vi.fn(),
    ...overrides,
  };
}

describe('NL Agent Control Engine', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    resetAgentPlaybackGrace();
  });

  it('resolves all canonical NL pages and rejects forbidden/theme targets', () => {
    expect(resolveCanonicalPageTarget('movies')?.page).toBe('cinema');
    expect(resolveCanonicalPageTarget('movies')?.cinemaTab).toBe('movies');
    expect(resolveCanonicalPageTarget('المسلسلات')?.cinemaTab).toBe('series');
    expect(resolveCanonicalPageTarget('books')?.liquidGlassMode).toBe('books');
    expect(resolveCanonicalPageTarget('audiobooks')?.liquidGlassMode).toBe('audiobooks');
    expect(resolveCanonicalPageTarget('ai_images')?.page).toBe('aiImages');
    expect(resolveCanonicalPageTarget('txt_to_audio')?.page).toBe('txtToAudio');
    expect(resolveCanonicalPageTarget('bg_re')?.page).toBe('bgRe');
    expect(resolveCanonicalPageTarget('poetry')?.page).toBe('poetry');
    expect(resolveCanonicalPageTarget('xp')?.page).toBe('xp');
    expect(resolveCanonicalPageTarget('retro')?.page).toBe('retro');
    expect(resolveCanonicalPageTarget('profile')?.page).toBe('profile');

    expect(isForbiddenTarget('set_theme')).toBe(true);
    expect(isForbiddenTarget('admin')).toBe(true);
    expect(resolveCanonicalPageTarget('set_theme')).toBeNull();
    expect(resolveCanonicalPageTarget('admin_ban')).toBeNull();
    expect(resolveTabForPage('poetry', 'القصائد')).toBe('poems');

    // Verify all 5 new pages & Arabic/English synonyms
    expect(resolveCanonicalPageTarget('ai_video')?.page).toBe('aiVideo');
    expect(resolveCanonicalPageTarget('ai-video')?.page).toBe('aiVideo');
    expect(resolveCanonicalPageTarget('فيديو')?.page).toBe('aiVideo');
    expect(resolveCanonicalPageTarget('توليد الفيديو')?.page).toBe('aiVideo');

    expect(resolveCanonicalPageTarget('voice_cloning')?.page).toBe('voiceCloning');
    expect(resolveCanonicalPageTarget('voice-cloning')?.page).toBe('voiceCloning');
    expect(resolveCanonicalPageTarget('استنساخ الصوت')?.page).toBe('voiceCloning');

    expect(resolveCanonicalPageTarget('ai_music')?.page).toBe('aiMusic');
    expect(resolveCanonicalPageTarget('ai-music')?.page).toBe('aiMusic');
    expect(resolveCanonicalPageTarget('تأليف الموسيقى')?.page).toBe('aiMusic');
    expect(resolveCanonicalPageTarget('موسيقى ذكاء اصطناعي')?.page).toBe('aiMusic');

    expect(resolveCanonicalPageTarget('ai_style_lab')?.page).toBe('aiStyleLab');
    expect(resolveCanonicalPageTarget('ai-style-lab')?.page).toBe('aiStyleLab');
    expect(resolveCanonicalPageTarget('الأزياء')?.page).toBe('aiStyleLab');
    expect(resolveCanonicalPageTarget('تبديل الوجه')?.page).toBe('aiStyleLab');
    expect(resolveCanonicalPageTarget('الملابس')?.page).toBe('aiStyleLab');

    expect(resolveCanonicalPageTarget('quran')?.page).toBe('quran');
    expect(resolveCanonicalPageTarget('القرآن')?.page).toBe('quran');
    expect(resolveCanonicalPageTarget('القرآن الكريم')?.page).toBe('quran');
    expect(resolveCanonicalPageTarget('المصحف')?.page).toBe('quran');
    expect(resolveCanonicalPageTarget('التفسير')?.page).toBe('quran');

    expect(resolveCanonicalPageTarget('manga')?.page).toBe('manga');
    expect(resolveCanonicalPageTarget('manhwa')?.page).toBe('manga');
    expect(resolveCanonicalPageTarget('مانجا')?.page).toBe('manga');
    expect(resolveCanonicalPageTarget('مانغا')?.page).toBe('manga');
    expect(resolveCanonicalPageTarget('مانهوا')?.page).toBe('manga');
    expect(resolveCanonicalPageTarget('ويب تون')?.page).toBe('manga');
    expect(resolveCanonicalPageTarget('comics')?.page).toBe('manga');

    expect(resolveCanonicalPageTarget('radio')?.page).toBe('radio');
    expect(resolveCanonicalPageTarget('live_radio')?.page).toBe('radio');
    expect(resolveCanonicalPageTarget('راديو')?.page).toBe('radio');
    expect(resolveCanonicalPageTarget('إذاعة')?.page).toBe('radio');
    expect(resolveCanonicalPageTarget('الراديو')?.page).toBe('radio');
    expect(resolveCanonicalPageTarget('محطات')?.page).toBe('radio');

    expect(isAllowedClickControlId('quran.open-mushaf')).toBe(true);
    expect(isAllowedClickControlId('quran.play-recitation')).toBe(true);
    expect(resolveTabForPage('quran', 'mushaf')).toBe('mushaf');
    expect(resolveTabForPage('aiVideo', 'upscale_vfi')).toBe('upscale_vfi');
    expect(resolveTabForPage('aiMusic', 'hum_live')).toBe('hum_live');
  });

  it('auto-minimizes active call when navigating away from /call', async () => {
    const runtime = createMockRuntime();
    const dispatcher = new AgentActionDispatcher(runtime);

    const res = await dispatcher.dispatch({ action: 'navigate', target: 'anime' });
    expect(res.ok).toBe(true);
    expect(runtime.minimizeCallToFloating).toHaveBeenCalledTimes(1);
    expect(runtime.navigateTo).toHaveBeenCalledWith('anime', undefined);
    expect(res.screenPreview).toBeDefined();
  });

  it('blocks theme changes and non-allowlisted click controls', async () => {
    const runtime = createMockRuntime();
    const dispatcher = new AgentActionDispatcher(runtime);

    const forbiddenNav = await dispatcher.dispatch({ action: 'navigate', target: 'set_theme' });
    expect(forbiddenNav.ok).toBe(false);
    expect(forbiddenNav.errorCode).toBe('FORBIDDEN_TARGET');

    const dangerousBtn = document.createElement('button');
    dangerousBtn.setAttribute('data-nl-action', 'arbitrary.delete');
    document.body.appendChild(dangerousBtn);

    const forbiddenClick = await dispatcher.dispatch({
      action: 'click_control',
      target: 'arbitrary.delete',
    });
    expect(forbiddenClick.ok).toBe(false);
    expect(forbiddenClick.errorCode).toBe('FORBIDDEN_TARGET');
  });

  it('updates React-controlled inputs and invokes allowlisted controls via macros', async () => {
    const runtime = createMockRuntime({ getCurrentPage: () => 'aiImages', getIsCallOpen: () => false });
    const dispatcher = new AgentActionDispatcher(runtime);

    const textarea = document.createElement('textarea');
    textarea.id = 'ai-images-prompt-input';
    textarea.setAttribute('data-nl-input', 'ai-images-prompt');
    const onInput = vi.fn();
    textarea.addEventListener('input', onInput);
    document.body.appendChild(textarea);

    const genBtn = document.createElement('button');
    genBtn.setAttribute('data-nl-action', 'ai-images.generate');
    const onGenClick = vi.fn();
    genBtn.addEventListener('click', onGenClick);
    document.body.appendChild(genBtn);

    registerAgentMacro({
      id: 'test_ai_prompt_and_generate',
      description: 'Test macro',
      steps: [
        { action: 'type_and_search', target: 'ai-images-prompt', query: '{{query}}', submit: false },
        { action: 'click_control', target: 'ai-images.generate' },
      ],
    });

    const res = await dispatcher.dispatch({
      action: 'run_macro',
      macro: 'test_ai_prompt_and_generate',
      query: 'Neon Sahara dusk',
    });

    expect(res.ok).toBe(true);
    expect(textarea.value).toBe('Neon Sahara dusk');
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(onGenClick).toHaveBeenCalledTimes(1);
  });

  it('maps launcher/solar aliases to welcome and enforces segment boundaries in isForbiddenTarget', async () => {
    expect(resolveCanonicalPageTarget('launcher')?.page).toBe('welcome');
    expect(resolveCanonicalPageTarget('solar')?.page).toBe('welcome');
    expect(resolveCanonicalPageTarget('المدار')?.page).toBe('welcome');
    expect(resolveCanonicalPageTarget('home')?.page).toBe('home');

    const runtime = createMockRuntime();
    const dispatcher = new AgentActionDispatcher(runtime);
    const launcherRes = await dispatcher.dispatch({ action: 'navigate', target: 'launcher' });
    expect(launcherRes.ok).toBe(true);
    expect(launcherRes.resolvedTarget).toBe('welcome');
    expect(runtime.returnToWelcome).toHaveBeenCalledTimes(1);

    // Substring non-threats must NOT false-positive
    expect(isForbiddenTarget('author')).toBe(false);
    expect(isForbiddenTarget('keyboard')).toBe(false);
    expect(isForbiddenTarget('urban')).toBe(false);

    // Real forbidden tokens (including camelCase & dotted/underscored) must still be blocked
    expect(isForbiddenTarget('admin')).toBe(true);
    expect(isForbiddenTarget('admin_panel')).toBe(true);
    expect(isForbiddenTarget('setTheme')).toBe(true);
    expect(isForbiddenTarget('delete_user')).toBe(true);
  });

  it('skips hidden desktop/mobile duplicate wrapper nodes when resolving inputs and controls', async () => {
    const hiddenWrap = document.createElement('div');
    hiddenWrap.style.display = 'none';
    const hiddenInput = document.createElement('input');
    hiddenInput.setAttribute('data-nl-input', 'anime-search');
    const hiddenBtn = document.createElement('button');
    hiddenBtn.setAttribute('data-nl-action', 'cinema.toggle-search');
    const hiddenBtnClick = vi.fn();
    hiddenBtn.addEventListener('click', hiddenBtnClick);
    hiddenWrap.append(hiddenInput, hiddenBtn);

    const visibleWrap = document.createElement('div');
    const visibleInput = document.createElement('input');
    visibleInput.setAttribute('data-nl-input', 'anime-search');
    const visibleBtn = document.createElement('button');
    visibleBtn.setAttribute('data-nl-action', 'cinema.toggle-search');
    const visibleBtnClick = vi.fn();
    visibleBtn.addEventListener('click', visibleBtnClick);
    visibleWrap.append(visibleInput, visibleBtn);

    document.body.append(hiddenWrap, visibleWrap);

    expect(findPreferredInputTarget('anime-search')).toBe(visibleInput);
    expect(findVisibleElement('[data-nl-action="cinema.toggle-search"]')).toBe(visibleBtn);

    const runtime = createMockRuntime({ getCurrentPage: () => 'anime', getIsCallOpen: () => false });
    const dispatcher = new AgentActionDispatcher(runtime);

    const typeRes = await dispatcher.dispatch({
      action: 'type_and_search',
      target: 'anime-search',
      query: 'Conan',
      submit: false,
    });
    expect(typeRes.ok).toBe(true);
    expect(hiddenInput.value).toBe('');
    expect(visibleInput.value).toBe('Conan');

    const clickRes = await dispatcher.dispatch({
      action: 'click_control',
      target: 'cinema.toggle-search',
    });
    expect(clickRes.ok).toBe(true);
    expect(hiddenBtnClick).not.toHaveBeenCalled();
    expect(visibleBtnClick).toHaveBeenCalledTimes(1);
  });

  it('reads compact visible workspace snapshots while excluding FloatingCallBubble, hidden nodes, and password inputs', () => {
    const main = document.createElement('main');
    main.innerHTML = `
      <h1>سينما NL</h1>
      <input type="text" placeholder="ابحث عن فيلم..." data-nl-input="cinema-search" />
      <input type="password" placeholder="كلمة المرور" />
      <article data-nl-card="true">Interstellar (2014)</article>
      <button type="button" data-nl-action="cinema.play-primary">مشاهدة الآن</button>
      <button type="button" style="display:none">زر مخفي</button>
      <button type="button" aria-hidden="true">مخفي للقارئ</button>
      <button type="button">تسجيل الخروج</button>
      <button type="button">حذف الحساب</button>
    `;

    const bubble = document.createElement('div');
    bubble.setAttribute('data-floating-call-bubble', 'true');
    bubble.innerHTML = `<button type="button">إنهاء المكالمة</button>`;

    document.body.append(main, bubble);

    const snap = readVisibleWorkspaceSnapshot();
    expect(snap.pageTitle).toContain('سينما NL');
    expect(snap.headings).toContain('سينما NL');
    expect(snap.inputs.length).toBe(1);
    expect(snap.inputs[0]?.inputHint).toBe('cinema-search');

    const labels = snap.items.map((it) => it.label);
    expect(labels).toContain('Interstellar (2014)');
    expect(labels).toContain('مشاهدة الآن');
    expect(labels).not.toContain('زر مخفي');
    expect(labels).not.toContain('مخفي للقارئ');
    expect(labels).not.toContain('إنهاء المكالمة');
    expect(labels).not.toContain('تسجيل الخروج');
    expect(labels).not.toContain('حذف الحساب');
    expect(labels).not.toContain('كلمة المرور');
    expect(JSON.stringify(snap).length).toBeLessThan(3500);
  });

  it('clicks elements by elementId, normalized Arabic/Latin text, and 1-based index while blocking destructive controls', async () => {
    expect(normalizeSearchText('أهلاً بِكُم فِي المَكْتَبَة')).toBe('اهلا بكم في المكتبه');

    const main = document.createElement('main');
    const card1 = document.createElement('article');
    card1.setAttribute('data-nl-card', 'true');
    card1.textContent = 'Interstellar';
    const onCard1 = vi.fn();
    card1.addEventListener('click', onCard1);

    const card2 = document.createElement('article');
    card2.setAttribute('data-nl-card', 'true');
    card2.textContent = 'قصيدة أراك عصي الدمع';
    const onCard2 = vi.fn();
    card2.addEventListener('click', onCard2);

    const playBtn = document.createElement('button');
    playBtn.textContent = 'مشاهدة الآن';
    playBtn.setAttribute('data-nl-action', 'cinema.play-primary');
    const onPlay = vi.fn();
    playBtn.addEventListener('click', onPlay);

    const logoutBtn = document.createElement('button');
    logoutBtn.textContent = 'تسجيل الخروج';
    const onLogout = vi.fn();
    logoutBtn.addEventListener('click', onLogout);

    main.append(card1, card2, playBtn, logoutBtn);
    document.body.appendChild(main);

    const runtime = createMockRuntime({ getCurrentPage: () => 'cinema', getIsCallOpen: () => false });
    const dispatcher = new AgentActionDispatcher(runtime);

    // 1. Inspect screen
    const inspectRes = await dispatcher.dispatch({ action: 'inspect_screen' });
    expect(inspectRes.ok).toBe(true);
    expect(inspectRes.snapshot?.items.length).toBeGreaterThanOrEqual(3);

    const interstellarItem = inspectRes.snapshot?.items.find((it) => it.label === 'Interstellar');
    expect(interstellarItem).toBeDefined();

    // 2. Click by exact elementId
    const idClick = await dispatcher.dispatch({
      action: 'click_element',
      elementId: interstellarItem!.id,
    });
    expect(idClick.ok).toBe(true);
    expect(onCard1).toHaveBeenCalledTimes(1);
    expect(idClick.screenPreview).toBeDefined();

    // 3. Click by Arabic fuzzy text (Alef/Teh Marbuta normalized)
    const arClick = await dispatcher.dispatch({
      action: 'click_element',
      text: 'قصيده اراك عصي الدمع',
    });
    expect(arClick.ok).toBe(true);
    expect(onCard2).toHaveBeenCalledTimes(1);

    // 4. Click by 1-based card index
    const idxClick = await dispatcher.dispatch({
      action: 'click_element',
      index: 1,
    });
    expect(idxClick.ok).toBe(true);
    expect(onCard1).toHaveBeenCalledTimes(2);

    // 5. Click playback button notifies onAgentInitiatedPlayback
    const playClick = await dispatcher.dispatch({
      action: 'click_element',
      text: 'مشاهده الان',
    });
    expect(playClick.ok).toBe(true);
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(runtime.onAgentInitiatedPlayback).toHaveBeenCalledTimes(1);

    // 6. Safety blocklist refuses destructive/logout click
    const blockedClick = await dispatcher.dispatch({
      action: 'click_element',
      text: 'تسجيل الخروج',
    });
    expect(blockedClick.ok).toBe(false);
    expect(blockedClick.errorCode).toBe('FORBIDDEN_TARGET');
    expect(onLogout).not.toHaveBeenCalled();
  });

  it('fills visible text inputs via fill_input and strictly refuses password inputs', async () => {
    const main = document.createElement('main');
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.placeholder = 'ابحث عن قصيدة';
    const onInput = vi.fn();
    searchInput.addEventListener('input', onInput);

    const pwdInput = document.createElement('input');
    pwdInput.type = 'password';
    pwdInput.placeholder = 'كلمة المرور';

    main.append(searchInput, pwdInput);
    document.body.appendChild(main);

    const runtime = createMockRuntime({ getCurrentPage: () => 'poetry', getIsCallOpen: () => false });
    const dispatcher = new AgentActionDispatcher(runtime);

    const fillRes = await dispatcher.dispatch({
      action: 'fill_input',
      target: 'ابحث عن قصيدة',
      text: 'المتنبي',
    });
    expect(fillRes.ok).toBe(true);
    expect(searchInput.value).toBe('المتنبي');
    expect(onInput).toHaveBeenCalledTimes(1);

    const pwdRes = await dispatcher.dispatch({
      action: 'fill_input',
      target: 'password',
      text: 'secret123',
    });
    expect(pwdRes.ok).toBe(false);
    expect(pwdRes.errorCode).toBe('FORBIDDEN_TARGET');
    expect(pwdInput.value).toBe('');
  });

  it('exposes expanded hands-free control_nl_site schema and all 7 new data-nl-action hooks', () => {
    const { setup } = buildLiveSetupPayload({
      model: 'gemini-3.8-live',
      thinkingLevel: 'MEDIUM',
      googleSearch: false,
      voiceName: 'Zephyr',
      personaMode: true,
      enableSiteTool: true,
    });

    const tools = setup.tools as Array<{ functionDeclarations?: Array<Record<string, unknown>> }>;
    const fnDecl = tools[0]?.functionDeclarations?.find((f) => f.name === 'control_nl_site');
    expect(fnDecl).toBeDefined();

    const params = fnDecl?.parameters as {
      properties: Record<string, { enum?: string[] }>;
    };
    const actions = params.properties.action.enum ?? [];
    expect(actions).toContain('inspect_screen');
    expect(actions).toContain('click_element');
    expect(actions).toContain('fill_input');
    expect(actions).toContain('cinema_play');
    expect(params.properties.elementId).toBeDefined();
    expect(params.properties.text).toBeDefined();
    expect(params.properties.index).toBeDefined();
    expect(params.properties.serverNumber).toBeDefined();
    expect(params.properties.macro.enum).toContain('open_and_play_movie');

    const expectedNewControls = [
      'cinema.play-primary',
      'cinema.watch-trailer',
      'cinema.back',
      'anime.play-primary',
      'music.play-first',
      'sub.start-cloud-render',
      'sub.start-trial-render',
      'converter.start',
      'videdit.open-export',
    ];
    for (const ctrl of expectedNewControls) {
      expect(CLICK_CONTROL_ALLOWLIST.has(ctrl)).toBe(true);
      expect(isAllowedClickControlId(ctrl)).toBe(true);
    }
  });

  it('scans [data-nl-card="movie"] using data-nl-title and routes cinema_play (Server 7 default) vs play_trailer cleanly', async () => {
    const main = document.createElement('main');
    const movieCard = document.createElement('div');
    movieCard.setAttribute('data-nl-card', 'movie');
    movieCard.setAttribute('data-nl-title', 'Inception');
    movieCard.innerHTML = '<span>2010 · Sci-Fi</span>';
    const onCardClick = vi.fn();
    movieCard.addEventListener('click', onCardClick);

    const trailerBtn = document.createElement('button');
    trailerBtn.setAttribute('data-nl-action', 'cinema.watch-trailer');
    trailerBtn.textContent = 'Watch Trailer';
    const onTrailerClick = vi.fn();
    trailerBtn.addEventListener('click', onTrailerClick);

    main.append(movieCard, trailerBtn);
    document.body.appendChild(main);

    const snap = readVisibleWorkspaceSnapshot();
    const movieEntry = snap.items.find((it) => it.label === 'Inception');
    expect(movieEntry).toBeDefined();
    expect(movieEntry?.kind).toBe('card');

    const receivedEvents: CinemaAgentCommandDetail[] = [];
    const listener = (ev: Event) => {
      receivedEvents.push((ev as CustomEvent<CinemaAgentCommandDetail>).detail);
    };
    window.addEventListener(CINEMA_AGENT_COMMAND_EVENT, listener);

    try {
      const runtime = createMockRuntime({ getCurrentPage: () => 'cinema', getIsCallOpen: () => false });
      const dispatcher = new AgentActionDispatcher(runtime);

      // 1. Clicking Official Trailer control does NOT trigger onAgentInitiatedPlayback (keeps call alive)
      const trailerControlRes = await dispatcher.dispatch({
        action: 'click_control',
        target: 'cinema.watch-trailer',
      });
      expect(trailerControlRes.ok).toBe(true);
      expect(onTrailerClick).toHaveBeenCalledTimes(1);
      expect(runtime.onAgentInitiatedPlayback).not.toHaveBeenCalled();

      // 2. cinema_play with play_trailer keeps call alive and dispatches play_trailer event
      const trailerCmdRes = await dispatcher.dispatch({
        action: 'cinema_play',
        target: 'play_trailer',
        query: 'Inception',
      });
      expect(trailerCmdRes.ok).toBe(true);
      expect(runtime.onAgentInitiatedPlayback).not.toHaveBeenCalled();
      expect(receivedEvents[receivedEvents.length - 1]).toEqual({
        command: 'play_trailer',
        query: 'Inception',
      });

      // 3. cinema_play with play_movie defaults to Server #7, clicks card, dispatches event, and triggers playback auto-end
      const playMovieRes = await dispatcher.dispatch({
        action: 'cinema_play',
        target: 'play_movie',
        query: 'Inception',
      });
      expect(playMovieRes.ok).toBe(true);
      expect(onCardClick).toHaveBeenCalled();
      expect(runtime.onAgentInitiatedPlayback).toHaveBeenCalledTimes(1);
      expect(receivedEvents[receivedEvents.length - 1]).toEqual({
        command: 'play_movie',
        query: 'Inception',
        serverNumber: 7,
      });
    } finally {
      window.removeEventListener(CINEMA_AGENT_COMMAND_EVENT, listener);
    }
  });

  it('grants a 2.5s farewell grace window when the agent initiates playback', () => {
    vi.useFakeTimers();
    try {
      const now = 1_000_000;
      const endFn = vi.fn();

      // Without agent playback mark -> ends immediately
      scheduleGracefulMediaPlaybackEnd(endFn, now);
      expect(endFn).toHaveBeenCalledTimes(1);

      // With agent playback mark -> delays 2.5s so AI finishes farewell
      endFn.mockClear();
      markAgentInitiatedPlayback(now);
      expect(getAgentPlaybackGraceRemainingMs(now)).toBe(AGENT_PLAYBACK_GRACE_MS);

      scheduleGracefulMediaPlaybackEnd(endFn, now);
      expect(endFn).not.toHaveBeenCalled();

      vi.advanceTimersByTime(AGENT_PLAYBACK_GRACE_MS - 100);
      expect(endFn).not.toHaveBeenCalled();

      vi.advanceTimersByTime(150);
      expect(endFn).toHaveBeenCalledTimes(1);
    } finally {
      resetAgentPlaybackGrace();
      vi.useRealTimers();
    }
  });

  it('queues page_command before mount, drains via consumePendingPageCommands, and resolves via ackPageCommand', async () => {
    const {
      ackPageCommand,
      consumePendingPageCommands,
      createPageCommandId,
      enqueuePageCommand,
      resetPageCommandBus,
    } = await import('../pageCommandBus');

    resetPageCommandBus();
    try {
      const cmdId = createPageCommandId('ai_images', 'fill_and_generate');
      const ackPromise = enqueuePageCommand({
        id: cmdId,
        page: 'ai_images',
        command: 'fill_and_generate',
        params: { query: 'A neon cyberpunk street in Tangier', aspectRatio: '16:9' },
        createdAt: Date.now(),
      });

      // Simulated lazy page mount drains the pending queue
      const drained = consumePendingPageCommands('ai_images');
      expect(drained).toHaveLength(1);
      expect(drained[0].id).toBe(cmdId);
      expect(drained[0].command).toBe('fill_and_generate');

      // Draining again returns empty
      expect(consumePendingPageCommands('ai_images')).toHaveLength(0);

      ackPageCommand(cmdId, {
        ok: true,
        message: 'Prompt inserted and generation started.',
        data: { aspectRatio: '16:9' },
      });

      const result = await ackPromise;
      expect(result.ok).toBe(true);
      expect(result.data?.aspectRatio).toBe('16:9');
    } finally {
      resetPageCommandBus();
    }
  });

  it('routes page_command exclusively for cinema, ai_images, and quran and rejects unsupported pages', async () => {
    const {
      AGENT_PAGE_COMMAND_EVENT,
      ackPageCommand,
      resetPageCommandBus,
    } = await import('../pageCommandBus');

    resetPageCommandBus();

    const received: Array<{ page: string; command: string; params?: Record<string, unknown> }> = [];
    const onPageCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        id: string;
        page: string;
        command: string;
        params?: Record<string, unknown>;
      }>).detail;
      if (!detail) return;
      received.push({ page: detail.page, command: detail.command, params: detail.params });
      ackPageCommand(detail.id, {
        ok: true,
        message: `Handled ${detail.page}:${detail.command}`,
        data: { handledPage: detail.page, command: detail.command },
      });
    };
    window.addEventListener(AGENT_PAGE_COMMAND_EVENT, onPageCmd);

    try {
      const runtime = createMockRuntime({ getCurrentPage: () => 'call', getIsCallOpen: () => true });
      const dispatcher = new AgentActionDispatcher(runtime);

      const aiRes = await dispatcher.dispatch({
        action: 'page_command',
        target: 'ai_images',
        command: 'fill_and_generate',
        query: 'Cinematic golden desert sunset over Atlas mountains',
        aspectRatio: '16:9',
        autoSubmit: true,
      });
      expect(aiRes.ok).toBe(true);
      expect(aiRes.resolvedTarget).toBe('ai_images');
      expect(aiRes.data?.handledPage).toBe('ai_images');
      expect(runtime.navigateTo).toHaveBeenCalledWith('aiImages');

      const quranRes = await dispatcher.dispatch({
        action: 'page_command',
        target: 'quran',
        command: 'open_surah',
        surah: 'الكهف',
        autoSubmit: true,
      });
      expect(quranRes.ok).toBe(true);
      expect(quranRes.resolvedTarget).toBe('quran');
      expect(runtime.navigateTo).toHaveBeenCalledWith('quran');

      const cinemaRes = await dispatcher.dispatch({
        action: 'page_command',
        target: 'cinema',
        command: 'search_and_list',
        query: 'Interstellar',
      });
      expect(cinemaRes.ok).toBe(true);
      expect(cinemaRes.resolvedTarget).toBe('cinema');
      expect(runtime.onAgentInitiatedPlayback).not.toHaveBeenCalled();

      const musicBattleRes = await dispatcher.dispatch({
        action: 'page_command',
        target: 'music_battle',
        command: 'start_battle',
      });
      expect(musicBattleRes.ok).toBe(true);
      expect(musicBattleRes.resolvedTarget).toBe('music_battle');

      const adminRejected = await dispatcher.dispatch({
        action: 'page_command',
        target: 'admin',
        command: 'ban_user',
      });
      expect(adminRejected.ok).toBe(false);
      expect(adminRejected.errorCode).toBe('FORBIDDEN_TARGET');

      const themeRejected = await dispatcher.dispatch({
        action: 'page_command',
        target: 'music',
        command: 'set_theme',
      });
      expect(themeRejected.ok).toBe(false);
      expect(themeRejected.errorCode).toBe('FORBIDDEN_TARGET');
      expect(received).toHaveLength(4);
    } finally {
      window.removeEventListener(AGENT_PAGE_COMMAND_EVENT, onPageCmd);
      resetPageCommandBus();
    }
  });

  it('provides synchronous t=0 static manifests and drains queued pageCommandBus commands on mount', async () => {
    const {
      executePageCommand,
      getPageCapabilities,
      hasLivePageHandler,
      readPageState,
      registerPageCommandHandler,
      registerPageStateReader,
      resetPageCapabilityRegistry,
      resetPageCommandBus,
    } = await import('../index');
    const { CRAFT_SUITE_APPS } = await import('../../craftSuite/craftSuiteRegistry');

    resetPageCapabilityRegistry();
    resetPageCommandBus();
    try {
      // Static manifests are available synchronously at t=0 before any page mounts
      expect(getPageCapabilities('earth')?.commands.length).toBeGreaterThan(5);
      expect(getPageCapabilities('movies')?.page).toBe('cinema');
      expect(getPageCapabilities('room')?.page).toBe('room');
      expect(getPageCapabilities('photoLab')?.page).toBe('photo_lab');
      expect(getPageCapabilities('musicBattle')?.page).toBe('music_battle');
      expect(getPageCapabilities('global_audio')?.page).toBe('global_audio');
      expect(getPageCapabilities('craft_suite')?.page).toBe('craft_suite');

      for (const app of CRAFT_SUITE_APPS) {
        expect(getPageCapabilities(app.pageId)).not.toBeNull();
        expect(getPageCapabilities(app.slug.replace(/-/g, '_'))).not.toBeNull();
      }

      // Queue command BEFORE handler mounts (lazy chunk load scenario)
      const pendingPromise = executePageCommand('earth', 'fly_to', { query: 'Casablanca' }, { ackTimeoutMs: 2000 });
      expect(hasLivePageHandler('earth')).toBe(false);

      const unregister = registerPageCommandHandler('earth', (cmd, params) => ({
        ok: true,
        message: `Executed ${cmd}`,
        data: { cmd, params },
      }));

      const drainedResult = await pendingPromise;
      expect(drainedResult.ok).toBe(true);
      expect(drainedResult.data?.cmd).toBe('fly_to');
      expect((drainedResult.data?.params as Record<string, unknown>)?.query).toBe('Casablanca');

      // Direct execution against mounted live handler
      const liveResult = await executePageCommand('earth', 'set_sensor', { mode: 'flir' });
      expect(liveResult.ok).toBe(true);
      expect(liveResult.data?.cmd).toBe('set_sensor');

      // State reader lifecycle
      const missingState = await readPageState('earth');
      expect(missingState.ok).toBe(false);
      expect(missingState.errorCode).toBe('CAPABILITY_NOT_FOUND');

      const unregisterReader = registerPageStateReader('earth', (scope) => ({
        engine: 'maplibre',
        scope: scope ?? 'all',
      }));
      const liveState = await readPageState('earth', 'viewport');
      expect(liveState.ok).toBe(true);
      expect(liveState.state).toEqual({ engine: 'maplibre', scope: 'viewport' });

      unregister();
      unregisterReader();
      expect(hasLivePageHandler('earth')).toBe(false);
    } finally {
      resetPageCapabilityRegistry();
      resetPageCommandBus();
    }
  });

  it('enforces identity-checked cleanup under React 18 StrictMode double-mount and supports AbortSignal cancellation', async () => {
    const {
      consumePendingPageCommands,
      createPageCommandId,
      enqueuePageCommand,
      executePageCommand,
      readPageState,
      registerPageCommandHandler,
      registerPageStateReader,
      resetPageCapabilityRegistry,
      resetPageCommandBus,
    } = await import('../index');

    resetPageCapabilityRegistry();
    resetPageCommandBus();
    try {
      // StrictMode double-mount: mount A -> mount B -> unmount A must NOT wipe B
      const handlerA = vi.fn(() => ({ ok: true, message: 'from A' }));
      const handlerB = vi.fn(() => ({ ok: true, message: 'from B' }));
      const cleanupA = registerPageCommandHandler('videoLab', handlerA);
      const cleanupB = registerPageCommandHandler('videoLab', handlerB);
      cleanupA();

      const res = await executePageCommand('videoLab', 'reload_engine');
      expect(res.ok).toBe(true);
      expect(res.message).toBe('from B');
      expect(handlerA).not.toHaveBeenCalled();
      expect(handlerB).toHaveBeenCalledTimes(1);

      const readerA = vi.fn(() => ({ instance: 'A' }));
      const readerB = vi.fn(() => ({ instance: 'B' }));
      const cleanupReaderA = registerPageStateReader('videoLab', readerA);
      const cleanupReaderB = registerPageStateReader('videoLab', readerB);
      cleanupReaderA();

      const stateRes = await readPageState('videoLab');
      expect(stateRes.ok).toBe(true);
      expect(stateRes.state).toEqual({ instance: 'B' });
      expect(readerA).not.toHaveBeenCalled();

      cleanupB();
      cleanupReaderB();

      // AbortSignal cancels queued pageCommandBus entry cleanly and removes it from pendingQueue
      const ac = new AbortController();
      const cmdId = createPageCommandId('music_battle', 'vote');
      const abortedPromise = enqueuePageCommand(
        {
          id: cmdId,
          page: 'music_battle',
          command: 'vote',
          params: { side: 'A' },
          createdAt: Date.now(),
        },
        5000,
        ac.signal,
      );
      ac.abort();
      const abortedAck = await abortedPromise;
      expect(abortedAck).toEqual({ ok: false, message: 'aborted' });
      expect(consumePendingPageCommands('music_battle')).toHaveLength(0);
    } finally {
      resetPageCapabilityRegistry();
      resetPageCommandBus();
    }
  });

  it('forwards command, merged params, payload, and flat fields cleanly in runAgentMacro', async () => {
    const { runAgentMacro } = await import('../macroRegistry');

    registerAgentMacro({
      id: 'test_batch1_macro_forwarding',
      description: 'Verifies full payload forwarding',
      steps: [
        {
          action: 'execute_command',
          target: 'quran',
          command: 'open_surah',
          params: { topic: '{{query}}', stepFlag: true },
          payload: '{"raw":"{{query}}"}',
          surah: 'الكهف',
          ayah: 10,
          reciter: 'ar.alafasy',
          aspectRatio: '16:9',
          autoSubmit: true,
        },
      ],
    });

    const capturedSteps: Array<Record<string, unknown>> = [];
    const res = await runAgentMacro(
      'test_batch1_macro_forwarding',
      {
        query: 'Al-Kahf',
        params: { callFlag: 'kept', stepFlag: false },
      },
      async (step) => {
        capturedSteps.push(step as unknown as Record<string, unknown>);
        return { ok: true, action: step.action, message: 'ok' };
      },
    );

    expect(res.ok).toBe(true);
    expect(capturedSteps).toHaveLength(1);
    expect(capturedSteps[0]).toMatchObject({
      action: 'execute_command',
      target: 'quran',
      command: 'open_surah',
      params: { callFlag: 'kept', stepFlag: true, topic: 'Al-Kahf' },
      payload: '{"raw":"Al-Kahf"}',
      surah: 'الكهف',
      ayah: 10,
      reciter: 'ar.alafasy',
      aspectRatio: '16:9',
      autoSubmit: true,
    });
  });

  it('resolves room, photoLab, musicBattle, retro_world, nl_tv, accounts directory, and avoids theme/key false positives', () => {
    expect(resolveCanonicalPageTarget('room')?.page).toBe('room');
    expect(resolveCanonicalPageTarget('الغرفة')?.page).toBe('room');
    expect(resolveCanonicalPageTarget('eternal_wall')?.page).toBe('room');

    expect(resolveCanonicalPageTarget('photo_lab')?.page).toBe('photoLab');
    expect(resolveCanonicalPageTarget('photoLab')?.page).toBe('photoLab');
    expect(resolveCanonicalPageTarget('photocraft')?.page).toBe('photoLab');

    expect(resolveCanonicalPageTarget('music_battle')?.page).toBe('musicBattle');
    expect(resolveCanonicalPageTarget('musicBattle')?.page).toBe('musicBattle');
    expect(resolveCanonicalPageTarget('معركة_الموسيقى')?.page).toBe('musicBattle');
    expect(resolveTabForPage('musicBattle', 'bracket')).toBe('path');
    expect(resolveTabForPage('musicBattle', 'standings')).toBe('standings');

    expect(resolveCanonicalPageTarget('retro_world')?.page).toBe('retro');
    expect(resolveCanonicalPageTarget('nl_tv')?.page).toBe('tv');

    // Accounts directory aliases should resolve without hijacking owner contact/social links
    expect(resolveCanonicalPageTarget('accounts')?.page).toBe('accounts');
    expect(resolveCanonicalPageTarget('users')?.page).toBe('accounts');
    expect(resolveCanonicalPageTarget('members')?.page).toBe('accounts');
    expect(resolveCanonicalPageTarget('المستخدمين')?.page).toBe('accounts');
    expect(resolveCanonicalPageTarget('contact')).toBeNull();
    expect(resolveCanonicalPageTarget('social')).toBeNull();

    // Forbidden keyword safety: block real theme/key mutations without blocking benign targets
    expect(isForbiddenTarget('set_theme')).toBe(true);
    expect(isForbiddenTarget('setTheme')).toBe(true);
    expect(isForbiddenTarget('change_theme')).toBe(true);
    expect(isForbiddenTarget('ui.setTheme')).toBe(true);
    expect(isForbiddenTarget('api_key')).toBe(true);
    expect(isForbiddenTarget('my_api_key')).toBe(true);
    expect(isForbiddenTarget('secret_key')).toBe(true);
    expect(isForbiddenTarget('access_key')).toBe(true);

    expect(isForbiddenTarget('theme_song')).toBe(false);
    expect(isForbiddenTarget('themeSong')).toBe(false);
    expect(isForbiddenTarget('hotkey')).toBe(false);
    expect(isForbiddenTarget('musical_key')).toBe(false);
    expect(isForbiddenTarget('piano_key')).toBe(false);
  });
});

/**
 * @vitest-environment jsdom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  AgentActionDispatcher,
  findPreferredInputTarget,
  findVisibleElement,
  registerAgentMacro,
  resolveCanonicalPageTarget,
  resolveTabForPage,
  isForbiddenTarget,
  type AgentRuntimeContext,
} from '../index';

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
    ...overrides,
  };
}

describe('NL Agent Control Engine', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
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
  });

  it('auto-minimizes active call when navigating away from /call', async () => {
    const runtime = createMockRuntime();
    const dispatcher = new AgentActionDispatcher(runtime);

    const res = await dispatcher.dispatch({ action: 'navigate', target: 'anime' });
    expect(res.ok).toBe(true);
    expect(runtime.minimizeCallToFloating).toHaveBeenCalledTimes(1);
    expect(runtime.navigateTo).toHaveBeenCalledWith('anime', undefined);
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
});

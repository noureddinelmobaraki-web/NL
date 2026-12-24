import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCommandPaletteStore } from '../commandPaletteStore';
import { isEditableTarget, useGlobalHotkeys } from '../useGlobalHotkeys';
import { queryCommandProviders } from '../commandProviders';
import type { CommandProvider } from '../commandProviders/types';

describe('commandPaletteStore & queryCommandProviders', () => {
  beforeEach(() => {
    useCommandPaletteStore.getState().closePalette();
    useCommandPaletteStore.getState().setQuery('');
    useCommandPaletteStore.getState().setFilter('all');
  });

  it('clamps activeIndex and resets index on query or filter change', () => {
    const store = useCommandPaletteStore.getState();
    store.openPalette('music');
    expect(useCommandPaletteStore.getState().open).toBe(true);
    expect(useCommandPaletteStore.getState().query).toBe('music');

    store.setActiveIndex(-10);
    expect(useCommandPaletteStore.getState().activeIndex).toBe(0);

    store.setActiveIndex(4);
    store.setFilter('routes');
    expect(useCommandPaletteStore.getState().activeIndex).toBe(0);
  });

  it('dedupes provider items keeping highest score and isolates failing providers', async () => {
    const p1: CommandProvider = {
      id: 'p1',
      category: 'routes',
      query: () => [
        { id: 'dup', category: 'routes', title: 'Low', score: 40 },
      ],
    };
    const p2: CommandProvider = {
      id: 'p2',
      category: 'routes',
      query: () => [
        { id: 'dup', category: 'routes', title: 'High', score: 95 },
      ],
    };
    const pBad: CommandProvider = {
      id: 'pBad',
      category: 'actions',
      query: () => {
        throw new Error('provider error');
      },
    };

    const items = await queryCommandProviders(
      { query: 'a', activePage: 'home', isRtl: true },
      [p1, p2, pBad],
    );
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('High');
    expect(items[0].score).toBe(95);
  });
});

describe('useGlobalHotkeys', () => {
  beforeEach(() => {
    useCommandPaletteStore.getState().closePalette();
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-nl-time-freeze');
    vi.restoreAllMocks();
  });

  it('detects editable targets accurately', () => {
    const input = document.createElement('input');
    const btn = document.createElement('button');
    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(btn)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });

  it('toggles palette on Ctrl+K, opens on /, and never intercepts Shift+M', () => {
    const { unmount } = renderHook(() => useGlobalHotkeys({ enabled: true }));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
    expect(useCommandPaletteStore.getState().open).toBe(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, cancelable: true }));
    expect(useCommandPaletteStore.getState().open).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'M', shiftKey: true, cancelable: true }));
    expect(useCommandPaletteStore.getState().open).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', cancelable: true }));
    expect(useCommandPaletteStore.getState().open).toBe(true);

    unmount();
  });
});

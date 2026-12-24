/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { create } from 'zustand';
import {
  closeGlobalSearch,
  openGlobalSearch,
  subscribeGlobalSearch,
} from '../agentControl/globalSearchBus';
import type { CommandCategory } from './commandProviders/types';

export type PaletteFilter = 'all' | CommandCategory;

export interface CommandPaletteState {
  open: boolean;
  query: string;
  filter: PaletteFilter;
  activeIndex: number;
  openPalette: (initialQuery?: string, filter?: PaletteFilter) => void;
  closePalette: () => void;
  togglePalette: () => void;
  setQuery: (query: string) => void;
  setFilter: (filter: PaletteFilter) => void;
  setActiveIndex: (index: number) => void;
}

export const useCommandPaletteStore = create<CommandPaletteState>((set, get) => ({
  open: false,
  query: '',
  filter: 'all',
  activeIndex: 0,

  openPalette: (initialQuery, filter = 'all') => {
    const nextQuery = initialQuery !== undefined ? initialQuery : get().query;
    set({ open: true, query: nextQuery, filter, activeIndex: 0 });
  },

  closePalette: () => {
    if (!get().open) return;
    set({ open: false, activeIndex: 0 });
    closeGlobalSearch();
  },

  togglePalette: () => {
    const isOpen = get().open;
    if (isOpen) {
      get().closePalette();
    } else {
      set({ open: true, activeIndex: 0 });
      openGlobalSearch(get().query);
    }
  },

  setQuery: (query) => set({ query, activeIndex: 0 }),
  setFilter: (filter) => set({ filter, activeIndex: 0 }),
  setActiveIndex: (activeIndex) => set({ activeIndex: Math.max(0, activeIndex) }),
}));

let bridgeWired = false;
export function ensureGlobalSearchPaletteBridge(): void {
  if (bridgeWired || typeof window === 'undefined') return;
  bridgeWired = true;
  subscribeGlobalSearch((state) => {
    const cur = useCommandPaletteStore.getState();
    if (state.open && (!cur.open || cur.query !== state.query)) {
      useCommandPaletteStore.setState({
        open: true,
        query: state.query,
        activeIndex: 0,
      });
    } else if (!state.open && cur.open) {
      useCommandPaletteStore.setState({ open: false, activeIndex: 0 });
    }
  });
}

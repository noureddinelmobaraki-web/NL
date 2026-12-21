/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zustand store governing Elohim's direct in-Sanctum media presentation stage
 * (`/` root route) and preventing Live Call `present_media` from hijacking routes.
 */

import { create } from 'zustand';
import type { CallOrbMediaPayload } from '../call/callTypes';

export interface ElohimMediaStageState {
  isElohimHomeMounted: boolean;
  activeMedia: CallOrbMediaPayload | null;
  mediaNonce: number;
  setElohimHomeMounted: (mounted: boolean) => void;
  presentMedia: (payload: CallOrbMediaPayload) => void;
  clearMedia: () => void;
}

export const useElohimMediaStageStore = create<ElohimMediaStageState>((set) => ({
  isElohimHomeMounted: false,
  activeMedia: null,
  mediaNonce: 0,
  setElohimHomeMounted: (mounted) => set({ isElohimHomeMounted: mounted }),
  presentMedia: (payload) =>
    set((state) => ({
      activeMedia: payload,
      mediaNonce: state.mediaNonce + 1,
    })),
  clearMedia: () => set({ activeMedia: null }),
}));

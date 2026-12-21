/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zustand store governing Elohim's direct in-Sanctum media presentation stage
 * (`/` root route), preventing Live Call `present_media` from hijacking routes,
 * and allowing instant return to Elohim's Sanctum from the World Switcher launcher.
 */

import { create } from 'zustand';
import type { CallOrbMediaPayload } from '../call/callTypes';

export interface ElohimMediaStageState {
  isElohimHomeMounted: boolean;
  activeMedia: CallOrbMediaPayload | null;
  mediaNonce: number;
  openSanctumNonce: number;
  setElohimHomeMounted: (mounted: boolean) => void;
  presentMedia: (payload: CallOrbMediaPayload) => void;
  clearMedia: () => void;
  requestOpenSanctum: () => void;
}

export const useElohimMediaStageStore = create<ElohimMediaStageState>((set) => ({
  isElohimHomeMounted: false,
  activeMedia: null,
  mediaNonce: 0,
  openSanctumNonce: 0,
  setElohimHomeMounted: (mounted) => set({ isElohimHomeMounted: mounted }),
  presentMedia: (payload) =>
    set((state) => ({
      activeMedia: payload,
      mediaNonce: state.mediaNonce + 1,
    })),
  clearMedia: () => set({ activeMedia: null }),
  requestOpenSanctum: () =>
    set((state) => ({
      openSanctumNonce: state.openSanctumNonce + 1,
    })),
}));

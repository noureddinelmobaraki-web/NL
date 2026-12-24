/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Bridges Global Radio Player -> AppContext.activeSong so `NowPlayingBar`
 * stays synchronized whenever Radio is active, while never clobbering `MySongs`.
 */

import { useEffect, useRef } from 'react';
import type { ActiveSong } from '../../../types';
import { getCountryFlagUrl } from '../services/radioBrowserService';
import {
  getRadioAudioRefSnapshot,
  playNextRadioStation,
  playPrevRadioStation,
  setRadioVolume,
  stopRadioPlayback,
  toggleRadioPlayback,
  useRadioPlayer,
} from './useRadioPlayer';

export const RADIO_ACTIVE_SONG_ID = -9001;

export function useRadioNowPlayingBridge(
  activeSong: ActiveSong | null,
  setActiveSong: (song: ActiveSong | null) => void,
  isRadioOpen: boolean,
): void {
  const { currentStation, isPlaying, isBuffering, volume } = useRadioPlayer();
  const currentActiveIdRef = useRef<number | null>(null);
  currentActiveIdRef.current = activeSong?.id ?? null;

  useEffect(() => {
    const active = Boolean(currentStation && (isPlaying || isBuffering));
    if (active && currentStation) {
      const cover =
        currentStation.favicon ||
        getCountryFlagUrl(currentStation.countryCode) ||
        undefined;
      setActiveSong({
        id: RADIO_ACTIVE_SONG_ID,
        source: 'radio',
        title: `${currentStation.name} · ${currentStation.country || 'Live Radio'}`,
        cover,
        audioRef: getRadioAudioRefSnapshot(),
        isPlaying: isPlaying || isBuffering,
        currentTime: 0,
        duration: 0,
        suppressMiniBar: isRadioOpen,
        isShuffle: false,
        repeatMode: 'off',
        volume,
        onPlayPause: () => {
          void toggleRadioPlayback();
        },
        onNext: () => {
          void playNextRadioStation();
        },
        onPrev: () => {
          void playPrevRadioStation();
        },
        onDismiss: () => {
          stopRadioPlayback();
        },
        onShuffleToggle: () => {},
        onRepeatToggle: () => {},
        onVolumeChange: (val: number) => {
          setRadioVolume(val);
        },
      });
      return;
    }

    if (currentActiveIdRef.current === RADIO_ACTIVE_SONG_ID) {
      setActiveSong(null);
    }
  }, [
    currentStation,
    isPlaying,
    isBuffering,
    volume,
    isRadioOpen,
    setActiveSong,
  ]);
}

export function RadioNowPlayingHost({
  activeSong,
  setActiveSong,
  isRadioOpen,
}: {
  activeSong: ActiveSong | null;
  setActiveSong: (song: ActiveSong | null) => void;
  isRadioOpen: boolean;
}): null {
  useRadioNowPlayingBridge(activeSong, setActiveSong, isRadioOpen);
  return null;
}


import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioManager } from '../../../audio/audioManager';
import { attachUniversalAudioSource } from '../../account/themeSongTypes';
import type { RoomItem } from '../types/roomTypes';

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function resolveRoomItemAudioUrl(item: RoomItem): string | null {
  if (item.type === 'song') {
    const url = item.songMeta?.url?.trim();
    return url ? url : null;
  }
  if (
    (item.type === 'photo' || item.type === 'photos') &&
    item.songMeta?.url?.trim()
  ) {
    return item.songMeta.url.trim();
  }
  if (item.type === 'audio' || item.type === 'voice') {
    const url = item.mediaUrls[0]?.trim();
    return url ? url : null;
  }
  return null;
}

export interface RoomWallAudioControl {
  playingItemId: string | null;
  isMuted: boolean;
  playItem: (item: RoomItem) => void;
  togglePlay: (item: RoomItem) => void;
  startHoverPreview: (item: RoomItem) => void;
  stopHoverPreview: (itemId: string) => void;
  setMuted: (muted: boolean) => void;
  stopPlayback: () => void;
}

export interface RoomAudioPlayerState extends RoomWallAudioControl {
  progress: number;
  currentTimeText: string;
  wallControl: RoomWallAudioControl;
}

export function useRoomAudioPlayer(): RoomAudioPlayerState {
  const [playingItemId, setPlayingItemId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [currentTimeText, setCurrentTimeText] = useState<string>('0:00');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cleanupSourceRef = useRef<(() => void) | null>(null);
  const playingIdRef = useRef<string | null>(null);
  const hoverPreviewIdRef = useRef<string | null>(null);
  const isMutedRef = useRef<boolean>(false);
  const playTokenRef = useRef<number>(0);

  playingIdRef.current = playingItemId;
  isMutedRef.current = isMuted;

  const stopPlayback = useCallback(() => {
    playTokenRef.current += 1;
    hoverPreviewIdRef.current = null;
    if (cleanupSourceRef.current) {
      try {
        cleanupSourceRef.current();
      } catch {
        // ignore source cleanup error
      }
      cleanupSourceRef.current = null;
    }
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // ignore audio reset error
      }
    }
    playingIdRef.current = null;
    setPlayingItemId(null);
    setProgress(0);
    setCurrentTimeText('0:00');
    audioManager.releaseExclusive('room_audio');
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement | null => {
    if (typeof Audio === 'undefined') return null;
    if (audioRef.current) return audioRef.current;

    const audio = new Audio();
    audio.preload = 'metadata';
    audio.muted = isMutedRef.current;

    audio.addEventListener('timeupdate', () => {
      const dur = audio.duration;
      const cur = audio.currentTime;
      setCurrentTimeText(formatAudioTime(cur));
      if (Number.isFinite(dur) && dur > 0) {
        setProgress(Math.min(100, Math.max(0, (cur / dur) * 100)));
      }
    });

    audio.addEventListener('ended', () => {
      stopPlayback();
    });

    audio.addEventListener('error', () => {
      stopPlayback();
    });

    audioRef.current = audio;
    return audio;
  }, [stopPlayback]);

  useEffect(() => {
    const unregister = audioManager.registerExternal('preview', {
      pause: () => {
        if (playingIdRef.current) {
          stopPlayback();
        }
      },
      isPlaying: () => Boolean(playingIdRef.current),
    });

    return () => {
      unregister();
      stopPlayback();
      audioRef.current = null;
    };
  }, [stopPlayback]);

  const setMuted = useCallback((muted: boolean) => {
    isMutedRef.current = muted;
    setIsMuted(muted);
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, []);

  const launchPlayback = useCallback(
    (item: RoomItem, isHoverPreview: boolean) => {
      const url = resolveRoomItemAudioUrl(item);
      if (!url) return;

      const audio = ensureAudioElement();
      if (!audio) return;

      stopPlayback();
      const myToken = ++playTokenRef.current;

      audioManager.requestExclusive('preview', 'room_audio');
      audio.muted = isMutedRef.current;
      playingIdRef.current = item.id;
      hoverPreviewIdRef.current = isHoverPreview ? item.id : null;
      setPlayingItemId(item.id);
      setProgress(0);
      setCurrentTimeText('0:00');

      const usesUniversalSongSource =
        item.type === 'song' ||
        ((item.type === 'photo' || item.type === 'photos') &&
          Boolean(item.songMeta?.url?.trim()));

      void (async () => {
        try {
          if (usesUniversalSongSource) {
            const detach = await attachUniversalAudioSource(audio, url);
            if (playTokenRef.current !== myToken) {
              detach();
              return;
            }
            cleanupSourceRef.current = detach;
          } else {
            audio.src = url;
            audio.load();
          }

          if (playTokenRef.current !== myToken) return;
          await audio.play();
        } catch {
          if (playTokenRef.current === myToken) {
            stopPlayback();
          }
        }
      })();
    },
    [ensureAudioElement, stopPlayback],
  );

  const playItem = useCallback(
    (item: RoomItem) => {
      if (playingIdRef.current === item.id) {
        hoverPreviewIdRef.current = null;
        return;
      }
      launchPlayback(item, false);
    },
    [launchPlayback],
  );

  const togglePlay = useCallback(
    (item: RoomItem) => {
      if (playingIdRef.current === item.id) {
        if (hoverPreviewIdRef.current === item.id) {
          hoverPreviewIdRef.current = null;
          return;
        }
        stopPlayback();
        return;
      }
      launchPlayback(item, false);
    },
    [launchPlayback, stopPlayback],
  );

  const startHoverPreview = useCallback(
    (item: RoomItem) => {
      if (playingIdRef.current !== null && hoverPreviewIdRef.current === null) {
        return;
      }
      if (playingIdRef.current === item.id) {
        return;
      }
      launchPlayback(item, true);
    },
    [launchPlayback],
  );

  const stopHoverPreview = useCallback(
    (itemId: string) => {
      if (hoverPreviewIdRef.current === itemId && playingIdRef.current === itemId) {
        stopPlayback();
      }
    },
    [stopPlayback],
  );

  const wallControl = useMemo<RoomWallAudioControl>(
    () => ({
      playingItemId,
      isMuted,
      playItem,
      togglePlay,
      startHoverPreview,
      stopHoverPreview,
      setMuted,
      stopPlayback,
    }),
    [
      playingItemId,
      isMuted,
      playItem,
      togglePlay,
      startHoverPreview,
      stopHoverPreview,
      setMuted,
      stopPlayback,
    ],
  );

  return {
    playingItemId,
    isMuted,
    progress,
    currentTimeText,
    playItem,
    togglePlay,
    startHoverPreview,
    stopHoverPreview,
    setMuted,
    stopPlayback,
    wallControl,
  };
}

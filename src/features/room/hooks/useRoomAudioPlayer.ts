import { useCallback, useEffect, useRef, useState } from 'react';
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

function resolveRoomItemAudioUrl(item: RoomItem): string | null {
  if (item.type === 'song') {
    const url = item.songMeta?.url?.trim();
    return url ? url : null;
  }
  if (item.type === 'audio' || item.type === 'voice') {
    const url = item.mediaUrls[0]?.trim();
    return url ? url : null;
  }
  return null;
}

export interface RoomAudioPlayerState {
  playingItemId: string | null;
  isMuted: boolean;
  progress: number;
  currentTimeText: string;
  togglePlay: (item: RoomItem) => void;
  setMuted: (muted: boolean) => void;
  stopPlayback: () => void;
}

export function useRoomAudioPlayer(): RoomAudioPlayerState {
  const [playingItemId, setPlayingItemId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [currentTimeText, setCurrentTimeText] = useState<string>('0:00');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cleanupSourceRef = useRef<(() => void) | null>(null);
  const playingIdRef = useRef<string | null>(null);
  const isMutedRef = useRef<boolean>(false);
  const playTokenRef = useRef<number>(0);

  playingIdRef.current = playingItemId;
  isMutedRef.current = isMuted;

  const stopPlayback = useCallback(() => {
    playTokenRef.current += 1;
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

  const togglePlay = useCallback(
    (item: RoomItem) => {
      if (playingIdRef.current === item.id) {
        stopPlayback();
        return;
      }

      const url = resolveRoomItemAudioUrl(item);
      if (!url) return;

      const audio = ensureAudioElement();
      if (!audio) return;

      stopPlayback();
      const myToken = ++playTokenRef.current;

      audioManager.requestExclusive('preview', 'room_audio');
      audio.muted = isMutedRef.current;
      playingIdRef.current = item.id;
      setPlayingItemId(item.id);
      setProgress(0);
      setCurrentTimeText('0:00');

      void (async () => {
        try {
          if (item.type === 'song') {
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

  return {
    playingItemId,
    isMuted,
    progress,
    currentTimeText,
    togglePlay,
    setMuted,
    stopPlayback,
  };
}

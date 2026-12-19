// src/audio/NowPlayingBridge.tsx
// جسر عالمي بلا واجهة: يبثّ المقطع الفعلي من متجر الموسيقى إلى nowPlayingBus
// دائمًا (مركّب مرّة واحدة في جذر التطبيق) → النوتش يعرض الاسم الحقيقي
// والمشغّل يتحكّم فيه من أي صفحة.
import { useEffect, useRef } from 'react';
import { useAppUi } from '../context/AppContext';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../features/agentControl';
import {
  getOrbAudioCurrentTime,
  getOrbAudioElement,
  isOrbAudioCurrentlyPlaying,
  stopOrbAudioPlayback,
  toggleOrbAudioPlayback,
} from '../features/call/callOrbAudioController';
import { useMusicStore } from '../features/music/store/musicStore';
import { selectCurrentTrack } from '../features/music/store/selectors';
import type { ActiveSong } from '../types';
import { audioManager } from './audioManager';
import { nowPlayingBus } from './nowPlayingBus';

function readGlobalAudioState(activeSong: ActiveSong | null) {
  const np = nowPlayingBus.get();
  const activeSource = audioManager.getCurrentActive();
  const activeEl = audioManager.getActiveElement();
  const orbPlaying = isOrbAudioCurrentlyPlaying();
  const orbEl = orbPlaying ? getOrbAudioElement() : null;
  const songEl = activeSong?.audioRef?.current ?? null;
  const targetEl = activeEl ?? songEl ?? orbEl;
  const musicState = useMusicStore.getState();
  const currentTrack = selectCurrentTrack(musicState);

  return {
    muted: audioManager.isMuted(),
    activeSource,
    isPlaying: Boolean(np?.isPlaying || activeSong?.isPlaying || (activeEl && !activeEl.paused) || orbPlaying),
    nowPlaying: np
      ? {
          source: np.source,
          title: np.title,
          subtitle: np.subtitle ?? null,
          isPlaying: np.isPlaying,
          canNext: Boolean(np.canNext),
          canPrev: Boolean(np.canPrev),
        }
      : activeSong
        ? {
            source: 'my_songs',
            title: activeSong.title,
            subtitle: 'NL',
            isPlaying: activeSong.isPlaying,
            canNext: true,
            canPrev: true,
          }
        : currentTrack
          ? {
              source: 'song',
              title: currentTrack.title,
              subtitle: currentTrack.artist,
              isPlaying: musicState.isPlaying,
              canNext: true,
              canPrev: true,
            }
          : orbPlaying
            ? {
                source: 'call_orb',
                title: null,
                subtitle: null,
                isPlaying: true,
                canNext: false,
                canPrev: false,
              }
            : null,
    currentTime: targetEl
      ? Number(targetEl.currentTime.toFixed(1))
      : activeSong
        ? Number(activeSong.currentTime.toFixed(1))
        : orbPlaying
          ? Number(getOrbAudioCurrentTime().toFixed(1))
          : 0,
    duration:
      targetEl && Number.isFinite(targetEl.duration)
        ? Number(targetEl.duration.toFixed(1))
        : activeSong && Number.isFinite(activeSong.duration)
          ? Number(activeSong.duration.toFixed(1))
          : null,
    volume: targetEl
      ? Number(targetEl.volume.toFixed(2))
      : activeSong
        ? Number(activeSong.volume.toFixed(2))
        : null,
  };
}

export function NowPlayingBridge(): null {
  const { activeSong } = useAppUi();
  const activeSongRef = useRef<ActiveSong | null>(activeSong);
  activeSongRef.current = activeSong;

  useEffect(() => {
    const controls = {
      toggle: () => useMusicStore.getState().actions.togglePlay(),
      next: () => useMusicStore.getState().actions.next(),
      prev: () => useMusicStore.getState().actions.prev(),
      stop: () => {
        if (useMusicStore.getState().isPlaying) {
          useMusicStore.getState().actions.togglePlay();
        }
      },
    };
    let lastKey = '';
    const publish = () => {
      const s = useMusicStore.getState();
      const track = selectCurrentTrack(s);
      if (!track) {
        if (lastKey !== '') { lastKey = ''; nowPlayingBus.clear('song'); }
        return;
      }
      const key = `${track.id}|${s.isPlaying ? '1' : '0'}`;
      if (key === lastKey) return;
      lastKey = key;
      nowPlayingBus.publish({
        source: 'song',
        title: track.title,
        subtitle: track.artist,
        artworkUrl: track.coverUrl,
        isPlaying: s.isPlaying,
        canNext: true,
        canPrev: true,
        controls,
      });
    };
    publish();
    const unsub = useMusicStore.subscribe(publish);

    const unregHandler = registerPageCommandHandler('global_audio', (command, params = {}) => {
      const name = (command || '').trim().toLowerCase();
      const np = nowPlayingBus.get();
      const song = activeSongRef.current;
      const activeSource = audioManager.getCurrentActive();

      if (name === 'read_now_playing') {
        return { ok: true, message: 'Read current global audio state.', data: readGlobalAudioState(song) };
      }
      if (name === 'toggle_mute') {
        audioManager.toggleMuted();
        const muted = audioManager.isMuted();
        return { ok: true, message: muted ? 'Global audio muted.' : 'Global audio unmuted.', data: { muted } };
      }
      if (name === 'toggle_play') {
        if (np?.controls?.toggle) {
          np.controls.toggle();
          return { ok: true, message: 'Toggled audio playback.', data: readGlobalAudioState(song) };
        }
        if (song) {
          song.onPlayPause();
          return { ok: true, message: 'Toggled active song playback.', data: readGlobalAudioState(song) };
        }
        if (activeSource) {
          const el = audioManager.getActiveElement();
          if (el && !el.paused) audioManager.pause(activeSource);
          else void audioManager.play(activeSource);
          return { ok: true, message: 'Toggled active audio source.', data: readGlobalAudioState(song) };
        }
        if (isOrbAudioCurrentlyPlaying() || getOrbAudioElement()?.src) {
          toggleOrbAudioPlayback();
          return { ok: true, message: 'Toggled call audio playback.', data: readGlobalAudioState(song) };
        }
        if (selectCurrentTrack(useMusicStore.getState())) {
          useMusicStore.getState().actions.togglePlay();
          return { ok: true, message: 'Toggled music playback.', data: readGlobalAudioState(song) };
        }
        return { ok: false, message: 'No active audio source to toggle.' };
      }
      if (name === 'next') {
        if (np?.controls?.next) {
          np.controls.next();
          return { ok: true, message: 'Skipped to next track.', data: readGlobalAudioState(song) };
        }
        if (song) {
          song.onNext();
          return { ok: true, message: 'Skipped to next song.', data: readGlobalAudioState(song) };
        }
        if (selectCurrentTrack(useMusicStore.getState())) {
          useMusicStore.getState().actions.next();
          return { ok: true, message: 'Skipped to next song.', data: readGlobalAudioState(song) };
        }
        return { ok: false, message: 'Current audio source does not support next.' };
      }
      if (name === 'prev') {
        if (np?.controls?.prev) {
          np.controls.prev();
          return { ok: true, message: 'Returned to previous track.', data: readGlobalAudioState(song) };
        }
        if (song) {
          song.onPrev();
          return { ok: true, message: 'Returned to previous song.', data: readGlobalAudioState(song) };
        }
        if (selectCurrentTrack(useMusicStore.getState())) {
          useMusicStore.getState().actions.prev();
          return { ok: true, message: 'Returned to previous song.', data: readGlobalAudioState(song) };
        }
        return { ok: false, message: 'Current audio source does not support previous.' };
      }
      if (name === 'stop') {
        if (np?.controls?.stop) {
          np.controls.stop();
        } else if (song) {
          if (song.isPlaying) song.onPlayPause();
          song.onDismiss();
        } else if (activeSource) {
          audioManager.stop(activeSource);
        }
        if (isOrbAudioCurrentlyPlaying()) {
          stopOrbAudioPlayback();
        }
        return { ok: true, message: 'Stopped audio playback.', data: readGlobalAudioState(song) };
      }
      if (name === 'set_volume') {
        const rawVal = Number(params.value ?? params.payload ?? params.query);
        if (!Number.isFinite(rawVal)) {
          return { ok: false, message: 'Invalid volume value (expected 0..1).' };
        }
        const clamped = Math.max(0, Math.min(1, rawVal));
        if (activeSource) {
          audioManager.setSourceVolume(activeSource, clamped);
        }
        if (song) {
          song.onVolumeChange(clamped);
        }
        const el =
          audioManager.getActiveElement() ??
          song?.audioRef?.current ??
          (isOrbAudioCurrentlyPlaying() ? getOrbAudioElement() : null);
        if (el) {
          try { el.volume = audioManager.isMuted() ? 0 : clamped; } catch { /* ignore */ }
        }
        return { ok: true, message: `Set volume to ${Math.round(clamped * 100)}%.`, data: { volume: clamped } };
      }
      if (name === 'seek') {
        const rawSec = Number(params.seconds ?? params.value ?? params.payload ?? params.query);
        if (!Number.isFinite(rawSec) || rawSec < 0) {
          return { ok: false, message: 'Invalid seek seconds.' };
        }
        const el =
          audioManager.getActiveElement() ??
          song?.audioRef?.current ??
          (isOrbAudioCurrentlyPlaying() ? getOrbAudioElement() : null);
        if (!el) {
          return { ok: false, message: 'No active seekable audio element.' };
        }
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : rawSec;
        el.currentTime = Math.max(0, Math.min(dur, rawSec));
        const pos = Number(el.currentTime.toFixed(1));
        return { ok: true, message: `Seeked audio to ${pos}s.`, data: { currentTime: pos } };
      }
      if (name === 'shuffle' && song) {
        song.onShuffleToggle();
        return { ok: true, message: 'Toggled shuffle.', data: readGlobalAudioState(song) };
      }
      if (name === 'repeat' && song) {
        song.onRepeatToggle();
        return { ok: true, message: 'Cycled repeat mode.', data: readGlobalAudioState(song) };
      }
      return { ok: false, message: `Unsupported global_audio command: ${command}` };
    });

    const unregReader = registerPageStateReader('global_audio', () =>
      readGlobalAudioState(activeSongRef.current),
    );

    return () => {
      unsub();
      unregHandler();
      unregReader();
    };
  }, []);
  return null;
}

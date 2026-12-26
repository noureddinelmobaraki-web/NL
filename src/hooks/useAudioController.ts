import { useState, useEffect, useCallback, useRef } from 'react';
import type Hls from 'hls.js';
import type { ErrorData, Events } from 'hls.js';
import { audioManager } from '../audio/audioManager';
import { getOrCreateHls, getHlsClass, safeDetach } from '../audio/hlsPool';
import { THEME_BG_MUSIC, ASSETS } from '../constants/assets';
import { savePrefs, needsUserGesture } from '../utils/userPrefs';
import type { Theme, AudioIntent } from '../utils/userPrefs';
import { useThemeBgMusicSwap } from './useThemeBgMusicSwap';

export interface UseAudioControllerProps {
  isLensGalleryOpen: boolean;
  isGalleryOpen: boolean;
  theme: Theme;
  audioIntent: AudioIntent;
  setAudioIntent: React.Dispatch<React.SetStateAction<AudioIntent>>;
  loaded: boolean;
  setIsGalleryOpen?: (isOpen: boolean) => void;
  setSelectedImageIndex?: (index: number | null) => void;
}

export function useAudioController({
  isLensGalleryOpen,
  isGalleryOpen,
  theme,
  audioIntent,
  setAudioIntent,
  loaded,
  setIsGalleryOpen,
  setSelectedImageIndex,
}: UseAudioControllerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const meBitAudioRef = useRef<HTMLAudioElement | null>(null);
  const meBitHlsAttached = useRef(false);
  const currentBgUrlRef = useRef<string>('');

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMeBitPlaying, setIsMeBitPlaying] = useState(false);

  const isPlayingRef = useRef(isPlaying);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Audio lifecycle for persistent sources
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let cancelled = false;
    let attachedHls: Hls | null = null;
    let hlsErrorEvent: Events.ERROR | null = null;
    let hlsErrHandler: ((_event: Events.ERROR, data: ErrorData) => void) | null = null;
    let onLoadedMetadata: (() => void) | null = null;
    let lensAudio: HTMLAudioElement | null = null;
    let meBitAudio: HTMLAudioElement | null = null;

    // Register immediately with AudioManager
    audioManager.register('bg', audio, 0.7);
    audioManager.setStateCallback((playing) => setIsPlaying(playing));

    const initialThemeValue = theme;
    const initialResolved = initialThemeValue === 'dark' ? 'dark'
      : initialThemeValue === 'light' ? 'light'
      : initialThemeValue === 'bit' ? 'bit'
      : initialThemeValue === 'lite' ? 'lite'
      : 'midnight';
    const url = THEME_BG_MUSIC[initialResolved] ?? ASSETS.media.music;
    currentBgUrlRef.current = url;

    const releaseAudioElement = (el: HTMLAudioElement | null) => {
      if (!el) return;
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // ignore
      }
    };

    const setupHls = async () => {
      // Safari: native HLS support
      if (audio.canPlayType('application/vnd.apple.mpegurl')) {
        if (cancelled) return;
        audio.src = url;
        audio.load();
        onLoadedMetadata = () => {
          audioManager.triggerManifestParsed();
        };
        audio.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
      } else {
        const HlsClass = await getHlsClass();
        if (cancelled) return;
        if (HlsClass.isSupported()) {
          // Chrome/Android/Firefox: use hls.js
          const hls = await getOrCreateHls(url);
          if (cancelled) return;
          hls.attachMedia(audio);
          hls.once(HlsClass.Events.MANIFEST_PARSED, () => {
            if (!cancelled) audioManager.triggerManifestParsed();
          });
          const errHandler = (_event: Events.ERROR, data: ErrorData) => {
            if (!data.fatal) return;
            if (data.type === HlsClass.ErrorTypes.NETWORK_ERROR) hls.startLoad();
            else if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
          };
          hls.on(HlsClass.Events.ERROR, errHandler);
          attachedHls = hls;
          hlsErrorEvent = HlsClass.Events.ERROR;
          hlsErrHandler = errHandler;
        }
      }

      if (cancelled) return;

      // Lens
      lensAudio = new Audio(ASSETS.media.lensMusic);
      lensAudio.crossOrigin = "anonymous";
      lensAudio.loop = true;
      lensAudio.preload = 'none';
      audioManager.register('lens', lensAudio, 0.7);

      // ME bit — element registered but HLS attached lazily.
      // ensureMeBitLoaded() is called by useMeBitPrefetch on hover / intersection / first open.
      meBitAudio = new Audio();
      meBitAudio.crossOrigin = "anonymous";
      meBitAudio.loop = true;
      meBitAudio.preload = 'none';
      meBitAudio.volume = 0;
      meBitAudioRef.current = meBitAudio;
      audioManager.register('mebit', meBitAudio, 0.6);
    };

    void setupHls();

    return () => {
      cancelled = true;
      if (onLoadedMetadata) {
        audio.removeEventListener('loadedmetadata', onLoadedMetadata);
        onLoadedMetadata = null;
      }
      if (attachedHls && hlsErrorEvent && hlsErrHandler) {
        try {
          attachedHls.off(hlsErrorEvent, hlsErrHandler);
        } catch {
          // ignore
        }
        attachedHls = null;
        hlsErrHandler = null;
      }
      if (currentBgUrlRef.current) {
        safeDetach(currentBgUrlRef.current);
      }
      if (meBitHlsAttached.current) {
        safeDetach(ASSETS.media.meBitMusic);
        meBitHlsAttached.current = false;
      }
      audioManager.setStateCallback(null);
      audioManager.pause('lens');
      audioManager.pause('mebit');
      audioManager.stop('bg');
      try { audioManager.unregister('lens'); } catch {}
      try { audioManager.unregister('mebit'); } catch {}
      try { audioManager.unregister('bg'); } catch {}
      releaseAudioElement(audio);
      releaseAudioElement(lensAudio);
      releaseAudioElement(meBitAudio);
      meBitAudioRef.current = null;
    };
  }, []); // runs once on mount

  // ── حظر موسيقى الخلفية كاملةً ما دامت شاشة الاستقبال ظاهرة ──
  // يمنع تشغيل bg (midnight) مع موسيقى intro المستقلة. سلطة صوت واحدة.
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (!loaded) {
      audioManager.suppressBg('loading-screen');
      // Refresh suppressor so it doesn't expire if user stays on LoadingScreen for >30s
      interval = setInterval(() => {
        audioManager.suppressBg('loading-screen');
      }, 10000);
    } else {
      audioManager.releaseBg('loading-screen');
      audioManager.armUserGestureResume(); // ← الآن فقط بعد الدخول الفعلي
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [loaded]);

  const ensureMeBitLoaded = useCallback(async () => {
    if (meBitHlsAttached.current || !meBitAudioRef.current) return;
    const meBitAudio = meBitAudioRef.current;
    const meBitUrl = ASSETS.media.meBitMusic;

    if (meBitAudio.canPlayType('application/vnd.apple.mpegurl')) {
      if (!meBitAudio.src || !meBitAudio.src.includes('m3u8')) {
        meBitAudio.src = meBitUrl;
        meBitAudio.load();
      }
    } else {
      const HlsClass = await getHlsClass();
      if (HlsClass.isSupported()) {
        const hls = await getOrCreateHls(meBitUrl);
        hls.attachMedia(meBitAudio);
        meBitHlsAttached.current = true;
      }
    }
  }, []);

  useThemeBgMusicSwap({
    audioRef,
    currentBgUrlRef,
    theme,
    audioIntent,
    setAudioIntent,
  });

  // Lens suppression (isLensGalleryOpen effect)
  useEffect(() => {
    if (isLensGalleryOpen) {
      audioManager.suppressBg('lens_open');
    } else {
      audioManager.releaseBg('lens_open');
    }
  }, [isLensGalleryOpen]);

  // Suppression is now owned by useMeBitSession inside MeBitGallery.
  // Keep this effect only as a coarse fallback for legacy callers.
  useEffect(() => {
    if (!isGalleryOpen) {
      audioManager.forceReleaseBgPrefix('mebit-session');
    }
  }, [isGalleryOpen]);

  // audioIntent + loaded effect
  useEffect(() => {
    if (!audioRef.current || !loaded) return;
    const audio = audioRef.current;

    if (audioIntent === 'user-playing') {
      if (needsUserGesture()) {
        // Defer until first interaction — same listener as 'initial' branch.
        // Fall through to the gesture wait block below.
      } else {
        audioManager.unpauseBg();
        return;
      }
    }
    if (audioIntent !== 'initial' && !(audioIntent === 'user-playing' && needsUserGesture())) return;

    let active = true;
    const cleanupGestureListeners = () => {
      window.removeEventListener('pointerdown', onInteraction);
      window.removeEventListener('keydown', onInteraction);
      window.removeEventListener('touchend', onInteraction);
    };
    const onInteraction = () => {
      if (!active) return;
      active = false;
      audio.muted = false;
      setAudioIntent('user-playing');
      audioManager.unpauseBg();
      cleanupGestureListeners();
    };
    window.addEventListener('pointerdown', onInteraction, { once: true, passive: true });
    window.addEventListener('keydown', onInteraction, { once: true });
    window.addEventListener('touchend', onInteraction, { once: true, passive: true });

    return () => {
      active = false;
      cleanupGestureListeners();
    };
  }, [audioIntent, loaded, setAudioIntent]);

  // ── Visibility / pageshow recovery (iOS Safari 18 quirks) ────────
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (document.visibilityState !== 'visible') return;
        // Primary: use hardened recoverAudio() from audioManager.
        if (typeof (audioManager as any).recoverAudio === 'function') {
          (audioManager as any).recoverAudio();
        } else {
          // Fallback: best-effort resume.
          if (!audioManager.isSourceActive('song') && !audioManager.isSourceActive('lens') && !audioManager.isSourceActive('mebit')) {
            audioManager.unpauseBg();
          }
        }
      }, 250);
    };

    const onVisibility = () => trigger();
    const onPageShow = () => trigger();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const toggleAudio = useCallback(() => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioManager.pause('bg');
      setIsPlaying(false);
      setAudioIntent('user-paused');
      savePrefs({ audioIntent: 'user-paused' });
    } else {
      audioManager.unpauseBg();
      setIsPlaying(true);
      setAudioIntent('user-playing');
      savePrefs({ audioIntent: 'user-playing' });
    }
  }, [isPlaying, setAudioIntent]);

  const handleSongPlay = useCallback(() => {
    // Unconditionally pause gallery audio before song starts
    audioManager.pause('lens');
    audioManager.pause('mebit');
    // We just update the UI state.
    setIsPlaying(false);
  }, []);

  const handleSongStop = useCallback(() => {
    if (isLensGalleryOpen) {
      audioManager.play('lens');
    }
    if (isGalleryOpen) {
      audioManager.play('mebit');
    }
  }, [isLensGalleryOpen, isGalleryOpen]);

  const handleGalleryOpen = useCallback((index = 0) => {
    ensureMeBitLoaded();
    audioManager.play('mebit');
    if (setIsGalleryOpen) {
      setIsGalleryOpen(true);
    }
    if (setSelectedImageIndex) {
      setSelectedImageIndex(index);
    }
    setIsMeBitPlaying(true);
  }, [setIsGalleryOpen, setSelectedImageIndex, ensureMeBitLoaded]);

  const handleGalleryClose = useCallback(() => {
    audioManager.pause('mebit');
    if (setIsGalleryOpen) {
      setIsGalleryOpen(false);
    }
    setIsMeBitPlaying(false);
  }, [setIsGalleryOpen]);

  const toggleMeBitAudio = useCallback(() => {
    if (!meBitAudioRef.current) return;
    if (isMeBitPlaying) {
      audioManager.pause('mebit');
      setIsMeBitPlaying(false);
    } else {
      audioManager.play('mebit');
      setIsMeBitPlaying(true);
    }
  }, [isMeBitPlaying]);

  return {
    audioRef,
    isPlaying,
    isMeBitPlaying,
    setIsMeBitPlaying,
    toggleAudio,
    handleSongPlay,
    handleSongStop,
    handleGalleryOpen,
    handleGalleryClose,
    toggleMeBitAudio,
    ensureMeBitLoaded,
  };
}

import { useEffect, useState } from 'react';

export interface BilingualPhrase {
  text: string;
  dir: 'ltr' | 'rtl';
}

interface UseBilingualTypewriterOptions {
  phrases: readonly [BilingualPhrase, BilingualPhrase];
  typeSpeedMs?: number;
  eraseSpeedMs?: number;
  pauseMs?: number;
  betweenMs?: number;
  enabled?: boolean;
}

export interface BilingualTypewriterState {
  text: string;
  dir: 'ltr' | 'rtl';
  reducedMotion: boolean;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useBilingualTypewriter({
  phrases,
  typeSpeedMs = 68,
  eraseSpeedMs = 36,
  pauseMs = 1800,
  betweenMs = 260,
  enabled = true,
}: UseBilingualTypewriterOptions): BilingualTypewriterState {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [phraseIndex, setPhraseIndex] = useState<number>(0);
  const [charCount, setCharCount] = useState<number>(() =>
    prefersReducedMotion() ? phrases[0].text.length : 0
  );
  const [phase, setPhase] = useState<'typing' | 'pausing' | 'erasing' | 'waiting'>('typing');

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => {
      const reduced = mq.matches;
      setReducedMotion(reduced);
      if (reduced) {
        setPhraseIndex(0);
        setCharCount(phrases[0].text.length);
        setPhase('pausing');
      }
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [phrases]);

  useEffect(() => {
    if (!enabled || reducedMotion) return;

    const current = phrases[phraseIndex];
    let delay = typeSpeedMs;

    if (phase === 'typing') {
      if (charCount >= current.text.length) {
        const t = window.setTimeout(() => setPhase('pausing'), pauseMs);
        return () => window.clearTimeout(t);
      }
      delay = typeSpeedMs;
      const t = window.setTimeout(() => setCharCount((c) => c + 1), delay);
      return () => window.clearTimeout(t);
    }

    if (phase === 'pausing') {
      const t = window.setTimeout(() => setPhase('erasing'), 40);
      return () => window.clearTimeout(t);
    }

    if (phase === 'erasing') {
      if (charCount <= 0) {
        const t = window.setTimeout(() => {
          setPhraseIndex((idx) => (idx + 1) % phrases.length);
          setPhase('waiting');
        }, betweenMs);
        return () => window.clearTimeout(t);
      }
      delay = eraseSpeedMs;
      const t = window.setTimeout(() => setCharCount((c) => Math.max(0, c - 1)), delay);
      return () => window.clearTimeout(t);
    }

    const t = window.setTimeout(() => setPhase('typing'), 40);
    return () => window.clearTimeout(t);
  }, [enabled, reducedMotion, phrases, phraseIndex, charCount, phase, typeSpeedMs, eraseSpeedMs, pauseMs, betweenMs]);

  if (reducedMotion) {
    return {
      text: phrases[0].text,
      dir: phrases[0].dir,
      reducedMotion: true,
    };
  }

  const active = phrases[phraseIndex];
  return {
    text: active.text.slice(0, charCount),
    dir: active.dir,
    reducedMotion: false,
  };
}

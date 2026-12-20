/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Zero-jump word-by-word RPG typewriter hook for Elohim Concierge.
 * Preserves 100% of Arabic cursive ligatures by pre-laying out words in their
 * final positions and revealing them smoothly while driving a decoupled 135ms
 * fixed-rate mouth interval strictly while `isActivelyTyping === true`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ElohimMouthLayer } from './elohimTypes';

const BASE_WORD_MS = 105;
const COMMA_PAUSE_MS = 210;
const ELLIPSIS_PAUSE_MS = 220;
const SENTENCE_PAUSE_MS = 330;
const MOUTH_INTERVAL_MS = 135;

const COMMA_END_RE = /[,،;؛:]$/;
const SENTENCE_END_RE = /[.!?؟…]$/;
const MOUTH_CYCLE: readonly ElohimMouthLayer[] = [
  'mouth_small',
  'mouth_open',
  'mouth_small',
  'none',
];

export function splitSpeechWords(text: string): string[] {
  if (!text) return [];
  return text.match(/\s*\S+\s*/g) ?? [text];
}

function computeWordDelay(words: readonly string[], index: number): number {
  const token = words[index];
  if (!token) return BASE_WORD_MS;
  const trimmed = token.trim();
  if (!trimmed) return BASE_WORD_MS;

  if (trimmed.endsWith('...')) {
    return index < words.length - 1 ? ELLIPSIS_PAUSE_MS : SENTENCE_PAUSE_MS;
  }
  if (COMMA_END_RE.test(trimmed)) return COMMA_PAUSE_MS;
  if (SENTENCE_END_RE.test(trimmed)) return SENTENCE_PAUSE_MS;
  return Math.min(165, 85 + Math.min(trimmed.length, 10) * 8);
}

export interface UseElohimTypewriterOptions {
  targetText: string;
  lineKey: number;
  streaming?: boolean;
  onLineComplete?: () => void;
}

export interface UseElohimTypewriterResult {
  words: readonly string[];
  revealedCount: number;
  visibleText: string;
  isTyping: boolean;
  isActivelyTyping: boolean;
  mouth: ElohimMouthLayer;
  completeNow: () => void;
}

export function useElohimTypewriter({
  targetText,
  lineKey,
  streaming = false,
  onLineComplete,
}: UseElohimTypewriterOptions): UseElohimTypewriterResult {
  const words = useMemo(() => splitSpeechWords(targetText), [targetText]);
  const [wordCursor, setWordCursor] = useState(0);
  const [mouth, setMouth] = useState<ElohimMouthLayer>('none');

  const wordsLenRef = useRef(words.length);
  const streamingRef = useRef(streaming);
  const onCompleteRef = useRef(onLineComplete);
  const completedKeyRef = useRef(-1);
  const mouthStepRef = useRef(0);

  wordsLenRef.current = words.length;
  streamingRef.current = streaming;
  onCompleteRef.current = onLineComplete;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    completedKeyRef.current = -1;
    mouthStepRef.current = 0;
    setWordCursor(prefersReducedMotion ? wordsLenRef.current : 0);
    setMouth('none');
  }, [lineKey, prefersReducedMotion]);

  useEffect(() => {
    if (prefersReducedMotion) {
      setWordCursor(words.length);
      if (!streaming && words.length > 0 && completedKeyRef.current !== lineKey) {
        completedKeyRef.current = lineKey;
        onCompleteRef.current?.();
      }
      return;
    }

    if (wordCursor >= words.length) {
      if (!streaming && words.length > 0 && completedKeyRef.current !== lineKey) {
        completedKeyRef.current = lineKey;
        onCompleteRef.current?.();
      }
      return;
    }

    const delay = computeWordDelay(words, wordCursor);
    const timer = window.setTimeout(() => {
      setWordCursor((prev) => Math.min(prev + 1, wordsLenRef.current));
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [wordCursor, words, lineKey, streaming, prefersReducedMotion]);

  const isActivelyTyping = !prefersReducedMotion && wordCursor < words.length;

  useEffect(() => {
    if (!isActivelyTyping) {
      setMouth('none');
      return;
    }

    mouthStepRef.current = 0;
    setMouth(MOUTH_CYCLE[0]);

    const intervalId = window.setInterval(() => {
      mouthStepRef.current = (mouthStepRef.current + 1) % MOUTH_CYCLE.length;
      setMouth(MOUTH_CYCLE[mouthStepRef.current]);
    }, MOUTH_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      setMouth('none');
    };
  }, [isActivelyTyping]);

  const completeNow = useCallback(() => {
    setWordCursor(wordsLenRef.current);
    setMouth('none');
    if (!streamingRef.current && wordsLenRef.current > 0 && completedKeyRef.current !== lineKey) {
      completedKeyRef.current = lineKey;
      onCompleteRef.current?.();
    }
  }, [lineKey]);

  const revealedCount = prefersReducedMotion ? words.length : Math.min(wordCursor, words.length);
  const isTyping = revealedCount < words.length || streaming;
  const visibleText = words.slice(0, revealedCount).join('');

  return { words, revealedCount, visibleText, isTyping, isActivelyTyping, mouth, completeNow };
}

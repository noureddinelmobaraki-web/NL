/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Punctuation-aware RPG typewriter hook for Elohim Concierge.
 * Steady 34ms character reveal decoupled from a fixed-rate 135ms mouth interval
 * driven strictly while `isActivelyTyping === true`.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ElohimMouthLayer } from './elohimTypes';

const BASE_CHAR_MS = 34;
const COMMA_PAUSE_MS = 180;
const SENTENCE_PAUSE_MS = 320;
const MOUTH_INTERVAL_MS = 135;

const COMMA_CHARS = new Set([',', '،', ';', '؛', ':']);
const SENTENCE_CHARS = new Set(['.', '!', '?', '؟', '…']);
const MOUTH_CYCLE: readonly ElohimMouthLayer[] = [
  'mouth_small',
  'mouth_open',
  'mouth_small',
  'none',
];

function computeCharDelay(text: string, index: number): number {
  const ch = text[index];
  if (!ch) return BASE_CHAR_MS;
  if (COMMA_CHARS.has(ch)) return COMMA_PAUSE_MS;
  if (SENTENCE_CHARS.has(ch)) {
    if (ch === '.' && text[index + 1] === '.') {
      return BASE_CHAR_MS;
    }
    return SENTENCE_PAUSE_MS;
  }
  return BASE_CHAR_MS;
}

export interface UseElohimTypewriterOptions {
  targetText: string;
  lineKey: number;
  streaming?: boolean;
  onLineComplete?: () => void;
}

export interface UseElohimTypewriterResult {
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
  const [cursor, setCursor] = useState(0);
  const [mouth, setMouth] = useState<ElohimMouthLayer>('none');

  const targetRef = useRef(targetText);
  const streamingRef = useRef(streaming);
  const onCompleteRef = useRef(onLineComplete);
  const completedKeyRef = useRef(-1);
  const mouthStepRef = useRef(0);

  targetRef.current = targetText;
  streamingRef.current = streaming;
  onCompleteRef.current = onLineComplete;

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    completedKeyRef.current = -1;
    mouthStepRef.current = 0;
    setCursor(prefersReducedMotion ? targetRef.current.length : 0);
    setMouth('none');
  }, [lineKey, prefersReducedMotion]);

  useEffect(() => {
    if (prefersReducedMotion) {
      setCursor(targetText.length);
      if (!streaming && targetText.length > 0 && completedKeyRef.current !== lineKey) {
        completedKeyRef.current = lineKey;
        onCompleteRef.current?.();
      }
      return;
    }

    if (cursor >= targetText.length) {
      if (!streaming && targetText.length > 0 && completedKeyRef.current !== lineKey) {
        completedKeyRef.current = lineKey;
        onCompleteRef.current?.();
      }
      return;
    }

    const delay = computeCharDelay(targetText, cursor);
    const timer = window.setTimeout(() => {
      setCursor((prev) => Math.min(prev + 1, targetRef.current.length));
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [cursor, targetText, lineKey, streaming, prefersReducedMotion]);

  const isActivelyTyping = !prefersReducedMotion && cursor < targetText.length;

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
    setCursor(targetRef.current.length);
    setMouth('none');
    if (!streamingRef.current && targetRef.current.length > 0 && completedKeyRef.current !== lineKey) {
      completedKeyRef.current = lineKey;
      onCompleteRef.current?.();
    }
  }, [lineKey]);

  const isTyping = cursor < targetText.length || streaming;
  const visibleText = targetText.slice(0, cursor);

  return { visibleText, isTyping, isActivelyTyping, mouth, completeNow };
}

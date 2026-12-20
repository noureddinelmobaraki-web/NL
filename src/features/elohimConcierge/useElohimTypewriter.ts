/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Punctuation-aware RPG typewriter hook for Elohim Concierge.
 * Base cadence: 28ms; commas/semicolons: 180ms; final sentence punctuation: 320ms
 * (without stalling on consecutive `...` dots). Drives mouth visemes and voice blips.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ElohimMouthLayer } from './elohimTypes';

const BASE_CHAR_MS = 28;
const COMMA_PAUSE_MS = 180;
const SENTENCE_PAUSE_MS = 320;

const COMMA_CHARS = new Set([',', '،', ';', '؛', ':']);
const SENTENCE_CHARS = new Set(['.', '!', '?', '؟', '…']);
const MOUTH_CYCLE: readonly ElohimMouthLayer[] = [
  'mouth_small',
  'mouth_open',
  'mouth_soft_smile',
  'mouth_open',
];

function computeCharDelay(text: string, index: number): number {
  const ch = text[index];
  if (!ch) return BASE_CHAR_MS;
  if (COMMA_CHARS.has(ch)) return COMMA_PAUSE_MS;
  if (SENTENCE_CHARS.has(ch)) {
    // Do not stall on interior dots of `...`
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
  onBlip?: (char: string) => void;
  onLineComplete?: () => void;
}

export interface UseElohimTypewriterResult {
  visibleText: string;
  isTyping: boolean;
  mouth: ElohimMouthLayer;
  completeNow: () => void;
}

export function useElohimTypewriter({
  targetText,
  lineKey,
  streaming = false,
  onBlip,
  onLineComplete,
}: UseElohimTypewriterOptions): UseElohimTypewriterResult {
  const [cursor, setCursor] = useState(0);
  const [mouth, setMouth] = useState<ElohimMouthLayer>('none');

  const targetRef = useRef(targetText);
  const streamingRef = useRef(streaming);
  const onBlipRef = useRef(onBlip);
  const onCompleteRef = useRef(onLineComplete);
  const completedKeyRef = useRef(-1);
  const mouthStepRef = useRef(0);

  targetRef.current = targetText;
  streamingRef.current = streaming;
  onBlipRef.current = onBlip;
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
      setMouth('none');
      if (!streaming && targetText.length > 0 && completedKeyRef.current !== lineKey) {
        completedKeyRef.current = lineKey;
        onCompleteRef.current?.();
      }
      return;
    }

    if (cursor >= targetText.length) {
      setMouth('none');
      if (!streaming && targetText.length > 0 && completedKeyRef.current !== lineKey) {
        completedKeyRef.current = lineKey;
        onCompleteRef.current?.();
      }
      return;
    }

    const ch = targetText[cursor];
    const delay = computeCharDelay(targetText, cursor);

    const timer = window.setTimeout(() => {
      if (ch && !/\s/.test(ch)) {
        if (COMMA_CHARS.has(ch) || SENTENCE_CHARS.has(ch)) {
          setMouth('mouth_soft_smile');
        } else {
          mouthStepRef.current = (mouthStepRef.current + 1) % MOUTH_CYCLE.length;
          setMouth(MOUTH_CYCLE[mouthStepRef.current]);
          onBlipRef.current?.(ch);
        }
      } else {
        setMouth('none');
      }
      setCursor((prev) => Math.min(prev + 1, targetRef.current.length));
    }, delay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [cursor, targetText, lineKey, streaming, prefersReducedMotion]);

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

  return { visibleText, isTyping, mouth, completeNow };
}

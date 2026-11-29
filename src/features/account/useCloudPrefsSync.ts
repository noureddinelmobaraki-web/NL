/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Cloud User Preferences Sync (`public.profiles.preferences`)
 * - Hydrates theme, language, and subtitle preferences once on sign-in.
 * - Debounces (1500ms) any preference updates into a single lightweight PATCH.
 */

import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../config/supabase';
import { useAuthOptional } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';
import type { Theme } from '../../utils/userPrefs';
import { applyDirection } from '../../i18n';

const VALID_THEMES = new Set<Theme>(['dark', 'light', 'bit', 'midnight', 'lite', 'retro']);
const SUBTITLE_PREF_KEY = 'nl_cinema_subtitle_prefs_v1';
const DEBOUNCE_MS = 1500;

export interface CloudUserPreferences {
  theme?: Theme;
  language?: string;
  subtitle?: Record<string, unknown>;
}

function readLocalSubtitlePrefs(): Record<string, unknown> | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = localStorage.getItem(SUBTITLE_PREF_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

export function useCloudPrefsSync(): void {
  const auth = useAuthOptional();
  const userId = auth?.user?.id ?? null;
  const { theme, setTheme } = useAppContext();
  const { i18n } = useTranslation();

  const hydratedUserRef = useRef<string | null>(null);
  const applyingCloudRef = useRef(false);
  const lastPushedSignatureRef = useRef<string>('');
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 1. Hydrate preferences once on sign-in
  useEffect(() => {
    if (!userId) {
      hydratedUserRef.current = null;
      lastPushedSignatureRef.current = '';
      return;
    }
    if (hydratedUserRef.current === userId) return;

    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('preferences')
          .eq('id', userId)
          .maybeSingle<{ preferences: CloudUserPreferences | null }>();

        if (cancelled) return;
        hydratedUserRef.current = userId;

        if (error || !data?.preferences || typeof data.preferences !== 'object') {
          return;
        }

        const prefs = data.preferences;
        applyingCloudRef.current = true;

        if (prefs.theme && VALID_THEMES.has(prefs.theme)) {
          setTheme(prefs.theme);
        }

        if (
          typeof prefs.language === 'string' &&
          prefs.language.trim() &&
          prefs.language !== (i18n.resolvedLanguage || i18n.language)
        ) {
          void i18n.changeLanguage(prefs.language);
          applyDirection(prefs.language);
        }

        if (prefs.subtitle && typeof prefs.subtitle === 'object') {
          try {
            localStorage.setItem(SUBTITLE_PREF_KEY, JSON.stringify(prefs.subtitle));
          } catch {
            // ignore storage errors
          }
        }

        lastPushedSignatureRef.current = JSON.stringify({
          theme: prefs.theme ?? theme,
          language: prefs.language ?? (i18n.resolvedLanguage || i18n.language || 'en'),
          subtitle: prefs.subtitle ?? readLocalSubtitlePrefs() ?? null,
        });
      } catch {
        hydratedUserRef.current = userId;
      } finally {
        window.setTimeout(() => {
          applyingCloudRef.current = false;
        }, 0);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, setTheme, i18n, theme]);

  // 2. Debounced push whenever theme or language changes while authenticated
  const currentLang = i18n.resolvedLanguage || i18n.language || 'en';

  useEffect(() => {
    if (!userId || hydratedUserRef.current !== userId || applyingCloudRef.current) {
      return;
    }

    const subtitle = readLocalSubtitlePrefs();
    const payload: CloudUserPreferences = {
      theme,
      language: currentLang,
      ...(subtitle ? { subtitle } : {}),
    };
    const sig = JSON.stringify({
      theme: payload.theme,
      language: payload.language,
      subtitle: payload.subtitle ?? null,
    });

    if (sig === lastPushedSignatureRef.current) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      lastPushedSignatureRef.current = sig;
      void supabase
        .from('profiles')
        .update({ preferences: payload })
        .eq('id', userId);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [userId, theme, currentLang]);
}

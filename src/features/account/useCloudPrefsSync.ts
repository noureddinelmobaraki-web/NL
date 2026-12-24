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
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useAppThemeLang } from '../../context/AppContext';
import type { Theme } from '../../utils/userPrefs';
import { applyDirection } from '../../i18n';

const SUBTITLE_PREF_KEY = 'nl_cinema_subtitle_prefs_v1';
const DEBOUNCE_MS = 2500;
const hydratedPrefsCache = new Map<string, CloudUserPreferences | null>();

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
  const auth = useAuthSessionOptional();
  const userId = auth?.user?.id ?? null;
  const { theme } = useAppThemeLang();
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

    const currentLangAtBoot = i18n.resolvedLanguage || i18n.language || 'en';
    const setBaselineSig = (prefs: CloudUserPreferences | null) => {
      lastPushedSignatureRef.current = JSON.stringify({
        theme: prefs?.theme ?? theme,
        language: prefs?.language ?? currentLangAtBoot,
        subtitle: prefs?.subtitle ?? readLocalSubtitlePrefs() ?? null,
      });
    };

    const applyCloudPrefs = (prefs: CloudUserPreferences | null) => {
      if (!prefs || typeof prefs !== 'object') {
        setBaselineSig(null);
        return;
      }
      applyingCloudRef.current = true;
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

      setBaselineSig(prefs);
      window.setTimeout(() => {
        applyingCloudRef.current = false;
      }, 0);
    };

    if (hydratedPrefsCache.has(userId)) {
      hydratedUserRef.current = userId;
      applyCloudPrefs(hydratedPrefsCache.get(userId) ?? null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const { supabase } = await import('../../config/supabase');
        if (cancelled) return;
        const { data, error } = await supabase
          .from('profiles')
          .select('preferences')
          .eq('id', userId)
          .maybeSingle<{ preferences: CloudUserPreferences | null }>();

        if (cancelled) return;
        hydratedUserRef.current = userId;

        const prefs =
          !error && data?.preferences && typeof data.preferences === 'object'
            ? data.preferences
            : null;
        if (!error) {
          hydratedPrefsCache.set(userId, prefs);
        }
        applyCloudPrefs(prefs);
      } catch {
        hydratedUserRef.current = userId;
        setBaselineSig(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, i18n]);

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
      hydratedPrefsCache.set(userId, payload);
      void import('../../config/supabase').then(({ supabase }) =>
        supabase
          .from('profiles')
          .update({ preferences: payload })
          .eq('id', userId),
      );
    }, DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [userId, theme, currentLang]);
}

import { useCallback, useState } from 'react';
import type {
  EditorialStudioConfig,
  ResolutionPreset,
  StudioProfilePreset,
} from '../types/editorial.types';
import { RESOLUTION_PRESETS } from '../types/editorial.types';

const PROFILES_STORAGE_KEY = 'nl_editorial_studio_profiles_v2';

export function createDefaultStudioConfig(): EditorialStudioConfig {
  return {
    styleId: 'webgl',
    cover: {
      sourceUrl: null,
      sourceType: 'none',
      overlayId: 'none',
      overlayBlend: 'auto',
      overlayOpacity: 0.72,
      frameId: 'none',
      frameIntensity: 0.85,
      frameColor: '#D4AF37',
      frameWidth: 1.0,
      frameGlow: 0.85,
      frameSpeed: 1.0,
      frameDensity: 1.0,
      frameWallReach: 1.0,
      songTitleBelow: '',
      bgTextureMode: 'cover_blur',
      customBgImageUrl: null,
      bgBaseColor: '#050507',
      bgBlurPx: 60,
      bgTextureOpacity: 0.08,
      coverShadowStrength: 1.0,
      coverVideoSpeed: 1.0,
      coverVideoBrightness: 1.0,
      coverVideoContrast: 1.0,
      coverVideoSaturation: 1.0,
      autoVocalEntry: true,
      tIntro: 0.0,
      tCenterHold: 1.2,
      tVocalEntry: 2.4,
      shiftDurationMs: 800,
      coverScale: 0.84,
      coverAnchorX: 74,
    },
    beatFx: {
      enabled: false,
      method: 'bass',
      sensitivity: 1.0,
      zoomMode: 'unit',
      zoomStrength: 0.1,
      colorPulse: 0.35,
      glowStrength: 0.3,
      glowColor: '#D6B882',
      threshold: 0.1,
      punch: 1.25,
      smooth: 0.38,
      rotationJitter: 0,
      shakeStrength: 0,
    },
    fade: {
      enabled: true,
      autoDurationFromLyrics: true,
      fadeInSec: 2.2,
      fadeOutSec: 2.6,
      fadeInBlurPx: 32,
      outroSignature: 'Nordine GB',
    },
    liquidGlass: {
      enabled: true,
      refractionStrength: 0.18,
      chromaticAberration: 0.0025,
      specularIntensity: 0.15,
      edgeThickness: 0.48,
      flowSpeed: 1.0,
      bulge: 0.18,
      noiseAmp: 0.07,
      radius: 0.48,
    },
    optical35mm: {
      enabled: true,
      halationStrength: 0.1,
      grainIntensity: 0.045,
      grainFps: 24,
      grainBlendMode: 'overlay',
      bloomThreshold: 0.85,
      vignetteStrength: 0.12,
    },
    typography: {
      fontFamily: 'Cinzel',
      arabicFontFamily: 'Cairo',
      fontSizeScale: 1.0,
      fontSizePx: 44,
      fontWeight: 600,
      letterSpacing: 0.12,
      lineHeight: 1.7,
      latinUppercase: true,
      textColor: '#F2EFE9',
      activeWordColor: '#FFFFFF',
      dimWordOpacity: 0.35,
      interruptScale: 1.6,
      interruptMarker: '*******',
      scrollDamping: 6.5,
    },
    exportConfig: {
      preset: '1080p',
      width: 1920,
      height: 1080,
      fps: 30,
      format: 'mp4',
      quality: 'high',
      bitrateMbps: 16,
      audioBitrateKbps: 256,
      trialMode: false,
      trialDurationSec: 30,
      cloudVideoCodec: 'hevc',
    },
    colorRules: [],
  };
}

function loadStoredProfiles(): StudioProfilePreset[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StudioProfilePreset[]) : [];
  } catch {
    return [];
  }
}

function persistProfiles(profiles: StudioProfilePreset[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // ignore storage quota
  }
}

function mergeWithDefaults(partial: Partial<EditorialStudioConfig>): EditorialStudioConfig {
  const def = createDefaultStudioConfig();
  return {
    ...def,
    ...partial,
    cover: { ...def.cover, ...(partial.cover ?? {}) },
    beatFx: { ...def.beatFx, ...(partial.beatFx ?? {}) },
    fade: { ...def.fade, ...(partial.fade ?? {}) },
    liquidGlass: { ...def.liquidGlass, ...(partial.liquidGlass ?? {}) },
    optical35mm: { ...def.optical35mm, ...(partial.optical35mm ?? {}) },
    typography: { ...def.typography, ...(partial.typography ?? {}) },
    exportConfig: { ...def.exportConfig, ...(partial.exportConfig ?? {}) },
    colorRules: Array.isArray(partial.colorRules) ? partial.colorRules : def.colorRules,
  };
}

export function useStudioConfig(initialSongTitle?: string) {
  const [config, setConfig] = useState<EditorialStudioConfig>(() => {
    const def = createDefaultStudioConfig();
    if (initialSongTitle) {
      def.cover.songTitleBelow = initialSongTitle;
    }
    return def;
  });

  const [profiles, setProfiles] = useState<StudioProfilePreset[]>(() => loadStoredProfiles());

  const updateConfig = useCallback(
    (updater: (prev: EditorialStudioConfig) => EditorialStudioConfig) => {
      setConfig((prev) => updater(prev));
    },
    []
  );

  const patchSection = useCallback(
    <K extends keyof EditorialStudioConfig>(
      section: K,
      patch: Partial<EditorialStudioConfig[K]>
    ) => {
      setConfig((prev) => {
        const current = prev[section];
        if (current && typeof current === 'object' && !Array.isArray(current)) {
          return {
            ...prev,
            [section]: { ...current, ...patch },
          };
        }
        return prev;
      });
    },
    []
  );

  const setResolutionPreset = useCallback((preset: ResolutionPreset) => {
    const found = RESOLUTION_PRESETS.find((r) => r.preset === preset);
    setConfig((prev) => ({
      ...prev,
      exportConfig: {
        ...prev.exportConfig,
        preset,
        ...(found && preset !== 'custom' ? { width: found.width, height: found.height } : {}),
      },
    }));
  }, []);

  const resetConfig = useCallback(() => {
    setConfig((prev) => {
      const fresh = createDefaultStudioConfig();
      fresh.cover.sourceUrl = prev.cover.sourceUrl;
      fresh.cover.sourceType = prev.cover.sourceType;
      fresh.cover.songTitleBelow = prev.cover.songTitleBelow;
      return fresh;
    });
  }, []);

  const saveProfile = useCallback(
    (name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const entry: StudioProfilePreset = {
        id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        updatedAt: new Date().toISOString(),
        config: {
          ...config,
          // Never persist ephemeral blob URLs inside localStorage profiles
          cover: {
            ...config.cover,
            sourceUrl: config.cover.sourceUrl?.startsWith('blob:') ? null : config.cover.sourceUrl,
            customBgImageUrl: config.cover.customBgImageUrl?.startsWith('blob:')
              ? null
              : config.cover.customBgImageUrl,
          },
        },
      };
      setProfiles((prev) => {
        const next = [entry, ...prev.filter((p) => p.name !== cleanName)].slice(0, 24);
        persistProfiles(next);
        return next;
      });
    },
    [config]
  );

  const loadProfile = useCallback((id: string) => {
    setProfiles((currentProfiles) => {
      const found = currentProfiles.find((p) => p.id === id);
      if (found) {
        setConfig((prev) => {
          const merged = mergeWithDefaults(found.config);
          // Keep currently loaded local blob cover if preset had none
          if (!merged.cover.sourceUrl && prev.cover.sourceUrl) {
            merged.cover.sourceUrl = prev.cover.sourceUrl;
            merged.cover.sourceType = prev.cover.sourceType;
          }
          return merged;
        });
      }
      return currentProfiles;
    });
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setProfiles((prev) => {
      const next = prev.filter((p) => p.id !== id);
      persistProfiles(next);
      return next;
    });
  }, []);

  return {
    config,
    setConfig,
    updateConfig,
    patchSection,
    setResolutionPreset,
    resetConfig,
    profiles,
    saveProfile,
    loadProfile,
    deleteProfile,
  };
}

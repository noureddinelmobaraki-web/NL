import { useCallback, useEffect, useMemo, useState } from 'react';
import { useStudioModelManager } from '../../studioAdmin/useStudioModelManager';
import type { ResolvedStudioWindowModel } from '../../studioAdmin/studioAdminTypes';
import {
  AI_VIDEO_MODELS,
  getAiVideoModelById,
  getAiVideoModelsForSubWindow,
} from '../constants/aiVideoModels';
import { fetchStudioMediaCapabilities } from '../services/aiVideoClient';
import type {
  AiVideoAspectRatio,
  AiVideoCameraPreset,
  AiVideoGenerationMode,
  AiVideoModelId,
  AiVideoModelSpec,
  AiVideoRelightLookId,
  AiVideoStudioTab,
  AiVideoSubWindowId,
} from '../types/aiVideo.types';

const DEFAULT_CONFIGURED_EXTERNAL_VIDEO_IDS = new Set<string>(
  AI_VIDEO_MODELS.filter(
    (m) => m.providerKind === 'external_api' && m.defaultConfiguredInWorker,
  ).map((m) => m.id),
);

export type ResolvedAiVideoModel = ResolvedStudioWindowModel<
  AiVideoModelSpec & { name: string }
>;

function normalizeSubWindow(tab: AiVideoStudioTab): AiVideoSubWindowId {
  if (tab === 'avatar') return 'avatar_dub_swap';
  if (tab === 'gallery' || tab === 'explore' || tab === 'admin') return 'generate';
  return tab;
}

export function useAiVideoModels(isAdminUser = false) {
  const adminManager = useStudioModelManager('aiVideo');

  const [activeTab, setActiveTab] = useState<AiVideoStudioTab>('generate');
  const [selectedModelId, setSelectedModelId] = useState<AiVideoModelId>('ltx_2_5');
  const [selectedMode, setSelectedMode] = useState<AiVideoGenerationMode>('t2v');
  const [aspectRatio, setAspectRatio] = useState<AiVideoAspectRatio>('16:9');
  const [durationSec, setDurationSec] = useState<number>(6);
  const [steps, setSteps] = useState<number>(11);
  const [syncAudio, setSyncAudio] = useState<boolean>(true);
  const [seedInput, setSeedInput] = useState<string>('');
  const [cameraLoraPreset, setCameraLoraPreset] =
    useState<AiVideoCameraPreset>('Dolly In');

  // Part 3 specialty controls state
  const [upscaleFactor, setUpscaleFactor] = useState<2 | 4 | 8>(4);
  const [targetFps, setTargetFps] = useState<24 | 60 | 120>(60);
  const [deblurStrength, setDeblurStrength] = useState<number>(0.55);
  const [colorizeVintage, setColorizeVintage] = useState<boolean>(false);
  const [chunkSizeSec, setChunkSizeSec] = useState<10 | 20 | 30>(20);
  const [azimuth, setAzimuth] = useState<number>(45);
  const [elevation, setElevation] = useState<number>(25);
  const [hardness, setHardness] = useState<number>(0.65);
  const [relightLook, setRelightLook] = useState<AiVideoRelightLookId>('golden_hour');

  const [externalVideoReadyIds, setExternalVideoReadyIds] = useState<Set<string>>(
    () => new Set(DEFAULT_CONFIGURED_EXTERNAL_VIDEO_IDS),
  );

  useEffect(() => {
    let mounted = true;
    void fetchStudioMediaCapabilities().then((caps) => {
      if (!mounted || !caps || !Array.isArray(caps.externalVideoReady)) return;
      setExternalVideoReadyIds(new Set(caps.externalVideoReady));
    });
    return () => {
      mounted = false;
    };
  }, []);

  const selectedModel = useMemo(
    () => getAiVideoModelById(selectedModelId),
    [selectedModelId],
  );

  const unconfiguredExternalModelIds = useMemo(() => {
    const set = new Set<AiVideoModelId>();
    for (const m of AI_VIDEO_MODELS) {
      if (m.providerKind === 'external_api' && !externalVideoReadyIds.has(m.id)) {
        set.add(m.id);
      }
    }
    return set;
  }, [externalVideoReadyIds]);

  const activeWindowKey = normalizeSubWindow(activeTab);

  const { visibleModels, hiddenModels } = useMemo(() => {
    const windowList = getAiVideoModelsForSubWindow(activeWindowKey);
    const filteredList = (
      isAdminUser
        ? windowList
        : windowList.filter(
            (m) => m.providerKind !== 'external_api' || externalVideoReadyIds.has(m.id),
          )
    ).map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.descriptionAr,
    }));

    const resolvedWindow = adminManager.resolveModelsForWindow(
      activeWindowKey,
      filteredList,
    );

    const allDecorated = AI_VIDEO_MODELS.map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.descriptionAr,
    }));
    const allResolved = adminManager.resolveModelsForWindow('all', allDecorated);

    return {
      visibleModels: resolvedWindow.visibleModels,
      hiddenModels: allResolved.hiddenModels,
    };
  }, [activeWindowKey, adminManager, externalVideoReadyIds, isAdminUser]);

  const handleSelectModel = useCallback((modelId: AiVideoModelId) => {
    const spec = getAiVideoModelById(modelId);
    setSelectedModelId(modelId);
    setSelectedMode((prev) =>
      spec.supportedModes.includes(prev) ? prev : spec.supportedModes[0],
    );
    setDurationSec(spec.defaultDurationSec);
    setSteps(spec.defaultSteps);
    setSyncAudio(spec.syncAudio);
  }, []);

  const handleSwitchTab = useCallback(
    (tab: AiVideoStudioTab) => {
      setActiveTab(tab);
      if (tab === 'gallery' || tab === 'explore' || tab === 'admin') return;
      const windowKey = normalizeSubWindow(tab);
      const candidates = getAiVideoModelsForSubWindow(windowKey);
      if (candidates.length > 0 && !candidates.some((m) => m.id === selectedModelId)) {
        handleSelectModel(candidates[0].id);
      }
    },
    [handleSelectModel, selectedModelId],
  );

  return {
    activeTab,
    activeWindowKey,
    setActiveTab: handleSwitchTab,
    selectedModelId,
    selectedModel,
    visibleModels,
    hiddenModels,
    adminManager,
    unconfiguredExternalModelIds,
    handleSelectModel,
    selectedMode,
    setSelectedMode,
    aspectRatio,
    setAspectRatio,
    durationSec,
    setDurationSec,
    steps,
    setSteps,
    syncAudio,
    setSyncAudio,
    seedInput,
    setSeedInput,
    cameraLoraPreset,
    setCameraLoraPreset,
    upscaleFactor,
    setUpscaleFactor,
    targetFps,
    setTargetFps,
    deblurStrength,
    setDeblurStrength,
    colorizeVintage,
    setColorizeVintage,
    chunkSizeSec,
    setChunkSizeSec,
    azimuth,
    setAzimuth,
    elevation,
    setElevation,
    hardness,
    setHardness,
    relightLook,
    setRelightLook,
  };
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AI_VIDEO_MODELS, getAiVideoModelById } from '../constants/aiVideoModels';
import { fetchStudioMediaCapabilities } from '../services/aiVideoClient';
import type {
  AiVideoAspectRatio,
  AiVideoCameraPreset,
  AiVideoGenerationMode,
  AiVideoModelId,
  AiVideoStudioTab,
} from '../types/aiVideo.types';

const DEFAULT_CONFIGURED_EXTERNAL_VIDEO_IDS = new Set<string>(
  AI_VIDEO_MODELS.filter(
    (m) => m.providerKind === 'external_api' && m.defaultConfiguredInWorker,
  ).map((m) => m.id),
);

export function useAiVideoModels(isAdminUser = false) {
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

  const visibleModels = useMemo(() => {
    const baseList =
      activeTab === 'avatar'
        ? AI_VIDEO_MODELS.filter((m) => m.category === 'lipsyncAvatar')
        : AI_VIDEO_MODELS.filter(
            (m) => m.category === 'video' || m.category === 'upscale',
          );

    if (isAdminUser) {
      return baseList;
    }

    return baseList.filter(
      (m) => m.providerKind !== 'external_api' || externalVideoReadyIds.has(m.id),
    );
  }, [activeTab, externalVideoReadyIds, isAdminUser]);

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
      if (tab === 'avatar') {
        const current = getAiVideoModelById(selectedModelId);
        if (current.category !== 'lipsyncAvatar') {
          handleSelectModel('longcat_avatar_1_6');
        }
      } else if (tab === 'generate') {
        const current = getAiVideoModelById(selectedModelId);
        if (current.category === 'lipsyncAvatar') {
          handleSelectModel('ltx_2_5');
        }
      }
    },
    [handleSelectModel, selectedModelId],
  );

  return {
    activeTab,
    setActiveTab: handleSwitchTab,
    selectedModelId,
    selectedModel,
    visibleModels,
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
  };
}

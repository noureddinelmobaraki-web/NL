import { useCallback, useMemo, useState } from 'react';
import { AI_VIDEO_MODELS, getAiVideoModelById } from '../constants/aiVideoModels';
import type {
  AiVideoAspectRatio,
  AiVideoGenerationMode,
  AiVideoModelId,
  AiVideoStudioTab,
} from '../types/aiVideo.types';

export function useAiVideoModels() {
  const [activeTab, setActiveTab] = useState<AiVideoStudioTab>('generate');
  const [selectedModelId, setSelectedModelId] = useState<AiVideoModelId>('ltx_2_5');
  const [selectedMode, setSelectedMode] = useState<AiVideoGenerationMode>('t2v');
  const [aspectRatio, setAspectRatio] = useState<AiVideoAspectRatio>('16:9');
  const [durationSec, setDurationSec] = useState<number>(6);
  const [steps, setSteps] = useState<number>(11);
  const [syncAudio, setSyncAudio] = useState<boolean>(true);
  const [seedInput, setSeedInput] = useState<string>('');

  const selectedModel = useMemo(
    () => getAiVideoModelById(selectedModelId),
    [selectedModelId],
  );

  const visibleModels = useMemo(() => {
    if (activeTab === 'avatar') {
      return AI_VIDEO_MODELS.filter((m) => m.category === 'lipsyncAvatar');
    }
    return AI_VIDEO_MODELS.filter(
      (m) => m.category === 'video' || m.category === 'upscale',
    );
  }, [activeTab]);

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
          handleSelectModel('live_portrait');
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
  };
}

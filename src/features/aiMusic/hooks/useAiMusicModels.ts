import { useMemo, useState } from 'react';
import {
  AI_MUSIC_MODELS,
  AI_MUSIC_MODE_TABS,
  getAiMusicModelById,
} from '../constants/aiMusicModels';
import type {
  AiMusicMode,
  AiMusicModelId,
  AiMusicModelSpec,
} from '../types/aiMusic.types';

export function useAiMusicModels(initialModelId: AiMusicModelId = 'ace_step_1_5') {
  const [selectedModelId, setSelectedModelId] =
    useState<AiMusicModelId>(initialModelId);
  const [activeModeFilter, setActiveModeFilter] = useState<'all' | AiMusicMode>('all');

  const selectedModel: AiMusicModelSpec = useMemo(
    () => getAiMusicModelById(selectedModelId),
    [selectedModelId],
  );

  const filteredModels = useMemo(() => {
    if (activeModeFilter === 'all') return AI_MUSIC_MODELS;
    return AI_MUSIC_MODELS.filter((m) => m.mode === activeModeFilter);
  }, [activeModeFilter]);

  const selectModel = (modelId: AiMusicModelId) => {
    setSelectedModelId(modelId);
  };

  return {
    allModels: AI_MUSIC_MODELS,
    modeTabs: AI_MUSIC_MODE_TABS,
    selectedModelId,
    selectedModel,
    activeModeFilter,
    setActiveModeFilter,
    filteredModels,
    selectModel,
  };
}

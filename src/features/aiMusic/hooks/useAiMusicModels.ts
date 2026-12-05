import { useCallback, useMemo, useState } from 'react';
import { useStudioModelManager } from '../../studioAdmin/useStudioModelManager';
import type { ResolvedStudioWindowModel } from '../../studioAdmin/studioAdminTypes';
import {
  AI_MUSIC_MODELS,
  AI_MUSIC_MODE_TABS,
  AI_MUSIC_SUB_WINDOW_TABS,
  getAiMusicModelById,
  getAiMusicModelsForSubWindow,
} from '../constants/aiMusicModels';
import type {
  AiMusicModelId,
  AiMusicModelSpec,
  AiMusicSubWindowId,
} from '../types/aiMusic.types';

export type ResolvedAiMusicModel = ResolvedStudioWindowModel<
  AiMusicModelSpec & { name: string }
>;

export function useAiMusicModels(initialModelId: AiMusicModelId = 'ace_step_1_5') {
  const adminManager = useStudioModelManager('aiMusic');

  const [selectedModelId, setSelectedModelId] =
    useState<AiMusicModelId>(initialModelId);
  const [activeSubWindow, setActiveSubWindow] =
    useState<AiMusicSubWindowId>('song_gen');

  const selectedModel: AiMusicModelSpec = useMemo(
    () => getAiMusicModelById(selectedModelId),
    [selectedModelId],
  );

  const { visibleModels, hiddenModels } = useMemo(() => {
    const baseWindowList = getAiMusicModelsForSubWindow(activeSubWindow).map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.descriptionAr,
    }));
    const resolvedWindow = adminManager.resolveModelsForWindow(
      activeSubWindow,
      baseWindowList,
    );

    const allDecorated = AI_MUSIC_MODELS.map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.descriptionAr,
    }));
    const allResolved = adminManager.resolveModelsForWindow('all', allDecorated);

    return {
      visibleModels: resolvedWindow.visibleModels,
      hiddenModels: allResolved.hiddenModels,
    };
  }, [activeSubWindow, adminManager]);

  const selectModel = useCallback((modelId: AiMusicModelId) => {
    setSelectedModelId(modelId);
  }, []);

  const handleSwitchSubWindow = useCallback(
    (subWindow: AiMusicSubWindowId) => {
      setActiveSubWindow(subWindow);
      const candidates = getAiMusicModelsForSubWindow(subWindow);
      if (candidates.length > 0 && !candidates.some((m) => m.id === selectedModelId)) {
        setSelectedModelId(candidates[0].id);
      }
    },
    [selectedModelId],
  );

  return {
    allModels: AI_MUSIC_MODELS,
    modeTabs: AI_MUSIC_MODE_TABS,
    subWindowTabs: AI_MUSIC_SUB_WINDOW_TABS,
    selectedModelId,
    selectedModel,
    activeSubWindow,
    setActiveSubWindow: handleSwitchSubWindow,
    filteredModels: visibleModels,
    visibleModels,
    hiddenModels,
    adminManager,
    selectModel,
  };
}


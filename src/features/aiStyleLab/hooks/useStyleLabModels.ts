import { useCallback, useMemo, useState } from 'react';
import type { ResolvedStudioWindowModel } from '../../studioAdmin/studioAdminTypes';
import { useStudioModelManager } from '../../studioAdmin/useStudioModelManager';
import {
  STYLE_LAB_MODELS,
  STYLE_LAB_WINDOW_TABS,
  getStyleLabModelById,
  getStyleLabModelsByWindow,
} from '../constants/styleLabModels';
import type {
  StyleLabGarmentCategory,
  StyleLabModelId,
  StyleLabModelSpec,
  StyleLabWindowId,
} from '../types/aiStyleLab.types';

export type ResolvedStyleLabModel = ResolvedStudioWindowModel<
  StyleLabModelSpec & { name: string }
>;

export function useStyleLabModels(initialWindow: StyleLabWindowId = 'face_swap') {
  const adminManager = useStudioModelManager('aiStyleLab');

  const [activeWindow, setActiveWindow] = useState<StyleLabWindowId>(initialWindow);
  const [selectedModelId, setSelectedModelId] = useState<StyleLabModelId>('inswapper_pro');

  // Specialized controls per window
  const [garmentCategory, setGarmentCategory] = useState<StyleLabGarmentCategory>('upper_body');
  const [ageShift, setAgeShift] = useState<number>(0);
  const [smileRatio, setSmileRatio] = useState<number>(0);
  const [eyeOpenRatio, setEyeOpenRatio] = useState<number>(0);
  const [hairStylePrompt, setHairStylePrompt] = useState<string>('');
  const [makeupPrompt, setMakeupPrompt] = useState<string>('');
  const [steps, setSteps] = useState<number>(20);
  const [seedInput, setSeedInput] = useState<string>('');

  const selectedModel = useMemo(
    () => getStyleLabModelById(selectedModelId),
    [selectedModelId],
  );

  const { visibleModels, hiddenModels } = useMemo(() => {
    const windowBase = getStyleLabModelsByWindow(activeWindow).map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.shortDescAr,
    }));
    const resolvedWindow = adminManager.resolveModelsForWindow(activeWindow, windowBase);

    const allDecorated = STYLE_LAB_MODELS.map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.shortDescAr,
    }));
    const allResolved = adminManager.resolveModelsForWindow('all', allDecorated);

    return {
      visibleModels: resolvedWindow.visibleModels,
      hiddenModels: allResolved.hiddenModels,
    };
  }, [activeWindow, adminManager]);

  const handleSelectWindow = useCallback(
    (nextWindow: StyleLabWindowId) => {
      setActiveWindow(nextWindow);
      const candidates = getStyleLabModelsByWindow(nextWindow);
      if (candidates.length > 0 && !candidates.some((m) => m.id === selectedModelId)) {
        setSelectedModelId(candidates[0].id);
      }
    },
    [selectedModelId],
  );

  const handleSelectModel = useCallback((modelId: StyleLabModelId) => {
    setSelectedModelId(modelId);
  }, []);

  return {
    windowTabs: STYLE_LAB_WINDOW_TABS,
    activeWindow,
    setActiveWindow: handleSelectWindow,
    selectedModelId,
    selectedModel,
    handleSelectModel,
    visibleModels,
    hiddenModels,
    adminManager,
    garmentCategory,
    setGarmentCategory,
    ageShift,
    setAgeShift,
    smileRatio,
    setSmileRatio,
    eyeOpenRatio,
    setEyeOpenRatio,
    hairStylePrompt,
    setHairStylePrompt,
    makeupPrompt,
    setMakeupPrompt,
    steps,
    setSteps,
    seedInput,
    setSeedInput,
  };
}

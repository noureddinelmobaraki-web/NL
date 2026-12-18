import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { setPendingAiVideoHandoff } from '../aiVideo/services/aiVideoHandoffStore';
import { StudioModelTrashBinModal } from '../studioAdmin/StudioModelTrashBinModal';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { setPendingBgReHandoff } from '../sub/subHandoffStore';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { StyleLabHeader } from './components/StyleLabHeader';
import { AdminHfTokenPoolPill } from '../admin/components/AdminHfTokenPoolPill';
import { StyleLabModelGrid } from './components/StyleLabModelGrid';
import { StyleLabResultStage } from './components/StyleLabResultStage';
import { StyleLabWorkspacePanel } from './components/StyleLabWorkspacePanel';
import { getStyleLabModelById } from './constants/styleLabModels';
import { useStyleLabMediaInputs } from './hooks/useStyleLabMediaInputs';
import { useStyleLabModels } from './hooks/useStyleLabModels';
import { useStyleLabQueue, type BatchStyleLabJobRequest } from './hooks/useStyleLabQueue';
import type { StyleLabJob, StyleLabModelId, StyleLabWindowId } from './types/aiStyleLab.types';

export interface AiStyleLabPageProps {
  onClose: () => void;
}

const AGENT_SWITCH_TAB_EVENT = 'nl:agent-switch-tab';

export function AiStyleLabPage({ onClose }: AiStyleLabPageProps) {
  const { openAiVideo, openAiImages } = useAppActions();
  const auth = useAuthSessionOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const modelsState = useStyleLabModels('face_swap');
  const mediaInputs = useStyleLabMediaInputs();
  const queueState = useStyleLabQueue(auth?.user);

  const [prompt, setPrompt] = useState<string>('');
  const [negativePrompt, setNegativePrompt] = useState<string>('');
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);

  // Admin-only multi-select, Route Fan-Out, and session-only backup token state
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedModelIds, setSelectedModelIds] = useState<StyleLabModelId[]>([]);
  const [fanOutAllRoutes, setFanOutAllRoutes] = useState<boolean>(false);
  const [adminTempHfKey, setAdminTempHfKey] = useState<string>('');

  useEffect(() => {
    if (!isAdminUser) {
      setMultiSelectMode(false);
      setSelectedModelIds([]);
      setFanOutAllRoutes(false);
      setAdminTempHfKey('');
    }
  }, [isAdminUser]);

  const plannedBatchJobCount = useMemo(() => {
    if (!isAdminUser || !multiSelectMode || selectedModelIds.length === 0) return 0;
    if (!fanOutAllRoutes) return selectedModelIds.length;
    return selectedModelIds.reduce((sum, mId) => {
      const routes = modelsState.adminManager.adminRoutesByModel[mId];
      return sum + (Array.isArray(routes) && routes.length > 0 ? routes.length : 1);
    }, 0);
  }, [
    fanOutAllRoutes,
    isAdminUser,
    modelsState.adminManager.adminRoutesByModel,
    multiSelectMode,
    selectedModelIds,
  ]);

  const handleToggleMultiSelectMode = (enabled: boolean) => {
    if (!isAdminUser) return;
    setMultiSelectMode(enabled);
    if (enabled && selectedModelIds.length === 0) {
      setSelectedModelIds([modelsState.selectedModelId]);
    }
  };

  const handleToggleModelSelection = (id: StyleLabModelId) => {
    if (!isAdminUser) return;
    setSelectedModelIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllVisible = () => {
    if (!isAdminUser) return;
    setSelectedModelIds(modelsState.visibleModels.map((m) => m.id));
  };

  const handleClearSelection = () => {
    setSelectedModelIds([]);
  };

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'مختبر الهوية والأزياء والتجميل — AI Style, Face & Fashion Lab | NL';
    syncCleanUrl({ page: 'aiStyleLab' as any }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('aiStyleLab_mode');
    } catch {
      // ignore
    }
    return () => {
      try {
        audioManager.releaseBg('aiStyleLab_mode');
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: string }>)?.detail;
      const tab = detail?.tab as StyleLabWindowId | undefined;
      if (
        tab === 'face_swap' ||
        tab === 'fashion_tryon' ||
        tab === 'hair_age_makeup' ||
        tab === 'expressions' ||
        tab === 'character_sheets'
      ) {
        modelsState.setActiveWindow(tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, handler);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, handler);
  }, [modelsState]);

  const handleSubmit = () => {
    const parsedSeed =
      modelsState.seedInput.trim() !== '' && Number.isFinite(Number(modelsState.seedInput.trim()))
        ? Math.max(0, Math.floor(Number(modelsState.seedInput.trim())))
        : null;
    const tempHfKey = isAdminUser && adminTempHfKey.trim() ? adminTempHfKey.trim() : undefined;

    if (isAdminUser && multiSelectMode) {
      if (selectedModelIds.length === 0) {
        queueState.setErrorBanner('يرجى تحديد موديل واحد على الأقل للتوليد المتوازي.');
        return;
      }

      const selectedSpecs = selectedModelIds.map((mId) => getStyleLabModelById(mId));
      if (
        selectedSpecs.some((s) => s.requiresPrimaryImage) &&
        !mediaInputs.primaryImageFile
      ) {
        queueState.setErrorBanner(
          'يرجى رفع الصورة الأساسية أولاً لأن بعض المحركات المحددة تتطلب صورة مرجعية.',
        );
        return;
      }

      const batchRequests: BatchStyleLabJobRequest[] = [];
      for (const mSpec of selectedSpecs) {
        const pinnedRouteKey = modelsState.adminManager.getPinnedRouteKey(mSpec.id);
        const modelRoutes = modelsState.adminManager.adminRoutesByModel[mSpec.id] || [];
        const baseParams = {
          modelId: mSpec.id,
          window: mSpec.window,
          prompt: prompt.trim(),
          negativePrompt: negativePrompt.trim(),
          garmentCategory: mSpec.supportsGarmentCategory ? modelsState.garmentCategory : undefined,
          ageShift: mSpec.supportsAgeSlider ? modelsState.ageShift : undefined,
          smileRatio: mSpec.supportsExpressionSliders ? modelsState.smileRatio : undefined,
          eyeOpenRatio: mSpec.supportsExpressionSliders ? modelsState.eyeOpenRatio : undefined,
          hairStylePrompt: mSpec.supportsHairControls ? modelsState.hairStylePrompt : undefined,
          makeupPrompt: mSpec.supportsMakeupControls ? modelsState.makeupPrompt : undefined,
          steps: modelsState.steps,
          seed: parsedSeed,
          primaryImageFile: mediaInputs.primaryImageFile,
          secondaryImageFile: mediaInputs.secondaryImageFile,
          drivingVideoFile: mediaInputs.drivingVideoFile,
          adminTempHfKey: tempHfKey,
        };

        if (fanOutAllRoutes && modelRoutes.length > 0) {
          for (const route of modelRoutes) {
            batchRequests.push({
              params: {
                ...baseParams,
                forceRouteKey: route.key,
              },
              beforePreviewUrl: mediaInputs.primaryPreviewUrl,
              routeKey: route.key,
              routeLabel: route.label || route.spaceId || route.key,
              spaceId: route.spaceId || null,
            });
          }
        } else {
          batchRequests.push({
            params: {
              ...baseParams,
              pinnedRouteKey,
            },
            beforePreviewUrl: mediaInputs.primaryPreviewUrl,
            routeKey: pinnedRouteKey || null,
          });
        }
      }

      void queueState.enqueueMultiStyleLabJobs(batchRequests, 3);
      return;
    }

    const spec = modelsState.selectedModel;

    if (spec.requiresPrimaryImage && !mediaInputs.primaryImageFile) {
      queueState.setErrorBanner(`يرجى رفع ${spec.primaryLabelAr} أولاً لبدء المعالجة.`);
      return;
    }

    if (spec.requiresSecondaryImage && !mediaInputs.secondaryImageFile) {
      queueState.setErrorBanner(
        `يتطلب هذا المحرك رفع ${spec.secondaryLabelAr || 'الصورة المرجعية الثانية'}.`,
      );
      return;
    }

    const pinnedRouteKey = modelsState.adminManager.getPinnedRouteKey(spec.id);
    const activeTest =
      modelsState.adminManager.isAdmin &&
      modelsState.adminManager.activeTestRoute?.modelId === spec.id
        ? modelsState.adminManager.activeTestRoute
        : null;

    void queueState.enqueueStyleLabJob(
      {
        modelId: spec.id,
        window: modelsState.activeWindow,
        prompt: prompt.trim(),
        negativePrompt: negativePrompt.trim(),
        garmentCategory: spec.supportsGarmentCategory ? modelsState.garmentCategory : undefined,
        ageShift: spec.supportsAgeSlider ? modelsState.ageShift : undefined,
        smileRatio: spec.supportsExpressionSliders ? modelsState.smileRatio : undefined,
        eyeOpenRatio: spec.supportsExpressionSliders ? modelsState.eyeOpenRatio : undefined,
        hairStylePrompt: spec.supportsHairControls ? modelsState.hairStylePrompt : undefined,
        makeupPrompt: spec.supportsMakeupControls ? modelsState.makeupPrompt : undefined,
        steps: modelsState.steps,
        seed: parsedSeed,
        primaryImageFile: mediaInputs.primaryImageFile,
        secondaryImageFile: mediaInputs.secondaryImageFile,
        drivingVideoFile: mediaInputs.drivingVideoFile,
        pinnedRouteKey,
        adminTestRouteKey: activeTest?.routeKey,
        adminTestSpaceId: activeTest?.customSpaceId,
        adminTempHfKey: tempHfKey,
      },
      mediaInputs.primaryPreviewUrl,
    );
  };

  const handleSendToVideo = async (job: StyleLabJob) => {
    if (!job.outputUrl) return;
    try {
      const res = await fetch(job.outputUrl);
      const blob = await res.blob();
      const file = new File([blob], `style_lab_${job.id}.png`, {
        type: blob.type || 'image/png',
      });
      setPendingAiVideoHandoff({
        file,
        imageUrl: job.outputUrl,
        sourceStudio: 'aiStyleLab',
        targetMode: 'i2v',
        prompt: job.prompt || 'Smooth cinematic portrait animation',
      });
      onClose();
      openAiVideo();
    } catch {
      queueState.setErrorBanner('تعذر نقل الصورة إلى استوديو الفيديو.');
    }
  };

  const handleSendToImages = async (job: StyleLabJob) => {
    if (!job.outputUrl) return;
    try {
      const res = await fetch(job.outputUrl);
      const blob = await res.blob();
      const file = new File([blob], `style_lab_${job.id}.png`, {
        type: blob.type || 'image/png',
      });
      setPendingBgReHandoff({ file });
      setNoticeBanner('تم تجهيز النتيجة للتحرير المتقدم في استوديو الصور.');
      onClose();
      openAiImages();
    } catch {
      queueState.setErrorBanner('تعذر نقل الصورة إلى استوديو الصور.');
    }
  };

  const currentWindowOrderedIds = modelsState.visibleModels.map((m) => m.id);
  const activeWindowMeta = modelsState.windowTabs.find((w) => w.id === modelsState.activeWindow);

  return (
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="scroll"
      studioTone="aiStyleLab"
      className="fixed inset-0 z-[8500] overflow-y-auto text-white selection:bg-pink-500/30"
      style={{
        fontFamily: "'Cairo', 'Readex Pro', 'Tajawal', 'Inter', system-ui, sans-serif",
      }}
    >
      <StyleLabHeader
        activeWindow={modelsState.activeWindow}
        onSelectWindow={modelsState.setActiveWindow}
        onOpenHistory={() => setHistoryOpen(true)}
        onClose={onClose}
        adminManager={modelsState.adminManager}
        hiddenCount={modelsState.hiddenModels.length}
        hfPoolMonitor={<AdminHfTokenPoolPill />}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 space-y-5">
        {activeWindowMeta && (
          <div className="nl-studio-glass-surface rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-white/80">
            <span className="font-bold text-pink-200">{activeWindowMeta.labelAr}</span>
            <span className="text-white/65 hidden sm:inline">{activeWindowMeta.subtitleAr}</span>
          </div>
        )}

        {noticeBanner && (
          <div className="nl-studio-glass-panel rounded-2xl px-4 py-3 border border-emerald-400/35 bg-emerald-500/10 text-xs text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{noticeBanner}</span>
          </div>
        )}

        {queueState.errorBanner && (
          <div
            role="alert"
            className="nl-studio-glass-panel rounded-2xl px-4 py-3 border border-rose-500/40 bg-rose-500/15 text-xs text-rose-100 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-300" />
              <span>{queueState.errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => queueState.setErrorBanner(null)}
              className="text-rose-200 hover:text-white underline cursor-pointer shrink-0"
            >
              إغلاق
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-4">
            <StyleLabModelGrid
              models={modelsState.visibleModels}
              selectedModelId={modelsState.selectedModelId}
              onSelectModel={modelsState.handleSelectModel}
              isAdminEditMode={modelsState.adminManager.isEditMode}
              adminManager={modelsState.adminManager}
              onMoveModel={(id, dir) =>
                modelsState.adminManager.moveModel(
                  modelsState.activeWindow,
                  id,
                  dir,
                  currentWindowOrderedIds,
                )
              }
              onRenameModel={(id, customName, customDescAr) =>
                modelsState.adminManager.updateModelOverride(id, { customName, customDescAr })
              }
              onHideModel={(id) => modelsState.adminManager.hideModelToTrash(id)}
              multiSelectMode={isAdminUser ? multiSelectMode : false}
              onToggleMultiSelectMode={isAdminUser ? handleToggleMultiSelectMode : undefined}
              selectedModelIds={isAdminUser ? selectedModelIds : undefined}
              onToggleModelSelection={isAdminUser ? handleToggleModelSelection : undefined}
              onSelectAllVisible={isAdminUser ? handleSelectAllVisible : undefined}
              onClearSelection={isAdminUser ? handleClearSelection : undefined}
              fanOutAllRoutes={isAdminUser ? fanOutAllRoutes : false}
              onToggleFanOutAllRoutes={isAdminUser ? setFanOutAllRoutes : undefined}
              plannedBatchJobCount={plannedBatchJobCount}
              adminTempHfKey={isAdminUser ? adminTempHfKey : ''}
              onChangeAdminTempHfKey={isAdminUser ? setAdminTempHfKey : undefined}
            />
          </div>

          <div className="lg:col-span-8 space-y-5">
            <StyleLabWorkspacePanel
              selectedModel={modelsState.selectedModel}
              prompt={prompt}
              onChangePrompt={setPrompt}
              negativePrompt={negativePrompt}
              onChangeNegativePrompt={setNegativePrompt}
              primaryImageFile={mediaInputs.primaryImageFile}
              primaryPreviewUrl={mediaInputs.primaryPreviewUrl}
              onChangePrimaryImage={mediaInputs.updatePrimaryImage}
              secondaryImageFile={mediaInputs.secondaryImageFile}
              secondaryPreviewUrl={mediaInputs.secondaryPreviewUrl}
              onChangeSecondaryImage={mediaInputs.updateSecondaryImage}
              drivingVideoFile={mediaInputs.drivingVideoFile}
              drivingVideoPreviewUrl={mediaInputs.drivingVideoPreviewUrl}
              onChangeDrivingVideo={mediaInputs.updateDrivingVideo}
              garmentCategory={modelsState.garmentCategory}
              onChangeGarmentCategory={modelsState.setGarmentCategory}
              ageShift={modelsState.ageShift}
              onChangeAgeShift={modelsState.setAgeShift}
              smileRatio={modelsState.smileRatio}
              onChangeSmileRatio={modelsState.setSmileRatio}
              eyeOpenRatio={modelsState.eyeOpenRatio}
              onChangeEyeOpenRatio={modelsState.setEyeOpenRatio}
              hairStylePrompt={modelsState.hairStylePrompt}
              onChangeHairStylePrompt={modelsState.setHairStylePrompt}
              makeupPrompt={modelsState.makeupPrompt}
              onChangeMakeupPrompt={modelsState.setMakeupPrompt}
              steps={modelsState.steps}
              onChangeSteps={modelsState.setSteps}
              seedInput={modelsState.seedInput}
              onChangeSeedInput={modelsState.setSeedInput}
              activeInFlightCount={queueState.activeInFlightCount}
              batchJobCount={plannedBatchJobCount}
              onSubmit={handleSubmit}
            />

            <StyleLabResultStage
              activeJob={queueState.activeJob}
              jobs={queueState.jobs}
              onSelectJob={queueState.setActiveJobId}
              onCancelJob={queueState.cancelJob}
              onRemoveJob={queueState.removeJob}
              onSendToVideo={(job) => void handleSendToVideo(job)}
              onSendToImages={(job) => void handleSendToImages(job)}
              isAdminUser={isAdminUser}
            />
          </div>
        </div>
      </main>

      <StudioModelTrashBinModal
        isOpen={modelsState.adminManager.isTrashBinOpen}
        onClose={() => modelsState.adminManager.setIsTrashBinOpen(false)}
        studioLabelAr="مختبر الهوية والأزياء والتجميل"
        hiddenModels={modelsState.hiddenModels}
        onRestoreModel={modelsState.adminManager.restoreModelFromTrash}
        onRestoreAll={modelsState.adminManager.restoreAllFromTrash}
        isSaving={modelsState.adminManager.isSaving}
      />

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        category="tools"
        tool="aiStyleLab"
        title="سجل مختبر الهوية والأزياء"
      />
    </StudioGlassShell>
  );
}

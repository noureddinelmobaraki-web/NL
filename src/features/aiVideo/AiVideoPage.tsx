import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  AlertCircle,
  Download,
  Globe,
  Loader2,
  Sparkles,
  ArrowUpRight,
  Film,
  Route,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { stageHandoff } from '../../core/intentHandoffBus';
import { StudioModelTrashBinModal } from '../studioAdmin/StudioModelTrashBinModal';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { AiVideoAdminModerationTab } from './components/AiVideoAdminModerationTab';
import { AiVideoExploreTab } from './components/AiVideoExploreTab';
import { AiVideoHeader } from './components/AiVideoHeader';
import { AdminHfTokenPoolPill } from '../admin/components/AdminHfTokenPoolPill';
import { AiVideoJobTray } from './components/AiVideoJobTray';
import { AiVideoModelList } from './components/AiVideoModelList';
import { AiVideoPromptAndMediaBar } from './components/AiVideoPromptAndMediaBar';
import { AiVideoSettingsPanel } from './components/AiVideoSettingsPanel';
import { AiVideoStagePlayer } from './components/AiVideoStagePlayer';
import { getAiVideoModelById } from './constants/aiVideoModels';
import { useAiVideoHandoff } from './hooks/useAiVideoHandoff';
import { useAiVideoMediaInputs } from './hooks/useAiVideoMediaInputs';
import { useAiVideoModels } from './hooks/useAiVideoModels';
import {
  useAiVideoQueue,
  type BatchAiVideoJobRequest,
} from './hooks/useAiVideoQueue';
import { publishVideoToExploreVault } from './services/aiVideoExploreClient';
import type {
  AiVideoAspectRatio,
  AiVideoJobItem,
  AiVideoModelId,
  VaultVideoRecord,
} from './types/aiVideo.types';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface AiVideoPageProps {
  onClose: () => void;
}

export function AiVideoPage({ onClose }: AiVideoPageProps) {
  const { openVideoLab } = useAppActions();
  const auth = useAuthSessionOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const modelsState = useAiVideoModels(isAdminUser);
  const mediaInputs = useAiVideoMediaInputs();
  const queueState = useAiVideoQueue(auth?.user);

  const [prompt, setPrompt] = useState<string>('');
  const [negativePrompt, setNegativePrompt] = useState<string>('');
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [publishedJobIds, setPublishedJobIds] = useState<Record<string, boolean>>({});
  const [publishingJobId, setPublishingJobId] = useState<string | null>(null);
  const [exploreRefreshSignal, setExploreRefreshSignal] = useState<number>(0);

  // Admin-only Multi-Select + Route Fan-Out + Session-only Backup HF Token
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedModelIds, setSelectedModelIds] = useState<AiVideoModelId[]>(['ltx_2_5']);
  const [fanOutAllRoutes, setFanOutAllRoutes] = useState<boolean>(false);
  const [adminTempHfKey, setAdminTempHfKey] = useState<string>('');
  const [skippedI2vRunCount, setSkippedI2vRunCount] = useState<number>(0);

  useEffect(() => {
    if (!isAdminUser) {
      setMultiSelectMode(false);
      setFanOutAllRoutes(false);
      setAdminTempHfKey('');
      setSkippedI2vRunCount(0);
    }
  }, [isAdminUser]);

  useEffect(() => {
    if (mediaInputs.firstFrameFile || !multiSelectMode) {
      setSkippedI2vRunCount(0);
    }
  }, [mediaInputs.firstFrameFile, multiSelectMode]);

  const isImageOnlyVideoModel = (mSpec: ReturnType<typeof getAiVideoModelById>): boolean => {
    const modes = mSpec.supportedModes || [];
    if (modes.length > 0 && modes.every((m) => m === 'i2v' || m === 'first_last')) {
      return true;
    }
    return Boolean(mSpec.requiresFirstFrame && !modes.includes('t2v'));
  };

  const batchPlan = useMemo(() => {
    if (!isAdminUser || !multiSelectMode) {
      return { plannedJobCount: 0, skippedI2vCount: 0 };
    }
    const hasInputImage = Boolean(mediaInputs.firstFrameFile);
    let skippedI2vCount = 0;
    let plannedJobCount = 0;
    for (const mId of selectedModelIds) {
      const mSpec = getAiVideoModelById(mId);
      if (!hasInputImage && isImageOnlyVideoModel(mSpec)) {
        skippedI2vCount += 1;
        continue;
      }
      if (fanOutAllRoutes) {
        const routes = modelsState.adminManager.adminRoutesByModel[mId] || [];
        plannedJobCount += Math.max(1, routes.length);
      } else {
        plannedJobCount += 1;
      }
    }
    return { plannedJobCount, skippedI2vCount };
  }, [
    isAdminUser,
    multiSelectMode,
    selectedModelIds,
    fanOutAllRoutes,
    mediaInputs.firstFrameFile,
    modelsState.adminManager.adminRoutesByModel,
  ]);

  const plannedBatchJobCount = batchPlan.plannedJobCount;
  const skippedI2vDisplayCount = !mediaInputs.firstFrameFile
    ? Math.max(skippedI2vRunCount, batchPlan.skippedI2vCount)
    : 0;

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'AI Video Studio — استوديو الفيديو السينمائي والتحريك الذكي | NL';
    syncCleanUrl({ page: 'aiVideo' as any }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('aiVideo_mode');
    } catch {
      // ignore
    }
    return () => {
      try {
        audioManager.releaseBg('aiVideo_mode');
      } catch {
        // ignore
      }
    };
  }, []);

  useAiVideoHandoff({
    onReceiveFirstFrame: (file) => mediaInputs.updateFirstFrame(file),
    onReceiveLastFrame: (file) => mediaInputs.updateLastFrame(file),
    onReceiveDrivingAudio: (file) => mediaInputs.updateSourceAudio(file),
    onReceivePrompt: (p) => setPrompt(p),
    onSwitchMode: (m) => modelsState.setSelectedMode(m),
    onSelectModelId: (id) => modelsState.handleSelectModel(id as AiVideoModelId),
    onShowNotice: (msg) => {
      setNoticeBanner(msg);
      window.setTimeout(() => setNoticeBanner(null), 4000);
    },
  });

  const handleSendToVideoLab = (videoUrl?: string | null, jobId?: string) => {
    if (videoUrl) {
      stageHandoff(
        'craftSuite',
        {
          targetAppId: 'videoLab',
          src: videoUrl,
          name: `nl-video-${jobId || 'clip'}.mp4`,
          mimeType: 'video/mp4',
          source: 'aiVideo',
        },
        {
          kind: 'video',
          sourcePage: 'aiVideo',
          returnTo: { page: 'aiVideo', label: 'AI Video Studio' },
        },
      );
    }
    openVideoLab();
  };

  const handleGenerate = () => {
    const cleanPrompt = prompt.trim();
    const parsedSeed =
      modelsState.seedInput.trim() !== '' && Number.isFinite(Number(modelsState.seedInput.trim()))
        ? Math.max(0, Math.floor(Number(modelsState.seedInput.trim())))
        : null;
    const sessionTempHfKey =
      isAdminUser && adminTempHfKey.trim() ? adminTempHfKey.trim() : undefined;

    // Admin-only Multi-Model & Multi-Route Fan-Out parallel launcher
    if (isAdminUser && multiSelectMode) {
      if (selectedModelIds.length === 0) {
        queueState.setErrorBanner('يرجى تحديد موديل واحد على الأقل للتوليد المتوازي.');
        return;
      }

      const hasInputImage = Boolean(mediaInputs.firstFrameFile);
      let skippedImageOnlyCount = 0;
      const batchRequests: BatchAiVideoJobRequest[] = [];
      for (const mId of selectedModelIds) {
        const mSpec = getAiVideoModelById(mId);
        // Smart I2V Guard: skip Image-to-Video only models when no reference image is uploaded
        if (!hasInputImage && isImageOnlyVideoModel(mSpec)) {
          skippedImageOnlyCount += 1;
          continue;
        }
        const modeForModel =
          !hasInputImage && mSpec.supportedModes.includes('t2v')
            ? 't2v'
            : mSpec.supportedModes.includes(modelsState.selectedMode)
              ? modelsState.selectedMode
              : mSpec.supportedModes[0] || 't2v';
        const usesCamera =
          mSpec.id === 'ltx_2_camera_dolly' ||
          modeForModel === 'camera_control' ||
          mSpec.supportedModes.includes('camera_control');
        const modelRoutes = modelsState.adminManager.adminRoutesByModel[mId] || [];

        const baseParams = {
          modelId: mId,
          mode: modeForModel,
          prompt: cleanPrompt || 'Cinematic high-definition motion scene, smooth natural movement',
          negativePrompt: negativePrompt.trim(),
          aspectRatio: modelsState.aspectRatio,
          durationSec: modelsState.durationSec,
          steps: modelsState.steps,
          seed: parsedSeed,
          syncAudio: modelsState.syncAudio,
          cameraLoraPreset: usesCamera ? modelsState.cameraLoraPreset : null,
          upscaleFactor: modelsState.upscaleFactor,
          targetFps: modelsState.targetFps,
          deblurStrength: modelsState.deblurStrength,
          colorize: modelsState.colorizeVintage,
          chunkSize: modelsState.chunkSizeSec,
          azimuth: modelsState.azimuth,
          elevation: modelsState.elevation,
          hardness: modelsState.hardness,
          relightLook: modelsState.relightLook,
          firstFrameFile: mediaInputs.firstFrameFile,
          lastFrameFile: mediaInputs.lastFrameFile,
          drivingVideoFile: mediaInputs.drivingVideoFile,
          sourceVideoFile: mediaInputs.sourceVideoFile,
          sourceAudioFile: mediaInputs.sourceAudioFile,
          adminTempHfKey: sessionTempHfKey,
        };

        if (fanOutAllRoutes && modelRoutes.length > 0) {
          modelRoutes.forEach((r, idx) => {
            batchRequests.push({
              params: {
                ...baseParams,
                forceRouteKey: r.key,
              },
              thumbnailPreviewUrl: mediaInputs.firstFramePreviewUrl,
              initialRouteKey: r.key,
              initialRouteLabel: `المسار ${idx + 1} · ${r.spaceId}`,
              initialSpaceId: r.spaceId,
            });
          });
        } else {
          const pinnedForModel = modelsState.adminManager.getPinnedRouteKey(mId);
          const matchedPinned = pinnedForModel
            ? modelRoutes.find((r) => r.key === pinnedForModel)
            : modelRoutes[0];
          batchRequests.push({
            params: {
              ...baseParams,
              pinnedRouteKey: pinnedForModel,
            },
            thumbnailPreviewUrl: mediaInputs.firstFramePreviewUrl,
            initialRouteKey: matchedPinned?.key ?? null,
            initialRouteLabel: matchedPinned
              ? `المسار · ${matchedPinned.spaceId}`
              : null,
            initialSpaceId: matchedPinned?.spaceId ?? null,
          });
        }
      }

      setSkippedI2vRunCount(skippedImageOnlyCount);

      if (batchRequests.length === 0) {
        queueState.setErrorBanner(
          'تم تجاوز جميع الموديلات المحددة لأنها تتطلب صورة مرجعية (I2V). يرجى رفع صورة أولاً أو تحديد موديلات تدعم النص إلى فيديو.',
        );
        return;
      }

      void queueState.enqueueMultiVideoJobs(batchRequests, 2);
      return;
    }

    const spec = modelsState.selectedModel;
    const mode = modelsState.selectedMode;

    if (
      (mode === 'i2v' || mode === 'first_last' || spec.requiresFirstFrame) &&
      !mediaInputs.firstFrameFile
    ) {
      queueState.setErrorBanner('يرجى رفع صورة الإطار الأول (أو الصورة المرجعية) قبل بدء التحريك.');
      return;
    }

    if ((mode === 'first_last' || spec.requiresLastFrame) && !mediaInputs.lastFrameFile) {
      queueState.setErrorBanner('يرجى رفع صورة إطار النهاية (Last Frame) لإتمام الانتقال.');
      return;
    }

    if (spec.requiresDrivingVideo && !mediaInputs.drivingVideoFile) {
      queueState.setErrorBanner('يرجى رفع فيديو القيادة الحركية (Driving Video) لهذا المحرك.');
      return;
    }

    if (
      (mode === 'video_upscale' ||
        mode === 'upscale' ||
        mode === 'upscale_vfi' ||
        mode === 'matting_erase' ||
        mode === 'relight_foley' ||
        mode === 'video_edit' ||
        spec.requiresSourceVideo) &&
      !mediaInputs.sourceVideoFile
    ) {
      queueState.setErrorBanner('يرجى رفع مقطع الفيديو المصدر (.mp4) المراد معالجته أو تحريره أولاً.');
      return;
    }

    if (spec.requiresSourceAudio && !mediaInputs.sourceAudioFile) {
      queueState.setErrorBanner('يرجى رفع الملف الصوتي المراد مزامنة حركة الشفاه أو الدبلجة معه.');
      return;
    }

    if (!cleanPrompt && mode === 't2v') {
      queueState.setErrorBanner('يرجى كتابة وصف المشهد السينمائي المطلوب أولاً.');
      return;
    }

    const usesCameraPreset =
      spec.id === 'ltx_2_camera_dolly' ||
      mode === 'camera_control' ||
      spec.supportedModes.includes('camera_control');

    const selectedModelId = modelsState.selectedModelId;
    const pinnedRouteKey = modelsState.adminManager.getPinnedRouteKey(selectedModelId);
    const activeTest =
      modelsState.adminManager.isAdmin &&
      modelsState.adminManager.activeTestRoute?.modelId === selectedModelId
        ? modelsState.adminManager.activeTestRoute
        : null;

    void queueState.enqueueVideoJob(
      {
        modelId: selectedModelId,
        mode,
        prompt: cleanPrompt || 'Cinematic high-definition motion scene, smooth natural movement',
        negativePrompt: negativePrompt.trim(),
        aspectRatio: modelsState.aspectRatio,
        durationSec: modelsState.durationSec,
        steps: modelsState.steps,
        seed: parsedSeed,
        syncAudio: modelsState.syncAudio,
        cameraLoraPreset: usesCameraPreset ? modelsState.cameraLoraPreset : null,
        upscaleFactor: modelsState.upscaleFactor,
        targetFps: modelsState.targetFps,
        deblurStrength: modelsState.deblurStrength,
        colorize: modelsState.colorizeVintage,
        chunkSize: modelsState.chunkSizeSec,
        azimuth: modelsState.azimuth,
        elevation: modelsState.elevation,
        hardness: modelsState.hardness,
        relightLook: modelsState.relightLook,
        firstFrameFile: mediaInputs.firstFrameFile,
        lastFrameFile: mediaInputs.lastFrameFile,
        drivingVideoFile: mediaInputs.drivingVideoFile,
        sourceVideoFile: mediaInputs.sourceVideoFile,
        sourceAudioFile: mediaInputs.sourceAudioFile,
        pinnedRouteKey,
        adminTestRouteKey: activeTest?.routeKey,
        adminTestSpaceId: activeTest?.customSpaceId,
        adminTempHfKey: sessionTempHfKey,
      },
      mediaInputs.firstFramePreviewUrl,
    );
  };

  const handleUpscaleCompletedVideo = async (job: AiVideoJobItem) => {
    if (!job.videoUrl) return;
    try {
      const res = await fetch(job.videoUrl);
      const blob = await res.blob();
      const file = new File([blob], `source_${job.id}.mp4`, {
        type: blob.type || 'video/mp4',
      });
      modelsState.setActiveTab('upscale_vfi');
      modelsState.handleSelectModel('flashvsr_plus_4k');
      modelsState.setSelectedMode('upscale_vfi');
      mediaInputs.updateSourceVideo(file);
      const upscalePinned = modelsState.adminManager.getPinnedRouteKey('flashvsr_plus_4k');
      const upscaleTest =
        modelsState.adminManager.isAdmin &&
        modelsState.adminManager.activeTestRoute?.modelId === 'flashvsr_plus_4k'
          ? modelsState.adminManager.activeTestRoute
          : null;
      void queueState.enqueueVideoJob({
        modelId: 'flashvsr_plus_4k',
        mode: 'upscale_vfi',
        prompt: job.prompt || 'High resolution video upscale',
        upscaleFactor: modelsState.upscaleFactor,
        targetFps: modelsState.targetFps,
        sourceVideoFile: file,
        pinnedRouteKey: upscalePinned,
        adminTestRouteKey: upscaleTest?.routeKey,
        adminTestSpaceId: upscaleTest?.customSpaceId,
      });
    } catch {
      queueState.setErrorBanner('تعذر إرسال الفيديو لمحرك تكبير الدقة.');
    }
  };

  const handlePublishJobToExplore = async (job: AiVideoJobItem) => {
    if (!job.videoUrl || publishingJobId || publishedJobIds[job.id]) return;
    setPublishingJobId(job.id);
    queueState.setErrorBanner(null);
    try {
      const userMeta = auth?.user?.user_metadata as
        | { full_name?: string; name?: string; display_name?: string }
        | undefined;
      const authorName =
        userMeta?.full_name ||
        userMeta?.display_name ||
        userMeta?.name ||
        auth?.user?.email?.split('@')[0] ||
        'زائر (بدون حساب)';

      await publishVideoToExploreVault({
        videoUrl: job.videoUrl,
        userId: auth?.user?.id,
        isGuest: !auth?.user,
        authorName,
        prompt: job.prompt,
        negativePrompt: job.negativePrompt,
        modelId: job.modelId,
        modelTitleAr: job.modelTitleAr,
        mode: job.mode,
        aspectRatio: job.aspectRatio,
        durationSec: job.durationSec,
        syncAudio: job.syncAudio,
        isPublic: true,
      });

      setPublishedJobIds((prev) => ({ ...prev, [job.id]: true }));
      setExploreRefreshSignal((prev) => prev + 1);
      setNoticeBanner('تم نشر الفيديو في المعرض العام بنجاح.');
      window.setTimeout(() => setNoticeBanner(null), 4000);
    } catch (err) {
      queueState.setErrorBanner(
        err instanceof Error
          ? err.message
          : 'تعذر نشر الفيديو في المعرض العام حالياً.',
      );
    } finally {
      setPublishingJobId(null);
    }
  };

  const handleRemixFromExplore = (record: VaultVideoRecord) => {
    setPrompt(record.prompt || '');
    setNegativePrompt(record.negativePrompt || '');
    const validRatios: AiVideoAspectRatio[] = ['16:9', '9:16', '1:1'];
    if (validRatios.includes(record.aspectRatio)) {
      modelsState.setAspectRatio(record.aspectRatio);
    }
    modelsState.setActiveTab('generate');
    setNoticeBanner('تم تحميل وصف وإعدادات المشهد في الاستوديو.');
    window.setTimeout(() => setNoticeBanner(null), 3500);
  };

  const completedJobs = queueState.jobs.filter((j) => j.status === 'completed' && j.videoUrl);
  const currentWindowOrderedIds = modelsState.visibleModels.map((m) => m.id);

  const aiVideoRef = useRef({
    modelsState,
    mediaInputs,
    queueState,
    prompt,
    negativePrompt,
    handleGenerate,
  });
  aiVideoRef.current = {
    modelsState,
    mediaInputs,
    queueState,
    prompt,
    negativePrompt,
    handleGenerate,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('ai_video', () => {
      const s = aiVideoRef.current;
      return {
        tab: s.modelsState.activeTab,
        windowKey: s.modelsState.activeWindowKey,
        selectedModelId: s.modelsState.selectedModelId,
        mode: s.modelsState.selectedMode,
        aspectRatio: s.modelsState.aspectRatio,
        durationSec: s.modelsState.durationSec,
        steps: s.modelsState.steps,
        syncAudio: s.modelsState.syncAudio,
        prompt: s.prompt,
        hasFirstFrame: Boolean(s.mediaInputs.firstFrameFile),
        hasLastFrame: Boolean(s.mediaInputs.lastFrameFile),
        hasSourceVideo: Boolean(s.mediaInputs.sourceVideoFile),
        hasDrivingVideo: Boolean(s.mediaInputs.drivingVideoFile),
        hasSourceAudio: Boolean(s.mediaInputs.sourceAudioFile),
        jobsCount: s.queueState.jobs.length,
        activeJobId: s.queueState.activeJob?.id ?? null,
        activeJobStatus: s.queueState.activeJob?.status ?? null,
        jobs: s.queueState.jobs.slice(0, 8).map((j) => ({
          id: j.id,
          modelId: j.modelId,
          status: j.status,
          hasVideo: Boolean(j.videoUrl),
        })),
      };
    });

    const unregisterHandler = registerPageCommandHandler('ai_video', (command, params = {}) => {
      const s = aiVideoRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'AI Video Studio state read.',
            data: {
              tab: s.modelsState.activeTab,
              selectedModelId: s.modelsState.selectedModelId,
              mode: s.modelsState.selectedMode,
              aspectRatio: s.modelsState.aspectRatio,
              durationSec: s.modelsState.durationSec,
              jobsCount: s.queueState.jobs.length,
            },
          };
        case 'set_tab': {
          const tab = String(params.tab || '').trim();
          const allowed = [
            'generate',
            'upscale_vfi',
            'matting_erase',
            'relight_foley',
            'avatar_dub_swap',
            'gallery',
            'explore',
          ];
          if (!allowed.includes(tab)) {
            return { ok: false, message: `Unsupported tab: ${tab}` };
          }
          s.modelsState.setActiveTab(tab as any);
          return { ok: true, message: `Switched AI Video tab to ${tab}.`, data: { tab } };
        }
        case 'select_model': {
          const modelId = String(params.modelId || params.id || '').trim();
          if (!modelId) return { ok: false, message: 'modelId is required.' };
          s.modelsState.handleSelectModel(modelId as AiVideoModelId);
          return { ok: true, message: `Selected model ${modelId}.`, data: { modelId } };
        }
        case 'configure': {
          if (typeof params.modelId === 'string' && params.modelId.trim()) {
            s.modelsState.handleSelectModel(params.modelId.trim() as AiVideoModelId);
          }
          if (typeof params.mode === 'string' && params.mode.trim()) {
            s.modelsState.setSelectedMode(params.mode.trim() as any);
          }
          if (
            params.aspectRatio === '16:9' ||
            params.aspectRatio === '9:16' ||
            params.aspectRatio === '1:1'
          ) {
            s.modelsState.setAspectRatio(params.aspectRatio);
          }
          if (typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)) {
            s.modelsState.setDurationSec(params.durationSec);
          }
          if (typeof params.steps === 'number' && Number.isFinite(params.steps)) {
            s.modelsState.setSteps(params.steps);
          }
          if (typeof params.syncAudio === 'boolean') {
            s.modelsState.setSyncAudio(params.syncAudio);
          }
          if (typeof params.cameraPreset === 'string') {
            s.modelsState.setCameraLoraPreset(params.cameraPreset as any);
          }
          if (params.upscaleFactor === 2 || params.upscaleFactor === 4 || params.upscaleFactor === 8) {
            s.modelsState.setUpscaleFactor(params.upscaleFactor);
          }
          if (params.targetFps === 24 || params.targetFps === 60 || params.targetFps === 120) {
            s.modelsState.setTargetFps(params.targetFps);
          }
          if (typeof params.relightLook === 'string') {
            s.modelsState.setRelightLook(params.relightLook as any);
          }
          return { ok: true, message: 'AI Video settings updated.' };
        }
        case 'set_prompt': {
          if (typeof params.prompt === 'string') setPrompt(params.prompt);
          if (typeof params.negativePrompt === 'string') setNegativePrompt(params.negativePrompt);
          return { ok: true, message: 'AI Video prompt updated.' };
        }
        case 'generate': {
          const confirmed = params.confirmed === true || params.autoSubmit === true;
          if (!confirmed) {
            return {
              ok: false,
              message: 'Please confirm before starting AI video generation.',
              data: { confirmRequired: true },
            };
          }
          s.handleGenerate();
          return { ok: true, message: 'AI video generation started.' };
        }
        case 'job_action': {
          const action = String(params.action || '');
          const jobId = typeof params.jobId === 'string' && params.jobId ? params.jobId : s.queueState.activeJob?.id;
          if (!jobId) return { ok: false, message: 'No job selected.' };
          if (action === 'select') {
            s.queueState.setActiveJobId(jobId);
            return { ok: true, message: `Selected job ${jobId}.` };
          }
          if (action === 'cancel') {
            s.queueState.cancelJob(jobId);
            return { ok: true, message: `Cancelled job ${jobId}.` };
          }
          if (action === 'remove') {
            s.queueState.removeJob(jobId);
            return { ok: true, message: `Removed job ${jobId}.` };
          }
          return { ok: false, message: `Unsupported job_action: ${action}` };
        }
        default:
          return { ok: false, message: `Unknown ai_video command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  return (
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="scroll"
      studioTone="aiVideo"
      className="relative w-full h-full overflow-y-auto text-white selection:bg-indigo-500/30"
      style={{
        fontFamily: "'Cairo', 'Readex Pro', 'Tajawal', 'Inter', system-ui, sans-serif",
      }}
    >
      <AiVideoHeader
        activeTab={modelsState.activeTab}
        activeWindowKey={modelsState.activeWindowKey}
        onSelectTab={modelsState.setActiveTab}
        onOpenHistory={() => setHistoryOpen(true)}
        onClose={onClose}
        adminManager={modelsState.adminManager}
        hiddenCount={modelsState.hiddenModels.length}
        galleryCount={completedJobs.length}
        isAdminUser={isAdminUser}
        hfPoolMonitor={<AdminHfTokenPoolPill />}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+2rem))] sm:pb-24 space-y-5">
        {noticeBanner && (
          <div className="nl-studio-glass-panel rounded-2xl px-4 py-3 border border-emerald-400/35 bg-emerald-500/10 text-xs text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{noticeBanner}</span>
          </div>
        )}

        {isAdminUser && multiSelectMode && skippedI2vDisplayCount > 0 && (
          <div className="flex items-center">
            <span
              data-testid="smart-i2v-skip-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-400/35 bg-amber-500/15 text-[11px] font-bold text-amber-100"
            >
              <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>تم تجاوز {skippedI2vDisplayCount} موديلات تتطلب صورة مرجعية</span>
            </span>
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

        {modelsState.activeTab === 'explore' ? (
          <AiVideoExploreTab
            userId={auth?.user?.id}
            refreshSignal={exploreRefreshSignal}
            onRemixPrompt={handleRemixFromExplore}
          />
        ) : modelsState.activeTab === 'admin' && isAdminUser ? (
          <AiVideoAdminModerationTab
            adminEmail={auth?.user?.email || ''}
            refreshSignal={exploreRefreshSignal}
          />
        ) : modelsState.activeTab === 'gallery' ? (
          <section className="nl-studio-glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-indigo-300" />
                <h2 className="text-sm font-extrabold text-white">
                  معرض الفيديوهات المولّدة في الجلسة ({completedJobs.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => modelsState.setActiveTab('generate')}
                className="nl-studio-glass-btn h-8 px-3 rounded-xl text-xs font-bold text-white cursor-pointer"
              >
                العودة إلى نافذة التوليد
              </button>
            </div>

            {completedJobs.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-black/35 p-10 text-center text-xs text-white/60">
                لا توجد فيديوهات مكتملة بعد في هذه الجلسة. قم بتوليد أو معالجة فيديو ليظهر هنا مع خيارات الترقية والتحميل.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedJobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-2xl border border-white/12 bg-black/45 overflow-hidden flex flex-col"
                  >
                    <video
                      src={job.videoUrl || undefined}
                      controls
                      playsInline
                      loop
                      className="w-full h-52 object-cover bg-black"
                    />
                    <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-white">
                          <span className="truncate">{job.modelTitleAr}</span>
                          <span className="text-[10px] text-indigo-200 shrink-0">
                            {job.aspectRatio} · {job.durationSec}s
                          </span>
                        </div>
                        <div className="mt-1">
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-[10px] font-bold text-sky-100 max-w-full truncate"
                            title={job.routeLabel || job.spaceId || job.diagnostics?.spaceId || 'المسار الافتراضي'}
                          >
                            <Route className="w-3 h-3 text-sky-300 shrink-0" />
                            <span className="truncate">
                              {job.routeLabel || job.spaceId || job.diagnostics?.spaceId || 'المسار الافتراضي'}
                            </span>
                          </span>
                        </div>
                        <p className="text-[11px] text-white/65 line-clamp-2 mt-1">
                          {job.prompt}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleUpscaleCompletedVideo(job)}
                          className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-indigo-200 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>ترقية 4K</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSendToVideoLab(job.videoUrl, job.id)}
                          className="nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-white cursor-pointer"
                        >
                          <ArrowUpRight className="w-3 h-3" />
                          <span>المونتاج</span>
                        </button>
                        <button
                          type="button"
                          disabled={
                            publishingJobId === job.id || Boolean(publishedJobIds[job.id])
                          }
                          onClick={() => void handlePublishJobToExplore(job)}
                          className={`nl-studio-glass-btn inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer disabled:cursor-default ${
                            publishedJobIds[job.id]
                              ? 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15'
                              : 'text-sky-200 hover:text-white'
                          }`}
                        >
                          {publishingJobId === job.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : publishedJobIds[job.id] ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Globe className="w-3 h-3" />
                          )}
                          <span>
                            {publishingJobId === job.id
                              ? 'جارٍ النشر...'
                              : publishedJobIds[job.id]
                                ? 'تم النشر'
                                : 'نشر في المعرض العام'}
                          </span>
                        </button>
                        {job.videoUrl && (
                          <a
                            href={job.videoUrl}
                            download={`nl-video-${job.modelId}-${job.id}.mp4`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="nl-studio-glass-btn-primary inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold text-white"
                          >
                            <Download className="w-3 h-3" />
                            <span>MP4</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Rail (4 cols): Ranked Models List */}
            <div className="lg:col-span-4 min-w-0">
              <AiVideoModelList
                models={modelsState.visibleModels}
                selectedModelId={modelsState.selectedModelId}
                onSelectModel={modelsState.handleSelectModel}
                isAdminUser={isAdminUser}
                unconfiguredExternalIds={modelsState.unconfiguredExternalModelIds}
                isAdminEditMode={modelsState.adminManager.isEditMode}
                adminManager={modelsState.adminManager}
                multiSelectMode={multiSelectMode}
                onToggleMultiSelectMode={() => setMultiSelectMode((prev) => !prev)}
                selectedModelIds={selectedModelIds}
                onChangeSelectedModelIds={setSelectedModelIds}
                fanOutAllRoutes={fanOutAllRoutes}
                onToggleFanOutAllRoutes={() => setFanOutAllRoutes((prev) => !prev)}
                adminTempHfKey={adminTempHfKey}
                onChangeAdminTempHfKey={setAdminTempHfKey}
                plannedBatchJobCount={plannedBatchJobCount}
                onMoveModel={(id, dir) =>
                  modelsState.adminManager.moveModel(
                    modelsState.activeWindowKey,
                    id,
                    dir,
                    currentWindowOrderedIds,
                  )
                }
                onRenameModel={(id, customName, customDescAr) =>
                  modelsState.adminManager.updateModelOverride(id, {
                    customName,
                    customDescAr,
                  })
                }
                onHideModel={(id) => modelsState.adminManager.hideModelToTrash(id)}
              />
            </div>

            {/* Right Workspace (8 cols): Stage Player + Prompt & Media + Settings + Job Tray */}
            <div className="lg:col-span-8 min-w-0 space-y-4">
              <AiVideoStagePlayer
                activeJob={queueState.activeJob}
                isAdminUser={isAdminUser}
                onUpscaleVideo={(job) => void handleUpscaleCompletedVideo(job)}
                onOpenVidEdit={() => handleSendToVideoLab(queueState.activeJob?.videoUrl, queueState.activeJob?.id)}
                onPublishToExplore={(job) => void handlePublishJobToExplore(job)}
                isPublishing={
                  Boolean(queueState.activeJob) &&
                  publishingJobId === queueState.activeJob?.id
                }
                isPublished={
                  Boolean(queueState.activeJob) &&
                  Boolean(publishedJobIds[queueState.activeJob?.id || ''])
                }
              />

              <AiVideoPromptAndMediaBar
                selectedModel={modelsState.selectedModel}
                selectedMode={modelsState.selectedMode}
                onChangeMode={modelsState.setSelectedMode}
                prompt={prompt}
                onChangePrompt={setPrompt}
                negativePrompt={negativePrompt}
                onChangeNegativePrompt={setNegativePrompt}
                firstFramePreviewUrl={mediaInputs.firstFramePreviewUrl}
                onUpdateFirstFrame={mediaInputs.updateFirstFrame}
                lastFramePreviewUrl={mediaInputs.lastFramePreviewUrl}
                onUpdateLastFrame={mediaInputs.updateLastFrame}
                drivingVideoPreviewUrl={mediaInputs.drivingVideoPreviewUrl}
                onUpdateDrivingVideo={mediaInputs.updateDrivingVideo}
                sourceVideoPreviewUrl={mediaInputs.sourceVideoPreviewUrl}
                onUpdateSourceVideo={mediaInputs.updateSourceVideo}
                sourceAudioFile={mediaInputs.sourceAudioFile}
                onUpdateSourceAudio={mediaInputs.updateSourceAudio}
                onGenerate={handleGenerate}
                batchJobCount={plannedBatchJobCount}
              />

              <AiVideoSettingsPanel
                selectedModel={modelsState.selectedModel}
                activeWindowKey={modelsState.activeWindowKey}
                aspectRatio={modelsState.aspectRatio}
                onChangeAspectRatio={modelsState.setAspectRatio}
                durationSec={modelsState.durationSec}
                onChangeDurationSec={modelsState.setDurationSec}
                steps={modelsState.steps}
                onChangeSteps={modelsState.setSteps}
                syncAudio={modelsState.syncAudio}
                onChangeSyncAudio={modelsState.setSyncAudio}
                seedInput={modelsState.seedInput}
                onChangeSeedInput={modelsState.setSeedInput}
                cameraLoraPreset={modelsState.cameraLoraPreset}
                onChangeCameraLoraPreset={modelsState.setCameraLoraPreset}
                upscaleFactor={modelsState.upscaleFactor}
                onChangeUpscaleFactor={modelsState.setUpscaleFactor}
                targetFps={modelsState.targetFps}
                onChangeTargetFps={modelsState.setTargetFps}
                deblurStrength={modelsState.deblurStrength}
                onChangeDeblurStrength={modelsState.setDeblurStrength}
                colorizeVintage={modelsState.colorizeVintage}
                onChangeColorizeVintage={modelsState.setColorizeVintage}
                chunkSizeSec={modelsState.chunkSizeSec}
                onChangeChunkSizeSec={modelsState.setChunkSizeSec}
                azimuth={modelsState.azimuth}
                onChangeAzimuth={modelsState.setAzimuth}
                elevation={modelsState.elevation}
                onChangeElevation={modelsState.setElevation}
                hardness={modelsState.hardness}
                onChangeHardness={modelsState.setHardness}
                relightLook={modelsState.relightLook}
                onChangeRelightLook={modelsState.setRelightLook}
              />

              <AiVideoJobTray
                jobs={queueState.jobs}
                activeJobId={queueState.activeJob?.id ?? null}
                isAdminUser={isAdminUser}
                onSelectJob={queueState.setActiveJobId}
                onCancelJob={queueState.cancelJob}
                onRemoveJob={queueState.removeJob}
              />
            </div>
          </div>
        )}
      </main>

      <StudioModelTrashBinModal
        isOpen={modelsState.adminManager.isTrashBinOpen}
        onClose={() => modelsState.adminManager.setIsTrashBinOpen(false)}
        studioLabelAr="استوديو الفيديو السينمائي"
        hiddenModels={modelsState.hiddenModels}
        onRestoreModel={(id) => modelsState.adminManager.restoreModelFromTrash(id)}
        onRestoreAll={() => modelsState.adminManager.restoreAllFromTrash()}
        isSaving={modelsState.adminManager.isSaving}
      />

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        tool={'aiVideo' as any}
        category="tools"
      />
    </StudioGlassShell>
  );
}

export default AiVideoPage;


import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppContext } from '../../context/AppContext';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import { AiVideoHeader } from './components/AiVideoHeader';
import { AiVideoJobTray } from './components/AiVideoJobTray';
import { AiVideoModelList } from './components/AiVideoModelList';
import { AiVideoPromptAndMediaBar } from './components/AiVideoPromptAndMediaBar';
import { AiVideoSettingsPanel } from './components/AiVideoSettingsPanel';
import { AiVideoStagePlayer } from './components/AiVideoStagePlayer';
import { useAiVideoHandoff } from './hooks/useAiVideoHandoff';
import { useAiVideoMediaInputs } from './hooks/useAiVideoMediaInputs';
import { useAiVideoModels } from './hooks/useAiVideoModels';
import { useAiVideoQueue } from './hooks/useAiVideoQueue';
import type { AiVideoJobItem } from './types/aiVideo.types';

export interface AiVideoPageProps {
  onClose: () => void;
}

export function AiVideoPage({ onClose }: AiVideoPageProps) {
  const { openVidEdit } = useAppContext();
  const auth = useAuthOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const modelsState = useAiVideoModels(isAdminUser);
  const mediaInputs = useAiVideoMediaInputs();
  const queueState = useAiVideoQueue(auth?.user);

  const [prompt, setPrompt] = useState<string>('');
  const [negativePrompt, setNegativePrompt] = useState<string>('');
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);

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
    onReceivePrompt: (p) => setPrompt(p),
    onSwitchMode: (m) => modelsState.setSelectedMode(m),
    onShowNotice: (msg) => {
      setNoticeBanner(msg);
      window.setTimeout(() => setNoticeBanner(null), 4000);
    },
  });

  const handleGenerate = () => {
    const spec = modelsState.selectedModel;
    const mode = modelsState.selectedMode;
    const cleanPrompt = prompt.trim();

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
        mode === 'video_edit' ||
        spec.requiresSourceVideo) &&
      !mediaInputs.sourceVideoFile
    ) {
      queueState.setErrorBanner('يرجى رفع مقطع الفيديو المصدر (.mp4) المراد معالجته أو تحريره أولاً.');
      return;
    }

    if (spec.requiresSourceAudio && !mediaInputs.sourceAudioFile) {
      queueState.setErrorBanner('يرجى رفع الملف الصوتي المراد مزامنة حركة الشفاه معه.');
      return;
    }

    if (!cleanPrompt && mode === 't2v') {
      queueState.setErrorBanner('يرجى كتابة وصف المشهد السينمائي المطلوب أولاً.');
      return;
    }

    const parsedSeed =
      modelsState.seedInput.trim() !== '' && Number.isFinite(Number(modelsState.seedInput.trim()))
        ? Math.max(0, Math.floor(Number(modelsState.seedInput.trim())))
        : null;

    const usesCameraPreset =
      spec.id === 'ltx_2_camera_dolly' ||
      mode === 'camera_control' ||
      spec.supportedModes.includes('camera_control');

    void queueState.enqueueVideoJob(
      {
        modelId: modelsState.selectedModelId,
        mode,
        prompt: cleanPrompt || 'Cinematic high-definition motion scene, smooth natural movement',
        negativePrompt: negativePrompt.trim(),
        aspectRatio: modelsState.aspectRatio,
        durationSec: modelsState.durationSec,
        steps: modelsState.steps,
        seed: parsedSeed,
        syncAudio: modelsState.syncAudio,
        cameraLoraPreset: usesCameraPreset ? modelsState.cameraLoraPreset : null,
        firstFrameFile: mediaInputs.firstFrameFile,
        lastFrameFile: mediaInputs.lastFrameFile,
        drivingVideoFile: mediaInputs.drivingVideoFile,
        sourceVideoFile: mediaInputs.sourceVideoFile,
        sourceAudioFile: mediaInputs.sourceAudioFile,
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
      modelsState.handleSelectModel('kandinsky_6_vsr');
      modelsState.setSelectedMode('video_upscale');
      mediaInputs.updateSourceVideo(file);
      void queueState.enqueueVideoJob({
        modelId: 'kandinsky_6_vsr',
        mode: 'video_upscale',
        prompt: job.prompt || 'High resolution video upscale',
        sourceVideoFile: file,
      });
    } catch {
      queueState.setErrorBanner('تعذر إرسال الفيديو لمحرك تكبير الدقة.');
    }
  };

  return (
    <StudioGlassShell
      dir="rtl"
      dimmerOpacity={0.62}
      layoutMode="scroll"
      studioTone="aiVideo"
      className="fixed inset-0 z-[8500] overflow-y-auto text-white selection:bg-indigo-500/30"
      style={{
        fontFamily: "'Cairo', 'Readex Pro', 'Tajawal', 'Inter', system-ui, sans-serif",
      }}
    >
      <AiVideoHeader
        activeTab={modelsState.activeTab}
        onSelectTab={modelsState.setActiveTab}
        onOpenHistory={() => setHistoryOpen(true)}
        onClose={onClose}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 space-y-5">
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
          {/* Left Rail (4 cols): Ranked Models List */}
          <div className="lg:col-span-4">
            <AiVideoModelList
              models={modelsState.visibleModels}
              selectedModelId={modelsState.selectedModelId}
              onSelectModel={modelsState.handleSelectModel}
              isAdminUser={isAdminUser}
              unconfiguredExternalIds={modelsState.unconfiguredExternalModelIds}
            />
          </div>

          {/* Right Workspace (8 cols): Stage Player + Prompt & Media + Settings + Job Tray */}
          <div className="lg:col-span-8 space-y-4">
            <AiVideoStagePlayer
              activeJob={queueState.activeJob}
              isAdminUser={isAdminUser}
              onUpscaleVideo={(job) => void handleUpscaleCompletedVideo(job)}
              onOpenVidEdit={openVidEdit}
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
            />

            <AiVideoSettingsPanel
              selectedModel={modelsState.selectedModel}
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
      </main>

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

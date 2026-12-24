import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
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
import { useVoiceRecorder } from '../voiceCloning/hooks/useVoiceRecorder';
import { AiMusicHeader } from './components/AiMusicHeader';
import { AdminHfTokenPoolPill } from '../admin/components/AdminHfTokenPoolPill';
import { AiMusicLyricsAndStyleComposer } from './components/AiMusicLyricsAndStyleComposer';
import { AiMusicModelSelector } from './components/AiMusicModelSelector';
import { AiMusicPlayerStage } from './components/AiMusicPlayerStage';
import { AiMusicSettingsPanel } from './components/AiMusicSettingsPanel';
import { getAiMusicModelById } from './constants/aiMusicModels';
import {
  DEFAULT_SONG_LYRICS_AR,
  MUSIC_STYLE_PRESETS,
} from './constants/musicStructureTags';
import { useAiMusicMediaInputs } from './hooks/useAiMusicMediaInputs';
import { useAiMusicModels } from './hooks/useAiMusicModels';
import {
  useAiMusicQueue,
  type BatchAiMusicJobRequest,
} from './hooks/useAiMusicQueue';
import type { AiMusicModelId, AiMusicSettings } from './types/aiMusic.types';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface AiMusicPageProps {
  onClose: () => void;
}

export function AiMusicPage({ onClose }: AiMusicPageProps) {
  const appCtx = useAppActions() as ReturnType<typeof useAppActions> & {
    openVoiceCloning?: () => void;
    openAiVideo?: () => void;
  };
  const { openAudioLab } = appCtx;
  const auth = useAuthSessionOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const modelsState = useAiMusicModels('ace_step_1_5');
  const mediaInputs = useAiMusicMediaInputs();
  const queueState = useAiMusicQueue(auth?.user);

  const [settings, setSettings] = useState<AiMusicSettings>({
    stylePrompt: MUSIC_STYLE_PRESETS[0].stylePrompt,
    lyrics: DEFAULT_SONG_LYRICS_AR,
    durationSec: 45,
    bpm: MUSIC_STYLE_PRESETS[0].bpm,
    musicalKey: MUSIC_STYLE_PRESETS[0].musicalKey,
    timeSignature: '4/4',
    taskType: 'text2music',
    pitchShift: 0,
    autoF0: true,
    guidanceScale: 7.0,
    steps: 60,
    dialect: 'ar_msa',
  });

  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Admin-only Multi-Select + Route Fan-Out + Session-only Backup HF Token
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedModelIds, setSelectedModelIds] = useState<AiMusicModelId[]>(['ace_step_1_5']);
  const [fanOutAllRoutes, setFanOutAllRoutes] = useState<boolean>(false);
  const [adminTempHfKey, setAdminTempHfKey] = useState<string>('');

  useEffect(() => {
    if (!isAdminUser) {
      setMultiSelectMode(false);
      setFanOutAllRoutes(false);
      setAdminTempHfKey('');
    }
  }, [isAdminUser]);

  const plannedBatchJobCount = useMemo(() => {
    if (!isAdminUser || !multiSelectMode) return 0;
    return selectedModelIds.reduce((sum, mId) => {
      if (fanOutAllRoutes) {
        const routes = modelsState.adminManager.adminRoutesByModel[mId] || [];
        return sum + Math.max(1, routes.length);
      }
      return sum + 1;
    }, 0);
  }, [isAdminUser, multiSelectMode, selectedModelIds, fanOutAllRoutes, modelsState.adminManager.adminRoutesByModel]);

  const micRecorder = useVoiceRecorder((blob, durSec) => {
    mediaInputs.updateReferenceAudio(
      blob,
      `تسجيل صوتي مرجعي بالميكروفون (${durSec}ث)`,
    );
    setNoticeBanner(
      `تم تسجيل العينة الصوتية المرجعية (${durSec} ثانية) لاستخدامها في الغناء أو التحويل الصوتي.`,
    );
    window.setTimeout(() => setNoticeBanner(null), 3500);
  });

  const humMicRecorder = useVoiceRecorder((blob, durSec) => {
    mediaInputs.updateMelodyAudio(
      blob,
      `دندنة صوتية حية بالميكروفون (${durSec}ث)`,
    );
    setNoticeBanner(
      `تم تسجيل دندنتك (${durSec} ثانية) وإرفاقها كلحن توجيهي جاهز للتوزيع والغناء.`,
    );
    window.setTimeout(() => setNoticeBanner(null), 3500);
  }, 30);

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title =
      'AI Music & Singing Studio — استوديو التأليف الموسيقي والغناء بالذكاء الاصطناعي | NL';
    syncCleanUrl({ page: 'aiMusic' as any }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('aiMusic_mode');
    } catch {
      // ignore
    }
    return () => {
      try {
        audioManager.releaseBg('aiMusic_mode');
      } catch {
        // ignore
      }
    };
  }, []);

  const updateSettings = (patch: Partial<AiMusicSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectModel = (modelId: AiMusicModelId) => {
    modelsState.selectModel(modelId);
  };

  const handleUseResultAsSourceAudio = async (
    audioUrl: string,
    label: string,
  ) => {
    try {
      const res = await fetch(audioUrl);
      if (!res.ok) throw new Error('failed_to_load_audio');
      const blob = await res.blob();
      mediaInputs.updateSourceAudio(blob, label);
      setNoticeBanner(
        `تم تعيين «${label}» كمسار مصدر جاهز لفصل المسارات أو تحويل صوت المغني أو الماسترينغ.`,
      );
      window.setTimeout(() => setNoticeBanner(null), 3600);
    } catch {
      queueState.setErrorBanner('تعذر استيراد المقطع الناتج كمسار مصدر.');
    }
  };

  const handleGenerateMusic = () => {
    const sessionTempHfKey =
      isAdminUser && adminTempHfKey.trim() ? adminTempHfKey.trim() : undefined;

    if (isAdminUser && multiSelectMode) {
      if (selectedModelIds.length === 0) {
        queueState.setErrorBanner('يرجى تحديد موديل واحد على الأقل للتوليد المتوازي.');
        return;
      }

      const batchRequests: BatchAiMusicJobRequest[] = [];
      for (const mId of selectedModelIds) {
        const spec = getAiMusicModelById(mId);
        const modelRoutes = modelsState.adminManager.adminRoutesByModel[mId] || [];
        const baseParams = {
          modelId: spec.id,
          stylePrompt: settings.stylePrompt.trim(),
          lyrics: settings.lyrics.trim(),
          durationSec: settings.durationSec,
          bpm: settings.bpm,
          musicalKey: settings.musicalKey,
          timeSignature: settings.timeSignature,
          taskType: settings.taskType,
          pitchShift: settings.pitchShift,
          autoF0: settings.autoF0,
          guidanceScale: settings.guidanceScale,
          steps: settings.steps,
          sourceAudioFile: mediaInputs.sourceAudio.file,
          referenceAudioFile: mediaInputs.referenceAudio.file,
          melodyAudioFile: mediaInputs.melodyAudio.file,
          adminTempHfKey: sessionTempHfKey,
        };

        if (fanOutAllRoutes && modelRoutes.length > 0) {
          modelRoutes.forEach((r, idx) => {
            batchRequests.push({
              params: {
                ...baseParams,
                forceRouteKey: r.key,
              },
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
            initialRouteKey: matchedPinned?.key ?? null,
            initialRouteLabel: matchedPinned
              ? `المسار · ${matchedPinned.spaceId}`
              : null,
            initialSpaceId: matchedPinned?.spaceId ?? null,
          });
        }
      }

      void queueState.enqueueMultiMusicJobs(batchRequests, 2);
      return;
    }

    const model = modelsState.selectedModel;

    if (
      model.controls.includes('sourceAudio') &&
      !mediaInputs.sourceAudio.file
    ) {
      queueState.setErrorBanner(
        'يرجى رفع الملف الصوتي المصدر (الأغنية أو التسجيل) أولاً قبل تشغيل هذا المحرك.',
      );
      return;
    }

    if (
      model.mode === 'singing_vc' &&
      model.controls.includes('referenceAudio') &&
      !mediaInputs.referenceAudio.file
    ) {
      queueState.setErrorBanner(
        'يرجى رفع أو تسجيل عينة صوت المغني المرجعي (5–20 ثانية) أولاً لتحويل الصوت الغنائي.',
      );
      return;
    }

    if (
      model.subWindow === 'hum_live' &&
      !mediaInputs.melodyAudio.file &&
      !settings.stylePrompt.trim()
    ) {
      queueState.setErrorBanner(
        'يرجى تسجيل دندنتك بالميكروفون أو رفع ملف لحن مرجعي مع وصف التوزيع المطلوب.',
      );
      return;
    }

    if (
      model.controls.includes('stylePrompt') &&
      !settings.stylePrompt.trim() &&
      !settings.lyrics.trim()
    ) {
      queueState.setErrorBanner(
        'يرجى كتابة وصف الأسلوب الموسيقي أو كلمات الأغنية أولاً.',
      );
      return;
    }

    const pinnedRouteKey = modelsState.adminManager.getPinnedRouteKey(model.id);
    const activeTest =
      modelsState.adminManager.isAdmin &&
      modelsState.adminManager.activeTestRoute?.modelId === model.id
        ? modelsState.adminManager.activeTestRoute
        : null;

    void queueState.enqueueMusicJob({
      modelId: model.id,
      stylePrompt: settings.stylePrompt.trim(),
      lyrics: settings.lyrics.trim(),
      durationSec: settings.durationSec,
      bpm: settings.bpm,
      musicalKey: settings.musicalKey,
      timeSignature: settings.timeSignature,
      taskType: settings.taskType,
      pitchShift: settings.pitchShift,
      autoF0: settings.autoF0,
      guidanceScale: settings.guidanceScale,
      steps: settings.steps,
      sourceAudioFile: mediaInputs.sourceAudio.file,
      referenceAudioFile: mediaInputs.referenceAudio.file,
      melodyAudioFile: mediaInputs.melodyAudio.file,
      pinnedRouteKey,
      adminTestRouteKey: activeTest?.routeKey,
      adminTestSpaceId: activeTest?.customSpaceId,
      adminTempHfKey: sessionTempHfKey,
    });
  };

  const completedCount = queueState.jobs.filter(
    (j) => j.status === 'completed',
  ).length;
  const currentWindowOrderedIds = modelsState.visibleModels.map((m) => m.id);

  const aiMusicRef = useRef({
    modelsState,
    mediaInputs,
    queueState,
    settings,
    handleGenerateMusic,
  });
  aiMusicRef.current = {
    modelsState,
    mediaInputs,
    queueState,
    settings,
    handleGenerateMusic,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('ai_music', () => {
      const s = aiMusicRef.current;
      return {
        window: s.modelsState.activeSubWindow,
        selectedModelId: s.modelsState.selectedModelId,
        stylePrompt: s.settings.stylePrompt,
        lyricsLength: s.settings.lyrics.length,
        dialect: s.settings.dialect,
        durationSec: s.settings.durationSec,
        bpm: s.settings.bpm,
        musicalKey: s.settings.musicalKey,
        hasSourceAudio: Boolean(s.mediaInputs.sourceAudio.file),
        hasReferenceAudio: Boolean(s.mediaInputs.referenceAudio.file),
        hasMelodyAudio: Boolean(s.mediaInputs.melodyAudio.file),
        jobsCount: s.queueState.jobs.length,
        activeJobId: s.queueState.activeJob?.id ?? null,
        activeJobStatus: s.queueState.activeJob?.status ?? null,
      };
    });

    const unregisterHandler = registerPageCommandHandler('ai_music', (command, params = {}) => {
      const s = aiMusicRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'AI Music Studio state read.',
            data: {
              window: s.modelsState.activeSubWindow,
              selectedModelId: s.modelsState.selectedModelId,
              durationSec: s.settings.durationSec,
              bpm: s.settings.bpm,
              jobsCount: s.queueState.jobs.length,
            },
          };
        case 'set_window': {
          const win = String(params.window || '').trim();
          const allowed = ['song_gen', 'hum_live', 'singing_vc', 'midi_analysis', 'sfx_clean_stems'];
          if (!allowed.includes(win)) {
            return { ok: false, message: `Unsupported window: ${win}` };
          }
          s.modelsState.setActiveSubWindow(win as any);
          return { ok: true, message: `Switched AI Music window to ${win}.`, data: { window: win } };
        }
        case 'set_prompt':
        case 'set_lyrics': {
          const patch: Partial<AiMusicSettings> = {};
          if (typeof params.stylePrompt === 'string') patch.stylePrompt = params.stylePrompt;
          if (typeof params.prompt === 'string') patch.stylePrompt = params.prompt;
          if (typeof params.lyrics === 'string') patch.lyrics = params.lyrics;
          updateSettings(patch);
          return { ok: true, message: 'AI Music prompt/lyrics updated.' };
        }
        case 'set_style': {
          const stylePrompt = String(params.stylePrompt || params.style || '');
          updateSettings({ stylePrompt });
          return { ok: true, message: 'AI Music style updated.' };
        }
        case 'set_duration': {
          const durationSec = Number(params.durationSec ?? params.value);
          if (!Number.isFinite(durationSec) || durationSec <= 0) {
            return { ok: false, message: 'Invalid durationSec.' };
          }
          updateSettings({ durationSec: Math.round(durationSec) });
          return { ok: true, message: `Duration set to ${Math.round(durationSec)}s.` };
        }
        case 'configure': {
          if (typeof params.modelId === 'string' && params.modelId.trim()) {
            s.modelsState.selectModel(params.modelId.trim() as AiMusicModelId);
          }
          const patch: Partial<AiMusicSettings> = {};
          if (typeof params.stylePrompt === 'string') patch.stylePrompt = params.stylePrompt;
          if (typeof params.lyrics === 'string') patch.lyrics = params.lyrics;
          if (typeof params.dialect === 'string') patch.dialect = params.dialect as any;
          if (typeof params.taskType === 'string') patch.taskType = params.taskType as any;
          if (typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)) {
            patch.durationSec = Math.round(params.durationSec);
          }
          if (typeof params.bpm === 'number' && Number.isFinite(params.bpm)) {
            patch.bpm = Math.max(60, Math.min(180, Math.round(params.bpm)));
          }
          if (typeof params.musicalKey === 'string') patch.musicalKey = params.musicalKey as any;
          if (typeof params.timeSignature === 'string') patch.timeSignature = params.timeSignature as any;
          if (typeof params.pitchShift === 'number') patch.pitchShift = Math.max(-12, Math.min(12, params.pitchShift));
          if (typeof params.autoF0 === 'boolean') patch.autoF0 = params.autoF0;
          if (typeof params.guidanceScale === 'number') patch.guidanceScale = Math.max(1, Math.min(15, params.guidanceScale));
          if (typeof params.steps === 'number') patch.steps = Math.max(20, Math.min(150, Math.round(params.steps)));
          updateSettings(patch);
          return { ok: true, message: 'AI Music settings updated.' };
        }
        case 'apply_preset': {
          const presetId = String(params.presetId || '').trim();
          const preset = MUSIC_STYLE_PRESETS.find((p) => p.id === presetId);
          if (!preset) return { ok: false, message: `Preset not found: ${presetId}` };
          updateSettings({
            stylePrompt: preset.stylePrompt,
            bpm: preset.bpm,
            musicalKey: preset.musicalKey,
          });
          return { ok: true, message: `Applied preset ${presetId}.` };
        }
        case 'start': {
          if (params.confirmed !== true) {
            return {
              ok: false,
              message: 'Please confirm before starting AI music generation.',
              data: { confirmRequired: true },
            };
          }
          s.handleGenerateMusic();
          return { ok: true, message: 'AI Music generation started.' };
        }
        case 'job_action': {
          const action = String(params.action || '');
          const jobId = typeof params.jobId === 'string' && params.jobId ? params.jobId : s.queueState.activeJob?.id;
          if (!jobId) return { ok: false, message: 'No job selected.' };
          if (action === 'select') {
            s.queueState.setActiveJobId(jobId);
            return { ok: true, message: `Selected job ${jobId}.` };
          }
          if (action === 'remove') {
            s.queueState.removeJob(jobId);
            return { ok: true, message: `Removed job ${jobId}.` };
          }
          return { ok: false, message: `Unsupported job_action: ${action}` };
        }
        default:
          return { ok: false, message: `Unknown ai_music command: ${command}` };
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
      studioTone="aiMusic"
      className="relative w-full h-full overflow-y-auto text-white selection:bg-emerald-500/35"
      style={{
        fontFamily:
          "'Cairo', 'Readex Pro', 'Tajawal', 'Inter', system-ui, sans-serif",
      }}
    >
      <AiMusicHeader
        activeSubWindow={modelsState.activeSubWindow}
        onSelectSubWindow={modelsState.setActiveSubWindow}
        completedSongsCount={completedCount}
        onOpenVoiceCloning={appCtx.openVoiceCloning}
        onOpenAudioEdit={openAudioLab}
        onOpenHistory={() => setHistoryOpen(true)}
        onClose={onClose}
        adminManager={modelsState.adminManager}
        hiddenCount={modelsState.hiddenModels.length}
        hfPoolMonitor={<AdminHfTokenPoolPill />}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:pb-24 space-y-5">
        {noticeBanner && (
          <div className="nl-studio-glass-panel rounded-2xl px-4 py-3 border border-emerald-400/35 bg-emerald-500/10 text-xs text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{noticeBanner}</span>
          </div>
        )}

        {queueState.errorBanner && (
          <div
            role="alert"
            className="nl-studio-glass-panel rounded-2xl px-4 py-3 border border-rose-500/45 bg-rose-500/15 text-xs text-rose-100 flex items-center justify-between gap-3"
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
          {/* Left Column (4 cols): Ranked Models List */}
          <div className="lg:col-span-4 min-w-0">
            <AiMusicModelSelector
              models={modelsState.visibleModels}
              selectedModelId={modelsState.selectedModelId}
              onSelectModel={handleSelectModel}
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
                  modelsState.activeSubWindow,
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

          {/* Right Workspace (8 cols): Output Player + Composer + Adaptive Settings */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <AiMusicPlayerStage
              activeJob={queueState.activeJob}
              jobs={queueState.jobs}
              isAdminUser={isAdminUser}
              onSelectJob={queueState.setActiveJobId}
              onRemoveJob={queueState.removeJob}
              onOpenAudioEdit={() => {
                const job = queueState.activeJob;
                if (job?.audioUrl) {
                  stageHandoff(
                    'audioLab',
                    {
                      src: job.audioUrl,
                      title: `${job.modelTitleAr || 'ai-music'}.wav`,
                      source: 'aiMusic',
                    },
                    {
                      kind: 'audio',
                      sourcePage: 'aiMusic',
                      returnTo: { page: 'aiMusic', label: 'AI Music Studio' },
                    },
                  );
                }
                openAudioLab();
              }}
              onOpenAiVideo={() => {
                const job = queueState.activeJob;
                if (job?.audioUrl) {
                  stageHandoff(
                    'aiVideo',
                    {
                      drivingAudioUrl: job.audioUrl,
                      targetMode: 'lipsync',
                      sourceStudio: 'aiMusic',
                    },
                    {
                      kind: 'audio',
                      sourcePage: 'aiMusic',
                      returnTo: { page: 'aiMusic', label: 'AI Music Studio' },
                    },
                  );
                }
                appCtx.openAiVideo?.();
              }}
              onUseResultAsSourceAudio={(url, label) =>
                void handleUseResultAsSourceAudio(url, label)
              }
            />

            <AiMusicLyricsAndStyleComposer
              selectedModel={modelsState.selectedModel}
              settings={settings}
              onUpdateSettings={updateSettings}
              onGenerateMusic={handleGenerateMusic}
              batchJobCount={plannedBatchJobCount}
            />

            <AiMusicSettingsPanel
              selectedModel={modelsState.selectedModel}
              settings={settings}
              onUpdateSettings={updateSettings}
              sourceAudio={mediaInputs.sourceAudio}
              referenceAudio={mediaInputs.referenceAudio}
              melodyAudio={mediaInputs.melodyAudio}
              onUploadSourceAudio={mediaInputs.updateSourceAudio}
              onUploadReferenceAudio={mediaInputs.updateReferenceAudio}
              onUploadMelodyAudio={mediaInputs.updateMelodyAudio}
              isRecordingMic={micRecorder.isRecording}
              recordingElapsedSec={micRecorder.elapsedSec}
              onStartRecordingReferenceMic={() => {
                if (audioManager.hasActiveSuppressor('call_session_active')) {
                  queueState.setErrorBanner('لا يمكن تشغيل الميكروفون للتسجيل أثناء المكالمة الصوتية النشطة.');
                  return;
                }
                void micRecorder.startRecording();
              }}
              onStopRecordingReferenceMic={micRecorder.stopRecording}
              isRecordingMelodyMic={humMicRecorder.isRecording}
              melodyRecordingElapsedSec={humMicRecorder.elapsedSec}
              onStartRecordingMelodyMic={() => {
                if (audioManager.hasActiveSuppressor('call_session_active')) {
                  queueState.setErrorBanner('لا يمكن تشغيل الميكروفون للتسجيل أثناء المكالمة الصوتية النشطة.');
                  return;
                }
                void humMicRecorder.startRecording();
              }}
              onStopRecordingMelodyMic={humMicRecorder.stopRecording}
            />
          </div>
        </div>
      </main>

      <StudioModelTrashBinModal
        isOpen={modelsState.adminManager.isTrashBinOpen}
        onClose={() => modelsState.adminManager.setIsTrashBinOpen(false)}
        studioLabelAr="استوديو الموسيقى والغناء"
        hiddenModels={modelsState.hiddenModels}
        onRestoreModel={(id) => modelsState.adminManager.restoreModelFromTrash(id)}
        onRestoreAll={() => modelsState.adminManager.restoreAllFromTrash()}
        isSaving={modelsState.adminManager.isSaving}
      />

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        tool={'aiMusic' as any}
        category="tools"
      />
    </StudioGlassShell>
  );
}

export default AiMusicPage;


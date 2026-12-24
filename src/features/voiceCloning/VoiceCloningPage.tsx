import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { isAdmin } from '../../config/admin';
import { useAppActions } from '../../context/AppContext';
import { useAuthSessionOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import { StudioModelTrashBinModal } from '../studioAdmin/StudioModelTrashBinModal';
import { useStudioModelManager } from '../studioAdmin/useStudioModelManager';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { consumeHandoff, stageHandoff } from '../../core/intentHandoffBus';
import type { PendingVoiceCloningHandoff } from '../sub/subHandoffStore';
import { UserHistoryDrawer } from '../universalVault/components/UserHistoryDrawer';
import {
  VOICE_CLONING_MODELS,
  getVoiceCloningModelById,
} from './constants/voiceCloningModels';
import { VOICE_CLONE_SAMPLE_SCRIPTS } from './constants/voicePromptPresets';
import { ReferenceAudioStudio } from './components/ReferenceAudioStudio';
import { SaveVoiceProfileModal } from './components/SaveVoiceProfileModal';
import { VoiceCloningHeader } from './components/VoiceCloningHeader';
import { AdminHfTokenPoolPill } from '../admin/components/AdminHfTokenPoolPill';
import { VoiceControlsPanel } from './components/VoiceControlsPanel';
import { VoiceModelSelector } from './components/VoiceModelSelector';
import { VoiceOutputPlayer } from './components/VoiceOutputPlayer';
import { VoiceProfilesShelf } from './components/VoiceProfilesShelf';
import { VoiceScriptComposer } from './components/VoiceScriptComposer';
import { useVoiceAudioTrim } from './hooks/useVoiceAudioTrim';
import {
  type BatchVoiceCloneJobRequest,
  useVoiceCloningQueue,
} from './hooks/useVoiceCloningQueue';
import { useVoiceProfiles } from './hooks/useVoiceProfiles';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';
import type {
  EmotionVectorValues,
  SavedVoiceProfile,
  VoiceCloningModelId,
  VoiceCloningTierGroup,
} from './types/voiceCloning.types';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface VoiceCloningPageProps {
  onClose: () => void;
}

export function VoiceCloningPage({ onClose }: VoiceCloningPageProps) {
  const appCtx = useAppActions() as ReturnType<typeof useAppActions> & {
    openAiVideo?: () => void;
  };
  const { openAudioLab } = appCtx;
  const auth = useAuthSessionOptional();
  const isAdminUser = isAdmin(auth?.user?.email);

  const adminManager = useStudioModelManager('voiceCloning');
  const [tierFilter, setTierFilter] = useState<'all' | VoiceCloningTierGroup>('all');

  const [selectedModelId, setSelectedModelId] =
    useState<VoiceCloningModelId>('chatterbox_multilingual');
  const selectedModel = useMemo(
    () => getVoiceCloningModelById(selectedModelId),
    [selectedModelId],
  );

  const { visibleModels, hiddenModels } = useMemo(() => {
    const decorated = VOICE_CLONING_MODELS.map((m) => ({
      ...m,
      name: m.titleAr,
      descAr: m.descriptionAr,
    }));
    return adminManager.resolveModelsForWindow(tierFilter, decorated);
  }, [adminManager, tierFilter]);

  const profilesState = useVoiceProfiles();
  const refAudio = useVoiceAudioTrim();
  const queueState = useVoiceCloningQueue(
    auth?.user,
    (profileId, providerKey, voiceId) => {
      void profilesState.cacheProviderVoiceId(profileId, providerKey, voiceId);
    },
  );

  const [referenceTranscript, setReferenceTranscript] = useState<string>('');
  const [script, setScript] = useState<string>(VOICE_CLONE_SAMPLE_SCRIPTS[0].text);
  const [language, setLanguage] = useState<string>('ar');
  const [speed, setSpeed] = useState<number>(1.0);
  const [exaggeration, setExaggeration] = useState<number>(0.5);
  const [cfgWeight, setCfgWeight] = useState<number>(0.5);
  const [temperature, setTemperature] = useState<number>(0.75);
  const [instructPrompt, setInstructPrompt] = useState<string>('');
  const [emotionVectors, setEmotionVectors] = useState<EmotionVectorValues>({
    calm: 0.7,
    happy: 0.2,
    sad: 0.0,
    angry: 0.0,
    surprised: 0.1,
  });

  const [showSaveProfileModal, setShowSaveProfileModal] = useState<boolean>(false);
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Admin-only batch & fan-out session state (zero persistence for temp HF token)
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedModelIds, setSelectedModelIds] = useState<VoiceCloningModelId[]>([]);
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

  const plannedBatchJobsCount = useMemo(() => {
    if (!isAdminUser || !multiSelectMode || selectedModelIds.length === 0) return 0;
    if (!fanOutAllRoutes) return selectedModelIds.length;
    return selectedModelIds.reduce((sum, id) => {
      const routes = adminManager.adminRoutesByModel[id];
      return sum + (Array.isArray(routes) && routes.length > 0 ? routes.length : 1);
    }, 0);
  }, [
    adminManager.adminRoutesByModel,
    fanOutAllRoutes,
    isAdminUser,
    multiSelectMode,
    selectedModelIds,
  ]);

  const recorder = useVoiceRecorder((blob, durSec) => {
    refAudio.setReferenceSample(blob, 'تسجيل ميكروفون مباشر', durSec);
    setNoticeBanner(`تم التقاط عينة صوتية جديدة (${durSec} ثانية) جاهزة للاستنساخ.`);
    window.setTimeout(() => setNoticeBanner(null), 3200);
  });

  useOverlayPageFrame({ onClose });

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Voice Cloning Studio — استوديو استنساخ الصوت والشخصيات الصوتية | NL';
    syncCleanUrl({ page: 'voiceCloning' as any }, 'replace');
    return () => {
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('voiceCloning_mode');
    } catch {
      // ignore
    }
    return () => {
      try {
        audioManager.releaseBg('voiceCloning_mode');
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    const env = consumeHandoff<PendingVoiceCloningHandoff>('voiceCloning', {
      consumerId: 'voice_cloning_page',
    });
    const handoff = env?.payload;
    if (!handoff?.file) return;
    let cancelled = false;
    const applySample = (durationSec: number) => {
      if (cancelled) return;
      const safeDur = Math.max(1, Math.round(durationSec || 8));
      const sampleName = handoff.name || handoff.label || handoff.file.name;
      refAudio.setReferenceSample(handoff.file, sampleName, safeDur);
      profilesState.setActiveProfileId(null);
      setNoticeBanner(
        `تم استيراد العينة الصوتية «${sampleName}» من استوديو فصل الصوت بنجاح.`,
      );
      window.setTimeout(() => setNoticeBanner(null), 3600);
    };

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) {
      applySample(8);
      return;
    }

    void (async () => {
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtx();
        const buf = await handoff.file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        applySample(decoded.duration);
      } catch {
        applySample(8);
      } finally {
        if (ctx) {
          void ctx.close().catch(() => undefined);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // Run once on mount to consume transient in-memory handoff
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUploadReferenceFile = (file: File) => {
    refAudio.setReferenceSample(file, file.name, 8);
    profilesState.setActiveProfileId(null);
  };

  const handleSelectSavedProfile = (profile: SavedVoiceProfile) => {
    profilesState.setActiveProfileId(profile.id);
    refAudio.setReferenceSample(
      profile.audioBlob,
      `شخصية: ${profile.name}`,
      profile.durationSec,
    );
    setReferenceTranscript(profile.referenceTranscript || '');
    setLanguage(profile.language || 'ar');
    setSelectedModelId(profile.preferredModelId || 'chatterbox_multilingual');
    if (profile.defaultSettings) {
      setSpeed(profile.defaultSettings.speed ?? 1.0);
      setExaggeration(profile.defaultSettings.exaggeration ?? 0.5);
      setCfgWeight(profile.defaultSettings.cfgWeight ?? 0.5);
      setTemperature(profile.defaultSettings.temperature ?? 0.75);
      setInstructPrompt(profile.defaultSettings.instructPrompt ?? '');
    }
    setNoticeBanner(`تم تحميل الشخصية الصوتية «${profile.name}» بنجاح.`);
    window.setTimeout(() => setNoticeBanner(null), 2800);
  };

  const handleSaveCurrentProfile = async (data: {
    name: string;
    avatarEmojiOrColor: string;
    category: SavedVoiceProfile['category'];
    language: string;
    referenceTranscript: string;
  }) => {
    if (!refAudio.referenceBlob) return;
    await profilesState.createOrUpdateProfile({
      name: data.name,
      avatarEmojiOrColor: data.avatarEmojiOrColor,
      category: data.category,
      language: data.language,
      referenceTranscript: data.referenceTranscript,
      preferredModelId: selectedModelId,
      audioBlob: refAudio.referenceBlob,
      durationSec: refAudio.durationSec || 6,
      defaultSettings: {
        speed,
        exaggeration,
        cfgWeight,
        temperature,
        instructPrompt,
      },
    });
    setReferenceTranscript(data.referenceTranscript);
    setNoticeBanner(`تم حفظ الشخصية الصوتية «${data.name}» في مكتبة المتصفح.`);
    window.setTimeout(() => setNoticeBanner(null), 3200);
  };

  const handleImportProfileFile = async (file: File) => {
    try {
      const imported = await profilesState.importProfileJsonFile(file);
      handleSelectSavedProfile(imported);
    } catch {
      queueState.setErrorBanner('تعذر استيراد ملف الشخصية الصوتية، تأكد من صيغة .nlvoice.json');
    }
  };

  const handleCloneAndSynthesize = () => {
    const cleanScript = script.trim();
    if (!cleanScript) {
      queueState.setErrorBanner('يرجى كتابة النص المراد نطقه بالصوت المستنسخ أولاً.');
      return;
    }

    const activeProfile = profilesState.activeProfile;
    const sessionTempHfKey =
      isAdminUser && adminTempHfKey.trim() ? adminTempHfKey.trim() : undefined;

    // Admin-only multi-model & route fan-out parallel launcher
    if (isAdminUser && multiSelectMode) {
      if (selectedModelIds.length === 0) {
        queueState.setErrorBanner('يرجى تحديد موديل واحد على الأقل للتوليد المتوازي.');
        return;
      }

      const batchRequests: BatchVoiceCloneJobRequest[] = [];
      for (const mId of selectedModelIds) {
        const spec = getVoiceCloningModelById(mId);
        const cachedVoiceId =
          activeProfile && spec.providerKey
            ? activeProfile.providerVoiceIds?.[spec.providerKey]
            : undefined;

        if (spec.zeroShotClone && !refAudio.referenceBlob && !cachedVoiceId) {
          queueState.setErrorBanner(
            'يرجى رفع أو تسجيل عينة صوتية مرجعية (3–15 ثانية) أو اختيار شخصية محفوظة أولاً.',
          );
          return;
        }

        const modelRoutes = adminManager.adminRoutesByModel[mId] || [];
        if (fanOutAllRoutes && modelRoutes.length > 0) {
          modelRoutes.forEach((r, idx) => {
            batchRequests.push({
              params: {
                modelId: mId,
                text: cleanScript,
                referenceAudioBlob: refAudio.referenceBlob,
                referenceTranscript: referenceTranscript.trim(),
                language,
                speed,
                exaggeration,
                cfgWeight,
                temperature,
                instructPrompt: instructPrompt.trim(),
                emotionVectors,
                cachedProviderVoiceId: cachedVoiceId,
                persistVoiceProfile: Boolean(activeProfile),
                profileName: activeProfile?.name,
                forceRouteKey: r.key,
                adminTempHfKey: sessionTempHfKey,
              },
              profileName: activeProfile?.name ?? null,
              activeProfileId: activeProfile?.id ?? null,
              initialRouteKey: r.key,
              initialRouteLabel: `المسار ${idx + 1} · ${r.spaceId}`,
              initialSpaceId: r.spaceId,
            });
          });
        } else {
          const pinnedForModel = adminManager.getPinnedRouteKey(mId);
          batchRequests.push({
            params: {
              modelId: mId,
              text: cleanScript,
              referenceAudioBlob: refAudio.referenceBlob,
              referenceTranscript: referenceTranscript.trim(),
              language,
              speed,
              exaggeration,
              cfgWeight,
              temperature,
              instructPrompt: instructPrompt.trim(),
              emotionVectors,
              cachedProviderVoiceId: cachedVoiceId,
              persistVoiceProfile: Boolean(activeProfile),
              profileName: activeProfile?.name,
              pinnedRouteKey: pinnedForModel,
              adminTempHfKey: sessionTempHfKey,
            },
            profileName: activeProfile?.name ?? null,
            activeProfileId: activeProfile?.id ?? null,
            initialRouteKey: pinnedForModel ?? modelRoutes[0]?.key ?? null,
            initialRouteLabel:
              modelRoutes[0]?.spaceId
                ? `المسار 1 · ${modelRoutes[0].spaceId}`
                : spec.providerKind === 'external_api'
                  ? `المسار السحابي · ${spec.providerKey || mId}`
                  : null,
            initialSpaceId: modelRoutes[0]?.spaceId ?? null,
          });
        }
      }

      void queueState.enqueueMultiJobs(batchRequests);
      return;
    }

    const cachedVoiceId =
      activeProfile && selectedModel.providerKey
        ? activeProfile.providerVoiceIds?.[selectedModel.providerKey]
        : undefined;

    if (selectedModel.zeroShotClone && !refAudio.referenceBlob && !cachedVoiceId) {
      queueState.setErrorBanner(
        'يرجى رفع أو تسجيل عينة صوتية مرجعية (3–15 ثانية) أو اختيار شخصية محفوظة أولاً.',
      );
      return;
    }

    const pinnedRouteKey = adminManager.getPinnedRouteKey(selectedModelId);
    const activeTest =
      adminManager.isAdmin && adminManager.activeTestRoute?.modelId === selectedModelId
        ? adminManager.activeTestRoute
        : null;

    void queueState.enqueueCloneJob(
      {
        modelId: selectedModelId,
        text: cleanScript,
        referenceAudioBlob: refAudio.referenceBlob,
        referenceTranscript: referenceTranscript.trim(),
        language,
        speed,
        exaggeration,
        cfgWeight,
        temperature,
        instructPrompt: instructPrompt.trim(),
        emotionVectors,
        cachedProviderVoiceId: cachedVoiceId,
        persistVoiceProfile: Boolean(activeProfile),
        profileName: activeProfile?.name,
        pinnedRouteKey,
        adminTestRouteKey: activeTest?.routeKey,
        adminTestSpaceId: activeTest?.customSpaceId,
        adminTempHfKey: sessionTempHfKey,
      },
      activeProfile?.name ?? null,
      activeProfile?.id ?? null,
    );
  };

  const batchButtonLabel = useMemo(() => {
    if (!isAdminUser || !multiSelectMode) return undefined;
    if (selectedModelIds.length === 0) {
      return 'اختر موديلاً واحداً على الأقل للتوليد المتوازي';
    }
    if (fanOutAllRoutes) {
      return `توليد متوازي لـ ${selectedModelIds.length} موديلات (${plannedBatchJobsCount} مساراً)`;
    }
    return `توليد متوازي لـ ${selectedModelIds.length} موديلات`;
  }, [fanOutAllRoutes, isAdminUser, multiSelectMode, plannedBatchJobsCount, selectedModelIds.length]);

  const voiceCloneRef = useRef({
    selectedModelId,
    tierFilter,
    profilesState,
    refAudio,
    queueState,
    script,
    language,
    speed,
    exaggeration,
    cfgWeight,
    temperature,
    instructPrompt,
    handleSelectSavedProfile,
    handleCloneAndSynthesize,
  });
  voiceCloneRef.current = {
    selectedModelId,
    tierFilter,
    profilesState,
    refAudio,
    queueState,
    script,
    language,
    speed,
    exaggeration,
    cfgWeight,
    temperature,
    instructPrompt,
    handleSelectSavedProfile,
    handleCloneAndSynthesize,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('voice_cloning', () => {
      const s = voiceCloneRef.current;
      return {
        modelId: s.selectedModelId,
        tierFilter: s.tierFilter,
        activeProfileId: s.profilesState.activeProfileId,
        savedProfilesCount: s.profilesState.profiles.length,
        hasRefAudio: Boolean(s.refAudio.referenceBlob),
        refDurationSec: s.refAudio.durationSec,
        language: s.language,
        speed: s.speed,
        exaggeration: s.exaggeration,
        cfgWeight: s.cfgWeight,
        temperature: s.temperature,
        scriptLength: s.script.length,
        jobsCount: s.queueState.jobs.length,
        activeJobId: s.queueState.activeJob?.id ?? null,
      };
    });

    const unregisterHandler = registerPageCommandHandler('voice_cloning', (command, params = {}) => {
      const s = voiceCloneRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Voice Cloning Studio state read.',
            data: {
              modelId: s.selectedModelId,
              tierFilter: s.tierFilter,
              hasRefAudio: Boolean(s.refAudio.referenceBlob),
              activeProfileId: s.profilesState.activeProfileId,
              language: s.language,
              jobsCount: s.queueState.jobs.length,
            },
          };
        case 'select_model': {
          if (typeof params.modelId === 'string' && params.modelId.trim()) {
            setSelectedModelId(params.modelId.trim() as VoiceCloningModelId);
          }
          if (
            params.tierFilter === 'all' ||
            params.tierFilter === 'arabic_darija' ||
            params.tierFilter === 'fast_global'
          ) {
            setTierFilter(params.tierFilter);
          }
          return { ok: true, message: 'Voice Cloning model updated.' };
        }
        case 'voice_profile': {
          const action = String(params.action || '');
          if (action === 'select') {
            const targetId = String(params.profileId || '');
            const targetName = String(params.name || '').trim().toLowerCase();
            const found = s.profilesState.profiles.find(
              (p) => p.id === targetId || (targetName && p.name.toLowerCase().includes(targetName)),
            );
            if (!found) return { ok: false, message: 'Voice profile not found.' };
            s.handleSelectSavedProfile(found);
            return { ok: true, message: `Selected voice profile ${found.name}.` };
          }
          if (action === 'save') {
            setShowSaveProfileModal(true);
            return { ok: true, message: 'Opened save voice profile dialog.' };
          }
          return { ok: false, message: `Unsupported voice_profile action: ${action}` };
        }
        case 'configure': {
          if (typeof params.script === 'string') setScript(params.script);
          if (typeof params.language === 'string') setLanguage(params.language);
          if (typeof params.speed === 'number' && Number.isFinite(params.speed)) {
            setSpeed(Math.max(0.6, Math.min(1.5, params.speed)));
          }
          if (typeof params.exaggeration === 'number' && Number.isFinite(params.exaggeration)) {
            setExaggeration(Math.max(0.1, Math.min(1.2, params.exaggeration)));
          }
          if (typeof params.cfgWeight === 'number' && Number.isFinite(params.cfgWeight)) {
            setCfgWeight(Math.max(0.2, Math.min(1.0, params.cfgWeight)));
          }
          if (typeof params.temperature === 'number' && Number.isFinite(params.temperature)) {
            setTemperature(Math.max(0.2, Math.min(1.2, params.temperature)));
          }
          if (typeof params.instructPrompt === 'string') setInstructPrompt(params.instructPrompt);
          if (params.emotions && typeof params.emotions === 'object') {
            setEmotionVectors((prev) => ({ ...prev, ...(params.emotions as Partial<EmotionVectorValues>) }));
          }
          return { ok: true, message: 'Voice Cloning settings updated.' };
        }
        case 'start': {
          if (params.confirmed !== true || params.consent !== true) {
            return {
              ok: false,
              message: 'Explicit user consent and confirmation are required before voice cloning.',
              data: { confirmRequired: true, consentRequired: true },
            };
          }
          s.handleCloneAndSynthesize();
          return { ok: true, message: 'Voice cloning synthesis started.' };
        }
        default:
          return { ok: false, message: `Unknown voice_cloning command: ${command}` };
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
      studioTone="voiceCloning"
      className="relative w-full h-full overflow-y-auto text-white selection:bg-rose-500/35"
      style={{
        fontFamily: "'Cairo', 'Readex Pro', 'Tajawal', 'Inter', system-ui, sans-serif",
      }}
    >
      <VoiceCloningHeader
        savedProfilesCount={profilesState.profiles.length}
        onOpenSaveProfileModal={() => setShowSaveProfileModal(true)}
        onOpenHistory={() => setHistoryOpen(true)}
        onClose={onClose}
        adminManager={adminManager}
        hiddenCount={hiddenModels.length}
        activeWindowKey={tierFilter}
        hfPoolMonitor={<AdminHfTokenPoolPill />}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-[max(6rem,calc(env(safe-area-inset-bottom,0px)+4rem))] sm:pb-24 overflow-x-clip space-y-5">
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

        {/* Saved Voice Profiles Shelf (IndexedDB) */}
        <VoiceProfilesShelf
          profiles={profilesState.profiles}
          activeProfileId={profilesState.activeProfileId}
          onSelectProfile={handleSelectSavedProfile}
          onDeleteProfile={(id) => void profilesState.deleteProfile(id)}
          onExportProfile={(p) => void profilesState.exportProfileJson(p)}
          onImportProfileFile={(f) => void handleImportProfileFile(f)}
          onOpenSaveModal={() => setShowSaveProfileModal(true)}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (4 cols): Ranked Voice Cloning Models */}
          <div className="lg:col-span-4 min-w-0">
            <VoiceModelSelector
              models={visibleModels}
              selectedModelId={selectedModelId}
              onSelectModel={setSelectedModelId}
              tierFilter={tierFilter}
              onChangeTierFilter={setTierFilter}
              isAdminEditMode={adminManager.isEditMode}
              adminManager={adminManager}
              multiSelectMode={multiSelectMode}
              onToggleMultiSelectMode={() => {
                setMultiSelectMode((prev) => {
                  const next = !prev;
                  if (next && selectedModelIds.length === 0) {
                    setSelectedModelIds([selectedModelId]);
                  }
                  return next;
                });
              }}
              selectedModelIds={selectedModelIds}
              onChangeSelectedModelIds={setSelectedModelIds}
              fanOutAllRoutes={fanOutAllRoutes}
              onToggleFanOutAllRoutes={() => setFanOutAllRoutes((prev) => !prev)}
              adminTempHfKey={adminTempHfKey}
              onChangeAdminTempHfKey={setAdminTempHfKey}
              plannedBatchJobCount={plannedBatchJobsCount}
              onMoveModel={(id, dir) =>
                adminManager.moveModel(
                  tierFilter,
                  id,
                  dir,
                  visibleModels.map((m) => m.id),
                )
              }
              onRenameModel={(id, customName, customDescAr) =>
                adminManager.updateModelOverride(id, { customName, customDescAr })
              }
              onHideModel={(id) => adminManager.hideModelToTrash(id)}
            />
          </div>

          {/* Right Workspace (8 cols): Reference Audio + Script + Controls + Output Player */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <VoiceOutputPlayer
              activeJob={queueState.activeJob}
              jobs={queueState.jobs}
              isAdminUser={isAdminUser}
              onSelectJob={queueState.setActiveJobId}
              onRemoveJob={queueState.removeJob}
              onUpdateJobDuration={queueState.updateJobDuration}
              onOpenAudioEdit={() => {
                const job = queueState.activeJob;
                if (job?.audioUrl) {
                  stageHandoff(
                    'audioLab',
                    {
                      src: job.audioUrl,
                      title: `${job.profileName || 'cloned-voice'}.wav`,
                      source: 'voiceCloning',
                    },
                    {
                      kind: 'audio',
                      sourcePage: 'voiceCloning',
                      returnTo: { page: 'voiceCloning', label: 'Voice Cloning' },
                    },
                  );
                }
                openAudioLab();
              }}
              onSendToAiVideoLipsync={(job) => {
                const targetJob = job ?? queueState.activeJob;
                if (targetJob?.audioUrl) {
                  stageHandoff(
                    'aiVideo',
                    {
                      drivingAudioUrl: targetJob.audioUrl,
                      targetMode: 'lipsync',
                      sourceStudio: 'voiceCloning',
                    },
                    {
                      kind: 'audio',
                      sourcePage: 'voiceCloning',
                      returnTo: { page: 'voiceCloning', label: 'Voice Cloning' },
                    },
                  );
                }
                appCtx.openAiVideo?.();
              }}
            />

            <ReferenceAudioStudio
              referenceUrl={refAudio.referenceUrl}
              referenceBlob={refAudio.referenceBlob}
              referenceName={refAudio.referenceName}
              durationSec={refAudio.durationSec}
              referenceTranscript={referenceTranscript}
              onChangeReferenceTranscript={setReferenceTranscript}
              isRecording={recorder.isRecording}
              recordingElapsedSec={recorder.elapsedSec}
              micError={recorder.micError}
              onStartRecording={() => {
                if (audioManager.hasActiveSuppressor('call_session_active')) {
                  queueState.setErrorBanner('لا يمكن تشغيل الميكروفون للتسجيل أثناء المكالمة الصوتية النشطة.');
                  return;
                }
                void recorder.startRecording();
              }}
              onStopRecording={recorder.stopRecording}
              onUploadFile={handleUploadReferenceFile}
              onClearReference={() => refAudio.setReferenceSample(null)}
              onOpenSaveProfileModal={() => setShowSaveProfileModal(true)}
            />

            <VoiceScriptComposer
              script={script}
              onChangeScript={setScript}
              language={language}
              onChangeLanguage={setLanguage}
              supportsDialogueTags={selectedModel.controls.includes('speakerTags')}
              selectedModelId={selectedModelId}
              actionLabelOverride={batchButtonLabel}
              actionDisabled={isAdminUser && multiSelectMode && selectedModelIds.length === 0}
              onCloneAndSynthesize={handleCloneAndSynthesize}
            />

            <VoiceControlsPanel
              selectedModel={selectedModel}
              speed={speed}
              onChangeSpeed={setSpeed}
              exaggeration={exaggeration}
              onChangeExaggeration={setExaggeration}
              cfgWeight={cfgWeight}
              onChangeCfgWeight={setCfgWeight}
              temperature={temperature}
              onChangeTemperature={setTemperature}
              instructPrompt={instructPrompt}
              onChangeInstructPrompt={setInstructPrompt}
              emotionVectors={emotionVectors}
              onChangeEmotionVectors={(patch) =>
                setEmotionVectors((prev) => ({ ...prev, ...patch }))
              }
            />
          </div>
        </div>
      </main>

      <SaveVoiceProfileModal
        open={showSaveProfileModal}
        hasReferenceAudio={Boolean(refAudio.referenceBlob)}
        defaultLanguage={language}
        defaultTranscript={referenceTranscript}
        onClose={() => setShowSaveProfileModal(false)}
        onSave={handleSaveCurrentProfile}
      />

      <StudioModelTrashBinModal
        isOpen={adminManager.isTrashBinOpen}
        onClose={() => adminManager.setIsTrashBinOpen(false)}
        studioLabelAr="استوديو استنساخ الصوت"
        hiddenModels={hiddenModels}
        onRestoreModel={(id) => adminManager.restoreModelFromTrash(id)}
        onRestoreAll={() => adminManager.restoreAllFromTrash()}
        isSaving={adminManager.isSaving}
      />

      <UserHistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        tool={'voiceCloning' as any}
        category="tts"
      />
    </StudioGlassShell>
  );
}

export default VoiceCloningPage;

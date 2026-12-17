/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * VocalRemoverPage — Retro Windows 95 AI Vocal Remover, Stem Separator & Audio Enhancer (`/vocal-remover`)
 * - Strictly isolated Retro Win95 skin (`[data-nl-skin="vocal-remover-win95"]`)
 * - Admin custom background support (`<PageSkinBackdrop pageId="vocal-remover" variant="retro-win95-desktop" />`)
 * - 3 Studio Modes: Separate (MVSEP BS-RoFormer/Mel-Band/HTDemucs/Karaoke/DeReverb),
 *   Speech Clean (Cleanvoice v2 / Auphonic Speech / MVSEP DeNoise / Free Local Browser Denoiser),
 *   Master & Restore (Auphonic Mastering / Apollo MP3 Restore & Upscale)
 * - Synchronized multi-stem mixer + A/B Instant Compare + ZIP download + Cross-studio handoffs
 * - Zero Unicode emojis anywhere in UI chrome
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Disc3,
  FileAudio,
  Layers,
  Mic2,
  Play,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { useApp } from '../../context/AppContext';
import { useAuthOptional } from '../../context/AuthContext';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { syncCleanUrl } from '../../utils/nlRouter';
import {
  AGENT_PAGE_COMMAND_EVENT,
  ackPageCommand,
  consumePendingPageCommands,
  type AgentPageCommandDetail,
} from '../agentControl/pageCommandBus';
import { AGENT_SWITCH_TAB_EVENT, type DispatchAgentEventDetail } from '../agentControl/types';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import {
  setPendingAudioLabHandoff,
  setPendingSubHandoff,
  setPendingVoiceCloningHandoff,
} from '../sub/subHandoffStore';
import { recordUniversalVaultItem } from '../universalVault/universalVaultClient';
import { Win95StemMixer, type ReadyStemAsset } from './components/Win95StemMixer';
import { runLocalBrowserDenoise } from './localBrowserDenoise';
import {
  DEFAULT_AUPHONIC_MASTER_OPTIONS,
  DEFAULT_CLEANVOICE_OPTIONS,
  buildAuphonicAlgorithms,
  buildCleanvoiceConfig,
  buildMvsepParams,
  fetchStemBlob,
  runVocalRemoverPipeline,
  type AuphonicAdvancedOptions,
  type CleanvoiceAdvancedOptions,
  type MvsepModeId,
  type VocalRemoverEngine,
  type VocalRemoverModeId,
  type VocalRemoverOutputFormat,
  type VocalRemoverTab,
} from './vocalRemoverClient';
import './styles/vocalRemoverWin95.css';

export interface VocalRemoverPageProps {
  onClose: () => void;
}

interface ModePresetOption {
  id: VocalRemoverModeId;
  tab: VocalRemoverTab;
  engine: VocalRemoverEngine;
  titleAr: string;
  subtitleAr: string;
  badge: string;
}

const MODE_PRESETS: readonly ModePresetOption[] = [
  // Tab 1: Separate (MVSEP + HF ZeroGPU fallback)
  {
    id: 'vocals_inst',
    tab: 'separate',
    engine: 'mvsep',
    titleAr: 'غناء + لحن (BS-RoFormer)',
    subtitleAr: 'فصل فائق الدقة 124-Band أو Mel-Band للمغني مقابل اللحن والموسيقى.',
    badge: 'BS-ROFORMER',
  },
  {
    id: 'karaoke',
    tab: 'separate',
    engine: 'mvsep',
    titleAr: 'كاريوكي (صوت رئيسي / كورال)',
    subtitleAr: 'فصل المغني الأساسي عن الأصوات الخلفية (Backing Vocals).',
    badge: 'KARAOKE',
  },
  {
    id: 'stems_4',
    tab: 'separate',
    engine: 'mvsep',
    titleAr: '4 طبقات (غناء، طبول، باس، أخرى)',
    subtitleAr: 'HTDemucs Fine-Tuned أو SC-Former لإعادة التوزيع والريمكس.',
    badge: '4-STEMS',
  },
  {
    id: 'stems_6',
    tab: 'separate',
    engine: 'mvsep',
    titleAr: '6 طبقات (مع غيتار وبيانو)',
    subtitleAr: 'BS-RoFormer Multi SW أو HTDemucs 6s لفصل الآلات المنفردة.',
    badge: '6-STEMS',
  },
  // Tab 2: Podcast & Speech Clean (2-way engine toggle)
  {
    id: 'local_browser_denoise',
    tab: 'speech',
    engine: 'local',
    titleAr: 'تنقية فورية محلية (مجاني 100% · داخل المتصفح)',
    subtitleAr: 'يعمل محلياً عبر Web Audio بدون رفع للخادم أو استهلاك رصيد.',
    badge: 'LOCAL FREE',
  },
  {
    id: 'cleanvoice_podcast',
    tab: 'speech',
    engine: 'cleanvoice',
    titleAr: 'Cleanvoice Studio Sound v4 (سحابي)',
    subtitleAr: 'إزالة التأتأة، الكلمات الحشوية، أصوات الفم، والضوضاء مع بديل ZeroGPU تلقائي.',
    badge: 'CLEANVOICE',
  },
  // Tab 3: Music Restore & Mastering
  {
    id: 'dereverb',
    tab: 'master',
    engine: 'mvsep',
    titleAr: 'إزالة الصدى (BS-RoFormer Dereverb)',
    subtitleAr: 'تنظيف صدى الغرف والقاعات مع خيار عزل الصوت الغنائي أولاً.',
    badge: 'DEREVERB',
  },
  {
    id: 'apollo',
    tab: 'master',
    engine: 'mvsep',
    titleAr: 'ترميم MP3 ورفع النقاوة (Apollo SR)',
    subtitleAr: 'استعادة الترددات العالية المفقودة في التسجيلات المضغوطة القديمة.',
    badge: 'APOLLO SR',
  },
  {
    id: 'denoise',
    tab: 'master',
    engine: 'mvsep',
    titleAr: 'إزالة الضوضاء الموسيقية (DeNoise)',
    subtitleAr: 'تنظيف الضجيج والهواء الخلفي عبر نموذج MVSEP DeNoise المتخصص.',
    badge: 'DENOISE',
  },
  {
    id: 'auphonic_master',
    tab: 'master',
    engine: 'auphonic',
    titleAr: 'ماسترينغ احترافي (Auphonic LUFS)',
    subtitleAr: 'AutoEQ + موازنة تلقائية + تطبيع -14 / -16 / -23 LUFS للمنصات والبث.',
    badge: 'AUPHONIC',
  },
];

const MAX_FILE_BYTES = 120 * 1024 * 1024; // 120 MB safety ceiling

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const VocalRemoverPage: React.FC<VocalRemoverPageProps> = ({ onClose }) => {
  const { openSub, openVoiceCloning, openAudioLab } = useApp();
  const auth = useAuthOptional();
  useOverlayPageFrame({ onClose });

  const [activeTab, setActiveTab] = useState<VocalRemoverTab>('separate');
  const [selectedMode, setSelectedMode] = useState<VocalRemoverModeId>('vocals_inst');
  const [outputFormat, setOutputFormat] = useState<VocalRemoverOutputFormat>('wav');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Engine-specific advanced option states (isolated per mode to prevent cross-mode bleed)
  const [vocalsVariant, setVocalsVariant] = useState<'171' | '81' | '143' | 'mel:4' | 'mel:11'>('171');
  const [overlapQuality, setOverlapQuality] = useState<'standard' | 'hq'>('standard');
  const [stems4Engine, setStems4Engine] = useState<'htdemucs_ft' | 'htdemucs' | 'sc_former'>('htdemucs_ft');
  const [stems6Engine, setStems6Engine] = useState<'bs_roformer_6s' | 'htdemucs_6s'>('bs_roformer_6s');
  const [karaokeVariant, setKaraokeVariant] = useState<'8' | '6'>('8');
  const [karaokeExtractVocalsFirst, setKaraokeExtractVocalsFirst] = useState(false);
  const [dereverbVariant, setDereverbVariant] = useState<'7' | '9'>('7');
  const [dereverbExtractVocalsFirst, setDereverbExtractVocalsFirst] = useState(true);
  const [denoiseVariant, setDenoiseVariant] = useState<'0' | '1' | '2'>('0');
  const [apolloVariant, setApolloVariant] = useState<'3' | '0' | '2'>('3');

  const [cleanvoiceOpts, setCleanvoiceOpts] = useState<CleanvoiceAdvancedOptions>(
    DEFAULT_CLEANVOICE_OPTIONS,
  );
  const [auphonicMasterOpts, setAuphonicMasterOpts] = useState<AuphonicAdvancedOptions>(
    DEFAULT_AUPHONIC_MASTER_OPTIONS,
  );
  const [localStrength, setLocalStrength] = useState(0.65);
  const [localHighPassHz, setLocalHighPassHz] = useState(85);

  // Processing & output state
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('جاهز لاستقبال ملف صوتي.');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stems, setStems] = useState<ReadyStemAsset[]>([]);
  const [providerLabel, setProviderLabel] = useState<string | undefined>(undefined);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const localUrlsRef = useRef<string[]>([]);

  const visiblePresets = useMemo(
    () => MODE_PRESETS.filter((preset) => preset.tab === activeTab),
    [activeTab],
  );
  const activePreset = useMemo(
    () => MODE_PRESETS.find((preset) => preset.id === selectedMode) ?? visiblePresets[0],
    [selectedMode, visiblePresets],
  );

  // Quiet studio audio mode + canonical clean URL + page title
  useEffect(() => {
    syncCleanUrl({ page: 'vocalRemover' }, 'replace');
    introAudioController.fadeOut(300);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('vocalRemover_mode');
    } catch {
      /* ignore */
    }
    const prevTitle = document.title;
    document.title = 'عزل الصوت وفصل الطبقات بالذكاء الاصطناعي | NL Vocal Remover';

    return () => {
      try {
        audioManager.releaseBg('vocalRemover_mode');
      } catch {
        /* ignore */
      }
      document.title = prevTitle;
      abortRef.current?.abort();
      for (const u of localUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      localUrlsRef.current = [];
    };
  }, []);

  const handleSelectTab = useCallback((nextTab: VocalRemoverTab) => {
    setActiveTab(nextTab);
    if (nextTab !== 'separate') {
      setOutputFormat((prev) => (prev === 'flac' ? 'wav' : prev));
    }
    const firstInTab = MODE_PRESETS.find((p) => p.tab === nextTab);
    if (firstInTab) {
      setSelectedMode(firstInTab.id);
    }
  }, []);

  const handlePickFile = useCallback((file: File | null) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setErrorMessage('حجم الملف يتجاوز الحد الأقصى المسموح (120 MB).');
      return;
    }
    setErrorMessage(null);
    setAudioFile(file);
    setStems([]);
    setProviderLabel(undefined);
    setProgress(0);
    setStatusMessage(`تم تحميل الملف: ${file.name} (${formatBytes(file.size)})`);
  }, []);

  const handleClearFile = useCallback(() => {
    abortRef.current?.abort();
    setIsProcessing(false);
    setAudioFile(null);
    setStems([]);
    setProviderLabel(undefined);
    setProgress(0);
    setErrorMessage(null);
    setStatusMessage('جاهز لاستقبال ملف صوتي.');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    setIsProcessing(false);
    setStatusMessage('تم إلغاء المعالجة بناءً على طلبك.');
  }, []);

  const handleStartProcessing = useCallback(async () => {
    if (!audioFile || isProcessing) return;

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    setIsProcessing(true);
    setErrorMessage(null);
    setStems([]);
    setProgress(5);

    try {
      // Branch A: 100% Free Local Browser Denoiser
      if (activePreset.engine === 'local') {
        const res = await runLocalBrowserDenoise(audioFile, {
          strength: localStrength,
          highPassHz: localHighPassHz,
          vocalPresence: true,
          onProgress: (pct, msg) => {
            setProgress(pct);
            setStatusMessage(msg);
          },
          signal: ac.signal,
        });
        const objectUrl = URL.createObjectURL(res.blob);
        localUrlsRef.current.push(objectUrl);

        const readyStem: ReadyStemAsset = {
          id: 'cleaned_local',
          label: 'Cleaned Speech (Local)',
          labelAr: 'الصوت المنقى محلياً',
          mimeType: res.mimeType,
          downloadUrl: objectUrl,
          blob: res.blob,
          objectUrl,
        };
        setStems([readyStem]);
        setProviderLabel('LOCAL WEB AUDIO');

        void recordUniversalVaultItem({
          user: auth?.user,
          category: 'audio',
          tool: 'vocalRemover',
          title: `تنقية محلية — ${audioFile.name}`,
          summary: 'تنقية كلام مجانية داخل المتصفح (WAV 16-bit)',
          file: new File([res.blob], res.fileName, { type: 'audio/wav' }),
          fileName: res.fileName,
          mimeType: 'audio/wav',
          payload: {
            mode: activePreset.id,
            engine: 'local',
            outputFormat: 'wav',
            stemsCount: 1,
          },
        }).catch(() => undefined);
        return;
      }

      // Branch B: Cloud Worker Engine (MVSEP / Cleanvoice v2 / Auphonic + automatic HF ZeroGPU fallback)
      const effectiveFormat: VocalRemoverOutputFormat =
        activeTab === 'separate' ? outputFormat : outputFormat === 'flac' ? 'wav' : outputFormat;
      let effectiveMode: string = activePreset.id;
      let optionsPayload: Record<string, unknown> = {};

      if (activePreset.engine === 'mvsep') {
        if (activePreset.id === 'vocals_inst' && vocalsVariant.startsWith('mel:')) {
          effectiveMode = 'vocals_inst_mel';
          optionsPayload = buildMvsepParams('vocals_inst_mel', effectiveFormat, {
            modelVariant: vocalsVariant.slice(4),
            overlapQuality,
          });
        } else if (activePreset.id === 'vocals_inst') {
          optionsPayload = buildMvsepParams('vocals_inst', effectiveFormat, {
            modelVariant: vocalsVariant,
            overlapQuality,
          });
        } else if (activePreset.id === 'karaoke') {
          optionsPayload = buildMvsepParams('karaoke', effectiveFormat, {
            modelVariant: karaokeVariant,
            extractVocalsFirst: karaokeExtractVocalsFirst,
          });
        } else if (activePreset.id === 'stems_4') {
          optionsPayload = buildMvsepParams('stems_4', effectiveFormat, {
            stems4Engine,
          });
        } else if (activePreset.id === 'stems_6') {
          optionsPayload = buildMvsepParams('stems_6', effectiveFormat, {
            stems6Engine,
          });
        } else if (activePreset.id === 'dereverb') {
          optionsPayload = buildMvsepParams('dereverb', effectiveFormat, {
            modelVariant: dereverbVariant,
            extractVocalsFirst: dereverbExtractVocalsFirst,
          });
        } else if (activePreset.id === 'denoise') {
          optionsPayload = buildMvsepParams('denoise', effectiveFormat, {
            modelVariant: denoiseVariant,
          });
        } else if (activePreset.id === 'apollo') {
          optionsPayload = buildMvsepParams('apollo', effectiveFormat, {
            modelVariant: apolloVariant,
          });
        } else {
          optionsPayload = buildMvsepParams(activePreset.id as MvsepModeId, effectiveFormat);
        }
      } else if (activePreset.engine === 'cleanvoice') {
        optionsPayload = buildCleanvoiceConfig(effectiveFormat, cleanvoiceOpts);
      } else if (activePreset.engine === 'auphonic') {
        optionsPayload = buildAuphonicAlgorithms(auphonicMasterOpts);
      }

      const result = await runVocalRemoverPipeline({
        file: audioFile,
        engine: activePreset.engine,
        mode: effectiveMode,
        outputFormat: effectiveFormat,
        options: optionsPayload,
        onProgress: (pct, msg) => {
          setProgress(pct);
          setStatusMessage(msg);
        },
        signal: ac.signal,
      });

      setStems(result.stems);
      setProviderLabel(result.provider);
      setProgress(100);
      setStatusMessage(`اكتملت المعالجة بنجاح (${result.stems.length} مسار جاهز).`);

      // Silent background archival to Universal Vault (with primary stem blob)
      void (async () => {
        try {
          const primaryStem =
            result.stems.find((s) => /vocal|lead|speech|clean|master|dry|restor/i.test(s.id)) ??
            result.stems[0];
          let primaryFile: File | undefined;
          let primaryFileName: string | undefined;
          let primaryMimeType: string | undefined;
          if (primaryStem?.downloadUrl) {
            try {
              const primaryBlob = await fetchStemBlob(primaryStem.downloadUrl);
              primaryMimeType = primaryStem.mimeType || primaryBlob.type || 'audio/wav';
              const ext = primaryMimeType.includes('mpeg')
                ? 'mp3'
                : primaryMimeType.includes('flac')
                  ? 'flac'
                  : 'wav';
              const baseName = audioFile.name.replace(/\.[^.]+$/, '');
              primaryFileName = `${baseName}_${primaryStem.id}.${ext}`;
              primaryFile = new File([primaryBlob], primaryFileName, { type: primaryMimeType });
            } catch {
              // Keep metadata archival resilient even if background blob fetch fails
            }
          }
          await recordUniversalVaultItem({
            user: auth?.user,
            category: 'audio',
            tool: 'vocalRemover',
            title: `${activePreset.titleAr} — ${audioFile.name}`,
            summary: `محرك: ${result.provider} · ${result.stems.length} مسارات · صيغة ${effectiveFormat.toUpperCase()}`,
            file: primaryFile,
            fileName: primaryFileName,
            mimeType: primaryMimeType,
            payload: {
              mode: effectiveMode,
              engine: activePreset.engine,
              provider: result.provider,
              outputFormat: effectiveFormat,
              stemsCount: result.stems.length,
            },
          });
        } catch {
          // Silent archival failure
        }
      })();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع أثناء معالجة الصوت.',
      );
      setStatusMessage('توقفت المعالجة بسبب خطأ.');
    } finally {
      setIsProcessing(false);
    }
  }, [
    activePreset,
    activeTab,
    apolloVariant,
    audioFile,
    auphonicMasterOpts,
    auth?.user,
    cleanvoiceOpts,
    denoiseVariant,
    dereverbExtractVocalsFirst,
    dereverbVariant,
    isProcessing,
    karaokeExtractVocalsFirst,
    karaokeVariant,
    localHighPassHz,
    localStrength,
    outputFormat,
    overlapQuality,
    stems4Engine,
    stems6Engine,
    vocalsVariant,
  ]);

  // Listen to Agent Control tab switching and deep page commands
  useEffect(() => {
    const executeCommand = (detail: AgentPageCommandDetail) => {
      if (detail.page !== 'vocal_remover') return;
      if (detail.command === 'switch_tab') {
        const tab = String(detail.params?.tab || '').toLowerCase();
        if (tab === 'separate' || tab === 'speech' || tab === 'master') {
          handleSelectTab(tab);
          ackPageCommand(detail.id, { ok: true, message: `Switched vocal remover tab to ${tab}.` });
          return;
        }
      }
      if (detail.command === 'set_mode') {
        const requestedMode = String(detail.params?.mode || '').trim();
        if (requestedMode === 'vocals_inst_mel') {
          setActiveTab('separate');
          setSelectedMode('vocals_inst');
          setVocalsVariant('mel:4');
          ackPageCommand(detail.id, { ok: true, message: 'Selected Mel-Band RoFormer vocal separation mode.' });
          return;
        }
        const matched = MODE_PRESETS.find((p) => p.id === requestedMode);
        if (matched) {
          setActiveTab(matched.tab);
          if (matched.tab !== 'separate') {
            setOutputFormat((prev) => (prev === 'flac' ? 'wav' : prev));
          }
          setSelectedMode(matched.id);
          ackPageCommand(detail.id, { ok: true, message: `Selected vocal remover mode ${matched.id}.` });
          return;
        }
      }
      if (detail.command === 'start') {
        if (!audioFile) {
          ackPageCommand(detail.id, { ok: false, message: 'No audio file uploaded yet.' });
          return;
        }
        void handleStartProcessing();
        ackPageCommand(detail.id, { ok: true, message: 'Started audio processing.' });
        return;
      }
      if (detail.command === 'cancel') {
        handleCancel();
        ackPageCommand(detail.id, { ok: true, message: 'Cancelled processing.' });
        return;
      }
      ackPageCommand(detail.id, { ok: false, message: `Unsupported command ${detail.command}.` });
    };

    const pending = consumePendingPageCommands('vocal_remover');
    pending.forEach(executeCommand);

    const onCommand = (e: Event) => {
      const detail = (e as CustomEvent<AgentPageCommandDetail>).detail;
      if (detail) executeCommand(detail);
    };

    const onSwitchTab = (e: Event) => {
      const detail = (e as CustomEvent<DispatchAgentEventDetail>).detail;
      if (!detail || detail.page !== 'vocalRemover') return;
      if (detail.tab === 'separate' || detail.tab === 'speech' || detail.tab === 'master') {
        handleSelectTab(detail.tab);
      }
    };

    window.addEventListener(AGENT_PAGE_COMMAND_EVENT, onCommand);
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onSwitchTab);
    return () => {
      window.removeEventListener(AGENT_PAGE_COMMAND_EVENT, onCommand);
      window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onSwitchTab);
    };
  }, [audioFile, handleCancel, handleSelectTab, handleStartProcessing]);

  const filledBlocks = Math.round((Math.max(0, Math.min(100, progress)) / 100) * 20);

  return (
    <div
      data-nl-skin="vocal-remover-win95"
      className="relative min-h-[100dvh] w-full overflow-x-hidden pb-10 pt-20 sm:pt-24"
    >
      <PageSkinBackdrop pageId="vocal-remover" variant="retro-win95-desktop" />

      <main className="relative z-10 mx-auto w-full max-w-[1280px] px-4 sm:px-6 flex flex-col gap-4">
        {/* Top Retro Windows 95 Master Application Bar */}
        <header className="vr-window">
          <div className="vr-titlebar">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Crisp Retro Pixel Audio Icon SVG */}
              <svg
                width="18"
                height="18"
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect x="1" y="1" width="14" height="14" fill="#C0C0C0" stroke="#000000" strokeWidth="1" />
                <rect x="3" y="9" width="2" height="4" fill="#000080" />
                <rect x="7" y="4" width="2" height="9" fill="#008080" />
                <rect x="11" y="6" width="2" height="7" fill="#000080" />
              </svg>
              <h1 className="vr-display-font text-[10px] sm:text-xs text-white m-0 truncate">
                NL VOCAL REMOVER 95 — عزل الصوت وفصل الطبقات
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                className="vr-win-ctrl"
                onClick={onClose}
                aria-label="إغلاق والعودة للرئيسية"
                title="إغلاق"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[#D4D0C8] text-xs sm:text-sm text-[#1A1A1A] border-t border-[#FFFFFF]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold">استوديو عزل الصوت والماسترينغ</span>
              <span className="text-[#404040]">
                BS-RoFormer 124-Band · HTDemucs · Cleanvoice v2 · Auphonic · Apollo SR
              </span>
            </div>
            <span className="vr-mono-font text-base text-[#000080]">
              READY // {outputFormat.toUpperCase()} 16-BIT
            </span>
          </div>
        </header>

        {/* Split-Screen Desktop Grid (Stacks to 1 column < 768px) */}
        <div className="vr-studio-grid">
          {/* Control Window */}
          <section className="vr-window flex flex-col" aria-label="لوحة التحكم والإعدادات">
            <div className="vr-titlebar">
              <div className="flex items-center gap-2 min-w-0">
                <Sliders className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="vr-display-font text-[10px] sm:text-[11px] truncate">
                  CONTROL_DECK.EXE — التحكم والمعالجة
                </span>
              </div>
            </div>

            <div className="p-3 sm:p-4 flex flex-col gap-3">
              {/* 1. Audio Dropzone */}
              <div
                className={`vr-dropzone ${isDragging ? 'is-dragging' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  handlePickFile(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                aria-label="رفع أو سحب ملف صوتي"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.webm"
                  className="hidden"
                  onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
                />
                {audioFile ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileAudio className="w-6 h-6 text-[#000080] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#1A1A1A] truncate">
                          {audioFile.name}
                        </div>
                        <div className="vr-mono-font text-base text-[#404040]">
                          {formatBytes(audioFile.size)}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="vr-btn px-2.5"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleClearFile();
                      }}
                      aria-label="إزالة الملف"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center gap-1.5 py-2">
                    <Upload className="w-6 h-6 text-[#000080]" aria-hidden="true" />
                    <span className="font-bold text-sm text-[#1A1A1A]">
                      اضغط لاختيار ملف صوتي أو اسحبه هنا
                    </span>
                    <span className="text-xs text-[#404040]">
                      WAV · MP3 · FLAC · M4A · OGG (حتى 120 MB)
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Output Format Selector */}
              <div className="vr-groupbox flex flex-col gap-2">
                <label className="text-xs font-bold text-[#1A1A1A]" htmlFor="vr-output-format">
                  صيغة التصدير والجودة
                </label>
                <select
                  id="vr-output-format"
                  className="vr-select"
                  value={activeTab === 'separate' ? outputFormat : outputFormat === 'flac' ? 'wav' : outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value as VocalRemoverOutputFormat)}
                  disabled={isProcessing}
                >
                  <option value="wav">WAV 16-bit غير مضغوط (افتراضي للاستوديو)</option>
                  <option value="mp3">MP3 320 kbps (حجم أصغر وجودة عالية)</option>
                  {activeTab === 'separate' && (
                    <option value="flac">FLAC 16-bit بدون فقدان (Lossless)</option>
                  )}
                </select>
              </div>

              {/* 3. Three Mode Tabs */}
              <div className="flex flex-col">
                <div role="tablist" aria-label="أوضاع الاستوديو" className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'separate'}
                    className="vr-tab text-xs"
                    onClick={() => handleSelectTab('separate')}
                    disabled={isProcessing}
                  >
                    <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>فصل الصوت والطبقات</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'speech'}
                    className="vr-tab text-xs"
                    onClick={() => handleSelectTab('speech')}
                    disabled={isProcessing}
                  >
                    <Mic2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>تنقية البودكاست والكلام</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'master'}
                    className="vr-tab text-xs"
                    onClick={() => handleSelectTab('master')}
                    disabled={isProcessing}
                  >
                    <Disc3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>ترميم وماسترينغ الموسيقى</span>
                  </button>
                </div>

                {/* Presets list inside active tab */}
                <div className="vr-groupbox flex flex-col gap-2">
                  {visiblePresets.map((preset) => {
                    const isSelected = preset.id === activePreset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        disabled={isProcessing}
                        onClick={() => setSelectedMode(preset.id)}
                        className={`text-right p-2.5 flex flex-col gap-1 cursor-pointer ${
                          isSelected ? 'vr-inset bg-[#e8f0ff]' : 'vr-panel-alt'
                        }`}
                        style={
                          isSelected
                            ? { outline: '2px solid #000080', outlineOffset: '-2px' }
                            : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <span className="font-bold text-sm text-[#1A1A1A]">
                            {preset.titleAr}
                          </span>
                          <span className="vr-mono-font text-sm px-1.5 bg-[#000080] text-white shrink-0">
                            {preset.badge}
                          </span>
                        </div>
                        <span className="text-xs text-[#404040] leading-snug">
                          {preset.subtitleAr}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Collapsible Advanced Settings */}
              <div className="flex flex-col">
                <button
                  type="button"
                  className="vr-btn justify-between w-full"
                  onClick={() => setShowAdvanced((v) => !v)}
                  aria-expanded={showAdvanced}
                >
                  <span className="flex items-center gap-2">
                    <Cpu className="w-4 h-4" aria-hidden="true" />
                    <span>إعدادات متقدمة</span>
                  </span>
                  {showAdvanced ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                {showAdvanced && (
                  <div className="vr-groupbox mt-1 flex flex-col gap-3 text-sm">
                    {activePreset.engine === 'mvsep' && (
                      <>
                        {activePreset.id === 'vocals_inst' && (
                          <>
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">إصدار النموذج (BS-RoFormer / Mel-Band)</span>
                              <select
                                className="vr-select"
                                value={vocalsVariant}
                                onChange={(e) =>
                                  setVocalsVariant(
                                    e.target.value as '171' | '81' | '143' | 'mel:4' | 'mel:11',
                                  )
                                }
                              >
                                <option value="171">BS-RoFormer 124-Band Flagship (الأدق)</option>
                                <option value="81">BS-RoFormer 2025.07 (متوازن)</option>
                                <option value="143">BS-RoFormer HyperACE v2</option>
                                <option value="mel:4">Mel-Band RoFormer Standard (عزل غناء ناعم)</option>
                                <option value="mel:11">Mel-Band RoFormer Becruily Deux</option>
                              </select>
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">جودة التداخل (Overlap)</span>
                              <select
                                className="vr-select"
                                value={overlapQuality}
                                onChange={(e) =>
                                  setOverlapQuality(e.target.value as 'standard' | 'hq')
                                }
                              >
                                <option value="standard">50% سريع (قياسي)</option>
                                <option value="hq">87.5% أقصى دقة (أعلى نقاء)</option>
                              </select>
                            </label>
                          </>
                        )}

                        {activePreset.id === 'karaoke' && (
                          <>
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">نموذج الكاريوكي</span>
                              <select
                                className="vr-select"
                                value={karaokeVariant}
                                onChange={(e) => setKaraokeVariant(e.target.value as '8' | '6')}
                              >
                                <option value="8">BS-RoFormer 124-Band Karaoke (الأدق)</option>
                                <option value="6">Karaoke Standard (متوازن)</option>
                              </select>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                className="vr-checkbox"
                                checked={karaokeExtractVocalsFirst}
                                onChange={(e) => setKaraokeExtractVocalsFirst(e.target.checked)}
                              />
                              <span className="text-xs font-bold">
                                عزل الغناء أولاً قبل فصل الكورال (للأغاني الكاملة)
                              </span>
                            </label>
                          </>
                        )}

                        {activePreset.id === 'stems_4' && (
                          <label className="flex flex-col gap-1">
                            <span className="font-bold text-xs">نموذج الـ 4 طبقات</span>
                            <select
                              className="vr-select"
                              value={stems4Engine}
                              onChange={(e) =>
                                setStems4Engine(
                                  e.target.value as 'htdemucs_ft' | 'htdemucs' | 'sc_former',
                                )
                              }
                            >
                              <option value="htdemucs_ft">HTDemucs Fine-Tuned (الأعلى جودة)</option>
                              <option value="htdemucs">HTDemucs Fast</option>
                              <option value="sc_former">SC-Former 4-Stem</option>
                            </select>
                          </label>
                        )}

                        {activePreset.id === 'stems_6' && (
                          <label className="flex flex-col gap-1">
                            <span className="font-bold text-xs">نموذج الـ 6 طبقات</span>
                            <select
                              className="vr-select"
                              value={stems6Engine}
                              onChange={(e) =>
                                setStems6Engine(
                                  e.target.value as 'bs_roformer_6s' | 'htdemucs_6s',
                                )
                              }
                            >
                              <option value="bs_roformer_6s">BS-RoFormer Multi SW (افتراضي)</option>
                              <option value="htdemucs_6s">HTDemucs 6-Stem</option>
                            </select>
                          </label>
                        )}

                        {activePreset.id === 'dereverb' && (
                          <>
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">نموذج إزالة الصدى</span>
                              <select
                                className="vr-select"
                                value={dereverbVariant}
                                onChange={(e) => setDereverbVariant(e.target.value as '7' | '9')}
                              >
                                <option value="7">BS-RoFormer Stereo Dereverb (افتراضي)</option>
                                <option value="9">BS-RoFormer Dereverb 2026.07</option>
                              </select>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                className="vr-checkbox"
                                checked={dereverbExtractVocalsFirst}
                                onChange={(e) => setDereverbExtractVocalsFirst(e.target.checked)}
                              />
                              <span className="text-xs font-bold">
                                عزل الغناء أولاً قبل إزالة الصدى (موصى به للأغاني الكاملة)
                              </span>
                            </label>
                          </>
                        )}

                        {activePreset.id === 'denoise' && (
                          <label className="flex flex-col gap-1">
                            <span className="font-bold text-xs">شدة DeNoise</span>
                            <select
                              className="vr-select"
                              value={denoiseVariant}
                              onChange={(e) => setDenoiseVariant(e.target.value as '0' | '1' | '2')}
                            >
                              <option value="0">aufr33 قياسي (متوازن)</option>
                              <option value="1">aufr33 قوي (للضوضاء الشديدة)</option>
                              <option value="2">gabox (تنظيف ناعم)</option>
                            </select>
                          </label>
                        )}

                        {activePreset.id === 'apollo' && (
                          <label className="flex flex-col gap-1">
                            <span className="font-bold text-xs">ملف ترميم Apollo</span>
                            <select
                              className="vr-select"
                              value={apolloVariant}
                              onChange={(e) => setApolloVariant(e.target.value as '3' | '0' | '2')}
                            >
                              <option value="3">Universal SR (ترميم شامل للموسيقى)</option>
                              <option value="0">MP3 Enhancer (إصلاح ضغط MP3)</option>
                              <option value="2">Vocals SR (ترميم الصوت البشري)</option>
                            </select>
                          </label>
                        )}
                      </>
                    )}

                    {activePreset.engine === 'cleanvoice' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {(
                          [
                            ['studio_sound', 'تحسين صوت الاستوديو (Studio Sound)'],
                            ['remove_noise', 'إزالة الضوضاء الخلفية (Remove Noise)'],
                            ['fillers', 'إزالة الكلمات الحشوية (Fillers)'],
                            ['stutters', 'إزالة التأتأة والتكرار (Stutters)'],
                            ['long_silences', 'قص فترات الصمت الطويلة (Long Silences)'],
                            ['mouth_sounds', 'إزالة أصوات الفم والنقرات (Mouth Sounds)'],
                            ['muted', 'حفظ مزامنة الفيديو (Muted)'],
                            ['keep_music', 'الإبقاء على الموسيقى الخلفية (Keep Music)'],
                            ['normalize', 'تطبيع ارتفاع الصوت (Normalize)'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="flex items-center gap-2 cursor-pointer text-xs">
                            <input
                              type="checkbox"
                              className="vr-checkbox"
                              checked={Boolean(cleanvoiceOpts[key])}
                              onChange={(e) =>
                                setCleanvoiceOpts((prev) => ({
                                  ...prev,
                                  [key]: e.target.checked,
                                }))
                              }
                            />
                            <span>{label}</span>
                          </label>
                        ))}

                        <label className="flex flex-col gap-1 sm:col-span-2 mt-1">
                          <span className="font-bold text-xs">معالجة أصوات التنفس (Breath)</span>
                          <select
                            className="vr-select"
                            value={
                              cleanvoiceOpts.breath === 'natural'
                                ? 'natural'
                                : cleanvoiceOpts.breath
                                  ? 'true'
                                  : 'false'
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              setCleanvoiceOpts((prev) => ({
                                ...prev,
                                breath:
                                  val === 'natural' ? 'natural' : val === 'true',
                              }));
                            }}
                          >
                            <option value="natural">تنفس طبيعي متوازن (Natural)</option>
                            <option value="true">إزالة أصوات التنفس بالكامل</option>
                            <option value="false">الإبقاء على التنفس كما هو</option>
                          </select>
                        </label>

                        <label className="flex flex-col gap-1 sm:col-span-2">
                          <span className="font-bold text-xs">معيار ارتفاع الصوت (LUFS)</span>
                          <select
                            className="vr-select"
                            value={cleanvoiceOpts.target_lufs}
                            disabled={!cleanvoiceOpts.normalize}
                            onChange={(e) =>
                              setCleanvoiceOpts((prev) => ({
                                ...prev,
                                target_lufs: Number(e.target.value) === -14 ? -14 : -16,
                              }))
                            }
                          >
                            <option value={-16}>-16 LUFS (بودكاست ومنصات صوتية)</option>
                            <option value={-14}>-14 LUFS (يوتيوب وسبوتيفاي)</option>
                          </select>
                        </label>
                      </div>
                    )}

                    {activePreset.engine === 'auphonic' && (() => {
                      const opts = auphonicMasterOpts;
                      const setOpts = setAuphonicMasterOpts;
                      const deverbAllowed =
                        opts.denoise &&
                        (opts.denoisemethod === 'dynamic' ||
                          opts.denoisemethod === 'speech_isolation' ||
                          opts.denoisemethod === 'static');

                      return (
                        <div className="flex flex-col gap-2.5">
                          <label className="flex flex-col gap-1">
                            <span className="font-bold text-xs">هدف ارتفاع الصوت (Target Loudness)</span>
                            <select
                              className="vr-select"
                              value={opts.loudnesstarget}
                              onChange={(e) =>
                                setOpts((prev) => ({
                                  ...prev,
                                  loudnesstarget: Number(e.target.value) as -14 | -16 | -23,
                                }))
                              }
                            >
                              <option value={-14}>-14 LUFS (يوتيوب / سبوتيفاي)</option>
                              <option value={-16}>-16 LUFS (بودكاست)</option>
                              <option value={-23}>-23 LUFS (بث إذاعي وتلفزيوني)</option>
                            </select>
                          </label>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                              <input
                                type="checkbox"
                                className="vr-checkbox"
                                checked={opts.filtering}
                                onChange={(e) =>
                                  setOpts((prev) => ({ ...prev, filtering: e.target.checked }))
                                }
                              />
                              <span>معادلة الترددات (Filtering)</span>
                            </label>

                            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                              <input
                                type="checkbox"
                                className="vr-checkbox"
                                checked={opts.leveler}
                                onChange={(e) =>
                                  setOpts((prev) => ({ ...prev, leveler: e.target.checked }))
                                }
                              />
                              <span>الموازن التلقائي (Leveler)</span>
                            </label>

                            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                              <input
                                type="checkbox"
                                className="vr-checkbox"
                                checked={opts.normloudness}
                                onChange={(e) =>
                                  setOpts((prev) => ({ ...prev, normloudness: e.target.checked }))
                                }
                              />
                              <span>تطبيع الصوت (Norm Loudness)</span>
                            </label>

                            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
                              <input
                                type="checkbox"
                                className="vr-checkbox"
                                checked={opts.denoise}
                                onChange={(e) =>
                                  setOpts((prev) => ({ ...prev, denoise: e.target.checked }))
                                }
                              />
                              <span>إزالة الضوضاء (Denoise)</span>
                            </label>
                          </div>

                          {opts.filtering && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">أسلوب التصفية (Filter Method)</span>
                              <select
                                className="vr-select"
                                value={opts.filtermethod}
                                onChange={(e) =>
                                  setOpts((prev) => ({
                                    ...prev,
                                    filtermethod: e.target.value as AuphonicAdvancedOptions['filtermethod'],
                                  }))
                                }
                              >
                                <option value="autoeq">AutoEQ (توازن موسيقي تلقائي)</option>
                                <option value="studiovoice">Studio Voice (وضوح إذاعي)</option>
                                <option value="hipfilter">High-Pass Filter (تنظيف الترددات المنخفضة)</option>
                                <option value="bwe">Bandwidth Extension (توسيع النطاق الترددي)</option>
                              </select>
                            </label>
                          )}

                          {opts.denoise && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">أسلوب إزالة الضوضاء</span>
                              <select
                                className="vr-select"
                                value={opts.denoisemethod}
                                onChange={(e) =>
                                  setOpts((prev) => ({
                                    ...prev,
                                    denoisemethod: e.target.value as AuphonicAdvancedOptions['denoisemethod'],
                                  }))
                                }
                              >
                                <option value="dynamic">Dynamic (ديناميكي ذكي)</option>
                                <option value="speech_isolation">Speech Isolation (عزل كلام متقدم)</option>
                                <option value="classic">Classic (كلاسيكي)</option>
                              </select>
                            </label>
                          )}

                          {deverbAllowed && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">
                                مقدار إزالة الصدى (deverbamount): {opts.deverbamount}%
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={opts.deverbamount}
                                onChange={(e) =>
                                  setOpts((prev) => ({
                                    ...prev,
                                    deverbamount: Number(e.target.value),
                                  }))
                                }
                                className="vr-slider"
                              />
                            </label>
                          )}
                        </div>
                      );
                    })()}

                    {activePreset.engine === 'local' && (
                      <div className="flex flex-col gap-2.5">
                        <label className="flex flex-col gap-1">
                          <span className="font-bold text-xs">
                            شدة التنقية المحلية: {Math.round(localStrength * 100)}%
                          </span>
                          <input
                            type="range"
                            min={0.2}
                            max={0.95}
                            step={0.05}
                            value={localStrength}
                            onChange={(e) => setLocalStrength(Number(e.target.value))}
                            className="vr-slider"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="font-bold text-xs">
                            مرشح إزالة الهمهمة (High-Pass): {localHighPassHz} Hz
                          </span>
                          <input
                            type="range"
                            min={40}
                            max={180}
                            step={5}
                            value={localHighPassHz}
                            onChange={(e) => setLocalHighPassHz(Number(e.target.value))}
                            className="vr-slider"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 5. Win95 Chunky Segmented Progress Bar */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="truncate">{statusMessage}</span>
                  <span className="vr-mono-font text-base text-[#000080]" dir="ltr">
                    {Math.round(progress)}%
                  </span>
                </div>
                <div
                  className="vr-progress-track"
                  role="progressbar"
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="تقدم المعالجة الصوتية"
                >
                  {Array.from({ length: 20 }, (_, i) => (
                    <span
                      key={i}
                      className={`vr-progress-block ${i < filledBlocks ? 'is-filled' : ''}`}
                    />
                  ))}
                </div>
              </div>

              {errorMessage && (
                <div className="vr-inset p-2.5 text-sm font-bold text-[#990000]" role="alert">
                  {errorMessage}
                </div>
              )}

              {/* 6. Start / Cancel CTA */}
              <div className="flex items-center gap-2">
                {!isProcessing ? (
                  <button
                    type="button"
                    data-agent-control="vocal-remover.start"
                    className="vr-btn vr-btn-primary w-full py-2.5 text-base"
                    disabled={!audioFile}
                    onClick={() => void handleStartProcessing()}
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>بدء المعالجة الآن</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-agent-control="vocal-remover.cancel"
                    className="vr-btn vr-btn-danger w-full py-2.5 text-base"
                    onClick={handleCancel}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    <span>إلغاء المعالجة</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Studio Output & Synchronized Multi-Track Mixer Window */}
          <Win95StemMixer
            originalFile={audioFile}
            stems={stems}
            providerLabel={providerLabel}
            onHandoffToSub={(file) => {
              setPendingSubHandoff({
                file,
                lyrics: '',
                stem: file.name.replace(/\.[^.]+$/, ''),
              });
              openSub();
            }}
            onHandoffToVoiceCloning={(file, stem) => {
              setPendingVoiceCloningHandoff({
                file,
                name: stem.labelAr || file.name,
                source: 'vocal_remover',
              });
              openVoiceCloning();
            }}
            onHandoffToAudioLab={(file, stem) => {
              setPendingAudioLabHandoff({
                file,
                title: stem.labelAr || file.name,
                source: 'vocal_remover',
              });
              openAudioLab();
            }}
          />
        </div>

        {/* Classic Win95 Bottom Status Strip */}
        <footer className="vr-window p-1 grid grid-cols-1 sm:grid-cols-3 gap-1">
          <div className="vr-statusbar-cell flex items-center gap-1.5">
            <Play className="w-3.5 h-3.5 text-[#000080]" aria-hidden="true" />
            <span>الوضع النشط: {activePreset.badge}</span>
          </div>
          <div className="vr-statusbar-cell">
            المعالجة: سحابية مؤمّنة + بديل محلي مجاني 100%
          </div>
          <div className="vr-statusbar-cell vr-mono-font text-base" dir="ltr">
            NL AUDIO SUITE // WIN95 CHROME
          </div>
        </footer>
      </main>
    </div>
  );
};

export default VocalRemoverPage;

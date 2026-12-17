/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * VocalRemoverPage — Retro Windows 95 AI Vocal Remover, Stem Separator & Audio Studio (`/vocal-remover`)
 * - Strictly isolated Retro Win95 skin (`[data-nl-skin="vocal-remover-win95"]`)
 * - Dedicated full-viewport scrollport with sticky desktop mixer column
 * - Admin custom background support (`<PageSkinBackdrop pageId="vocal-remover" variant="retro-win95-desktop" />`)
 * - Instant upload-on-drop with chunked stereo compression, cloud archive staging, and zero re-upload across modes
 * - IndexedDB local cache for staged source & stem results + strict soft-delete contract
 * - Zero Unicode emojis anywhere in UI chrome
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Cpu,
  Disc3,
  FileAudio,
  Layers,
  Loader2,
  Mic2,
  Play,
  RotateCcw,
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
import {
  recordUniversalVaultItem,
  softDeleteUniversalItem,
} from '../universalVault/universalVaultClient';
import { Win95StemMixer, type ReadyStemAsset } from './components/Win95StemMixer';
import { runLocalBrowserDenoise } from './localBrowserDenoise';
import {
  buildOptionsHash,
  buildStemResultCacheKey,
  compressAudioForStaging,
  computeFileSha256Hex,
  deleteCachedFileAndStems,
  getStagedSourceFromCache,
  getStemResultFromCache,
  loadLastActiveFileHash,
  saveLastActiveFileHash,
  saveStagedSourceToCache,
  saveStemResultToCache,
} from './vocalRemoverCache';
import {
  DEFAULT_AUPHONIC_MASTER_OPTIONS,
  DEFAULT_CLEANVOICE_OPTIONS,
  buildAuphonicAlgorithms,
  buildCleanvoiceConfig,
  buildMvsepParams,
  fetchStemBlob,
  runVocalRemoverPipeline,
  stageAudioFileToCloud,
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
  title: string;
  subtitle: string;
  badge: string;
}

type StagingState = 'idle' | 'compressing' | 'uploading' | 'ready' | 'error';

const MODE_PRESETS: readonly ModePresetOption[] = [
  // Tab 1: Stem Separation
  {
    id: 'vocals_inst',
    tab: 'separate',
    engine: 'mvsep',
    title: 'Vocals + Instrumental (2 Stems)',
    subtitle: 'Isolate lead vocals from backing music',
    badge: '2-STEMS',
  },
  {
    id: 'karaoke',
    tab: 'separate',
    engine: 'mvsep',
    title: 'Karaoke (2 Stems: Lead / Backing)',
    subtitle: 'Separate lead singer from backing vocals',
    badge: 'KARAOKE',
  },
  {
    id: 'stems_4',
    tab: 'separate',
    engine: 'mvsep',
    title: '4 Stems (Vocals, Drums, Bass, Other)',
    subtitle: 'Split into 4 tracks for remixing',
    badge: '4-STEMS',
  },
  {
    id: 'stems_6',
    tab: 'separate',
    engine: 'mvsep',
    title: '6 Stems (+ Guitar & Piano)',
    subtitle: 'Split into 6 individual instrument tracks',
    badge: '6-STEMS',
  },
  // Tab 2: Speech & Podcast Clean
  {
    id: 'local_browser_denoise',
    tab: 'speech',
    engine: 'local',
    title: 'Instant Local Denoise (1 Track)',
    subtitle: 'Fast free cleanup directly in browser',
    badge: 'LOCAL',
  },
  {
    id: 'cleanvoice_podcast',
    tab: 'speech',
    engine: 'cleanvoice',
    title: 'Podcast & Speech Cleanup (1 Track)',
    subtitle: 'Remove noise, stutters, and mouth sounds',
    badge: 'PODCAST',
  },
  // Tab 3: Restore & Mastering
  {
    id: 'dereverb',
    tab: 'master',
    engine: 'mvsep',
    title: 'De-Reverb (1 Track)',
    subtitle: 'Remove room echo and hall reflections',
    badge: 'DEREVERB',
  },
  {
    id: 'apollo',
    tab: 'master',
    engine: 'mvsep',
    title: 'MP3 Restore & Upscale (1 Track)',
    subtitle: 'Restore lost high frequencies in audio',
    badge: 'RESTORE',
  },
  {
    id: 'denoise',
    tab: 'master',
    engine: 'mvsep',
    title: 'Music De-Noise (1 Track)',
    subtitle: 'Clean background hiss and tape noise',
    badge: 'DENOISE',
  },
  {
    id: 'auphonic_master',
    tab: 'master',
    engine: 'auphonic',
    title: 'Broadcast Mastering (1 Track)',
    subtitle: 'Auto EQ, leveling, and loudness normalization',
    badge: 'MASTER',
  },
];

const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB upload cap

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
  const [keepLossless, setKeepLossless] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Instant staging & cache state
  const [fileHash, setFileHash] = useState<string | null>(null);
  const [sourceToken, setSourceToken] = useState<string | null>(null);
  const [sourceTokenExp, setSourceTokenExp] = useState<number>(0);
  const [vaultItemId, setVaultItemId] = useState<string | null>(null);
  const [stagingState, setStagingState] = useState<StagingState>('idle');
  const [stagingDetail, setStagingDetail] = useState<string>('');
  const [cachedHit, setCachedHit] = useState(false);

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
  const [statusMessage, setStatusMessage] = useState('Ready for an audio file.');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stems, setStems] = useState<ReadyStemAsset[]>([]);
  const [providerLabel, setProviderLabel] = useState<string | undefined>(undefined);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stagingAbortRef = useRef<AbortController | null>(null);
  const stagingPromiseRef = useRef<Promise<string | null> | null>(null);
  const localUrlsRef = useRef<string[]>([]);

  const visiblePresets = useMemo(
    () => MODE_PRESETS.filter((preset) => preset.tab === activeTab),
    [activeTab],
  );
  const activePreset = useMemo(
    () => MODE_PRESETS.find((preset) => preset.id === selectedMode) ?? visiblePresets[0],
    [selectedMode, visiblePresets],
  );

  // Build effective mode + options payload for current selection (used for both cache lookup & run)
  const currentJobConfig = useMemo(() => {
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
    } else if (activePreset.engine === 'local') {
      optionsPayload = { localStrength, localHighPassHz };
    }

    const optionsHash = buildOptionsHash(optionsPayload);
    return {
      effectiveFormat,
      effectiveMode,
      optionsPayload,
      optionsHash,
    };
  }, [
    activePreset.engine,
    activePreset.id,
    activeTab,
    apolloVariant,
    auphonicMasterOpts,
    cleanvoiceOpts,
    denoiseVariant,
    dereverbExtractVocalsFirst,
    dereverbVariant,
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

  const stageFileInBackground = useCallback(
    (file: File, losslessMode: boolean, existingHash?: string | null): Promise<string | null> => {
      stagingAbortRef.current?.abort();
      const ac = new AbortController();
      stagingAbortRef.current = ac;

      const task = (async (): Promise<string | null> => {
        try {
          const hash = existingHash || (await computeFileSha256Hex(file));
          if (ac.signal.aborted) return null;
          setFileHash(hash);
          saveLastActiveFileHash(hash);

          // Check IndexedDB cache for an active non-expired token with matching lossless setting
          const cached = await getStagedSourceFromCache(hash);
          if (ac.signal.aborted) return null;
          if (
            cached &&
            cached.lossless === losslessMode &&
            cached.sourceToken &&
            cached.sourceTokenExp > Date.now() + 60_000
          ) {
            setSourceToken(cached.sourceToken);
            setSourceTokenExp(cached.sourceTokenExp);
            setVaultItemId(cached.vaultItemId || null);
            setStagingState('ready');
            setStagingDetail('Ready & Cloud Archived (Cached)');
            return cached.sourceToken;
          }

          setStagingState('compressing');
          setStagingDetail('Preparing audio...');
          const compressed = await compressAudioForStaging(file, {
            keepLossless: losslessMode,
            onProgress: (pct) => {
              if (!ac.signal.aborted) {
                setStagingDetail(`Compressing stereo 320 kbps... ${pct}%`);
              }
            },
            signal: ac.signal,
          });
          if (ac.signal.aborted) return null;

          if (compressed.file.size > MAX_FILE_BYTES) {
            setStagingState('error');
            setStagingDetail('File exceeds the 50 MB cloud limit.');
            setErrorMessage('File exceeds the 50 MB maximum upload limit.');
            return null;
          }

          setStagingState('uploading');
          setStagingDetail(
            compressed.wasCompressed
              ? `Uploading optimized stereo (${formatBytes(compressed.finalBytes)})...`
              : `Uploading (${formatBytes(compressed.finalBytes)})...`,
          );

          const staged = await stageAudioFileToCloud({
            file: compressed.file,
            fileName: compressed.file.name,
            user: auth?.user,
            signal: ac.signal,
          });
          if (ac.signal.aborted) return null;

          setSourceToken(staged.sourceToken);
          setSourceTokenExp(staged.sourceTokenExp);
          setVaultItemId(staged.vaultItemId || null);
          setStagingState('ready');
          setStagingDetail(
            staged.deduplicated
              ? 'Ready & Cloud Archived (Instant Match)'
              : 'Ready & Cloud Archived',
          );

          await saveStagedSourceToCache({
            fileHash: hash,
            fileName: file.name,
            mimeType: compressed.file.type || file.type || 'audio/mpeg',
            sizeBytes: compressed.file.size,
            compressedBlob: compressed.file,
            sourceToken: staged.sourceToken,
            sourceTokenExp: staged.sourceTokenExp,
            vaultPath: staged.vaultPath,
            vaultItemId: staged.vaultItemId,
            lossless: losslessMode,
            wasCompressed: compressed.wasCompressed,
            updatedAt: Date.now(),
          });

          return staged.sourceToken;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return null;
          }
          setStagingState('error');
          setStagingDetail('Background upload failed — will retry on start.');
          return null;
        }
      })();

      stagingPromiseRef.current = task;
      return task;
    },
    [auth?.user],
  );

  // Quiet studio audio mode + canonical clean URL + page title + reload cache restore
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
    document.title = 'AI Vocal Remover, Stem Separator & Audio Studio | NL';

    // Restore last active audio file from IndexedDB on reload
    let cancelled = false;
    void (async () => {
      const lastHash = loadLastActiveFileHash();
      if (!lastHash) return;
      const cached = await getStagedSourceFromCache(lastHash);
      if (cancelled || !cached || !cached.compressedBlob) return;
      const restoredFile = new File([cached.compressedBlob], cached.fileName, {
        type: cached.mimeType || cached.compressedBlob.type || 'audio/mpeg',
      });
      setAudioFile(restoredFile);
      setFileHash(cached.fileHash);
      setKeepLossless(Boolean(cached.lossless));
      setVaultItemId(cached.vaultItemId || null);
      setStatusMessage(`Restored file: ${restoredFile.name} (${formatBytes(restoredFile.size)})`);

      if (cached.sourceToken && cached.sourceTokenExp > Date.now() + 60_000) {
        setSourceToken(cached.sourceToken);
        setSourceTokenExp(cached.sourceTokenExp);
        setStagingState('ready');
        setStagingDetail('Ready & Cloud Archived');
      } else {
        void stageFileInBackground(restoredFile, Boolean(cached.lossless), cached.fileHash);
      }
    })();

    return () => {
      cancelled = true;
      try {
        audioManager.releaseBg('vocalRemover_mode');
      } catch {
        /* ignore */
      }
      document.title = prevTitle;
      abortRef.current?.abort();
      stagingAbortRef.current?.abort();
      for (const u of localUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      localUrlsRef.current = [];
    };
  }, [stageFileInBackground]);

  // Auto-check IndexedDB stem_results whenever fileHash or active mode/options change
  useEffect(() => {
    if (!fileHash || activePreset.engine === 'local' || isProcessing) {
      setCachedHit(false);
      return;
    }
    let cancelled = false;
    const cacheKey = buildStemResultCacheKey({
      fileHash,
      engine: activePreset.engine,
      mode: currentJobConfig.effectiveMode,
      outputFormat: currentJobConfig.effectiveFormat,
      optionsHash: currentJobConfig.optionsHash,
    });
    void (async () => {
      const cached = await getStemResultFromCache(cacheKey);
      if (cancelled) return;
      if (cached && Array.isArray(cached.stems) && cached.stems.length > 0) {
        setStems(cached.stems);
        setProviderLabel('NL STUDIO');
        setCachedHit(true);
        setProgress(100);
        setStatusMessage(`Restored ${cached.stems.length} cached stem(s) instantly.`);
      } else {
        setCachedHit(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    activePreset.engine,
    currentJobConfig.effectiveFormat,
    currentJobConfig.effectiveMode,
    currentJobConfig.optionsHash,
    fileHash,
    isProcessing,
  ]);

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

  const handlePickFile = useCallback(
    (file: File | null) => {
      if (!file) return;
      if (file.size > MAX_FILE_BYTES) {
        setErrorMessage('File exceeds the 50 MB maximum upload limit.');
        return;
      }
      abortRef.current?.abort();
      setIsProcessing(false);
      setErrorMessage(null);
      setAudioFile(file);
      setStems([]);
      setProviderLabel(undefined);
      setCachedHit(false);
      setSourceToken(null);
      setSourceTokenExp(0);
      setVaultItemId(null);
      setProgress(0);
      setStatusMessage(`Loaded: ${file.name} (${formatBytes(file.size)})`);

      // Instant background staging on drop/select
      void stageFileInBackground(file, keepLossless, null);
    },
    [keepLossless, stageFileInBackground],
  );

  const handleToggleKeepLossless = useCallback(
    (nextVal: boolean) => {
      setKeepLossless(nextVal);
      if (audioFile && !isProcessing) {
        setSourceToken(null);
        setSourceTokenExp(0);
        void stageFileInBackground(audioFile, nextVal, fileHash);
      }
    },
    [audioFile, fileHash, isProcessing, stageFileInBackground],
  );

  // Strict Delete Contract: abort requests, revoke blobs, wipe UI + IndexedDB, non-blocking soft-delete
  const handleClearFile = useCallback(() => {
    const hashToDelete = fileHash;
    const vaultIdToSoftDelete = vaultItemId;

    abortRef.current?.abort();
    stagingAbortRef.current?.abort();
    stagingPromiseRef.current = null;

    for (const u of localUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    localUrlsRef.current = [];

    setIsProcessing(false);
    setAudioFile(null);
    setFileHash(null);
    setSourceToken(null);
    setSourceTokenExp(0);
    setVaultItemId(null);
    setStagingState('idle');
    setStagingDetail('');
    setStems([]);
    setProviderLabel(undefined);
    setCachedHit(false);
    setProgress(0);
    setErrorMessage(null);
    setStatusMessage('Ready for an audio file.');
    if (fileInputRef.current) fileInputRef.current.value = '';

    saveLastActiveFileHash(null);
    if (hashToDelete) {
      void deleteCachedFileAndStems(hashToDelete);
    }
    if (vaultIdToSoftDelete) {
      void softDeleteUniversalItem({
        user: auth?.user,
        category: 'audio',
        id: vaultIdToSoftDelete,
      }).catch(() => undefined);
    }
  }, [auth?.user, fileHash, vaultItemId]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    setIsProcessing(false);
    setStatusMessage('Processing cancelled.');
  }, []);

  const handleStartProcessing = useCallback(
    async (forceRerun = false) => {
      if (!audioFile || isProcessing) return;

      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;

      setIsProcessing(true);
      setErrorMessage(null);
      setCachedHit(false);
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
            labelAr: 'Cleaned Speech (Local)',
            mimeType: res.mimeType,
            downloadUrl: objectUrl,
            blob: res.blob,
            objectUrl,
          };
          setStems([readyStem]);
          setProviderLabel('LOCAL');
          setProgress(100);
          setStatusMessage('Local cleanup completed (1 track ready).');

          void recordUniversalVaultItem({
            user: auth?.user,
            category: 'audio',
            tool: 'vocalRemover',
            title: `Local Speech Clean — ${audioFile.name}`,
            summary: 'In-browser local speech cleanup (WAV 16-bit)',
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

        // Branch B: Cloud Engine (zero re-upload via staged sourceToken + IndexedDB result cache)
        const { effectiveFormat, effectiveMode, optionsPayload, optionsHash } = currentJobConfig;
        const resolvedHash = fileHash || (await computeFileSha256Hex(audioFile));
        if (!fileHash) setFileHash(resolvedHash);

        const cacheKey = buildStemResultCacheKey({
          fileHash: resolvedHash,
          engine: activePreset.engine,
          mode: effectiveMode,
          outputFormat: effectiveFormat,
          optionsHash,
        });

        if (!forceRerun) {
          const cachedResult = await getStemResultFromCache(cacheKey);
          if (cachedResult && cachedResult.stems.length > 0) {
            setStems(cachedResult.stems);
            setProviderLabel('NL STUDIO');
            setCachedHit(true);
            setProgress(100);
            setStatusMessage(`Restored ${cachedResult.stems.length} cached stem(s) instantly.`);
            return;
          }
        }

        // Ensure we have a valid staged sourceToken (await in-flight staging or re-stage if expired)
        let activeToken =
          sourceToken && sourceTokenExp > Date.now() + 60_000 ? sourceToken : null;

        if (!activeToken && stagingPromiseRef.current) {
          setStatusMessage('Waiting for cloud upload to finish...');
          activeToken = await stagingPromiseRef.current;
        }

        if (!activeToken) {
          setStatusMessage('Staging audio file to cloud...');
          activeToken = await stageFileInBackground(audioFile, keepLossless, resolvedHash);
        }

        if (ac.signal.aborted) return;

        const result = await runVocalRemoverPipeline({
          sourceToken: activeToken || undefined,
          file: activeToken ? undefined : audioFile,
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
        setProviderLabel('NL STUDIO');
        setProgress(100);
        setStatusMessage(`Completed (${result.stems.length} stem(s) ready).`);

        // Cache stems in IndexedDB for instant reload/mode switch restore
        void saveStemResultToCache({
          cacheKey,
          fileHash: resolvedHash,
          engine: activePreset.engine,
          mode: effectiveMode,
          outputFormat: effectiveFormat,
          optionsHash,
          provider: 'NL STUDIO',
          stems: result.stems.map((s) => ({
            id: s.id,
            label: s.label,
            labelAr: s.labelAr,
            mimeType: s.mimeType,
            downloadUrl: s.downloadUrl,
          })),
          updatedAt: Date.now(),
        });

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
              title: `${activePreset.title} — ${audioFile.name}`,
              summary: `${result.stems.length} stems · ${effectiveFormat.toUpperCase()}`,
              file: primaryFile,
              fileName: primaryFileName,
              mimeType: primaryMimeType,
              payload: {
                mode: effectiveMode,
                engine: activePreset.engine,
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
            : 'An unexpected error occurred while processing audio.',
        );
        setStatusMessage('Processing stopped due to an error.');
      } finally {
        setIsProcessing(false);
      }
    },
    [
      activePreset.engine,
      activePreset.id,
      activePreset.title,
      audioFile,
      auth?.user,
      currentJobConfig,
      fileHash,
      isProcessing,
      keepLossless,
      localHighPassHz,
      localStrength,
      sourceToken,
      sourceTokenExp,
      stageFileInBackground,
    ],
  );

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
          ackPageCommand(detail.id, { ok: true, message: 'Selected smooth vocal separation profile.' });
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
        void handleStartProcessing(false);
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
      className="fixed inset-0 z-[8500] h-[100dvh] w-full overflow-y-auto overflow-x-hidden overscroll-y-contain"
    >
      <PageSkinBackdrop pageId="vocal-remover" variant="retro-win95-desktop" />

      <div className="relative z-10 min-h-[100dvh] w-full pt-20 sm:pt-24 pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]">
        <main className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 flex flex-col gap-4">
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
                  NL VOCAL REMOVER 95 — Stem Separation &amp; Audio Studio
                </h1>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  className="vr-win-ctrl"
                  onClick={onClose}
                  aria-label="Close and return home"
                  title="Close"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-[#D4D0C8] text-xs sm:text-sm text-[#1A1A1A] border-t border-[#FFFFFF]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold">AI Audio Studio</span>
                <span className="text-[#404040]">
                  Stem Separation · Speech Cleanup · Audio Mastering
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
            <section className="vr-window flex flex-col" aria-label="Controls and Processing">
              <div className="vr-titlebar">
                <div className="flex items-center gap-2 min-w-0">
                  <Sliders className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="vr-display-font text-[10px] sm:text-[11px] truncate">
                    CONTROL_DECK.EXE — Controls &amp; Processing
                  </span>
                </div>
              </div>

              <div className="p-3 sm:p-4 flex flex-col gap-3">
                {/* 1. Audio Dropzone + Instant Staging Status */}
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
                  aria-label="Upload or drag an audio file"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.flac,.m4a,.ogg,.aac,.webm,.opus"
                    className="hidden"
                    onChange={(e) => handlePickFile(e.target.files?.[0] ?? null)}
                  />
                  {audioFile ? (
                    <div className="flex flex-col gap-2">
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
                          aria-label="Remove file"
                          title="Remove file and clear local cache"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Instant Cloud Staging Status Strip */}
                      {stagingState !== 'idle' && (
                        <div className="flex items-center gap-1.5 text-xs font-bold border-t border-[#808080]/40 pt-1.5">
                          {(stagingState === 'compressing' || stagingState === 'uploading') && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#000080] shrink-0" aria-hidden="true" />
                          )}
                          {stagingState === 'ready' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#006400] shrink-0" aria-hidden="true" />
                          )}
                          {stagingState === 'error' && (
                            <CloudUpload className="w-3.5 h-3.5 text-[#990000] shrink-0" aria-hidden="true" />
                          )}
                          <span
                            className={
                              stagingState === 'ready'
                                ? 'text-[#006400]'
                                : stagingState === 'error'
                                  ? 'text-[#990000]'
                                  : 'text-[#000080]'
                            }
                          >
                            {stagingDetail}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center text-center gap-1.5 py-2">
                      <Upload className="w-6 h-6 text-[#000080]" aria-hidden="true" />
                      <span className="font-bold text-sm text-[#1A1A1A]">
                        Click to choose an audio file or drop it here
                      </span>
                      <span className="text-xs text-[#404040]">
                        WAV · MP3 · FLAC · M4A · OGG · OPUS (Up to 50 MB)
                      </span>
                    </div>
                  )}
                </div>

                {/* Lossless Upload Toggle */}
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-[#1A1A1A] px-1">
                  <input
                    type="checkbox"
                    className="vr-checkbox"
                    checked={keepLossless}
                    disabled={isProcessing}
                    onChange={(e) => handleToggleKeepLossless(e.target.checked)}
                  />
                  <span>Keep original lossless quality (no compression)</span>
                </label>

                {/* 2. Output Format Selector */}
                <div className="vr-groupbox flex flex-col gap-2">
                  <label className="text-xs font-bold text-[#1A1A1A]" htmlFor="vr-output-format">
                    Export Format &amp; Quality
                  </label>
                  <select
                    id="vr-output-format"
                    className="vr-select"
                    value={activeTab === 'separate' ? outputFormat : outputFormat === 'flac' ? 'wav' : outputFormat}
                    onChange={(e) => setOutputFormat(e.target.value as VocalRemoverOutputFormat)}
                    disabled={isProcessing}
                  >
                    <option value="wav">WAV 16-bit Uncompressed (Studio Default)</option>
                    <option value="mp3">MP3 320 kbps (Smaller Size, High Quality)</option>
                    {activeTab === 'separate' && (
                      <option value="flac">FLAC 16-bit Lossless</option>
                    )}
                  </select>
                </div>

                {/* 3. Three Mode Tabs */}
                <div className="flex flex-col">
                  <div role="tablist" aria-label="Studio Modes" className="grid grid-cols-1 sm:grid-cols-3 gap-1">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'separate'}
                      className="vr-tab text-xs"
                      onClick={() => handleSelectTab('separate')}
                      disabled={isProcessing}
                    >
                      <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Stem Separation</span>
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
                      <span>Speech &amp; Podcast</span>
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
                      <span>Restore &amp; Master</span>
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
                          className={`text-left p-2.5 flex flex-col gap-1 cursor-pointer ${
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
                              {preset.title}
                            </span>
                            <span className="vr-mono-font text-sm px-1.5 bg-[#000080] text-white shrink-0">
                              {preset.badge}
                            </span>
                          </div>
                          <span className="text-xs text-[#404040] leading-snug">
                            {preset.subtitle}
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
                      <span>Advanced Settings</span>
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
                                <span className="font-bold text-xs">Separation Precision</span>
                                <select
                                  className="vr-select"
                                  value={vocalsVariant}
                                  onChange={(e) =>
                                    setVocalsVariant(
                                      e.target.value as '171' | '81' | '143' | 'mel:4' | 'mel:11',
                                    )
                                  }
                                >
                                  <option value="171">Ultra Precision (Default)</option>
                                  <option value="81">Balanced &amp; Fast</option>
                                  <option value="143">Complex Mix Mode</option>
                                  <option value="mel:4">Smooth Vocal Isolation</option>
                                  <option value="mel:11">Smooth Vocal Alt</option>
                                </select>
                              </label>
                              <label className="flex flex-col gap-1">
                                <span className="font-bold text-xs">Overlap Quality</span>
                                <select
                                  className="vr-select"
                                  value={overlapQuality}
                                  onChange={(e) =>
                                    setOverlapQuality(e.target.value as 'standard' | 'hq')
                                  }
                                >
                                  <option value="standard">50% Fast (Standard)</option>
                                  <option value="hq">87.5% Maximum Precision (Highest Clarity)</option>
                                </select>
                              </label>
                            </>
                          )}

                          {activePreset.id === 'karaoke' && (
                            <>
                              <label className="flex flex-col gap-1">
                                <span className="font-bold text-xs">Karaoke Precision</span>
                                <select
                                  className="vr-select"
                                  value={karaokeVariant}
                                  onChange={(e) => setKaraokeVariant(e.target.value as '8' | '6')}
                                >
                                  <option value="8">Ultra Precision (Default)</option>
                                  <option value="6">Standard Balanced</option>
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
                                  Isolate vocals first before separating backing vocals (for full songs)
                                </span>
                              </label>
                            </>
                          )}

                          {activePreset.id === 'stems_4' && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">4-Stem Precision</span>
                              <select
                                className="vr-select"
                                value={stems4Engine}
                                onChange={(e) =>
                                  setStems4Engine(
                                    e.target.value as 'htdemucs_ft' | 'htdemucs' | 'sc_former',
                                  )
                                }
                              >
                                <option value="htdemucs_ft">Highest Quality (Default)</option>
                                <option value="htdemucs">Fast Mode</option>
                                <option value="sc_former">Alternative High-Detail</option>
                              </select>
                            </label>
                          )}

                          {activePreset.id === 'stems_6' && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">6-Stem Precision</span>
                              <select
                                className="vr-select"
                                value={stems6Engine}
                                onChange={(e) =>
                                  setStems6Engine(
                                    e.target.value as 'bs_roformer_6s' | 'htdemucs_6s',
                                  )
                                }
                              >
                                <option value="bs_roformer_6s">Highest Quality (Default)</option>
                                <option value="htdemucs_6s">Fast Mode</option>
                              </select>
                            </label>
                          )}

                          {activePreset.id === 'dereverb' && (
                            <>
                              <label className="flex flex-col gap-1">
                                <span className="font-bold text-xs">De-Reverb Mode</span>
                                <select
                                  className="vr-select"
                                  value={dereverbVariant}
                                  onChange={(e) => setDereverbVariant(e.target.value as '7' | '9')}
                                >
                                  <option value="7">Stereo Standard (Default)</option>
                                  <option value="9">Deep Echo Removal</option>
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
                                  Isolate vocals first before removing reverb (recommended for full mixes)
                                </span>
                              </label>
                            </>
                          )}

                          {activePreset.id === 'denoise' && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">Noise Reduction Strength</span>
                              <select
                                className="vr-select"
                                value={denoiseVariant}
                                onChange={(e) => setDenoiseVariant(e.target.value as '0' | '1' | '2')}
                              >
                                <option value="0">Balanced (Default)</option>
                                <option value="1">Strong (Heavy Noise)</option>
                                <option value="2">Gentle (Preserve Detail)</option>
                              </select>
                            </label>
                          )}

                          {activePreset.id === 'apollo' && (
                            <label className="flex flex-col gap-1">
                              <span className="font-bold text-xs">Restoration Profile</span>
                              <select
                                className="vr-select"
                                value={apolloVariant}
                                onChange={(e) => setApolloVariant(e.target.value as '3' | '0' | '2')}
                              >
                                <option value="3">Universal Music Restore</option>
                                <option value="0">MP3 Compression Fix</option>
                                <option value="2">Vocal Clarity Restore</option>
                              </select>
                            </label>
                          )}
                        </>
                      )}

                      {activePreset.engine === 'cleanvoice' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(
                            [
                              ['studio_sound', 'Studio Voice Enhancement'],
                              ['remove_noise', 'Remove Background Noise'],
                              ['fillers', 'Remove Filler Words'],
                              ['stutters', 'Remove Stutters & Repeats'],
                              ['long_silences', 'Trim Long Silences'],
                              ['mouth_sounds', 'Remove Mouth Clicks'],
                              ['muted', 'Preserve Video Sync (Mute Cuts)'],
                              ['keep_music', 'Keep Background Music'],
                              ['normalize', 'Normalize Loudness'],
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
                            <span className="font-bold text-xs">Breath Handling</span>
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
                              <option value="natural">Natural Balanced Breath</option>
                              <option value="true">Remove All Breath Sounds</option>
                              <option value="false">Keep Breaths Untouched</option>
                            </select>
                          </label>

                          <label className="flex flex-col gap-1 sm:col-span-2">
                            <span className="font-bold text-xs">Target Loudness (LUFS)</span>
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
                              <option value={-16}>-16 LUFS (Podcasts &amp; Spoken Audio)</option>
                              <option value={-14}>-14 LUFS (Streaming Platforms)</option>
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
                              <span className="font-bold text-xs">Target Loudness</span>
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
                                <option value={-14}>-14 LUFS (Streaming Music &amp; Video)</option>
                                <option value={-16}>-16 LUFS (Podcasts)</option>
                                <option value={-23}>-23 LUFS (Broadcast TV &amp; Radio)</option>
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
                                <span>Adaptive EQ Filtering</span>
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
                                <span>Adaptive Leveler</span>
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
                                <span>Loudness Normalization</span>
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
                                <span>Noise Reduction</span>
                              </label>
                            </div>

                            {opts.filtering && (
                              <label className="flex flex-col gap-1">
                                <span className="font-bold text-xs">Filter Profile</span>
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
                                  <option value="autoeq">AutoEQ (Balanced Music Tone)</option>
                                  <option value="studiovoice">Studio Voice (Broadcast Clarity)</option>
                                  <option value="hipfilter">High-Pass Filter (Clean Low Rumble)</option>
                                  <option value="bwe">Bandwidth Extension (High-End Clarity)</option>
                                </select>
                              </label>
                            )}

                            {opts.denoise && (
                              <label className="flex flex-col gap-1">
                                <span className="font-bold text-xs">Noise Reduction Method</span>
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
                                  <option value="dynamic">Dynamic (Adaptive)</option>
                                  <option value="speech_isolation">Speech Isolation (Focused)</option>
                                  <option value="classic">Classic (Gentle)</option>
                                </select>
                              </label>
                            )}

                            {deverbAllowed && (
                              <label className="flex flex-col gap-1">
                                <span className="font-bold text-xs">
                                  De-Reverb Amount: {opts.deverbamount}%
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
                              Local Cleanup Strength: {Math.round(localStrength * 100)}%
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
                              Low-Cut High-Pass Filter: {localHighPassHz} Hz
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
                    aria-label="Audio processing progress"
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

                {/* 6. Start / Force Re-run / Cancel CTA */}
                <div className="flex items-center gap-2">
                  {!isProcessing ? (
                    <>
                      <button
                        type="button"
                        data-agent-control="vocal-remover.start"
                        className="vr-btn vr-btn-primary w-full py-2.5 text-base"
                        disabled={!audioFile}
                        onClick={() => void handleStartProcessing(false)}
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        <span>{cachedHit ? 'Load Cached Result' : 'Start Processing'}</span>
                      </button>
                      {cachedHit && (
                        <button
                          type="button"
                          className="vr-btn py-2.5 px-3 shrink-0"
                          disabled={!audioFile}
                          onClick={() => void handleStartProcessing(true)}
                          title="Bypass local cache and process fresh on cloud"
                        >
                          <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          <span>Force Re-run</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      data-agent-control="vocal-remover.cancel"
                      className="vr-btn vr-btn-danger w-full py-2.5 text-base"
                      onClick={handleCancel}
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      <span>Cancel Processing</span>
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
                  name: stem.label || file.name,
                  source: 'vocal_remover',
                });
                openVoiceCloning();
              }}
              onHandoffToAudioLab={(file, stem) => {
                setPendingAudioLabHandoff({
                  file,
                  title: stem.label || file.name,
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
              <span>Active Mode: {activePreset.badge}</span>
            </div>
            <div className="vr-statusbar-cell">
              Engine: Secure Cloud Studio + Free Local Mode
            </div>
            <div className="vr-statusbar-cell vr-mono-font text-base" dir="ltr">
              NL AUDIO SUITE // WIN95 CHROME
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
};

export default VocalRemoverPage;

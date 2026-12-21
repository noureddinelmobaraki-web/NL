/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * NL PhotoLab (`/photo-lab`)
 * Full Browser PhotoCraft WASM/WebGPU Editor + Zero-Cost 7-Tool NL AI Studio Dock
 * Architecture: Minimalism & Swiss Style (1950s Basel / Zurich Grid)
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Columns2,
  Info,
  Languages,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { StudioGlassShell } from '../studioTheme/StudioGlassShell';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import { useAuthSessionOptional } from '../../context/AuthContext';
import type {
  PhotoCraftEngineStatus,
  PhotoLabAssetItem,
  PhotoLabLocale,
  PhotoLabWorkspaceMode,
} from './photoLabTypes';
import {
  probePhotoCraftEngine,
  savePhotoLabAssetToVault,
} from './services/photoLabAiService';
import { getBlobDimensions } from './utils/photoLabWebUtils';
import { PhotoLabCanvasStage } from './components/PhotoLabCanvasStage';
import { PhotoLabAiDock } from './components/PhotoLabAiDock';
import { PhotoLabInfoModal } from './components/PhotoLabInfoModal';
import './styles/photoLabSwiss.css';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface PhotoLabPageProps {
  onClose?: () => void;
}

export const PhotoLabPage: React.FC<PhotoLabPageProps> = ({ onClose }) => {
  const auth = useAuthSessionOptional();
  const [locale, setLocale] = useState<PhotoLabLocale>('en');
  const [workspaceMode, setWorkspaceMode] = useState<PhotoLabWorkspaceMode>('split');
  const [mobilePane, setMobilePane] = useState<'ai' | 'canvas'>('ai');
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [engineStatus, setEngineStatus] = useState<PhotoCraftEngineStatus>('probing');
  const [infoOpen, setInfoOpen] = useState(false);

  const [activeAsset, setActiveAsset] = useState<PhotoLabAssetItem | null>(null);
  const [latestResult, setLatestResult] = useState<PhotoLabAssetItem | null>(null);
  const [history, setHistory] = useState<PhotoLabAssetItem[]>([]);
  const [savingToVault, setSavingToVault] = useState(false);
  const [vaultSavedId, setVaultSavedId] = useState<string | null>(null);

  const isAr = locale === 'ar';

  // Responsive viewport listener (<768px mobile collapse)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Probe PhotoCraft WASM engine availability on Cloudflare Worker
  const runProbe = useCallback((signal?: AbortSignal) => {
    setEngineStatus('probing');
    void probePhotoCraftEngine(signal)
      .then((status) => setEngineStatus(status))
      .catch(() => {
        /* aborted */
      });
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    runProbe(ctrl.signal);
    return () => ctrl.abort();
  }, [runProbe]);

  const ingestFile = useCallback(async (file: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const meta = await getBlobDimensions(file);
      const item: PhotoLabAssetItem = {
        id: `upload-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        dataUrl: meta.dataUrl,
        blob: file,
        width: meta.width,
        height: meta.height,
        label: file.name || 'Pasted Image',
        sourceTool: 'upload',
        mimeType: file.type || 'image/png',
        createdAt: Date.now(),
      };
      setActiveAsset(item);
      setHistory((prev) => [item, ...prev].slice(0, 16));
    } catch {
      /* ignore corrupt file */
    }
  }, []);

  // Global Ctrl+V clipboard image paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void ingestFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [ingestFile]);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void ingestFile(file);
    }
  };

  const handleResultReady = useCallback((asset: PhotoLabAssetItem) => {
    setLatestResult(asset);
    setHistory((prev) => [asset, ...prev].slice(0, 16));
    setActiveAsset((curr) => curr ?? asset);
  }, []);

  const handleSaveToVault = useCallback(
    async (asset: PhotoLabAssetItem) => {
      setSavingToVault(true);
      try {
        const metaName =
          typeof auth?.user?.user_metadata?.display_name === 'string'
            ? auth.user.user_metadata.display_name
            : typeof auth?.user?.user_metadata?.full_name === 'string'
              ? auth.user.user_metadata.full_name
              : undefined;
        await savePhotoLabAssetToVault({
          asset,
          userId: auth?.user?.id,
          isGuest: !auth?.user,
          authorName:
            metaName ||
            auth?.user?.email?.split('@')[0] ||
            'NL PhotoLab',
        });
        setVaultSavedId(asset.id);
      } catch {
        /* ignore vault save error */
      } finally {
        setSavingToVault(false);
      }
    },
    [auth?.user],
  );

  const showCanvasDesktop = workspaceMode === 'split' || workspaceMode === 'canvas';
  const showAiDesktop = workspaceMode === 'split' || workspaceMode === 'ai';

  const photoLabRef = useRef({
    locale,
    workspaceMode,
    mobilePane,
    engineStatus,
    activeAsset,
    latestResult,
    history,
    infoOpen,
    runProbe,
  });
  photoLabRef.current = {
    locale,
    workspaceMode,
    mobilePane,
    engineStatus,
    activeAsset,
    latestResult,
    history,
    infoOpen,
    runProbe,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('photo_lab', () => {
      const s = photoLabRef.current;
      return {
        locale: s.locale,
        workspaceMode: s.workspaceMode,
        mobilePane: s.mobilePane,
        engineStatus: s.engineStatus,
        hasActiveAsset: Boolean(s.activeAsset),
        hasLatestResult: Boolean(s.latestResult),
        historyCount: s.history.length,
        infoOpen: s.infoOpen,
      };
    });

    const unregisterHandler = registerPageCommandHandler('photo_lab', (command, params = {}) => {
      const s = photoLabRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'PhotoLab state read.',
            data: {
              locale: s.locale,
              workspaceMode: s.workspaceMode,
              mobilePane: s.mobilePane,
              engineStatus: s.engineStatus,
              hasActiveAsset: Boolean(s.activeAsset),
              hasLatestResult: Boolean(s.latestResult),
              historyCount: s.history.length,
            },
          };
        case 'set_layout':
        case 'set_mode': {
          const mode = params.mode as PhotoLabWorkspaceMode | undefined;
          if (mode === 'split' || mode === 'canvas' || mode === 'ai') {
            setWorkspaceMode(mode);
          }
          if (params.locale === 'en' || params.locale === 'ar') {
            setLocale(params.locale);
          }
          if (params.mobilePane === 'ai' || params.mobilePane === 'canvas') {
            setMobilePane(params.mobilePane);
          }
          return { ok: true, message: 'PhotoLab layout updated.' };
        }
        case 'set_locale': {
          const next = params.locale === 'ar' ? 'ar' : params.locale === 'en' ? 'en' : null;
          if (!next) return { ok: false, message: 'locale must be en or ar.' };
          setLocale(next);
          return { ok: true, message: `PhotoLab locale set to ${next}.`, data: { locale: next } };
        }
        case 'set_mobile_pane': {
          const pane = params.pane === 'canvas' ? 'canvas' : params.pane === 'ai' ? 'ai' : null;
          if (!pane) return { ok: false, message: 'pane must be ai or canvas.' };
          setMobilePane(pane);
          return { ok: true, message: `Mobile pane switched to ${pane}.`, data: { pane } };
        }
        case 'retry_probe': {
          s.runProbe();
          return { ok: true, message: 'Retrying PhotoCraft engine probe.' };
        }
        case 'toggle_info': {
          setInfoOpen(typeof params.open === 'boolean' ? params.open : !s.infoOpen);
          return { ok: true, message: 'Toggled PhotoLab info modal.' };
        }
        default:
          return { ok: false, message: `Unknown or unbridged photo_lab command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  return (
    <StudioGlassShell
      layoutMode="scroll"
      showBackdrop={false}
      dimmerOpacity={0}
      studioTone="photoLab"
      className="min-h-[100dvh]"
    >
      <PageSkinBackdrop pageId="photo-lab" variant="swiss-grid-paper" />

      <div
        data-nl-skin="swiss-minimalism"
        dir={isAr ? 'rtl' : 'ltr'}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        className="relative z-10 flex flex-col min-h-[100dvh] w-full max-w-full overflow-x-clip"
      >
        {/* 52px Minimalist Architectural Top Bar */}
        <header className="pl-surface-bar sticky top-0 z-30 min-h-[52px] pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] pb-2 lg:pt-0 lg:pb-0 lg:h-[52px] px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 bg-[#111111] text-white flex items-center justify-center shrink-0">
                <Layers size={15} />
              </span>
              <div className="flex items-baseline gap-2 min-w-0">
                <h1 className="pl-headline text-sm sm:text-base tracking-tight truncate">
                  PHOTOLAB
                </h1>
                <span className="pl-grid-label hidden sm:inline">01 / STUDIO</span>
              </div>
            </div>

            {/* Desktop Workspace Mode Switcher (placed beside brand to keep top-center clear for NotchIsland) */}
            <div className="hidden md:flex items-center border border-[rgba(17,17,17,0.18)] bg-white shrink-0">
              <button
                type="button"
                onClick={() => setWorkspaceMode('split')}
                className={
                  workspaceMode === 'split'
                    ? 'pl-btn-primary !min-h-[34px] !px-2.5 !text-xs !border-0 !rounded-none'
                    : 'pl-btn-ghost !min-h-[34px] !px-2.5 !text-xs'
                }
              >
                <Columns2 size={14} />
                <span>{isAr ? 'مقسم' : 'Split'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('canvas')}
                className={
                  workspaceMode === 'canvas'
                    ? 'pl-btn-primary !min-h-[34px] !px-2.5 !text-xs !border-0 !rounded-none'
                    : 'pl-btn-ghost !min-h-[34px] !px-2.5 !text-xs'
                }
              >
                <Layers size={14} />
                <span>{isAr ? 'اللوحة' : 'Canvas'}</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('ai')}
                className={
                  workspaceMode === 'ai'
                    ? 'pl-btn-primary !min-h-[34px] !px-2.5 !text-xs !border-0 !rounded-none'
                    : 'pl-btn-ghost !min-h-[34px] !px-2.5 !text-xs'
                }
              >
                <SlidersHorizontal size={14} />
                <span>{isAr ? 'أدوات AI' : 'AI Studio'}</span>
              </button>
            </div>
          </div>

          {/* Right Utility Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setWorkspaceMode((m) => (m === 'canvas' ? 'split' : 'canvas'))
              }
              className="hidden md:inline-flex pl-btn-secondary !min-h-[36px] !px-2.5 !text-xs"
              title={
                workspaceMode === 'canvas'
                  ? isAr
                    ? 'إظهار لوحة الذكاء'
                    : 'Show AI Dock'
                  : isAr
                    ? 'إخفاء لوحة الذكاء'
                    : 'Hide AI Dock'
              }
              aria-label={isAr ? 'تبديل شريط الذكاء' : 'Toggle AI Dock'}
            >
              {workspaceMode === 'canvas' ? (
                <PanelRightOpen size={15} />
              ) : (
                <PanelRightClose size={15} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setLocale((l) => (l === 'en' ? 'ar' : 'en'))}
              className="pl-btn-secondary !min-h-[36px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs pl-mono"
              aria-label={isAr ? 'Switch to English' : 'التبديل للعربية'}
            >
              <Languages size={14} />
              <span>{isAr ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="pl-btn-secondary !min-h-[36px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs"
              aria-label={isAr ? 'معلومات والتراخيص' : 'Credits and License Info'}
            >
              <Info size={15} />
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="pl-btn-primary !min-h-[36px] max-lg:!min-h-[44px] max-lg:!min-w-[44px] !px-2.5 !text-xs"
                aria-label={isAr ? 'العودة للرئيسية' : 'Close PhotoLab'}
              >
                <X size={15} />
              </button>
            )}
          </div>
        </header>

        {/* Mobile Stacked Switcher (<768px) */}
        {isCompactViewport && (
          <div className="grid grid-cols-2 pl-hairline-b bg-white">
            <button
              type="button"
              onClick={() => setMobilePane('ai')}
              className={
                mobilePane === 'ai'
                  ? 'pl-btn-primary !min-h-[44px] !rounded-none !border-0'
                  : 'pl-btn-ghost !min-h-[44px]'
              }
            >
              <SlidersHorizontal size={14} />
              <span>{isAr ? 'أدوات الذكاء (7)' : 'AI Studio (7)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('canvas')}
              className={
                mobilePane === 'canvas'
                  ? 'pl-btn-primary !min-h-[44px] !rounded-none !border-0'
                  : 'pl-btn-ghost !min-h-[44px]'
              }
            >
              <Layers size={14} />
              <span>{isAr ? 'لوحة PhotoCraft' : 'PhotoCraft Stage'}</span>
            </button>
          </div>
        )}

        {/* Main Swiss Architectural Grid Workspace */}
        <main className="flex-1 flex flex-col md:flex-row min-h-[calc(100dvh-52px)] min-w-0">
          {isCompactViewport ? (
            mobilePane === 'canvas' ? (
              <div className="flex-1 min-w-0">
                <PhotoLabCanvasStage
                  status={engineStatus}
                  activeAsset={activeAsset}
                  locale={locale}
                  isCompactViewport={isCompactViewport}
                  onRetryProbe={() => runProbe()}
                  onUploadFile={(file) => void ingestFile(file)}
                  onFocusAiDock={() => setMobilePane('ai')}
                />
              </div>
            ) : (
              <div className="flex-1 min-w-0">
                <PhotoLabAiDock
                  locale={locale}
                  activeAsset={activeAsset}
                  latestResult={latestResult}
                  history={history}
                  savingToVault={savingToVault}
                  vaultSavedId={vaultSavedId}
                  onUploadFile={(file) => void ingestFile(file)}
                  onResultReady={handleResultReady}
                  onSelectActiveAsset={setActiveAsset}
                  onSaveToVault={(asset) => void handleSaveToVault(asset)}
                />
              </div>
            )
          ) : (
            <>
              {showCanvasDesktop && (
                <div
                  className={
                    workspaceMode === 'split'
                      ? 'flex-1 min-w-0 pl-hairline-r'
                      : 'flex-1 min-w-0'
                  }
                >
                  <PhotoLabCanvasStage
                    status={engineStatus}
                    activeAsset={activeAsset}
                    locale={locale}
                    isCompactViewport={false}
                    onRetryProbe={() => runProbe()}
                    onUploadFile={(file) => void ingestFile(file)}
                    onFocusAiDock={() => setWorkspaceMode('split')}
                  />
                </div>
              )}

              {showAiDesktop && (
                <div
                  className={
                    workspaceMode === 'split'
                      ? 'w-[380px] xl:w-[410px] shrink-0 min-w-0'
                      : 'w-full max-w-2xl mx-auto min-w-0 border-x border-[rgba(17,17,17,0.14)]'
                  }
                >
                  <PhotoLabAiDock
                    locale={locale}
                    activeAsset={activeAsset}
                    latestResult={latestResult}
                    history={history}
                    savingToVault={savingToVault}
                    vaultSavedId={vaultSavedId}
                    onUploadFile={(file) => void ingestFile(file)}
                    onResultReady={handleResultReady}
                    onSelectActiveAsset={setActiveAsset}
                    onSaveToVault={(asset) => void handleSaveToVault(asset)}
                  />
                </div>
              )}
            </>
          )}
        </main>
      <PhotoLabInfoModal
        open={infoOpen}
        locale={locale}
        onClose={() => setInfoOpen(false)}
      />
      </div>
    </StudioGlassShell>
  );
};

export default PhotoLabPage;

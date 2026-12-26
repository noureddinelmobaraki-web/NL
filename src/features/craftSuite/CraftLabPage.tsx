/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Full-Screen NL Craft Lab Host (`100vw x 100dvh`).
 * Renders the WebAssembly/WebGPU Craft application directly edge-to-edge with
 * Admin PageSkinBackdrop support, bilingual status screens, and a minimal
 * corner utility pill (Reload, Renderer Mode, Back to Home).
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Cpu,
  Home,
  Loader2,
  Monitor,
  RefreshCw,
} from 'lucide-react';
import { PageSkinBackdrop } from '../shared/PageSkinBackdrop';
import {
  CRAFT_APP_BY_CRAFT_SLUG,
  CRAFT_APP_BY_PAGE_ID,
  CRAFT_APP_BY_SLUG,
  type CraftEngineSlug,
  type CraftSuitePageId,
  type CraftSuiteSlug,
} from './craftSuiteRegistry';
import {
  consumeHandoff,
  type HandoffReturnTo,
} from '../../core/intentHandoffBus';
import {
  CraftHandoffTray,
  type CraftHandoffItem,
} from './components/CraftHandoffTray';
import {
  getCraftAppIframeUrl,
  probeCraftApp,
  type CraftAppStatus,
  type CraftRendererMode,
} from './services/craftSuiteService';
import {
  createCraftBridgeClient,
  type CraftBridgeClient,
  type CraftBridgeStatus,
} from './services/craftBridgeClient';
import { downloadBlobSafe } from '../converter/utils/downloadBlobSafe';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface CraftLabPageProps {
  appId: CraftSuitePageId;
  onClose?: () => void;
  onSwitchLab?: (targetAppId: CraftSuitePageId) => void;
  onReturnToSource?: (returnTo: HandoffReturnTo) => void;
}

const RENDERER_CYCLE: readonly CraftRendererMode[] = ['auto', 'webgl', 'cpu'];

const RENDERER_LABELS: Record<CraftRendererMode, string> = {
  auto: 'Auto',
  webgl: 'WebGL2',
  cpu: 'CPU',
};

export const CraftLabPage: React.FC<CraftLabPageProps> = ({
  appId,
  onClose,
  onSwitchLab,
  onReturnToSource,
}) => {
  const app = CRAFT_APP_BY_PAGE_ID[appId];
  const [status, setStatus] = useState<CraftAppStatus>('checking');
  const [renderer, setRenderer] = useState<CraftRendererMode>('auto');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [forceMobileLab, setForceMobileLab] = useState(false);
  const [handoffItems, setHandoffItems] = useState<CraftHandoffItem[]>([]);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const bridgeClientRef = useRef<CraftBridgeClient | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<CraftBridgeStatus>('unavailable');
  const [deliveryState, setDeliveryState] = useState<
    Record<string, 'pending' | 'sending' | 'sent' | 'fallback'>
  >({});

  useEffect(() => {
    setForceMobileLab(false);
  }, [app.slug]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onResize = () => {
      setIsCompactViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const runProbe = useCallback(
    (signal?: AbortSignal) => {
      setStatus('checking');
      void probeCraftApp(app.craftSlug, signal)
        .then((nextStatus) => setStatus(nextStatus))
        .catch(() => {
          /* aborted */
        });
    },
    [app.craftSlug],
  );

  // Drain incoming Tier A handoffs (designImage / audioLab / craftSuite) on mount or appId switch.
  useEffect(() => {
    const incoming: CraftHandoffItem[] = [];
    const consumerId = `craft_lab_${appId}`;

    if (appId === 'designLab') {
      const env = consumeHandoff<{ src?: string; url?: string; name?: string; file?: File }>('designImage', {
        consumerId,
      });
      if (env?.payload) {
        incoming.push({
          id: env.id,
          targetAppId: appId,
          file: env.payload.file,
          src: env.payload.src || env.payload.url,
          name: env.payload.name || 'design-image.png',
          mimeType: env.payload.file?.type || 'image/png',
          source: typeof env.sourcePage === 'string' ? env.sourcePage : undefined,
          returnTo: env.returnTo,
        });
      }
    }

    if (appId === 'audioLab') {
      const env = consumeHandoff<{
        file?: File;
        src?: string;
        url?: string;
        title?: string;
        name?: string;
        source?: string;
      }>('audioLab', {
        consumerId,
      });
      if (env?.payload) {
        incoming.push({
          id: env.id,
          targetAppId: appId,
          file: env.payload.file,
          src: env.payload.src || env.payload.url,
          name: env.payload.title || env.payload.name || env.payload.file?.name || 'audio-stem.wav',
          mimeType: env.payload.file?.type || 'audio/wav',
          source:
            env.payload.source ||
            (typeof env.sourcePage === 'string' ? env.sourcePage : undefined),
          returnTo: env.returnTo,
        });
      }
    }

    const genericEnv = consumeHandoff<{
      targetAppId?: CraftSuitePageId;
      file?: File;
      src?: string;
      url?: string;
      text?: string;
      name?: string;
      mimeType?: string;
      source?: string;
    }>('craftSuite', { consumerId });
    if (
      genericEnv?.payload &&
      (!genericEnv.payload.targetAppId || genericEnv.payload.targetAppId === appId)
    ) {
      incoming.push({
        id: genericEnv.id,
        targetAppId: appId,
        file: genericEnv.payload.file,
        src: genericEnv.payload.src || genericEnv.payload.url,
        text: genericEnv.payload.text,
        name: genericEnv.payload.name || genericEnv.payload.file?.name || `handoff-${appId}`,
        mimeType: genericEnv.payload.mimeType || genericEnv.payload.file?.type,
        source:
          genericEnv.payload.source ||
          (typeof genericEnv.sourcePage === 'string' ? genericEnv.sourcePage : undefined),
        returnTo: genericEnv.returnTo,
      });
    }

    if (incoming.length > 0) {
      setHandoffItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const merged = [...prev];
        for (const item of incoming) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
    }
  }, [appId]);

  useEffect(() => {
    const ctrl = new AbortController();
    runProbe(ctrl.signal);
    return () => ctrl.abort();
  }, [runProbe]);

  const handleCycleRenderer = useCallback(() => {
    setRenderer((prev) => {
      const idx = RENDERER_CYCLE.indexOf(prev);
      return RENDERER_CYCLE[(idx + 1) % RENDERER_CYCLE.length];
    });
    setReloadNonce((n) => n + 1);
  }, []);

  const handleReload = useCallback(() => {
    setReloadNonce((n) => n + 1);
    runProbe();
  }, [runProbe]);

  const iframeUrl = getCraftAppIframeUrl(app.craftSlug, renderer);
  const isRtl =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('dir') === 'rtl';

  const craftRef = useRef({
    app,
    status,
    renderer,
    handleReload,
    runProbe,
    onClose,
    onSwitchLab,
  });
  craftRef.current = {
    app,
    status,
    renderer,
    handleReload,
    runProbe,
    onClose,
    onSwitchLab,
  };

  useEffect(() => {
    const slugKey = app.slug.replace(/-/g, '_');
    const reader = () => {
      const s = craftRef.current;
      return {
        slug: s.app.slug,
        pageId: s.app.pageId,
        label: s.app.label,
        status: s.status,
        renderer: s.renderer,
      };
    };

    const handler = (command: string, params: Record<string, unknown> = {}) => {
      const s = craftRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: `${s.app.label} lab state read.`,
            data: {
              slug: s.app.slug,
              status: s.status,
              renderer: s.renderer,
            },
          };
        case 'reload_engine':
          s.handleReload();
          return { ok: true, message: `Reloaded ${s.app.label} engine.` };
        case 'retry_probe':
          s.runProbe();
          return { ok: true, message: `Probing ${s.app.label} engine availability.` };
        case 'set_renderer': {
          const next = params.renderer;
          if (next !== 'auto' && next !== 'webgl' && next !== 'cpu') {
            return { ok: false, message: 'renderer must be auto, webgl, or cpu.' };
          }
          setRenderer(next);
          setReloadNonce((n) => n + 1);
          return { ok: true, message: `Switched ${s.app.label} renderer to ${next}.` };
        }
        case 'switch_lab': {
          const rawSlug = typeof params.slug === 'string' ? params.slug.trim() : '';
          const target =
            CRAFT_APP_BY_SLUG[rawSlug as CraftSuiteSlug] ||
            CRAFT_APP_BY_CRAFT_SLUG[rawSlug as CraftEngineSlug] ||
            CRAFT_APP_BY_PAGE_ID[rawSlug as CraftSuitePageId];
          if (!target) {
            return { ok: false, message: `Unknown Craft Suite lab slug: ${rawSlug}` };
          }
          s.onSwitchLab?.(target.pageId);
          return { ok: true, message: `Switched Craft Suite to ${target.label}.` };
        }
        case 'close_lab':
          s.onClose?.();
          return { ok: true, message: `Closed ${s.app.label} lab.` };
        default:
          return { ok: false, message: `Unknown or unbridged Craft Suite command: ${command}` };
      }
    };

    const unregReader1 = registerPageStateReader(slugKey, reader);
    const unregHandler1 = registerPageCommandHandler(slugKey, handler);
    const unregReader2 = registerPageStateReader('craft_suite', reader);
    const unregHandler2 = registerPageCommandHandler('craft_suite', handler);

    return () => {
      unregHandler1();
      unregReader1();
      unregHandler2();
      unregReader2();
    };
  }, [app.slug]);

  const shouldMountIframe = status === 'ready' && (!isCompactViewport || forceMobileLab);

  useEffect(() => {
    bridgeClientRef.current?.dispose();
    bridgeClientRef.current = null;
    if (!shouldMountIframe) {
      setBridgeStatus('unavailable');
      return undefined;
    }
    let targetOrigin = '';
    try {
      targetOrigin = new URL(iframeUrl, window.location.href).origin;
    } catch {
      setBridgeStatus('fallback');
      return undefined;
    }
    setBridgeStatus('connecting');
    const client = createCraftBridgeClient({
      getIframe: () => iframeRef.current,
      targetOrigin,
      onReady: () => setBridgeStatus('ready'),
      onError: () => setBridgeStatus('fallback'),
      onExportCapture: (msg) => {
        const blob = new Blob([msg.buffer], {
          type: msg.mimeType || 'application/octet-stream',
        });
        downloadBlobSafe(blob, msg.name || `${app.craftSlug}-export`);
      },
    });
    bridgeClientRef.current = client;
    return () => {
      client.dispose();
      if (bridgeClientRef.current === client) {
        bridgeClientRef.current = null;
      }
    };
  }, [shouldMountIframe, iframeUrl, app.craftSlug, reloadNonce]);

  const handleSendViaBridge = useCallback(async (item: CraftHandoffItem) => {
    const client = bridgeClientRef.current;
    if (!client) return;
    setDeliveryState((prev) => ({ ...prev, [item.id]: 'sending' }));
    const res = await client.sendImportFile({
      name: item.name,
      mimeType: item.mimeType,
      file: item.file,
      text: item.text,
    });
    setDeliveryState((prev) => ({
      ...prev,
      [item.id]: res.ok ? 'sent' : 'fallback',
    }));
    if (
      !res.ok &&
      (res.reason === 'timeout' || res.reason === 'not_ready' || res.reason === 'disposed')
    ) {
      setBridgeStatus('fallback');
    }
  }, []);

  return (
    <div
      data-nl-craft-lab={app.slug}
      className="fixed inset-0 z-20 w-full h-[100dvh] overflow-hidden bg-[#111111] text-[#f5f1e8]"
    >
      <PageSkinBackdrop
        pageId={app.slug}
        variant="obsidian-studio"
        paused={shouldMountIframe}
      />

      {shouldMountIframe && (
        <iframe
          ref={iframeRef}
          key={`${app.craftSlug}-${renderer}-${reloadNonce}`}
          src={iframeUrl}
          title={`${app.label} — ${app.craftSlug} WASM`}
          className="relative z-10 w-full h-full border-0 block bg-[#1a1a1a]"
          allow="clipboard-read; clipboard-write; fullscreen; autoplay"
          sandbox="allow-scripts allow-same-origin allow-downloads allow-popups"
          referrerPolicy="no-referrer"
        />
      )}

      {status === 'ready' && isCompactViewport && !forceMobileLab && (
        <div className="relative z-10 w-full h-full flex items-center justify-center p-4 lg:p-6 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(4.5rem,calc(env(safe-area-inset-bottom,0px)+4.5rem))] overflow-y-auto overscroll-contain">
          <div className="w-full max-w-md border border-white/15 bg-[#161616]/92 sm:backdrop-blur-md p-5 lg:p-7 max-h-full overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#a3a3a3]">
                  NL CRAFT SUITE / WASM
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight text-white">
                  {app.label}
                  <span className="ms-2 text-sm font-normal text-[#b8b3a8]">
                    {app.labelAr}
                  </span>
                </h1>
              </div>
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/15 bg-white/5"
                style={{ color: app.accentHex }}
              >
                <Monitor size={18} />
              </span>
            </div>

            <div className="mt-5 space-y-2.5 text-sm leading-relaxed text-[#e5e1d8]">
              <p>
                This desktop-class WebAssembly workstation (~{app.approxSizeMb} MB) uses
                heavy GPU and memory budgets on mobile browsers.
              </p>
              <p className="text-xs text-[#b8b3a8]" dir="rtl">
                تطبيق {app.labelAr} يعمل بمحرك WebAssembly (~{app.approxSizeMb} ميجابايت)
                ومصمّم أساساً للشاشات الكبيرة. يمكنك تشغيله الآن على الهاتف بنقرة واحدة.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
              <button
                type="button"
                data-nl-action="craft.launchMobile"
                onClick={() => setForceMobileLab(true)}
                className="inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#111111] transition-transform duration-200 ease-out active:-translate-y-px cursor-pointer"
                style={{ backgroundColor: app.accentHex }}
              >
                <Monitor size={14} />
                <span>Launch Anyway / تشغيل الآن</span>
              </button>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center gap-2 border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-opacity duration-200 hover:bg-white/10 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Return Home / الرئيسية</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {status === 'checking' && (
        <div className="relative z-10 w-full h-full flex items-center justify-center p-4 lg:p-6 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(4.5rem,calc(env(safe-area-inset-bottom,0px)+4.5rem))] overflow-y-auto overscroll-contain">
          <div className="w-full max-w-md border border-white/15 bg-[#161616]/90 sm:backdrop-blur-md p-5 lg:p-7 max-h-full overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#a3a3a3]">
                  NL CRAFT SUITE / WASM
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight text-white">
                  {app.label}
                  <span className="ms-2 text-sm font-normal text-[#b8b3a8]">
                    {app.labelAr}
                  </span>
                </h1>
              </div>
              <span
                className="h-2.5 w-2.5 shrink-0"
                style={{ backgroundColor: app.accentHex }}
                aria-hidden="true"
              />
            </div>

            <div className="mt-6 flex items-center gap-3.5 text-sm text-[#e5e1d8]">
              <Loader2
                size={18}
                className="animate-spin shrink-0"
                style={{ color: app.accentHex }}
              />
              <div>
                <p className="font-medium">
                  Connecting to {app.craftSlug} WebAssembly engine...
                </p>
                <p className="mt-0.5 text-xs text-[#9ca3af]" dir="rtl">
                  جاري تهيئة محرك {app.labelAr} في المتصفح...
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 font-mono text-[11px] text-[#9ca3af]">
              <span>{app.craftRepo}</span>
              <span>~{app.approxSizeMb} MB</span>
            </div>
          </div>
        </div>
      )}

      {(status === 'not_synced' || status === 'unreachable') && (
        <div className="relative z-10 w-full h-full flex items-center justify-center p-4 lg:p-6 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(4.5rem,calc(env(safe-area-inset-bottom,0px)+4.5rem))] overflow-y-auto overscroll-contain">
          <div className="w-full max-w-lg border border-white/15 bg-[#161616]/92 sm:backdrop-blur-md p-5 lg:p-7 max-h-full overflow-y-auto shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#a3a3a3]">
                  NL CRAFT SUITE / {app.craftSlug.toUpperCase()}
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
                  {app.label} — {app.labelAr}
                </h1>
              </div>
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/15 bg-white/5"
                style={{ color: app.accentHex }}
              >
                <AlertTriangle size={18} />
              </span>
            </div>

            <div className="mt-5 space-y-3 text-sm leading-relaxed text-[#e5e1d8]">
              {status === 'not_synced' ? (
                <>
                  <p>
                    The <span className="font-mono text-white">{app.craftSlug}</span>{' '}
                    WebAssembly bundle has not been synced to{' '}
                    <span className="font-mono text-white">Nordinegb/nl-craft-suite</span>{' '}
                    yet. Run the GitHub Action{' '}
                    <span className="font-semibold text-white">Sync NL Craft Suite</span>{' '}
                    with <span className="font-mono text-white">app: {app.craftSlug}</span>{' '}
                    to publish it.
                  </p>
                  <p className="text-xs text-[#b8b3a8]" dir="rtl">
                    حزمة <span className="font-mono">{app.craftSlug}</span> جاهزة للمزامنة عبر
                    سير عمل GitHub Actions المسمى{' '}
                    <span className="font-semibold text-white">Sync NL Craft Suite</span>{' '}
                    باختيار <span className="font-mono">{app.craftSlug}</span> ليتم نشرها
                    تلقائياً في <span className="font-mono">Nordinegb/nl-craft-suite</span>.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Could not reach the NL Craft asset edge proxy for{' '}
                    <span className="font-mono text-white">{app.craftSlug}</span>. Verify
                    your network connection and retry.
                  </p>
                  <p className="text-xs text-[#b8b3a8]" dir="rtl">
                    تعذّر الاتصال بخادم أصول {app.labelAr} حالياً. تحقّق من الاتصال وأعد
                    المحاولة.
                  </p>
                </>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
              <button
                type="button"
                onClick={handleReload}
                className="inline-flex min-h-[44px] lg:min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#111111] transition-transform duration-200 ease-out active:-translate-y-px cursor-pointer"
                style={{ backgroundColor: app.accentHex }}
              >
                <RefreshCw size={14} />
                <span>Retry / إعادة المحاولة</span>
              </button>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] lg:min-h-[40px] items-center gap-2 border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-opacity duration-200 hover:bg-white/10 cursor-pointer"
                >
                  <ArrowLeft size={14} />
                  <span>Return Home / الرئيسية</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Floating Corner Control Pill (away from top-center NotchIsland & app top menu) */}
      <div
        role="toolbar"
        aria-label={`${app.label} engine controls`}
        className={`fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-3 ${
          isRtl ? 'left-3' : 'right-3'
        } z-40 flex items-center gap-1 border border-white/15 bg-[#111111]/88 px-1.5 py-1 sm:backdrop-blur-md shadow-lg`}
      >
        <button
          type="button"
          data-nl-action="craft.reload"
          onClick={handleReload}
          title="Reload Engine"
          aria-label={`Reload ${app.label} engine`}
          className="inline-flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center text-[#e5e1d8] transition-opacity duration-200 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <RefreshCw size={14} />
        </button>

        <button
          type="button"
          data-nl-action="craft.renderer"
          onClick={handleCycleRenderer}
          title={`Renderer: ${RENDERER_LABELS[renderer]} (click to switch Auto / WebGL2 / CPU)`}
          aria-label={`Switch renderer mode, current ${RENDERER_LABELS[renderer]}`}
          className="inline-flex h-11 lg:h-8 items-center gap-1.5 px-2 font-mono text-[11px] text-[#e5e1d8] transition-opacity duration-200 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          {renderer === 'cpu' ? <Cpu size={13} /> : <Monitor size={13} />}
          <span>{RENDERER_LABELS[renderer]}</span>
        </button>

        {onClose && (
          <button
            type="button"
            data-nl-action="craft.home"
            onClick={onClose}
            title="Back to Home"
            aria-label="Back to Home"
            className="inline-flex h-11 w-11 lg:h-8 lg:w-8 items-center justify-center text-[#e5e1d8] transition-opacity duration-200 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Home size={14} />
          </button>
        )}
      </div>

      <CraftHandoffTray
        appId={appId}
        accentHex={app.accentHex}
        items={handoffItems}
        isRtl={isRtl}
        bridgeStatus={bridgeStatus}
        itemDeliveryState={deliveryState}
        onSendViaBridge={handleSendViaBridge}
        onDismissItem={(id) => setHandoffItems((prev) => prev.filter((item) => item.id !== id))}
        onClearAll={() => setHandoffItems([])}
        onReturnToSource={onReturnToSource}
      />
    </div>
  );
};

export default CraftLabPage;

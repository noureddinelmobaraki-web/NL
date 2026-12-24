/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, Loader2 } from 'lucide-react';
import { useAppActions, useAppNavigation, type LiquidMode } from '../../context/AppContext';
import type { PageId } from '../../context/navigationController';
import {
  getNodeForPage,
  getTargetsForPayload,
  type MediaKind,
  type ResolveNodeOptions,
  type RouteCapabilityNode,
} from '../../core/routeCapabilityGraph';
import {
  stageHandoff,
  type HandoffChannel,
  type HandoffReturnTo,
} from '../../core/intentHandoffBus';
import { prefetchPage } from '../../core/predictivePrefetcher';
import { navigateWithTransition } from '../../core/transitionRouter';

export interface SendToPayloadDescriptor {
  readonly kind: MediaKind;
  readonly file?: File;
  readonly blob?: Blob;
  readonly url?: string;
  readonly text?: string;
  readonly filename?: string;
  readonly mimeType?: string;
  readonly title?: string;
  readonly prompt?: string;
  readonly lyrics?: string;
  readonly resolveFile?: () => Promise<File | null>;
}

export interface SendToToolMenuProps {
  readonly payload: SendToPayloadDescriptor;
  readonly label?: string;
  readonly isRtl?: boolean;
  readonly excludePages?: readonly PageId[];
  readonly className?: string;
  readonly buttonClassName?: string;
  readonly onSent?: (target: RouteCapabilityNode) => void;
}

function mapLiquidModeToResolveOption(
  mode: LiquidMode | undefined,
): ResolveNodeOptions['liquidGlassMode'] {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'sun') return 'albums';
  if (mode === 'video') return 'videos';
  return undefined;
}

function mapResolveModeToLiquidMode(
  mode: RouteCapabilityNode['liquidGlassMode'],
): LiquidMode | undefined {
  if (mode === 'books' || mode === 'audiobooks') return mode;
  if (mode === 'albums') return 'sun';
  if (mode === 'videos') return 'video';
  return undefined;
}

function resolveChannelForTarget(target: RouteCapabilityNode): HandoffChannel {
  if (target.isCraftSuite) {
    if (target.page === 'designLab') return 'designImage';
    if (target.page === 'audioLab') return 'audioLab';
    return 'craftSuite';
  }
  switch (target.page) {
    case 'bgRe':
      return 'bgRe';
    case 'sub':
      return 'sub';
    case 'aiVideo':
      return 'aiVideo';
    case 'aiImages':
      return 'aiImages';
    case 'photoLab':
      return 'photoLab';
    case 'aiStyleLab':
      return 'aiStyleLab';
    case 'voiceCloning':
      return 'voiceCloning';
    case 'vocalRemover':
      return 'vocalRemover';
    case 'aiMusic':
      return 'aiMusic';
    case 'txtToAudio':
      return 'txtToAudio';
    case 'converter':
      return 'converter';
    default:
      return target.page;
  }
}

export const SendToToolMenu: React.FC<SendToToolMenuProps> = ({
  payload,
  label,
  isRtl = true,
  excludePages,
  className = '',
  buttonClassName = '',
  onSent,
}) => {
  const { activePage, liquidGlassMode, artTab } = useAppNavigation();
  const { navigateTo, openLiquidGlass, openArt, openMusicBattle } = useAppActions();
  const [open, setOpen] = useState(false);
  const [busyTargetId, setBusyTargetId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const sourceNode = useMemo(
    () =>
      getNodeForPage(activePage, {
        liquidGlassMode: mapLiquidModeToResolveOption(liquidGlassMode),
      }),
    [activePage, liquidGlassMode],
  );

  const targets = useMemo(() => {
    const raw = getTargetsForPayload(payload.kind, sourceNode?.id).filter(
      (node) => node.page !== 'virtual',
    );
    if (!excludePages || excludePages.length === 0) return raw;
    const excluded = new Set<string>(excludePages);
    return raw.filter((node) => !excluded.has(node.page));
  }, [payload.kind, sourceNode?.id, excludePages]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (targets.length === 0) return null;

  const handleSelectTarget = async (target: RouteCapabilityNode) => {
    if (busyTargetId || target.page === 'virtual') return;
    const targetPage: PageId = target.page;
    setBusyTargetId(target.id);
    try {
      let resolvedFile: File | undefined = payload.file;
      if (!resolvedFile && payload.resolveFile) {
        const fetched = await payload.resolveFile();
        if (fetched) resolvedFile = fetched;
      }
      if (!resolvedFile && payload.blob) {
        resolvedFile = new File(
          [payload.blob],
          payload.filename || `nl_handoff_${Date.now()}`,
          { type: payload.mimeType || payload.blob.type || 'application/octet-stream' },
        );
      }

      const returnTo: HandoffReturnTo = {
        page: activePage,
        liquidGlassMode,
        artTab,
        label: isRtl ? sourceNode?.titleAr : sourceNode?.titleEn,
      };

      const channel = resolveChannelForTarget(target);
      const stagedBlob = resolvedFile ?? payload.blob;

      if (channel === 'aiVideo') {
        const isAudio = payload.kind === 'audio';
        stageHandoff(
          'aiVideo',
          {
            file: isAudio ? undefined : resolvedFile,
            imageUrl: isAudio ? undefined : payload.url,
            drivingAudioBlob: isAudio ? stagedBlob : undefined,
            drivingAudioUrl: isAudio ? payload.url : undefined,
            prompt: payload.prompt,
            targetMode: isAudio ? 'lipsync' : 'i2v',
            sourceStudio: activePage,
          },
          {
            kind: payload.kind,
            blob: stagedBlob,
            blobName: resolvedFile?.name || payload.filename,
            sourcePage: activePage,
            returnTo,
          },
        );
      } else if (channel === 'designImage') {
        stageHandoff(
          'designImage',
          {
            src: payload.url || '',
            name: payload.filename || payload.title || 'design_asset.png',
            file: resolvedFile,
          },
          {
            kind: 'image',
            blob: stagedBlob,
            blobName: resolvedFile?.name || payload.filename,
            sourcePage: activePage,
            returnTo,
          },
        );
      } else if (channel === 'craftSuite') {
        stageHandoff(
          'craftSuite',
          {
            targetAppId: targetPage,
            file: resolvedFile,
            src: payload.url,
            text: payload.text,
            name: payload.filename || payload.title || `handoff_${targetPage}`,
            mimeType: payload.mimeType || resolvedFile?.type,
            source: activePage,
          },
          {
            kind: payload.kind,
            blob: stagedBlob,
            blobName: resolvedFile?.name || payload.filename,
            sourcePage: activePage,
            returnTo,
          },
        );
      } else {
        stageHandoff(
          channel,
          {
            file: resolvedFile,
            url: payload.url,
            text: payload.text,
            lyrics: payload.lyrics || '',
            stem: payload.title || payload.filename || 'handoff',
            title: payload.title,
            name: payload.filename || payload.title,
            source: activePage,
          },
          {
            kind: payload.kind,
            blob: stagedBlob,
            blobName: resolvedFile?.name || payload.filename,
            sourcePage: activePage,
            returnTo,
          },
        );
      }

      setOpen(false);
      onSent?.(target);

      void navigateWithTransition(
        () => {
          if (targetPage === 'liquidGlass') {
            openLiquidGlass(mapResolveModeToLiquidMode(target.liquidGlassMode));
          } else if (targetPage === 'art') {
            openArt(artTab);
          } else if (targetPage === 'musicBattle') {
            openMusicBattle();
          } else {
            navigateTo(targetPage, target.cinemaTab);
          }
        },
        { targetRoute: target.id },
      );
    } finally {
      setBusyTargetId(null);
    }
  };

  return (
    <div ref={rootRef} className={`relative inline-flex ${className}`}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={
          buttonClassName ||
          'inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-white/15 bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition cursor-pointer'
        }
      >
        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        <span>{label || (isRtl ? 'أرسل إلى...' : 'Send to...')}</span>
        <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          dir={isRtl ? 'rtl' : 'ltr'}
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-full mb-2 ${
            isRtl ? 'right-0' : 'left-0'
          } z-50 w-56 max-h-64 overflow-y-auto rounded-xl border border-white/15 bg-[#121216]/95 sm:backdrop-blur-md p-1.5 shadow-2xl`}
        >
          {targets.map((target) => {
            const isBusy = busyTargetId === target.id;
            return (
              <button
                key={target.id}
                type="button"
                role="menuitem"
                disabled={Boolean(busyTargetId)}
                onPointerEnter={() => {
                  if (target.page !== 'virtual') {
                    prefetchPage(target.page, { trigger: 'pointerenter' });
                  }
                }}
                onTouchStart={() => {
                  if (target.page !== 'virtual') {
                    prefetchPage(target.page, { trigger: 'touchstart' });
                  }
                }}
                onClick={() => void handleSelectTarget(target)}
                className="w-full flex items-center justify-between gap-2 min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white/90 hover:bg-white/10 transition text-start cursor-pointer disabled:opacity-50"
              >
                <span className="truncate">{isRtl ? target.titleAr : target.titleEn}</span>
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-65" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

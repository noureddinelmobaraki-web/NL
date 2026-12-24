import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, RotateCw, X } from 'lucide-react';
import { ThemeSongPicker } from '../account/components/ThemeSongPicker';
import type { ThemeSongMeta } from '../account/themeSongTypes';
import { RoomArtifactCard } from './components/RoomArtifactCard';
import { ROOM_SONG_PREVIEW_ID } from './components/editor/DirectNoteAndAudioBodies';
import type { RoomDraftPayload } from './components/RoomDirectEditor';

const RoomFocusOverlay = lazy(() =>
  import('./components/RoomFocusOverlay').then((m) => ({ default: m.RoomFocusOverlay })),
);
const RoomDirectEditor = lazy(() =>
  import('./components/RoomDirectEditor').then((m) => ({ default: m.RoomDirectEditor })),
);
const RoomCatalogPickerOverlay = lazy(() =>
  import('./components/editor/RoomCatalogPickerOverlay').then((m) => ({
    default: m.RoomCatalogPickerOverlay,
  })),
);
import { RoomRadialDock } from './components/RoomRadialDock';
import { RoomTorch } from './components/RoomTorch';
import {
  useRoomAudioPlayer,
  type RoomAudioPlayerState,
} from './hooks/useRoomAudioPlayer';
import { useRoomItems } from './hooks/useRoomItems';
import { useRoomVirtualWall } from './hooks/useRoomVirtualWall';
import { fetchRoomYouTubeMeta } from './services/roomService';
import type {
  RoomItem,
  RoomItemStyle,
  RoomItemType,
  RoomSongMeta,
  RoomYouTubeMeta,
} from './types/roomTypes';
import '@fontsource/patrick-hand/400.css';
import '@fontsource/comic-neue/400.css';
import '@fontsource/comic-neue/700.css';
import '@fontsource/share-tech-mono/400.css';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import './styles/room-wall.css';
import './styles/room-artifacts.css';
import './styles/room-frames-expanded.css';
import { audioManager } from '../../audio/audioManager';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';

export interface RoomPageProps {
  onClose?: () => void;
}

function useRoomToast() {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, durationMs = 3200) => {
    setToastMsg(message);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      timerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { toastMsg, showToast };
}

function RoomWavyFilterSvg() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: 'absolute', pointerEvents: 'none' }}
    >
      <defs>
        <filter id="nlRoomWavy">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves="2"
            seed="5"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.2"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

function useRoomLights() {
  const [lightsOn, setLightsOn] = useState<boolean>(true);

  const toggleLights = useCallback(() => {
    setLightsOn((prev) => !prev);
  }, []);

  return { lightsOn, toggleLights };
}

function useRoomSongSelection(audioPlayer: RoomAudioPlayerState) {
  const [isSongPickerOpen, setIsSongPickerOpen] = useState(false);
  const [pickedSong, setPickedSong] = useState<RoomSongMeta | null>(null);
  const editorStyleRef = useRef<RoomItemStyle | undefined>('cassette');

  const stopPreviewIfActive = useCallback(() => {
    if (audioPlayer.playingItemId === ROOM_SONG_PREVIEW_ID) {
      audioPlayer.stopPlayback();
    }
  }, [audioPlayer]);

  const resetSongSelection = useCallback(() => {
    stopPreviewIfActive();
    setIsSongPickerOpen(false);
    setPickedSong(null);
  }, [stopPreviewIfActive]);

  const handleStyleChange = useCallback((style: RoomItemStyle | undefined) => {
    editorStyleRef.current = style;
  }, []);

  const handleSongPicked = useCallback(
    (song: ThemeSongMeta) => {
      const meta: RoomSongMeta = {
        source: song.source,
        id: song.id,
        title: song.title,
        artist: song.artist,
        url: song.url,
        coverUrl: song.coverUrl,
      };
      setPickedSong(meta);
      setIsSongPickerOpen(false);
      audioPlayer.stopPlayback();
      audioPlayer.togglePlay({
        id: ROOM_SONG_PREVIEW_ID,
        type: 'song',
        style: editorStyleRef.current ?? 'cassette',
        title: meta.title,
        artist: meta.artist,
        songMeta: meta,
        mediaUrls: [],
        posterUrl: meta.coverUrl,
        hfPaths: [],
        createdAt: '',
      });
    },
    [audioPlayer],
  );

  return {
    isSongPickerOpen,
    setIsSongPickerOpen,
    pickedSong,
    resetSongSelection,
    handleStyleChange,
    handleSongPicked,
  };
}

export default function RoomPage({ onClose }: RoomPageProps) {
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.editorialSerif.id, GOOGLE_FONT_PRESETS.editorialSerif.href);
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.vt323.id, GOOGLE_FONT_PRESETS.vt323.href);
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.scheherazade.id, GOOGLE_FONT_PRESETS.scheherazade.href);
  }, []);

  const {
    items,
    isSubmitting,
    lastFailedPin,
    loadNextPage,
    pinItem,
    retryLastFailedPin,
    clearLastFailedPin,
    reportItem,
    updateSignature,
    deleteItem,
  } = useRoomItems();

  const { lightsOn, toggleLights: handleToggleLights } = useRoomLights();
  const [dockOpen, setDockOpen] = useState<boolean>(false);
  const [creatingType, setCreatingType] = useState<RoomItemType | null>(null);
  const [catalogPickerOpen, setCatalogPickerOpen] = useState<boolean>(false);
  const [focusedItem, setFocusedItem] = useState<RoomItem | null>(null);

  const shadowCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bloomCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const { toastMsg, showToast } = useRoomToast();
  const audioPlayer = useRoomAudioPlayer();
  const {
    isSongPickerOpen,
    setIsSongPickerOpen,
    pickedSong,
    resetSongSelection,
    handleStyleChange,
    handleSongPicked,
  } = useRoomSongSelection(audioPlayer);

  const handleNearContentBottom = useCallback(() => {
    void loadNextPage();
  }, [loadNextPage]);

  const {
    wallTotalHeight,
    visibleItems,
    visibleTorches,
    litTorchCount,
    reportItemHeight,
  } = useRoomVirtualWall({
    items,
    lightsOn,
    shadowCanvasRef,
    bloomCanvasRef,
    onNearContentBottom: handleNearContentBottom,
  });

  const handleUnlitAbyssClick = useCallback(() => {
    showToast('Abyss torches ignite automatically as memories reach that depth.');
  }, [showToast]);

  const handleSelectCreateType = useCallback(
    (type: RoomItemType) => {
      resetSongSelection();
      setDockOpen(false);
      setCatalogPickerOpen(false);
      setCreatingType(type);
    },
    [resetSongSelection],
  );

  const handleOpenCatalogPicker = useCallback(() => {
    resetSongSelection();
    setDockOpen(false);
    setCreatingType(null);
    setCatalogPickerOpen(true);
  }, [resetSongSelection]);

  const handleCloseEditor = useCallback(() => {
    resetSongSelection();
    setCreatingType(null);
  }, [resetSongSelection]);

  const handleResolveYouTube = useCallback(
    async (videoId: string): Promise<RoomYouTubeMeta | null> => {
      try {
        return await fetchRoomYouTubeMeta(videoId);
      } catch {
        return null;
      }
    },
    [],
  );

  const roomRef = useRef({
    lightsOn,
    dockOpen,
    creatingType,
    catalogPickerOpen,
    focusedItem,
    items,
    audioPlayer,
    handleToggleLights,
    handleSelectCreateType,
    handleOpenCatalogPicker,
    handleCloseEditor,
    setIsSongPickerOpen,
  });
  roomRef.current = {
    lightsOn,
    dockOpen,
    creatingType,
    catalogPickerOpen,
    focusedItem,
    items,
    audioPlayer,
    handleToggleLights,
    handleSelectCreateType,
    handleOpenCatalogPicker,
    handleCloseEditor,
    setIsSongPickerOpen,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('room', () => {
      const s = roomRef.current;
      return {
        lightsOn: s.lightsOn,
        dockOpen: s.dockOpen,
        creatingType: s.creatingType,
        catalogPickerOpen: s.catalogPickerOpen,
        focusedItemId: s.focusedItem?.id ?? null,
        itemsCount: s.items.length,
        playingItemId: s.audioPlayer.playingItemId,
      };
    });

    const unregisterHandler = registerPageCommandHandler('room', (command, params = {}) => {
      const s = roomRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Room wall state read.',
            data: {
              lightsOn: s.lightsOn,
              dockOpen: s.dockOpen,
              creatingType: s.creatingType,
              itemsCount: s.items.length,
              focusedItemId: s.focusedItem?.id ?? null,
              playingItemId: s.audioPlayer.playingItemId,
            },
          };
        case 'admin_delete':
        case 'admin_signature_edit':
          return {
            ok: false,
            message: 'This room admin action is forbidden during voice control.',
            data: { forbidden: true },
          };
        case 'set_lights': {
          const want = typeof params.on === 'boolean' ? params.on : !s.lightsOn;
          if (want !== s.lightsOn) s.handleToggleLights();
          return { ok: true, message: `Room lights turned ${want ? 'on' : 'off'}.` };
        }
        case 'toggle_dock': {
          const want = typeof params.open === 'boolean' ? params.open : !s.dockOpen;
          setDockOpen(want);
          return { ok: true, message: `Room dock ${want ? 'opened' : 'closed'}.` };
        }
        case 'open_creator': {
          const type = String(params.type || '') as RoomItemType;
          if (type === 'voice' && audioManager.hasActiveSuppressor('call_session_active')) {
            return {
              ok: false,
              message: 'Voice recording is unavailable while a voice call is active.',
            };
          }
          s.handleSelectCreateType(type);
          return { ok: true, message: `Opened room creator for ${type}.` };
        }
        case 'catalog_picker': {
          if (params.action === 'close') {
            setCatalogPickerOpen(false);
            return { ok: true, message: 'Closed catalog picker.' };
          }
          s.handleOpenCatalogPicker();
          return { ok: true, message: 'Opened room catalog picker.' };
        }
        case 'open_song_picker':
          s.setIsSongPickerOpen(true);
          return { ok: true, message: 'Opened room song picker.' };
        case 'focus_item': {
          const id = String(params.itemId || '');
          const found = s.items.find((it) => it.id === id);
          if (!found) return { ok: false, message: 'Room item not found.' };
          setFocusedItem(found);
          return { ok: true, message: `Focused room item ${id}.` };
        }
        case 'audio_control': {
          if (params.action === 'stop') s.audioPlayer.stopPlayback();
          return { ok: true, message: 'Updated room audio.' };
        }
        case 'close_overlay':
          if (s.focusedItem) setFocusedItem(null);
          else if (s.catalogPickerOpen) setCatalogPickerOpen(false);
          else if (s.creatingType) s.handleCloseEditor();
          else setDockOpen(false);
          return { ok: true, message: 'Closed room overlay.' };
        default:
          return { ok: false, message: `Unknown room command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const handleCommitDraft = useCallback(
    (draft: RoomDraftPayload, files: File[]) => {
      resetSongSelection();
      setCreatingType(null);
      setCatalogPickerOpen(false);
      showToast('Pinned! Saving to cloud...');
      void pinItem(draft, files)
        .then(() => {
          showToast('Saved permanently to the Eternal Wall.');
        })
        .catch((err) => {
          showToast(
            err instanceof Error ? err.message : 'Failed to pin memory.',
            9500,
          );
        });
    },
    [pinItem, resetSongSelection, showToast],
  );

  const handleRetryFailedPin = useCallback(() => {
    showToast('Retrying cloud save...');
    void retryLastFailedPin()
      .then((created) => {
        if (created) {
          showToast('Saved permanently to the Eternal Wall.');
        }
      })
      .catch((err) => {
        showToast(
          err instanceof Error ? err.message : 'Failed to pin memory.',
          9500,
        );
      });
  }, [retryLastFailedPin, showToast]);

  const handleReportItem = useCallback(
    async (itemId: string, reason: string) => {
      try {
        await reportItem(itemId, reason);
        showToast('Report submitted.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to submit report.');
      }
    },
    [reportItem, showToast],
  );

  const handleAdminUpdateSignature = useCallback(
    async (itemId: string, signature: string) => {
      try {
        const updated = await updateSignature(itemId, signature);
        setFocusedItem((prev) => (prev?.id === updated.id ? updated : prev));
        showToast('Signature updated.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update signature.');
      }
    },
    [updateSignature, showToast],
  );

  const handleAdminDeleteItem = useCallback(
    async (itemId: string) => {
      const target = items.find((it) => it.id === itemId);
      if (!target) return;
      try {
        await deleteItem(target);
        setFocusedItem((prev) => (prev?.id === itemId ? null : prev));
        showToast('Memory deleted from wall.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to delete memory.');
      }
    },
    [deleteItem, items, showToast],
  );

  const hasOverlayOpen = Boolean(creatingType || catalogPickerOpen || focusedItem);
  const rootClasses = [
    'nl-room-root',
    lightsOn ? 'lamp-on' : '',
    hasOverlayOpen ? 'overlay-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={rootClasses} data-lit-torches={litTorchCount}>
      <RoomWavyFilterSvg />

      <canvas id="nlRoomShadowCanvas" ref={shadowCanvasRef} aria-hidden="true" />
      <canvas id="nlRoomBloomCanvas" ref={bloomCanvasRef} aria-hidden="true" />

      {onClose && (
        <button
          type="button"
          className="nl-room-back-btn"
          aria-label="Exit Room"
          onClick={onClose}
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
      )}

      {(toastMsg || lastFailedPin) && (
        <div className="nl-room-toast" role="status" aria-live="polite">
          <span>{toastMsg || lastFailedPin?.error}</span>
          {lastFailedPin && !isSubmitting && (
            <>
              <button
                type="button"
                className="nl-toast-retry-btn"
                onClick={handleRetryFailedPin}
              >
                <RotateCw size={12} />
                <span>Retry</span>
              </button>
              <button
                type="button"
                className="nl-toast-retry-btn"
                aria-label="Dismiss"
                onClick={clearLastFailedPin}
                style={{ padding: '4px 6px' }}
              >
                <X size={12} />
              </button>
            </>
          )}
        </div>
      )}

      <main
        className="nl-room-stage"
        style={{ height: `${wallTotalHeight}px` }}
      >
        {visibleTorches.map((torch) => (
          <RoomTorch
            key={torch.index}
            torch={torch}
            lightsOn={lightsOn}
            onToggleLights={handleToggleLights}
            onUnlitAbyssClick={handleUnlitAbyssClick}
          />
        ))}

        {visibleItems.map((entry) => (
          <RoomArtifactCard
            key={entry.item.clientSeed || entry.item.id}
            entry={entry}
            audioControl={audioPlayer.wallControl}
            onSelect={setFocusedItem}
            onMeasureHeight={reportItemHeight}
          />
        ))}
      </main>

      <RoomRadialDock
        isOpen={dockOpen}
        onToggleOpen={() => setDockOpen((prev) => !prev)}
        onSelectType={handleSelectCreateType}
        onOpenCatalogPicker={handleOpenCatalogPicker}
      />

      <Suspense fallback={null}>
        {focusedItem && (
          <RoomFocusOverlay
            item={focusedItem}
            audioPlayer={audioPlayer}
            onClose={() => setFocusedItem(null)}
            onReport={handleReportItem}
            onAdminUpdateSignature={handleAdminUpdateSignature}
            onAdminDelete={handleAdminDeleteItem}
          />
        )}

        {creatingType && (
          <RoomDirectEditor
            activeType={creatingType}
            selectedSong={pickedSong}
            audioPlayer={audioPlayer}
            songPickerOpen={isSongPickerOpen}
            isCommitting={isSubmitting}
            onClose={handleCloseEditor}
            onOpenSongPicker={() => setIsSongPickerOpen(true)}
            onClearSelectedSong={resetSongSelection}
            onStyleChange={handleStyleChange}
            onResolveYouTube={handleResolveYouTube}
            onCommit={handleCommitDraft}
          />
        )}

        {catalogPickerOpen && (
          <RoomCatalogPickerOverlay
            open={catalogPickerOpen}
            isCommitting={isSubmitting}
            onClose={() => setCatalogPickerOpen(false)}
            onCommit={handleCommitDraft}
          />
        )}
      </Suspense>

      <ThemeSongPicker
        open={isSongPickerOpen}
        mode="select"
        onClose={() => setIsSongPickerOpen(false)}
        onSelectSong={handleSongPicked}
      />
    </div>
  );
}

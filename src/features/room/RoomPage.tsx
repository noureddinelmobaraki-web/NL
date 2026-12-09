import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ThemeSongPicker } from '../account/components/ThemeSongPicker';
import type { ThemeSongMeta } from '../account/themeSongTypes';
import { RoomArtifactCard } from './components/RoomArtifactCard';
import { ROOM_SONG_PREVIEW_ID } from './components/editor/DirectNoteAndAudioBodies';
import {
  RoomDirectEditor,
  type RoomDraftPayload,
} from './components/RoomDirectEditor';
import { RoomFocusOverlay } from './components/RoomFocusOverlay';
import { RoomManifestoModal } from './components/RoomManifestoModal';
import { RoomRadialDock } from './components/RoomRadialDock';
import { RoomTorch } from './components/RoomTorch';
import { RoomWallClock } from './components/RoomWallClock';
import { ROOM_MANIFESTO_SEEN_KEY } from './constants/roomConfig';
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
import './styles/room-wall.css';
import './styles/room-artifacts.css';

export interface RoomPageProps {
  onClose?: () => void;
}

function useRoomToast() {
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      timerRef.current = null;
    }, 3200);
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

function useRoomLightsAndManifesto() {
  const [lightsOn, setLightsOn] = useState<boolean>(true);
  const [manifestoOpen, setManifestoOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return !window.localStorage.getItem(ROOM_MANIFESTO_SEEN_KEY);
    } catch {
      return false;
    }
  });

  const dismissManifesto = useCallback((ignite: boolean) => {
    setLightsOn(ignite);
    setManifestoOpen(false);
    try {
      window.localStorage.setItem(ROOM_MANIFESTO_SEEN_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleLights = useCallback(() => {
    setLightsOn((prev) => !prev);
  }, []);

  return { lightsOn, manifestoOpen, dismissManifesto, toggleLights };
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
  const {
    items,
    isSubmitting,
    loadNextPage,
    pinItem,
    reportItem,
    updateSignature,
    deleteItem,
  } = useRoomItems();

  const { lightsOn, manifestoOpen, dismissManifesto, toggleLights: handleToggleLights } =
    useRoomLightsAndManifesto();
  const [dockOpen, setDockOpen] = useState<boolean>(false);
  const [creatingType, setCreatingType] = useState<RoomItemType | null>(null);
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
      setCreatingType(type);
    },
    [resetSongSelection],
  );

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

  const handleCommitDraft = useCallback(
    async (draft: RoomDraftPayload, files: File[]) => {
      try {
        await pinItem(draft, files);
        resetSongSelection();
        setCreatingType(null);
        showToast('Pinned to the Eternal Wall.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to pin memory.');
      }
    },
    [pinItem, resetSongSelection, showToast],
  );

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

  const hasOverlayOpen = Boolean(creatingType || focusedItem || manifestoOpen);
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

      {toastMsg && (
        <div className="nl-room-toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}

      <main
        className="nl-room-stage"
        style={{ height: `${wallTotalHeight}px` }}
      >
        <RoomWallClock />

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
            key={entry.item.id}
            entry={entry}
            audioPlayer={audioPlayer}
            onSelect={setFocusedItem}
          />
        ))}
      </main>

      <RoomRadialDock
        isOpen={dockOpen}
        onToggleOpen={() => setDockOpen((prev) => !prev)}
        onSelectType={handleSelectCreateType}
      />

      <RoomManifestoModal
        open={manifestoOpen}
        onEnterDark={() => dismissManifesto(false)}
        onEnterLit={() => dismissManifesto(true)}
      />

      <RoomFocusOverlay
        item={focusedItem}
        audioPlayer={audioPlayer}
        onClose={() => setFocusedItem(null)}
        onReport={handleReportItem}
        onAdminUpdateSignature={handleAdminUpdateSignature}
        onAdminDelete={handleAdminDeleteItem}
      />

      <RoomDirectEditor
        activeType={creatingType}
        selectedSong={pickedSong}
        audioPlayer={audioPlayer}
        songPickerOpen={isSongPickerOpen}
        isCommitting={isSubmitting}
        onClose={handleCloseEditor}
        onOpenSongPicker={() => setIsSongPickerOpen(true)}
        onStyleChange={handleStyleChange}
        onResolveYouTube={handleResolveYouTube}
        onCommit={handleCommitDraft}
      />

      <ThemeSongPicker
        open={isSongPickerOpen}
        mode="select"
        onClose={() => setIsSongPickerOpen(false)}
        onSelectSong={handleSongPicked}
      />
    </div>
  );
}

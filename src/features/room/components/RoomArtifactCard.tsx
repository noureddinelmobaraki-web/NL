import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { Loader2 } from 'lucide-react';
import type { RoomWallAudioControl } from '../hooks/useRoomAudioPlayer';
import type { RoomItem, RoomLayoutEntry } from '../types/roomTypes';
import { AudioArtifact } from './artifacts/AudioArtifact';
import { CatalogPosterArtifact } from './artifacts/CatalogPosterArtifact';
import { CollectorCardArtifact } from './artifacts/CollectorCardArtifact';
import { FlowersSignature } from './artifacts/FlowersSignature';
import { NoteArtifact } from './artifacts/NoteArtifact';
import { PhotoArtifact } from './artifacts/PhotoArtifact';
import { VideoArtifact } from './artifacts/VideoArtifact';

export interface RoomArtifactCardProps {
  entry: RoomLayoutEntry;
  audioControl: RoomWallAudioControl;
  onSelect: (item: RoomItem) => void;
  onMeasureHeight?: (id: string, height: number) => void;
}

const AUDIO_HOVER_INTENT_MS = 220;

const TAPE_OR_HARDWARE_STYLES = new Set<string>([
  'washi_tape',
  'deckle_washi',
  'cyanotype_print',
  'botanical_taped',
  'museum_mat',
  'broadcast_mic',
  'condenser_tag',
  'patchbay_plate',
  'broadcast_pvm',
]);

export const RoomArtifactCard = memo(function RoomArtifactCard({
  entry,
  audioControl,
  onSelect,
  onMeasureHeight,
}: RoomArtifactCardProps) {
  const { item } = entry;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const usesTapeOrHardwareMount = Boolean(
    item.style && TAPE_OR_HARDWARE_STYLES.has(item.style),
  );
  const isAudioType =
    item.type === 'audio' || item.type === 'voice' || item.type === 'song';
  const hasHiddenSoundtrack =
    (item.type === 'photo' || item.type === 'photos') &&
    Boolean(item.songMeta?.url?.trim());
  const hasHoverAudio = isAudioType || hasHiddenSoundtrack;

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || !onMeasureHeight) return;

    const measureKey = item.clientSeed || item.id;
    const report = (rawHeight: number) => {
      const h = Math.ceil(rawHeight);
      if (h > 40) {
        onMeasureHeight(measureKey, h);
      }
    };

    // Use unrotated offsetHeight to avoid inflated height from CSS rotate(--tilt)
    if (el.offsetHeight > 40) {
      report(el.offsetHeight);
    }

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i += 1) {
        const rectH = entries[i].contentRect.height;
        if (rectH > 40) {
          report(rectH);
        }
      }
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [item.clientSeed, item.id, onMeasureHeight]);

  const cardStyle = {
    left: `${entry.x}px`,
    top: `${entry.y}px`,
    width: `${entry.w}px`,
    '--tilt': `${entry.tiltDeg}deg`,
    '--pin-color': entry.pinColor,
    '--cx': entry.cx,
    '--cy': entry.cy,
    '--sx': entry.sx,
    '--sy': entry.sy,
    '--sb': entry.sb,
    '--pin-sx': entry.pinSx,
    '--pin-sy': entry.pinSy,
    '--cass-scale': entry.cassScale,
  } as CSSProperties;

  const isPlaying = audioControl.playingItemId === item.id;

  const handleAudioMouseEnter = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
    }
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      audioControl.startHoverPreview(item);
    }, AUDIO_HOVER_INTENT_MS);
  };

  const handleAudioMouseLeave = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    audioControl.stopHoverPreview(item.id);
  };

  const handleSelectCard = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (hasHiddenSoundtrack) {
      audioControl.playItem(item);
    }
    onSelect(item);
  };

  const renderArtifact = () => {
    switch (item.type) {
      case 'note':
        return <NoteArtifact item={item} />;
      case 'photo':
      case 'photos':
        return <PhotoArtifact item={item} />;
      case 'card':
        return <CollectorCardArtifact item={item} />;
      case 'voice':
      case 'audio':
      case 'song':
        return (
          <AudioArtifact
            item={item}
            isFocus={false}
            isPlaying={isPlaying}
            isMuted={audioControl.isMuted}
            progress={0}
            currentTimeText="0:00"
            onTogglePlay={audioControl.togglePlay}
            onSetMuted={audioControl.setMuted}
          />
        );
      case 'video':
      case 'youtube':
        return <VideoArtifact item={item} />;
      case 'movie':
      case 'series':
      case 'anime':
      case 'manga':
      case 'art':
        return <CatalogPosterArtifact item={item} isFocus={false} />;
    }
  };

  return (
    <div
      ref={cardRef}
      className="nl-wall-item-wrap"
      style={cardStyle}
      role="button"
      tabIndex={0}
      aria-label={item.title || item.caption || `${item.type} memory`}
      onClick={handleSelectCard}
      onMouseEnter={hasHoverAudio ? handleAudioMouseEnter : undefined}
      onMouseLeave={hasHoverAudio ? handleAudioMouseLeave : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleSelectCard();
        }
      }}
    >
      <div className="nl-wall-item-inner">
        {!usesTapeOrHardwareMount && <div className="nl-pushpin" aria-hidden="true" />}
        {item.isPendingUpload && (
          <div
            className="nl-wall-sync-pill"
            title="Saving to cloud..."
            aria-label="Saving to cloud"
          >
            <Loader2 className="nl-spin" size={14} />
          </div>
        )}
        {renderArtifact()}
        <FlowersSignature signature={item.signature} seed={item.clientSeed || item.id} />
      </div>
    </div>
  );
});

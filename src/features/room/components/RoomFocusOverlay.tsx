import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Pause,
  Play,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthSessionOptional } from '../../../context/AuthContext';
import type { RoomAudioPlayerState } from '../hooks/useRoomAudioPlayer';
import type { RoomItem } from '../types/roomTypes';
import { SendToToolMenu, type SendToPayloadDescriptor } from '../../sendTo/SendToToolMenu';
import { AudioArtifact } from './artifacts/AudioArtifact';
import { CatalogPosterArtifact } from './artifacts/CatalogPosterArtifact';
import { CollectorCardArtifact } from './artifacts/CollectorCardArtifact';
import { FlowersSignature } from './artifacts/FlowersSignature';
import { NoteArtifact } from './artifacts/NoteArtifact';
import { PhotoArtifact } from './artifacts/PhotoArtifact';
import { VideoArtifact } from './artifacts/VideoArtifact';

export interface RoomFocusOverlayProps {
  item: RoomItem | null;
  audioPlayer: RoomAudioPlayerState;
  onClose: () => void;
  onReport?: (itemId: string, reason: string) => Promise<void> | void;
  onAdminUpdateSignature?: (itemId: string, signature: string) => Promise<void> | void;
  onAdminDelete?: (itemId: string) => Promise<void> | void;
}

const decodedPhotoCache = new Map<string, HTMLImageElement>();
const MAX_DECODED_CACHE = 120;

function preloadAndDecodePhotoUrls(urls: readonly string[]): void {
  if (typeof Image === 'undefined') return;
  for (let i = 0; i < urls.length; i += 1) {
    const raw = urls[i]?.trim();
    if (!raw || decodedPhotoCache.has(raw)) continue;
    if (decodedPhotoCache.size >= MAX_DECODED_CACHE) {
      const oldestKey = decodedPhotoCache.keys().next().value;
      if (oldestKey) decodedPhotoCache.delete(oldestKey);
    }
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = raw;
    decodedPhotoCache.set(raw, img);
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  }
}

function FocusedArtifactContent({
  item,
  slideIndex,
  audioPlayer,
  onClose,
}: {
  item: RoomItem;
  slideIndex: number;
  audioPlayer: RoomAudioPlayerState;
  onClose: () => void;
}) {
  const isPlaying = audioPlayer.playingItemId === item.id;
  switch (item.type) {
    case 'note':
      return <NoteArtifact item={item} isFocus />;
    case 'photo':
    case 'photos':
      return <PhotoArtifact item={item} isFocus activeSlideIndex={slideIndex} />;
    case 'card':
      return <CollectorCardArtifact item={item} />;
    case 'voice':
    case 'audio':
    case 'song':
      return (
        <AudioArtifact
          item={item}
          isFocus={true}
          isPlaying={isPlaying}
          isMuted={audioPlayer.isMuted}
          progress={isPlaying ? audioPlayer.progress : 0}
          currentTimeText={isPlaying ? audioPlayer.currentTimeText : '0:00'}
          onTogglePlay={audioPlayer.togglePlay}
          onSetMuted={audioPlayer.setMuted}
        />
      );
    case 'video':
    case 'youtube':
      return <VideoArtifact item={item} isFocus />;
    case 'movie':
    case 'series':
    case 'anime':
    case 'manga':
    case 'art':
      return <CatalogPosterArtifact item={item} isFocus onNavigate={onClose} />;
  }
}

interface FocusActionBarProps {
  item: RoomItem;
  slideIndex: number;
  slideCount: number;
  isPhotoFocus: boolean;
  hasHiddenSoundtrack: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  userIsAdmin: boolean;
  sigDraft: string;
  busy: boolean;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleReport: () => void;
  onSigChange: (val: string) => void;
  onSaveName: () => void;
  onDelete: () => void;
}

function buildRoomSendToPayload(
  item: RoomItem,
  slideIndex: number,
): SendToPayloadDescriptor | null {
  switch (item.type) {
    case 'photo':
    case 'photos': {
      const validUrls = item.mediaUrls.filter((u) => Boolean(u && u.trim()));
      const url = validUrls[slideIndex] || validUrls[0] || item.posterUrl;
      if (!url) return null;
      return {
        kind: 'image',
        url,
        title: item.title || item.caption || 'Room photo',
        filename: `room_${item.id}.jpg`,
      };
    }
    case 'card': {
      const url = item.mediaUrls[0] || item.posterUrl;
      if (!url) return null;
      return {
        kind: 'image',
        url,
        title: item.title || 'Collector card',
        filename: `room_${item.id}.png`,
      };
    }
    case 'video': {
      const url = item.mediaUrls[0];
      if (!url) return null;
      return {
        kind: 'video',
        url,
        title: item.title || 'Room video',
        filename: `room_${item.id}.mp4`,
      };
    }
    case 'voice':
    case 'audio':
    case 'song': {
      const url = item.songMeta?.url || item.mediaUrls[0];
      if (!url) return null;
      return {
        kind: 'audio',
        url,
        title: item.songMeta?.title || item.title || 'Room audio',
        filename: `room_${item.id}.mp3`,
      };
    }
    case 'note': {
      const text = (item.body || item.caption || item.title || '').trim();
      if (!text) return null;
      return {
        kind: 'text',
        text,
        title: item.title || 'Room note',
      };
    }
    case 'art':
    case 'movie':
    case 'series':
    case 'anime':
    case 'manga': {
      const url =
        item.catalogMeta?.backdropUrl ||
        item.catalogMeta?.posterUrl ||
        item.posterUrl;
      if (!url) return null;
      return {
        kind: 'image',
        url,
        title: item.catalogMeta?.title || item.title || 'Room poster',
        filename: `room_${item.id}.jpg`,
      };
    }
    case 'youtube':
    default:
      return null;
  }
}

function FocusActionBar({
  item,
  slideIndex,
  slideCount,
  isPhotoFocus,
  hasHiddenSoundtrack,
  isPlaying,
  isMuted,
  userIsAdmin,
  sigDraft,
  busy,
  onTogglePlay,
  onToggleMute,
  onToggleReport,
  onSigChange,
  onSaveName,
  onDelete,
}: FocusActionBarProps) {
  const isPhotosStack = item.type === 'photos' && slideCount > 1;
  const isAudioItem =
    item.type === 'audio' || item.type === 'voice' || item.type === 'song';
  const sendToPayload = item.isPendingUpload
    ? null
    : buildRoomSendToPayload(item, slideIndex);

  return (
    <div
      className={`nl-floating-bar ${isPhotoFocus ? 'nl-photo-focus-bar' : ''}`}
      onClick={(e) => e.stopPropagation()}
    >
      {isPhotosStack && (
        <span className="nl-lightbox-counter" aria-live="polite">
          {slideIndex + 1} / {slideCount}
        </span>
      )}

      {hasHiddenSoundtrack && (
        <>
          <button
            type="button"
            className="nl-bar-pill nl-soundtrack-icon-pill is-accent"
            aria-label={isPlaying ? 'Pause soundtrack' : 'Play soundtrack'}
            onClick={onTogglePlay}
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            className="nl-bar-pill nl-soundtrack-icon-pill"
            aria-label={isMuted ? 'Unmute soundtrack' : 'Mute soundtrack'}
            onClick={onToggleMute}
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </>
      )}

      {isAudioItem && (
        <button type="button" className="nl-bar-pill is-accent" onClick={onTogglePlay}>
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>
      )}

      {item.isPendingUpload ? (
        <span className="nl-bar-pill" aria-live="polite">
          <span>Saving to cloud...</span>
        </span>
      ) : (
        <>
          {sendToPayload && (
            <SendToToolMenu
              payload={sendToPayload}
              isRtl={false}
              excludePages={['room']}
              buttonClassName="nl-bar-pill"
            />
          )}

          {!userIsAdmin && (
            <button type="button" className="nl-bar-pill" onClick={onToggleReport}>
              <Flag size={16} />
              <span>Report</span>
            </button>
          )}

          {userIsAdmin && (
            <div className="nl-admin-inline-group">
              <input
                type="text"
                className="nl-admin-sig-input"
                value={sigDraft}
                maxLength={48}
                placeholder="Signature..."
                aria-label="Edit signature"
                onChange={(e) => onSigChange(e.target.value)}
              />
              <button type="button" className="nl-bar-pill is-accent" disabled={busy} onClick={onSaveName}>
                <span>Edit Name</span>
              </button>
              <button type="button" className="nl-bar-pill is-danger" disabled={busy} onClick={onDelete}>
                <Trash2 size={16} />
                <span>Delete</span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export const RoomFocusOverlay = memo(function RoomFocusOverlay({
  item,
  audioPlayer,
  onClose,
  onReport,
  onAdminUpdateSignature,
  onAdminDelete,
}: RoomFocusOverlayProps) {
  const auth = useAuthSessionOptional();
  const userIsAdmin = isAdmin(auth?.user?.email);

  const [slideIndex, setSlideIndex] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [sigDraft, setSigDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const audioPlayerRef = useRef(audioPlayer);
  audioPlayerRef.current = audioPlayer;

  const validPhotoUrls =
    item && (item.type === 'photo' || item.type === 'photos')
      ? item.mediaUrls.filter((u) => Boolean(u && u.trim()))
      : [];
  const slideCount = validPhotoUrls.length;
  const isPhotoFocus = Boolean(item && (item.type === 'photo' || item.type === 'photos'));
  const isPhotosStack = Boolean(item && item.type === 'photos' && slideCount > 1);
  const hasHiddenSoundtrack = Boolean(
    isPhotoFocus && item?.songMeta?.url?.trim(),
  );

  useEffect(() => {
    setSlideIndex(0);
    setReportOpen(false);
    setReportReason('');
    setSigDraft(item?.signature ?? '');
    setBusy(false);
  }, [item]);

  // Eagerly preload and decode all images in a photo / photos stack for 0 ms swaps
  useEffect(() => {
    if (!item || (item.type !== 'photo' && item.type !== 'photos')) return;
    preloadAndDecodePhotoUrls(item.mediaUrls);
  }, [item]);

  // Auto-play hidden photo soundtrack on open and stop cleanly on close/switch
  useEffect(() => {
    if (!item) return;
    const itemHasSoundtrack =
      (item.type === 'photo' || item.type === 'photos') &&
      Boolean(item.songMeta?.url?.trim());
    if (!itemHasSoundtrack) return;

    audioPlayerRef.current.playItem(item);
    const activeId = item.id;

    return () => {
      if (audioPlayerRef.current.playingItemId === activeId) {
        audioPlayerRef.current.stopPlayback();
      }
    };
  }, [item]);

  const handleClose = useCallback(() => {
    if (
      item &&
      (item.type === 'photo' || item.type === 'photos') &&
      item.songMeta?.url?.trim() &&
      audioPlayerRef.current.playingItemId === item.id
    ) {
      audioPlayerRef.current.stopPlayback();
    }
    onClose();
  }, [item, onClose]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      if (isPhotosStack && e.key === 'ArrowLeft') {
        e.preventDefault();
        setSlideIndex((prev) => Math.max(0, prev - 1));
      } else if (isPhotosStack && e.key === 'ArrowRight') {
        e.preventDefault();
        setSlideIndex((prev) => Math.min(slideCount - 1, prev + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, isPhotosStack, slideCount, handleClose]);

  if (!item) return null;

  const isPlaying = audioPlayer.playingItemId === item.id;
  const isCatalogType =
    item.type === 'movie' ||
    item.type === 'series' ||
    item.type === 'anime' ||
    item.type === 'manga' ||
    item.type === 'art';
  const isMediaWide = item.type === 'video' || item.type === 'youtube';

  const handleReportSubmit = async () => {
    const trimmed = reportReason.trim();
    if (!trimmed || !onReport) return;
    setBusy(true);
    try {
      await onReport(item.id, trimmed);
      setReportOpen(false);
      setReportReason('');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveName = async () => {
    if (!onAdminUpdateSignature) return;
    setBusy(true);
    try {
      await onAdminUpdateSignature(item.id, sigDraft.trim());
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!onAdminDelete) return;
    setBusy(true);
    try {
      await onAdminDelete(item.id);
      handleClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`nl-frameless-backdrop ${isPhotoFocus ? 'is-photo-lightbox' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Focused wall memory"
      onClick={handleClose}
    >
      <button
        type="button"
        className="nl-overlay-close-btn"
        aria-label="Close"
        onClick={(e) => {
          e.stopPropagation();
          handleClose();
        }}
      >
        <X size={18} />
      </button>

      {isPhotosStack && (
        <>
          <button
            type="button"
            className="nl-lightbox-nav-btn is-prev"
            aria-label="Previous photo"
            disabled={slideIndex <= 0}
            onClick={(e) => {
              e.stopPropagation();
              setSlideIndex((prev) => Math.max(0, prev - 1));
            }}
          >
            <ChevronLeft size={22} />
          </button>
          <button
            type="button"
            className="nl-lightbox-nav-btn is-next"
            aria-label="Next photo"
            disabled={slideIndex >= slideCount - 1}
            onClick={(e) => {
              e.stopPropagation();
              setSlideIndex((prev) => Math.min(slideCount - 1, prev + 1));
            }}
          >
            <ChevronRight size={22} />
          </button>
        </>
      )}

      <div
        className={`nl-frameless-stage nl-focus-stage ${isMediaWide ? 'is-media-wide' : ''} ${
          isCatalogType ? 'is-catalog-wide' : ''
        } ${isPhotoFocus ? 'nl-focus-photo-stage' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`nl-focus-object-shell ${isPhotoFocus ? 'is-photo-focus' : ''}`}>
          <FocusedArtifactContent
            item={item}
            slideIndex={slideIndex}
            audioPlayer={audioPlayer}
            onClose={handleClose}
          />
          {!isCatalogType && (
            <FlowersSignature signature={item.signature} seed={item.id} />
          )}
        </div>

        {!isPhotoFocus && (
          <FocusActionBar
            item={item}
            slideIndex={slideIndex}
            slideCount={slideCount}
            isPhotoFocus={false}
            hasHiddenSoundtrack={false}
            isPlaying={isPlaying}
            isMuted={audioPlayer.isMuted}
            userIsAdmin={userIsAdmin}
            sigDraft={sigDraft}
            busy={busy}
            onTogglePlay={() => audioPlayer.togglePlay(item)}
            onToggleMute={() => audioPlayer.setMuted(!audioPlayer.isMuted)}
            onToggleReport={() => setReportOpen((prev) => !prev)}
            onSigChange={setSigDraft}
            onSaveName={() => void handleSaveName()}
            onDelete={() => void handleDelete()}
          />
        )}

        {!userIsAdmin && reportOpen && (
          <div className={`nl-floating-bar ${isPhotoFocus ? 'nl-photo-report-bar' : ''}`}>
            <input
              type="text"
              className="nl-admin-sig-input"
              value={reportReason}
              maxLength={160}
              placeholder="Reason for report..."
              aria-label="Report reason"
              onChange={(e) => setReportReason(e.target.value)}
            />
            <button
              type="button"
              className="nl-bar-pill is-danger"
              disabled={busy || !reportReason.trim()}
              onClick={() => void handleReportSubmit()}
            >
              <Flag size={16} />
              <span>Report</span>
            </button>
          </div>
        )}
      </div>

      {isPhotoFocus && (
        <FocusActionBar
          item={item}
          slideIndex={slideIndex}
          slideCount={slideCount}
          isPhotoFocus={true}
          hasHiddenSoundtrack={hasHiddenSoundtrack}
          isPlaying={isPlaying}
          isMuted={audioPlayer.isMuted}
          userIsAdmin={userIsAdmin}
          sigDraft={sigDraft}
          busy={busy}
          onTogglePlay={() => audioPlayer.togglePlay(item)}
          onToggleMute={() => audioPlayer.setMuted(!audioPlayer.isMuted)}
          onToggleReport={() => setReportOpen((prev) => !prev)}
          onSigChange={setSigDraft}
          onSaveName={() => void handleSaveName()}
          onDelete={() => void handleDelete()}
        />
      )}
    </div>
  );
});

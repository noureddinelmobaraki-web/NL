import { memo, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthOptional } from '../../../context/AuthContext';
import type { RoomAudioPlayerState } from '../hooks/useRoomAudioPlayer';
import type { RoomItem } from '../types/roomTypes';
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
  isPlaying: boolean;
  userIsAdmin: boolean;
  sigDraft: string;
  busy: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onToggleReport: () => void;
  onSigChange: (val: string) => void;
  onSaveName: () => void;
  onDelete: () => void;
}

function FocusActionBar({
  item,
  slideIndex,
  isPlaying,
  userIsAdmin,
  sigDraft,
  busy,
  onPrev,
  onNext,
  onTogglePlay,
  onToggleReport,
  onSigChange,
  onSaveName,
  onDelete,
}: FocusActionBarProps) {
  const isPhotosStack = item.type === 'photos' && item.mediaUrls.length > 1;
  const isAudioItem =
    item.type === 'audio' || item.type === 'voice' || item.type === 'song';

  return (
    <div className="nl-floating-bar">
      {isPhotosStack && (
        <>
          <button type="button" className="nl-bar-pill" disabled={slideIndex <= 0} onClick={onPrev}>
            <ChevronLeft size={16} />
            <span>Prev</span>
          </button>
          <button
            type="button"
            className="nl-bar-pill"
            disabled={slideIndex >= item.mediaUrls.length - 1}
            onClick={onNext}
          >
            <span>Next</span>
            <ChevronRight size={16} />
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
  const auth = useAuthOptional();
  const userIsAdmin = isAdmin(auth?.user?.email);

  const [slideIndex, setSlideIndex] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [sigDraft, setSigDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSlideIndex(0);
    setReportOpen(false);
    setReportReason('');
    setSigDraft(item?.signature ?? '');
    setBusy(false);
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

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
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="nl-frameless-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Focused wall memory"
      onClick={onClose}
    >
      <button type="button" className="nl-overlay-close-btn" aria-label="Close" onClick={onClose}>
        <X size={18} />
      </button>

      <div
        className={`nl-frameless-stage nl-focus-stage ${isMediaWide ? 'is-media-wide' : ''} ${
          isCatalogType ? 'is-catalog-wide' : ''
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="nl-focus-object-shell">
          <FocusedArtifactContent
            item={item}
            slideIndex={slideIndex}
            audioPlayer={audioPlayer}
            onClose={onClose}
          />
          {!isCatalogType && (
            <FlowersSignature signature={item.signature} seed={item.id} />
          )}
        </div>

        <FocusActionBar
          item={item}
          slideIndex={slideIndex}
          isPlaying={isPlaying}
          userIsAdmin={userIsAdmin}
          sigDraft={sigDraft}
          busy={busy}
          onPrev={() => setSlideIndex((prev) => Math.max(0, prev - 1))}
          onNext={() => setSlideIndex((prev) => Math.min(item.mediaUrls.length - 1, prev + 1))}
          onTogglePlay={() => audioPlayer.togglePlay(item)}
          onToggleReport={() => setReportOpen((prev) => !prev)}
          onSigChange={setSigDraft}
          onSaveName={() => void handleSaveName()}
          onDelete={() => void handleDelete()}
        />

        {!userIsAdmin && reportOpen && (
          <div className="nl-floating-bar">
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
    </div>
  );
});

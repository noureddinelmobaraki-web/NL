import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Pin, X } from 'lucide-react';
import type { RoomAudioPlayerState } from '../hooks/useRoomAudioPlayer';
import {
  formatVoiceDuration,
  useVoiceRecorder,
  type VoiceRecorderState,
} from '../hooks/useVoiceRecorder';
import type {
  RoomCatalogMeta,
  RoomItemStyle,
  RoomItemType,
  RoomSongMeta,
  RoomYouTubeMeta,
} from '../types/roomTypes';
import { FlowersSignature } from './artifacts/FlowersSignature';
import {
  DirectArtifactBody,
  getDefaultStyleForType,
  getStyleChoicesForType,
  type DirectEditorFormState,
} from './editor/DirectArtifactBodies';

export interface RoomDraftPayload {
  type: RoomItemType;
  style?: RoomItemStyle;
  title?: string;
  subtitle?: string;
  badge?: string;
  body?: string;
  caption?: string;
  artist?: string;
  duration?: string;
  posterUrl?: string;
  aspectRatio?: number;
  isHidden?: boolean;
  catalogMeta?: RoomCatalogMeta;
  youtubeId?: string;
  youtubeMeta?: RoomYouTubeMeta;
  songMeta?: RoomSongMeta;
  signature?: string;
}

export interface RoomDirectEditorProps {
  activeType: RoomItemType | null;
  selectedSong?: RoomSongMeta | null;
  resolvedYouTube?: RoomYouTubeMeta | null;
  audioPlayer?: RoomAudioPlayerState;
  songPickerOpen?: boolean;
  isCommitting?: boolean;
  onClose: () => void;
  onOpenSongPicker?: () => void;
  onClearSelectedSong?: () => void;
  onStyleChange?: (style: RoomItemStyle | undefined) => void;
  onResolveYouTube?: (videoId: string) => Promise<RoomYouTubeMeta | null> | void;
  onCommit: (draft: RoomDraftPayload, files: File[]) => Promise<void> | void;
}

export function extractYouTubeVideoId(raw: string): string {
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/,
  );
  return match?.[1] ?? '';
}

function createInitialForm(type: RoomItemType): DirectEditorFormState {
  return {
    type,
    style: getDefaultStyleForType(type),
    title: '',
    subtitle: '',
    badge: '',
    body: '',
    caption: '',
    artist: '',
    youtubeUrl: '',
    youtubeId: '',
    youtubeMeta: null,
    songMeta: null,
    previewUrls: [],
    files: [],
  };
}

function isDraftReady(
  activeType: RoomItemType,
  form: DirectEditorFormState,
  voiceRecorder: VoiceRecorderState,
  busy: boolean,
): boolean {
  if (busy) return false;
  switch (activeType) {
    case 'note':
      return Boolean(form.title.trim() || form.body.trim());
    case 'photo':
    case 'photos':
    case 'audio':
    case 'video':
      return form.files.length > 0;
    case 'card':
      return Boolean(form.title.trim() || form.body.trim() || form.files.length > 0);
    case 'voice':
      return Boolean(voiceRecorder.recordedFile) && !voiceRecorder.isRecording;
    case 'song':
      return Boolean(form.songMeta?.url);
    case 'youtube':
      return Boolean(form.youtubeId);
    default:
      return false;
  }
}

function buildDraftPayload(
  activeType: RoomItemType,
  form: DirectEditorFormState,
  voiceRecorder: VoiceRecorderState,
  signature: string,
): RoomDraftPayload {
  return {
    type: activeType,
    style: form.style,
    title: form.title.trim() || undefined,
    subtitle: form.subtitle.trim() || undefined,
    badge: form.badge.trim() || undefined,
    body: form.body.trim() || undefined,
    caption: form.caption.trim() || undefined,
    artist: form.artist.trim() || undefined,
    duration:
      activeType === 'voice' && voiceRecorder.elapsedSeconds > 0
        ? formatVoiceDuration(voiceRecorder.elapsedSeconds)
        : undefined,
    youtubeId: form.youtubeId || undefined,
    youtubeMeta: form.youtubeMeta ?? undefined,
    songMeta: form.songMeta ?? undefined,
    signature: signature.trim() || undefined,
  };
}

export const RoomDirectEditor = memo(function RoomDirectEditor({
  activeType,
  selectedSong = null,
  resolvedYouTube = null,
  audioPlayer,
  songPickerOpen = false,
  isCommitting = false,
  onClose,
  onOpenSongPicker,
  onClearSelectedSong,
  onStyleChange,
  onResolveYouTube,
  onCommit,
}: RoomDirectEditorProps) {
  const [form, setForm] = useState<DirectEditorFormState>(() =>
    createInitialForm(activeType ?? 'note'),
  );
  const [signature, setSignature] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const previewUrlsRef = useRef<string[]>([]);
  const voiceRecorder = useVoiceRecorder();
  const clearVoiceRef = useRef(voiceRecorder.clearRecording);
  clearVoiceRef.current = voiceRecorder.clearRecording;

  const revokePreviews = useCallback(() => {
    for (let i = 0; i < previewUrlsRef.current.length; i += 1) {
      URL.revokeObjectURL(previewUrlsRef.current[i]);
    }
    previewUrlsRef.current = [];
  }, []);

  useEffect(() => {
    if (!activeType) return;
    revokePreviews();
    clearVoiceRef.current();
    setForm(createInitialForm(activeType));
    setSignature('');
    setSubmitting(false);
  }, [activeType, revokePreviews]);

  useEffect(() => {
    onStyleChange?.(form.style);
  }, [form.style, onStyleChange]);

  useEffect(() => {
    if (!activeType) return;
    if (!selectedSong) {
      if (activeType === 'photo' || activeType === 'photos') {
        setForm((prev) => (prev.songMeta ? { ...prev, songMeta: null } : prev));
      }
      return;
    }
    if (activeType === 'photo' || activeType === 'photos') {
      setForm((prev) => ({
        ...prev,
        songMeta: selectedSong,
      }));
      return;
    }
    if (activeType === 'song') {
      setForm((prev) => ({
        ...prev,
        songMeta: selectedSong,
        title: selectedSong.title,
        artist: selectedSong.artist || '',
      }));
    }
  }, [activeType, selectedSong]);

  useEffect(() => {
    if (!resolvedYouTube) return;
    setForm((prev) => ({
      ...prev,
      youtubeMeta: resolvedYouTube,
      title: prev.title || resolvedYouTube.title || '',
    }));
  }, [resolvedYouTube]);

  useEffect(() => {
    return () => revokePreviews();
  }, [revokePreviews]);

  useEffect(() => {
    if (!activeType || songPickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeType, songPickerOpen, onClose]);

  if (!activeType) return null;

  const styleChoices = getStyleChoicesForType(activeType);
  const busy = isCommitting || submitting;
  const canCommit = isDraftReady(activeType, form, voiceRecorder, busy);
  const isWideEditor = activeType === 'video' || activeType === 'youtube';

  const handlePatch = (patch: Partial<DirectEditorFormState>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const handleClearSong = () => {
    setForm((prev) => ({ ...prev, songMeta: null }));
    onClearSelectedSong?.();
  };

  const handlePickFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const maxCount = activeType === 'photos' ? 6 : 1;
    const chosen = Array.from(list).slice(0, maxCount);
    revokePreviews();
    const nextUrls = chosen.map((file) => URL.createObjectURL(file));
    previewUrlsRef.current = nextUrls;
    setForm((prev) => ({ ...prev, files: chosen, previewUrls: nextUrls }));
  };

  const handleYouTubeUrlChange = (raw: string) => {
    const id = extractYouTubeVideoId(raw);
    setForm((prev) => ({
      ...prev,
      youtubeUrl: raw,
      youtubeId: id,
      youtubeMeta: id ? prev.youtubeMeta : null,
    }));
    if (id && onResolveYouTube) {
      void Promise.resolve(onResolveYouTube(id)).then((meta) => {
        if (!meta) return;
        setForm((prev) =>
          prev.youtubeId === id
            ? { ...prev, youtubeMeta: meta, title: prev.title || meta.title || '' }
            : prev,
        );
      });
    }
  };

  const handleSubmit = async () => {
    if (!canCommit) return;
    setSubmitting(true);
    try {
      const filesToSend =
        activeType === 'voice' && voiceRecorder.recordedFile
          ? [voiceRecorder.recordedFile]
          : form.files;

      await onCommit(
        buildDraftPayload(activeType, form, voiceRecorder, signature),
        filesToSend,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="nl-frameless-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Create ${activeType}`}
      onClick={onClose}
    >
      <button type="button" className="nl-overlay-close-btn" aria-label="Close" onClick={onClose}>
        <X size={18} />
      </button>

      <div
        className={`nl-frameless-stage ${isWideEditor ? 'is-editor-media-wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {styleChoices.length > 0 && (
          <div className="nl-floating-bar nl-style-picker" role="listbox" aria-label="Frame styles">
            {styleChoices.map((choice) => (
              <button
                key={choice.value}
                type="button"
                role="option"
                aria-selected={form.style === choice.value}
                className={`nl-bar-pill ${form.style === choice.value ? 'is-accent' : ''}`}
                onClick={() => handlePatch({ style: choice.value })}
              >
                {choice.label}
              </button>
            ))}
          </div>
        )}

        <DirectArtifactBody
          form={form}
          voiceRecorder={voiceRecorder}
          audioPlayer={audioPlayer}
          onPatch={handlePatch}
          onPickFiles={handlePickFiles}
          onYouTubeUrlChange={handleYouTubeUrlChange}
          onOpenSongPicker={onOpenSongPicker}
          onClearSong={handleClearSong}
        />

        <FlowersSignature editable signature={signature} seed={activeType} onChange={setSignature} />

        <div className="nl-floating-bar">
          <button type="button" className="nl-bar-pill" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="nl-bar-pill is-accent"
            disabled={!canCommit}
            onClick={() => void handleSubmit()}
          >
            {busy ? <Loader2 size={16} className="nl-spin" /> : <Pin size={16} />}
            <span>{busy ? 'Pinning...' : 'Pin to Wall'}</span>
          </button>
        </div>
      </div>
    </div>
  );
});

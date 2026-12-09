import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Headphones,
  Mic,
  Music,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import type { RoomAudioPlayerState } from '../../hooks/useRoomAudioPlayer';
import { formatVoiceDuration, type VoiceRecorderState } from '../../hooks/useVoiceRecorder';
import type { AudioPlayerStyle, NoteStyle, RoomItem } from '../../types/roomTypes';
import { AudioArtifact } from '../artifacts/AudioArtifact';
import type { DirectEditorFormState } from './DirectArtifactBodies';

export function DirectNoteBody({
  form,
  onPatch,
}: {
  form: DirectEditorFormState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
}) {
  const noteStyle: NoteStyle =
    form.style === 'pink' || form.style === 'parchment' ? form.style : 'curled';
  return (
    <div className={`note-page-${noteStyle} nl-editor-note-shell`} dir="auto">
      {noteStyle === 'curled' && <div className="margin-line" aria-hidden="true" />}
      <input
        type="text"
        className="nl-direct-input note-title"
        value={form.title}
        maxLength={90}
        placeholder="Note title (optional)..."
        aria-label="Note title"
        onChange={(e) => onPatch({ title: e.target.value })}
      />
      <textarea
        className="nl-direct-textarea note-body"
        rows={6}
        value={form.body}
        maxLength={1400}
        placeholder="Write directly on the paper..."
        aria-label="Note body"
        onChange={(e) => onPatch({ body: e.target.value })}
      />
    </div>
  );
}

export function DirectCardBody({
  form,
  onPatch,
  onPickFiles,
}: {
  form: DirectEditorFormState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onPickFiles: (files: FileList | null) => void;
}) {
  const artUrl = form.previewUrls[0];
  return (
    <div className="collector-card nl-editor-card-shell" dir="auto">
      <span className="collector-screw tl" aria-hidden="true" />
      <span className="collector-screw tr" aria-hidden="true" />
      <span className="collector-screw bl" aria-hidden="true" />
      <span className="collector-screw br" aria-hidden="true" />

      <div className="collector-header">
        <input
          type="text"
          className="nl-direct-input collector-title"
          value={form.title}
          maxLength={80}
          placeholder="Collector Card Title..."
          aria-label="Card title"
          onChange={(e) => onPatch({ title: e.target.value })}
        />
        <input
          type="text"
          className="nl-direct-input collector-badge"
          value={form.badge}
          maxLength={32}
          placeholder="EDITION · BADGE"
          aria-label="Card badge"
          onChange={(e) => onPatch({ badge: e.target.value })}
        />
      </div>

      <div className="collector-art">
        <label className="nl-upload-click-overlay collector-art-upload">
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => onPickFiles(e.target.files)}
          />
          {artUrl ? (
            <img src={artUrl} alt="Card art preview" className="collector-art-img" />
          ) : (
            <span className="nl-upload-hint">
              <Award size={22} strokeWidth={1.9} />
              <span>Click to choose card image</span>
            </span>
          )}
        </label>
      </div>

      <div className="collector-textbox">
        <input
          type="text"
          className="nl-direct-input collector-subtitle"
          value={form.subtitle}
          maxLength={80}
          placeholder="Subtitle (optional)..."
          aria-label="Card subtitle"
          onChange={(e) => onPatch({ subtitle: e.target.value })}
        />
        <textarea
          className="nl-direct-textarea collector-body"
          rows={3}
          value={form.body}
          maxLength={420}
          placeholder="Card inscription..."
          aria-label="Card description"
          onChange={(e) => onPatch({ body: e.target.value })}
        />
      </div>
    </div>
  );
}

export const ROOM_SONG_PREVIEW_ID = '__room_song_preview__';

function VoiceRecorderControlBar({
  voiceRecorder,
}: {
  voiceRecorder: VoiceRecorderState;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);

  useEffect(() => {
    setPreviewPlaying(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, [voiceRecorder.previewUrl]);

  const toggleVoicePreview = () => {
    if (!voiceRecorder.previewUrl) return;
    if (!audioRef.current) {
      const a = new Audio(voiceRecorder.previewUrl);
      a.addEventListener('ended', () => setPreviewPlaying(false));
      audioRef.current = a;
    }
    if (previewPlaying) {
      audioRef.current.pause();
      setPreviewPlaying(false);
    } else {
      void audioRef.current.play().then(() => setPreviewPlaying(true)).catch(() => {});
    }
  };

  return (
    <div className="nl-floating-bar voice-rec-bar">
      {!voiceRecorder.isRecording && !voiceRecorder.recordedFile && (
        <button
          type="button"
          className="nl-bar-pill is-danger"
          onClick={() => void voiceRecorder.startRecording()}
        >
          <Mic size={18} />
          <span>Start Recording</span>
        </button>
      )}

      {voiceRecorder.isRecording && (
        <button
          type="button"
          className="nl-bar-pill is-accent"
          onClick={voiceRecorder.stopRecording}
        >
          <Square size={16} />
          <span>Stop · {formatVoiceDuration(voiceRecorder.elapsedSeconds)}</span>
        </button>
      )}

      {!voiceRecorder.isRecording && voiceRecorder.recordedFile && (
        <>
          <button
            type="button"
            className="nl-bar-pill is-accent"
            onClick={toggleVoicePreview}
          >
            {previewPlaying ? <Pause size={16} /> : <Play size={16} />}
            <span>{previewPlaying ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            className="nl-bar-pill"
            onClick={() => void voiceRecorder.startRecording()}
          >
            <RotateCcw size={16} />
            <span>Re-record</span>
          </button>
        </>
      )}

      {voiceRecorder.error && (
        <span className="nl-voice-err">{voiceRecorder.error}</span>
      )}
    </div>
  );
}

export function DirectAudioBody({
  form,
  voiceRecorder,
  audioPlayer,
  onPatch,
  onPickFiles,
  onOpenSongPicker,
}: {
  form: DirectEditorFormState;
  voiceRecorder: VoiceRecorderState;
  audioPlayer?: RoomAudioPlayerState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onPickFiles: (files: FileList | null) => void;
  onOpenSongPicker?: () => void;
}) {
  const audioStyle: AudioPlayerStyle =
    form.style === 'vinyl' ||
    form.style === 'glass' ||
    form.style === 'cassette' ||
    form.style === 'voice_card'
      ? form.style
      : form.type === 'voice'
        ? 'voice_card'
        : 'cassette';

  const activeMediaUrl =
    form.type === 'voice'
      ? voiceRecorder.previewUrl || ''
      : form.type === 'audio'
        ? form.previewUrls[0] || ''
        : form.songMeta?.url || '';

  const previewItem: RoomItem = {
    id: ROOM_SONG_PREVIEW_ID,
    type: form.type,
    style: audioStyle,
    title:
      form.title ||
      form.songMeta?.title ||
      (form.type === 'voice'
        ? 'Voice Note'
        : form.type === 'song'
          ? 'Select a Site Song'
          : form.files[0]?.name || 'Audio Track'),
    artist:
      form.artist ||
      form.songMeta?.artist ||
      (form.type === 'voice'
        ? formatVoiceDuration(voiceRecorder.elapsedSeconds)
        : 'NL Audio'),
    duration:
      form.type === 'voice' && voiceRecorder.elapsedSeconds > 0
        ? formatVoiceDuration(voiceRecorder.elapsedSeconds)
        : undefined,
    songMeta: form.songMeta ?? undefined,
    mediaUrls: activeMediaUrl ? [activeMediaUrl] : [],
    posterUrl: form.songMeta?.coverUrl,
    hfPaths: [],
    createdAt: '',
  };

  const isPlaying = audioPlayer?.playingItemId === ROOM_SONG_PREVIEW_ID;

  return (
    <div className="nl-editor-audio-stack">
      <div className="nl-editor-audio-shell">
        <AudioArtifact
          item={previewItem}
          isPlaying={isPlaying}
          isMuted={audioPlayer?.isMuted ?? false}
          progress={isPlaying ? audioPlayer?.progress ?? 0 : 0}
          currentTimeText={isPlaying ? audioPlayer?.currentTimeText ?? '0:00' : '0:00'}
          onTogglePlay={(item) => {
            if (activeMediaUrl) {
              audioPlayer?.togglePlay(item);
            }
          }}
          onSetMuted={(muted) => audioPlayer?.setMuted(muted)}
        />
      </div>

      {form.type === 'song' && (
        <div className="nl-floating-bar">
          <button
            type="button"
            className="nl-bar-pill is-accent"
            onClick={onOpenSongPicker}
          >
            <Music size={18} />
            <span>Choose from Site Songs</span>
          </button>
        </div>
      )}

      {form.type === 'audio' && (
        <div className="nl-editor-audio-inputs">
          <label className="nl-upload-click-overlay nl-audio-dropzone">
            <input
              type="file"
              accept=".mp3,.wav,.ogg,.m4a,audio/*"
              className="sr-only"
              onChange={(e) => onPickFiles(e.target.files)}
            />
            <span className="nl-upload-hint is-light">
              <Headphones size={22} strokeWidth={1.9} />
              <span>
                {form.files[0] ? form.files[0].name : 'Click to choose audio'}
              </span>
            </span>
          </label>
          <div className="nl-floating-bar nl-audio-meta-bar">
            <input
              type="text"
              className="nl-admin-sig-input"
              value={form.title}
              maxLength={80}
              placeholder="Track title..."
              aria-label="Audio title"
              onChange={(e) => onPatch({ title: e.target.value })}
            />
            <input
              type="text"
              className="nl-admin-sig-input"
              value={form.artist}
              maxLength={60}
              placeholder="Artist (optional)..."
              aria-label="Audio artist"
              onChange={(e) => onPatch({ artist: e.target.value })}
            />
          </div>
        </div>
      )}

      {form.type === 'voice' && (
        <>
          <div className="nl-floating-bar nl-audio-meta-bar">
            <input
              type="text"
              className="nl-admin-sig-input"
              value={form.title}
              maxLength={80}
              placeholder="Voice label (optional)..."
              aria-label="Voice title"
              onChange={(e) => onPatch({ title: e.target.value })}
            />
          </div>
          <VoiceRecorderControlBar voiceRecorder={voiceRecorder} />
        </>
      )}
    </div>
  );
}

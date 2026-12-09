import { Disc3, ImagePlus, Mic, Music, Square, Upload } from 'lucide-react';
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

      <input
        type="text"
        className="nl-direct-input collector-badge"
        value={form.badge}
        maxLength={32}
        placeholder="EDITION · BADGE"
        aria-label="Card badge"
        onChange={(e) => onPatch({ badge: e.target.value })}
      />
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
        className="nl-direct-input collector-subtitle"
        value={form.subtitle}
        maxLength={80}
        placeholder="Subtitle (optional)..."
        aria-label="Card subtitle"
        onChange={(e) => onPatch({ subtitle: e.target.value })}
      />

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
            <ImagePlus size={22} />
            <span>Click to add 4:3 card artwork</span>
          </span>
        )}
      </label>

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
  );
}

export const ROOM_SONG_PREVIEW_ID = '__room_song_preview__';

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

  if (form.type === 'song' && form.songMeta) {
    const previewItem: RoomItem = {
      id: ROOM_SONG_PREVIEW_ID,
      type: 'song',
      style: audioStyle,
      title: form.title || form.songMeta.title,
      artist: form.artist || form.songMeta.artist,
      songMeta: form.songMeta,
      mediaUrls: [],
      posterUrl: form.songMeta.coverUrl,
      hfPaths: [],
      createdAt: '',
    };
    const isPlaying = audioPlayer?.playingItemId === ROOM_SONG_PREVIEW_ID;

    return (
      <div className="nl-editor-audio-stack">
        <AudioArtifact
          item={previewItem}
          isPlaying={isPlaying}
          isMuted={audioPlayer?.isMuted ?? false}
          progress={isPlaying ? audioPlayer?.progress ?? 0 : 0}
          currentTimeText={isPlaying ? audioPlayer?.currentTimeText ?? '0:00' : '0:00'}
          onTogglePlay={(item) => audioPlayer?.togglePlay(item)}
          onSetMuted={(muted) => audioPlayer?.setMuted(muted)}
        />
        <div className="nl-floating-bar">
          <button
            type="button"
            className="nl-bar-pill"
            onClick={onOpenSongPicker}
          >
            <Music size={14} />
            <span>Change Song</span>
          </button>
        </div>
      </div>
    );
  }

  const shellClass =
    audioStyle === 'vinyl'
      ? 'vinyl-player-wrap nl-editor-audio-shell'
      : audioStyle === 'glass'
        ? 'glass-player-card nl-editor-audio-shell'
        : audioStyle === 'voice_card'
          ? 'voice-chat-card nl-editor-audio-shell'
          : 'cassette-card nl-editor-audio-shell';

  return (
    <div className="nl-editor-audio-stack">
      <div className={shellClass} dir="auto">
        <div className="nl-editor-audio-header">
          <Disc3 size={18} />
          <span>
            {form.type === 'voice'
              ? 'Voice Memory'
              : form.type === 'song'
                ? 'NL Song Card'
                : 'Audio Tape'}
          </span>
        </div>

        {form.type === 'song' ? (
          <div className="nl-editor-song-box">
            <div className="nl-editor-song-info">
              <div className="audio-track-title">
                No song selected yet
              </div>
            </div>
            <button
              type="button"
              className="nl-bar-pill is-accent"
              onClick={onOpenSongPicker}
            >
              <Music size={14} />
              <span>Choose Song</span>
            </button>
          </div>
        ) : (
          <>
            <input
              type="text"
              className="nl-direct-input nl-audio-title-input"
              value={form.title}
              maxLength={80}
              placeholder={form.type === 'voice' ? 'Voice label...' : 'Track title...'}
              aria-label="Audio title"
              onChange={(e) => onPatch({ title: e.target.value })}
            />
            {form.type === 'audio' && (
              <input
                type="text"
                className="nl-direct-input nl-audio-sub-input"
                value={form.artist}
                maxLength={60}
                placeholder="Artist / note (optional)..."
                aria-label="Audio artist"
                onChange={(e) => onPatch({ artist: e.target.value })}
              />
            )}
          </>
        )}

        {form.type === 'audio' && (
          <label className="nl-audio-file-btn">
            <input
              type="file"
              accept=".mp3,.wav,.ogg,.m4a,audio/*"
              className="sr-only"
              onChange={(e) => onPickFiles(e.target.files)}
            />
            <Upload size={14} />
            <span>
              {form.files[0] ? form.files[0].name : 'Choose .mp3 / .wav / .ogg / .m4a'}
            </span>
          </label>
        )}
      </div>

      {form.type === 'voice' && (
        <div className="nl-floating-bar voice-rec-bar">
          {!voiceRecorder.isRecording ? (
            <button
              type="button"
              className="nl-bar-pill is-danger"
              onClick={() => void voiceRecorder.startRecording()}
            >
              <Mic size={14} />
              <span>{voiceRecorder.recordedFile ? 'Re-record' : 'Start Recording'}</span>
            </button>
          ) : (
            <button
              type="button"
              className="nl-bar-pill is-accent"
              onClick={voiceRecorder.stopRecording}
            >
              <Square size={13} />
              <span>Stop · {formatVoiceDuration(voiceRecorder.elapsedSeconds)}</span>
            </button>
          )}
          {voiceRecorder.previewUrl && !voiceRecorder.isRecording && (
            <audio
              src={voiceRecorder.previewUrl}
              controls
              className="voice-preview-audio"
            />
          )}
          {voiceRecorder.error && (
            <span className="nl-voice-err">{voiceRecorder.error}</span>
          )}
        </div>
      )}
    </div>
  );
}

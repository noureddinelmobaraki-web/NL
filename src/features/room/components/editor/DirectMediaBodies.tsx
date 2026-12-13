import {
  Clapperboard,
  ImagePlus,
  Images,
  Music,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import {
  PhotoFrameShell,
  resolvePhotoFrameStyle,
} from '../artifacts/PhotoArtifact';
import {
  resolveVideoFrameStyle,
  VideoFrameShell,
} from '../artifacts/VideoArtifact';
import type { DirectEditorFormState } from './DirectArtifactBodies';

export function DirectPhotoBody({
  form,
  onPatch,
  onPickFiles,
  onOpenSongPicker,
  onClearSong,
}: {
  form: DirectEditorFormState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onPickFiles: (files: FileList | null) => void;
  onOpenSongPicker?: () => void;
  onClearSong?: () => void;
}) {
  const isMulti = form.type === 'photos';
  const frameStyle = resolvePhotoFrameStyle(form.style, isMulti);
  const hasSoundtrack = Boolean(form.songMeta?.url);

  const uploadContent = (
    <label className="nl-upload-click-overlay">
      <input
        type="file"
        accept="image/*"
        multiple={isMulti}
        className="sr-only"
        onChange={(e) => onPickFiles(e.target.files)}
      />
      {form.previewUrls.length > 0 ? (
        <div className="nl-editor-photo-preview-wrap">
          <img
            src={form.previewUrls[0]}
            alt="Selected preview"
            className="frame-media-img"
          />
          {isMulti && (
            <span className="nl-editor-count-note">
              Photos · {form.previewUrls.length} / 6
            </span>
          )}
        </div>
      ) : (
        <span className="nl-upload-hint">
          {isMulti ? (
            <>
              <Images size={22} strokeWidth={1.9} />
              <span>Click to choose photos</span>
            </>
          ) : (
            <>
              <ImagePlus size={22} strokeWidth={1.9} />
              <span>Click to choose photo</span>
            </>
          )}
        </span>
      )}
    </label>
  );

  const captionInput = (
    <input
      type="text"
      className="nl-direct-input frame-caption"
      value={form.caption}
      maxLength={140}
      placeholder="Caption (optional)..."
      aria-label="Photo caption"
      dir="auto"
      onChange={(e) => onPatch({ caption: e.target.value })}
    />
  );

  return (
    <div className="nl-photo-editor-wrap">
      <PhotoFrameShell
        style={frameStyle}
        media={uploadContent}
        caption={captionInput}
        frameNumber="35"
        extraClassName="nl-editor-photo-shell"
      />

      {onOpenSongPicker && (
        <div className="nl-photo-soundtrack-bar">
          {hasSoundtrack ? (
            <>
              <span className="nl-photo-soundtrack-status">
                <Volume2 size={14} aria-hidden="true" />
                <span>Soundtrack attached</span>
              </span>
              <button
                type="button"
                className="nl-photo-soundtrack-btn"
                onClick={onOpenSongPicker}
              >
                <Music size={13} aria-hidden="true" />
                <span>Change</span>
              </button>
              <button
                type="button"
                className="nl-photo-soundtrack-btn"
                aria-label="Remove soundtrack"
                onClick={() => {
                  onPatch({ songMeta: null });
                  onClearSong?.();
                }}
              >
                <X size={13} aria-hidden="true" />
              </button>
            </>
          ) : (
            <button
              type="button"
              className="nl-photo-soundtrack-btn"
              onClick={onOpenSongPicker}
            >
              <Music size={13} aria-hidden="true" />
              <span>Add soundtrack (optional)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function DirectVideoBody({
  form,
  onPatch,
  onPickFiles,
}: {
  form: DirectEditorFormState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onPickFiles: (files: FileList | null) => void;
}) {
  const videoUrl = form.previewUrls[0];
  const frameStyle = resolveVideoFrameStyle(form.style);

  const mediaSlot = (
    <div className="card-video-frame">
      {videoUrl ? (
        <video src={videoUrl} controls playsInline className="card-video-el" />
      ) : (
        <label className="nl-upload-click-overlay nl-video-upload-box">
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            className="sr-only"
            onChange={(e) => onPickFiles(e.target.files)}
          />
          <span className="nl-upload-hint is-light">
            <Clapperboard size={22} strokeWidth={1.9} />
            <span>Click to choose video</span>
          </span>
        </label>
      )}
    </div>
  );

  const metaSlot = (
    <div className="card-video-meta">
      <input
        type="text"
        className="nl-direct-input card-video-title"
        value={form.title}
        maxLength={100}
        placeholder="Video title..."
        aria-label="Video title"
        dir="auto"
        onChange={(e) => onPatch({ title: e.target.value })}
      />
    </div>
  );

  return (
    <VideoFrameShell
      style={frameStyle}
      mediaSlot={mediaSlot}
      metaSlot={metaSlot}
      extraClassName="nl-editor-video-shell"
    />
  );
}

export function DirectYouTubeBody({
  form,
  onPatch,
  onYouTubeUrlChange,
}: {
  form: DirectEditorFormState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onYouTubeUrlChange: (raw: string) => void;
}) {
  const frameStyle = resolveVideoFrameStyle(form.style);
  const thumb =
    form.youtubeMeta?.thumbnailUrl ||
    (form.youtubeId
      ? `https://i.ytimg.com/vi/${form.youtubeId}/hqdefault.jpg`
      : '');

  const topBarSlot = (
    <div className="nl-yt-url-row">
      <Youtube size={18} />
      <input
        type="url"
        className="nl-yt-url-input"
        value={form.youtubeUrl}
        placeholder="Paste YouTube URL or video ID..."
        aria-label="YouTube URL"
        onChange={(e) => onYouTubeUrlChange(e.target.value)}
      />
    </div>
  );

  const mediaSlot = (
    <div className="card-video-frame">
      {thumb ? (
        <img src={thumb} alt="YouTube preview" className="card-video-poster" />
      ) : (
        <div className="nl-upload-hint is-light">
          <Youtube size={18} />
          <span>Live YouTube preview appears here</span>
        </div>
      )}
    </div>
  );

  const metaSlot = (
    <div className="card-video-meta">
      <input
        type="text"
        className="nl-direct-input card-video-title"
        value={form.title || form.youtubeMeta?.title || ''}
        maxLength={120}
        placeholder="Video title..."
        aria-label="YouTube title"
        dir="auto"
        onChange={(e) => onPatch({ title: e.target.value })}
      />
      {form.youtubeMeta?.channelTitle && (
        <div className="card-video-sub">{form.youtubeMeta.channelTitle}</div>
      )}
    </div>
  );

  return (
    <VideoFrameShell
      style={frameStyle}
      topBarSlot={topBarSlot}
      mediaSlot={mediaSlot}
      metaSlot={metaSlot}
      extraClassName="nl-editor-video-shell"
    />
  );
}

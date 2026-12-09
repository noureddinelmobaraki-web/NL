import { Film, ImagePlus, Youtube } from 'lucide-react';
import type { PhotoFrameStyle } from '../../types/roomTypes';
import type { DirectEditorFormState } from './DirectArtifactBodies';

export function DirectPhotoBody({
  form,
  onPatch,
  onPickFiles,
}: {
  form: DirectEditorFormState;
  onPatch: (patch: Partial<DirectEditorFormState>) => void;
  onPickFiles: (files: FileList | null) => void;
}) {
  const isMulti = form.type === 'photos';
  const frameStyle: PhotoFrameStyle = isMulti
    ? 'bw_stack'
    : form.style === 'gold_museum' ||
        form.style === 'walnut_wood' ||
        form.style === 'film_35mm' ||
        form.style === 'washi_tape' ||
        form.style === 'bw_stack' ||
        form.style === 'polaroid'
      ? form.style
      : 'polaroid';

  const frameClass =
    frameStyle === 'gold_museum'
      ? 'frame-gold-museum'
      : frameStyle === 'walnut_wood'
        ? 'frame-walnut'
        : frameStyle === 'film_35mm'
          ? 'frame-film35'
          : frameStyle === 'washi_tape'
            ? 'frame-washi'
            : frameStyle === 'bw_stack'
              ? 'bw-card'
              : 'card-polaroid';

  return (
    <div className={`${frameClass} nl-editor-photo-shell`}>
      {frameStyle === 'washi_tape' && (
        <>
          <span className="washi-tape-strip washi-tape-left" aria-hidden="true" />
          <span className="washi-tape-strip washi-tape-right" aria-hidden="true" />
        </>
      )}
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
            <ImagePlus size={24} />
            <span>
              {isMulti
                ? 'Click to select up to 6 photos'
                : 'Click inside frame to choose a photo'}
            </span>
          </span>
        )}
      </label>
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
  return (
    <div className="card-video nl-editor-video-shell" dir="auto">
      <div className="card-video-frame">
        {videoUrl ? (
          <video src={videoUrl} controls playsInline className="card-video-el" />
        ) : (
          <label className="nl-upload-click-overlay nl-video-upload-box">
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="sr-only"
              onChange={(e) => onPickFiles(e.target.files)}
            />
            <span className="nl-upload-hint is-light">
              <Film size={24} />
              <span>Click to choose .mp4 / .webm video</span>
            </span>
          </label>
        )}
      </div>
      <div className="card-video-meta">
        <input
          type="text"
          className="nl-direct-input card-video-title"
          value={form.title}
          maxLength={100}
          placeholder="Video title..."
          aria-label="Video title"
          onChange={(e) => onPatch({ title: e.target.value })}
        />
      </div>
    </div>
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
  const thumb =
    form.youtubeMeta?.thumbnailUrl ||
    (form.youtubeId
      ? `https://i.ytimg.com/vi/${form.youtubeId}/hqdefault.jpg`
      : '');
  return (
    <div className="card-video nl-editor-video-shell" dir="auto">
      <div className="nl-yt-url-row">
        <Youtube size={16} />
        <input
          type="url"
          className="nl-yt-url-input"
          value={form.youtubeUrl}
          placeholder="Paste YouTube URL or video ID..."
          aria-label="YouTube URL"
          onChange={(e) => onYouTubeUrlChange(e.target.value)}
        />
      </div>
      <div className="card-video-frame">
        {thumb ? (
          <img src={thumb} alt="YouTube preview" className="card-video-poster" />
        ) : (
          <div className="nl-upload-hint is-light">
            <Youtube size={28} />
            <span>Live YouTube preview appears here</span>
          </div>
        )}
      </div>
      <div className="card-video-meta">
        <input
          type="text"
          className="nl-direct-input card-video-title"
          value={form.title || form.youtubeMeta?.title || ''}
          maxLength={120}
          placeholder="Video title..."
          aria-label="YouTube title"
          onChange={(e) => onPatch({ title: e.target.value })}
        />
        {form.youtubeMeta?.channelTitle && (
          <div className="card-video-sub">{form.youtubeMeta.channelTitle}</div>
        )}
      </div>
    </div>
  );
}

import { memo } from 'react';
import {
  Headphones,
  Mic,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioPlayerStyle,
  RoomItem,
  VoiceFrameStyle,
} from '../../types/roomTypes';
import { ExpandedAudioPlayer } from './ExpandedAudioPlayers';

export interface AudioArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  progress: number;
  currentTimeText: string;
  onTogglePlay: (item: RoomItem) => void;
  onSetMuted: (muted: boolean) => void;
}

interface SubPlayerProps {
  item: RoomItem;
  isFocus: boolean;
  title: string;
  artist: string;
  coverUrl?: string;
  isPlaying: boolean;
  isMuted: boolean;
  progress: number;
  currentTimeText: string;
  onTogglePlay: (item: RoomItem) => void;
  onSetMuted: (muted: boolean) => void;
}

const VALID_AUDIO_OR_VOICE_STYLES = new Set<AudioPlayerStyle | VoiceFrameStyle>([
  'cassette',
  'vinyl',
  'glass',
  'voice_card',
  'cd_jewel',
  'minidisc_shell',
  'vinyl_peek_lp',
  'vu_plaque',
  'matte_sleeve',
  'cassette_jcard',
  'apple_dark_pill',
  'spotify_mini_bar',
  'sage_turntable',
  'eight_track',
  'sheet_folio',
  'broadcast_mic',
  'micro_dictaphone',
  'reel_box',
  'oscilloscope_strip',
  'condenser_tag',
  'field_recorder',
  'dictaphone_cart',
  'telephone_memo',
  'patchbay_plate',
]);

export function resolveAudioOrVoiceStyle(
  raw: string | undefined,
  isVoice: boolean,
): AudioPlayerStyle | VoiceFrameStyle {
  if (raw && VALID_AUDIO_OR_VOICE_STYLES.has(raw as AudioPlayerStyle | VoiceFrameStyle)) {
    return raw as AudioPlayerStyle | VoiceFrameStyle;
  }
  return isVoice ? 'voice_card' : 'cassette';
}

function getAudioTitles(item: RoomItem): { title: string; artist: string } {
  if (item.type === 'song' && item.songMeta) {
    return {
      title: item.songMeta.title || item.title || 'Song',
      artist: item.songMeta.artist || item.artist || 'NL Music',
    };
  }
  return {
    title: item.title?.trim() || (item.type === 'voice' ? 'Voice Note' : 'Audio'),
    artist: item.artist?.trim() || item.duration || '',
  };
}

function VoiceCardPlayer({
  item,
  isFocus,
  title,
  isPlaying,
  isMuted,
  progress,
  currentTimeText,
  onTogglePlay,
  onSetMuted,
}: SubPlayerProps) {
  return (
    <div className={`voice-chat-card ${isPlaying ? 'is-playing' : ''}`} dir="auto">
      <div className="voice-card-top">
        <Mic size={15} />
        <span className="voice-card-header-title">{title}</span>
      </div>
      <div className="voice-card-body">
        <div className="voice-pill-bar">
          <button
            type="button"
            className="voice-play-btn"
            aria-label={isPlaying ? 'Pause voice' : 'Play voice'}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlay(item);
            }}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          {isFocus === true && (
            <>
              <div className="voice-progress-wrap">
                <div
                  className="voice-progress-fill"
                  style={{ width: `${isPlaying ? progress : 0}%` }}
                />
              </div>
              <span className="voice-time-label">
                {isPlaying ? currentTimeText : item.duration || '0:00'}
              </span>
            </>
          )}
        </div>

        {isFocus === true && (
          <div className="voice-mute-group">
            <button
              type="button"
              className={`voice-mute-btn ${!isMuted ? 'is-active' : ''}`}
              aria-label="Unmute voice"
              onClick={(e) => {
                e.stopPropagation();
                onSetMuted(false);
              }}
            >
              <Volume2 size={13} />
              <span>Unmute</span>
            </button>
            <button
              type="button"
              className={`voice-mute-btn ${isMuted ? 'is-muted' : ''}`}
              aria-label="Mute voice"
              onClick={(e) => {
                e.stopPropagation();
                onSetMuted(true);
              }}
            >
              <VolumeX size={13} />
              <span>Mute</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function VinylPlayer({
  item,
  isFocus,
  title,
  artist,
  isPlaying,
  progress,
  currentTimeText,
  onTogglePlay,
}: SubPlayerProps) {
  return (
    <div
      className={`vinyl-player-wrap ${isPlaying ? 'is-playing' : ''} ${
        isFocus ? 'is-focus' : ''
      }`}
    >
      <div className="vinyl-disc-slot" aria-hidden="true">
        <svg viewBox="0 0 120 120" className="vinyl-disc-svg">
          <defs>
            <radialGradient id="vinylStarryCenter" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="38%" stopColor="#2563eb" />
              <stop offset="78%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#090d16" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r="58" fill="#121316" stroke="#2e323b" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.7" />
          <circle cx="60" cy="60" r="42" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.7" />
          <circle cx="60" cy="60" r="34" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="0.7" />
          <circle cx="60" cy="60" r="22" fill="url(#vinylStarryCenter)" />
          <circle cx="53" cy="52" r="1.4" fill="#fffbeb" />
          <circle cx="68" cy="56" r="1.1" fill="#fef08a" />
          <circle cx="62" cy="68" r="1.2" fill="#e0f2fe" />
          <circle cx="60" cy="60" r="4.2" fill="#121316" />
        </svg>
      </div>

      <div className="vinyl-body" dir="auto">
        <div className="vinyl-title">{title}</div>
        <div className="vinyl-artist">{artist || 'NL Music'}</div>

        <div className="vinyl-reveal-zone">
          {isFocus === true && (
            <div className="vinyl-seek-row">
              <span className="vinyl-time">{isPlaying ? currentTimeText : '0:00'}</span>
              <div className="vinyl-seek-bar">
                <div
                  className="vinyl-seek-fill"
                  style={{ width: `${isPlaying ? progress : 0}%` }}
                />
              </div>
              <span className="vinyl-time">{item.duration || '3:20'}</span>
            </div>
          )}

          <div className="vinyl-transport">
            <span className="vinyl-step-icon" aria-hidden="true">
              <SkipBack size={14} />
            </span>
            <button
              type="button"
              className="vinyl-play-btn"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay(item);
              }}
            >
              {isPlaying ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <span className="vinyl-step-icon" aria-hidden="true">
              <SkipForward size={14} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function GlassPlayer({
  item,
  isFocus,
  title,
  artist,
  coverUrl,
  isPlaying,
  progress,
  currentTimeText,
  onTogglePlay,
}: SubPlayerProps) {
  return (
    <div className={`glass-player-card ${isPlaying ? 'is-playing' : ''}`} dir="auto">
      <div className="glass-player-row">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={title}
            className="glass-player-thumb"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="glass-player-thumb glass-thumb-fallback">
            <Headphones size={22} />
          </div>
        )}
        <div className="audio-track-copy">
          <div className="audio-track-title">{title}</div>
          <div className="audio-track-artist">{artist || 'NL Audio'}</div>
        </div>
        <button
          type="button"
          className="audio-play-circle"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay(item);
          }}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
      </div>
      {isFocus === true && (
        <>
          <div className="audio-progress-track">
            <div
              className="audio-progress-fill"
              style={{ width: `${isPlaying ? progress : 0}%` }}
            />
          </div>
          <div className="glass-time-row">
            <span>{isPlaying ? currentTimeText : '0:00'}</span>
            <span>{item.duration || 'Audio'}</span>
          </div>
        </>
      )}
    </div>
  );
}

export const AudioArtifact = memo(function AudioArtifact(props: AudioArtifactProps) {
  const { item, isFocus = false, isPlaying, onTogglePlay } = props;
  const style = resolveAudioOrVoiceStyle(item.style, item.type === 'voice');
  const { title, artist } = getAudioTitles(item);
  const coverUrl = item.songMeta?.coverUrl || item.posterUrl || item.mediaUrls[1];

  const subProps: SubPlayerProps = {
    ...props,
    isFocus,
    title,
    artist,
    coverUrl,
  };

  if (style === 'voice_card') return <VoiceCardPlayer {...subProps} />;
  if (style === 'vinyl') return <VinylPlayer {...subProps} />;
  if (style === 'glass') return <GlassPlayer {...subProps} />;
  if (style !== 'cassette') {
    return (
      <ExpandedAudioPlayer
        style={style}
        item={item}
        isFocus={isFocus}
        title={title}
        artist={artist}
        coverUrl={coverUrl}
        isPlaying={isPlaying}
        isMuted={props.isMuted}
        progress={props.progress}
        currentTimeText={props.currentTimeText}
        onTogglePlay={onTogglePlay}
        onSetMuted={props.onSetMuted}
      />
    );
  }

  return (
    <div
      className={`cassette-card ${isPlaying ? 'is-playing' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onTogglePlay(item);
      }}
    >
      <span className="cassette-screw tl" aria-hidden="true" />
      <span className="cassette-screw tr" aria-hidden="true" />
      <span className="cassette-screw bl" aria-hidden="true" />
      <span className="cassette-screw br" aria-hidden="true" />

      <div className="card_top">
        <div className="card_top_label" dir="auto">
          <div className="cassette-label-top">
            <span>A · 90 MIN</span>
            <span>
              {isFocus && isPlaying
                ? props.currentTimeText
                : item.duration || 'NL TAPE'}
            </span>
          </div>
          <div className="cassette-title">{title}</div>
          {artist && <div className="cassette-artist">{artist}</div>}
        </div>

        <div className="cassette-reel-bay">
          <div className="s_wheel" aria-hidden="true" />
          <button
            type="button"
            className="cassette-play-trigger"
            aria-label={isPlaying ? 'Pause cassette' : 'Play cassette'}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlay(item);
            }}
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <div className="e_wheel" aria-hidden="true" />
        </div>
      </div>

      <div className="card_bottom">
        <div className="card_bottom_trapezoid">
          <span className="hole_1" aria-hidden="true" />
          <span className="hole_2" aria-hidden="true" />
          <span className="hole_3" aria-hidden="true" />
          <span className="hole_4" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
});

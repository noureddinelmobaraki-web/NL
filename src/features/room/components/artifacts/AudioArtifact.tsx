import { memo } from 'react';
import { Disc3, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { AudioPlayerStyle, RoomItem } from '../../types/roomTypes';

export interface AudioArtifactProps {
  item: RoomItem;
  isPlaying: boolean;
  isMuted: boolean;
  progress: number;
  currentTimeText: string;
  onTogglePlay: (item: RoomItem) => void;
  onSetMuted: (muted: boolean) => void;
}

interface SubPlayerProps {
  item: RoomItem;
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
      <div className="voice-chat-header">
        <button
          type="button"
          className="audio-play-circle"
          aria-label={isPlaying ? 'Pause voice' : 'Play voice'}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay(item);
          }}
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <div className="voice-chat-meta">
          <div className="voice-chat-title">{title}</div>
          <div className="voice-chat-sub">
            {isPlaying ? currentTimeText : item.duration || 'Voice'}
          </div>
        </div>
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
      </div>
      <div className="audio-progress-track">
        <div
          className="audio-progress-fill"
          style={{ width: `${isPlaying ? progress : 0}%` }}
        />
      </div>
    </div>
  );
}

function VinylPlayer({
  item,
  title,
  artist,
  coverUrl,
  isPlaying,
  onTogglePlay,
}: SubPlayerProps) {
  return (
    <div className={`vinyl-player-wrap ${isPlaying ? 'is-playing' : ''}`}>
      <div className="vinyl-stage">
        <div className="vinyl-disc" aria-hidden="true">
          <svg viewBox="0 0 100 100" className="vinyl-disc-svg">
            <circle cx="50" cy="50" r="48" fill="#141210" stroke="#2c2622" strokeWidth="1" />
            <circle cx="50" cy="50" r="36" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6" />
            <circle cx="50" cy="50" r="26" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.6" />
            <circle cx="50" cy="50" r="16" fill="#c96b2c" />
            <circle cx="50" cy="50" r="3.5" fill="#141210" />
          </svg>
        </div>
        <div className="vinyl-sleeve">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              className="vinyl-cover-img"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="vinyl-cover-fallback">
              <Disc3 size={40} />
            </div>
          )}
        </div>
      </div>
      <div className="vinyl-controls" dir="auto">
        <button
          type="button"
          className="audio-play-circle"
          aria-label={isPlaying ? 'Pause' : 'Play'}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay(item);
          }}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <div className="audio-track-copy">
          <div className="audio-track-title">{title}</div>
          {artist && <div className="audio-track-artist">{artist}</div>}
        </div>
      </div>
    </div>
  );
}

function GlassPlayer({
  item,
  title,
  artist,
  coverUrl,
  isPlaying,
  progress,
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
            <Disc3 size={22} />
          </div>
        )}
        <div className="audio-track-copy">
          <div className="audio-track-title">{title}</div>
          {artist && <div className="audio-track-artist">{artist}</div>}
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
      <div className="audio-progress-track">
        <div
          className="audio-progress-fill"
          style={{ width: `${isPlaying ? progress : 0}%` }}
        />
      </div>
    </div>
  );
}

export const AudioArtifact = memo(function AudioArtifact(props: AudioArtifactProps) {
  const { item, isPlaying, onTogglePlay } = props;
  const defaultStyle: AudioPlayerStyle =
    item.type === 'voice' ? 'voice_card' : 'cassette';
  const style: AudioPlayerStyle =
    item.style === 'cassette' ||
    item.style === 'vinyl' ||
    item.style === 'glass' ||
    item.style === 'voice_card'
      ? item.style
      : defaultStyle;

  const { title, artist } = getAudioTitles(item);
  const coverUrl = item.songMeta?.coverUrl || item.posterUrl || item.mediaUrls[1];

  const subProps: SubPlayerProps = {
    ...props,
    title,
    artist,
    coverUrl,
  };

  if (style === 'voice_card') return <VoiceCardPlayer {...subProps} />;
  if (style === 'vinyl') return <VinylPlayer {...subProps} />;
  if (style === 'glass') return <GlassPlayer {...subProps} />;

  return (
    <div className={`cassette-card ${isPlaying ? 'is-playing' : ''}`}>
      <div className="cassette-label" dir="auto">
        <div className="cassette-label-top">
          <span className="cassette-side-tag">SIDE A · 90 MIN</span>
          {item.duration && <span className="cassette-dur">{item.duration}</span>}
        </div>
        <div className="cassette-title">{title}</div>
        {artist && <div className="cassette-artist">{artist}</div>}
      </div>
      <div className="cassette-window">
        <div className="cassette-reel" aria-hidden="true" />
        <button
          type="button"
          className="audio-play-circle"
          aria-label={isPlaying ? 'Pause cassette' : 'Play cassette'}
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay(item);
          }}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <div className="cassette-reel" aria-hidden="true" />
      </div>
    </div>
  );
});

import {
  Disc3,
  Headphones,
  Mic,
  Pause,
  Play,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AudioPlayerStyle,
  RoomItem,
  VoiceFrameStyle,
} from '../../types/roomTypes';

export interface ExpandedPlayerProps {
  style: AudioPlayerStyle | VoiceFrameStyle;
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

function PlayTrigger({
  isPlaying,
  label,
  className,
  iconSize = 14,
  onClick,
}: {
  isPlaying: boolean;
  label: string;
  className: string;
  iconSize?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={className}
      aria-label={isPlaying ? `Pause ${label}` : `Play ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {isPlaying ? <Pause size={iconSize} /> : <Play size={iconSize} />}
    </button>
  );
}

export function ExpandedAudioPlayer({
  style,
  item,
  isFocus,
  title,
  artist,
  coverUrl,
  isPlaying,
  isMuted,
  progress,
  currentTimeText,
  onTogglePlay,
  onSetMuted,
}: ExpandedPlayerProps) {
  const handlePlay = () => onTogglePlay(item);
  const timeDisplay = isPlaying ? currentTimeText : item.duration || '0:00';
  const barWidth = `${isPlaying ? progress : 0}%`;

  /* ==================== 11 NEW MUSIC PLAYERS ==================== */

  if (style === 'cd_jewel') {
    return (
      <div className="rf-cd-jewel" data-room-static-frame="true" dir="auto">
        <div className="rf-cd-spine" aria-hidden="true" />
        <div className="rf-cd-bay">
          <div className="rf-cd-cover">
            {coverUrl ? (
              <img src={coverUrl} alt={title} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
            ) : (
              <Disc3 size={34} />
            )}
          </div>
          <div className="rf-cd-row">
            <div className="audio-track-copy">
              <div className="audio-track-title">{title}</div>
              <div className="audio-track-artist">{artist || 'Compact Disc'}</div>
            </div>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="audio-play-circle"
              onClick={handlePlay}
            />
          </div>
          {isFocus && (
            <div className="audio-progress-track">
              <div className="audio-progress-fill" style={{ width: barWidth }} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (style === 'minidisc_shell') {
    return (
      <div className="rf-minidisc" data-room-static-frame="true" dir="auto">
        <div className="rf-md-shutter" aria-hidden="true" />
        <div className="rf-md-well">
          <div className="rf-md-top">
            <span className="rf-md-stamp">
              <svg viewBox="0 0 12 10" width="10" height="8" aria-hidden="true">
                <polygon points="6,1 11,9 1,9" fill="#26426e" />
              </svg>
              <span>MD · 74 MIN</span>
            </span>
            <span>{timeDisplay}</span>
          </div>
          <div className="rf-md-body">
            {coverUrl ? (
              <img src={coverUrl} alt={title} className="rf-md-art" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
            ) : (
              <div className="rf-md-art">
                <Disc3 size={20} />
              </div>
            )}
            <div className="audio-track-copy">
              <div className="audio-track-title" style={{ color: '#161d28' }}>
                {title}
              </div>
              <div className="audio-track-artist" style={{ color: '#45546a' }}>
                {artist || 'MiniDisc'}
              </div>
            </div>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="audio-play-circle"
              onClick={handlePlay}
            />
          </div>
        </div>
      </div>
    );
  }

  if (style === 'vinyl_peek_lp') {
    return (
      <div className="rf-lp-sleeve" data-room-static-frame="true" dir="auto">
        <div className="rf-lp-disc" aria-hidden="true" />
        <div className="rf-lp-jacket">
          <div className="rf-lp-cover">
            {coverUrl ? (
              <img src={coverUrl} alt={title} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
            ) : (
              <Disc3 size={34} />
            )}
          </div>
          <div className="rf-cd-row">
            <div className="audio-track-copy">
              <div className="audio-track-title" style={{ color: '#211912' }}>
                {title}
              </div>
              <div className="audio-track-artist" style={{ color: '#5f4d3b' }}>
                {artist || '33 RPM LP'}
              </div>
            </div>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="audio-play-circle"
              onClick={handlePlay}
            />
          </div>
        </div>
      </div>
    );
  }

  if (style === 'vu_plaque') {
    return (
      <div className="rf-vu-plaque" data-room-static-frame="true" dir="auto">
        <div className="rf-vu-window" aria-hidden="true">
          <svg viewBox="0 0 220 56" width="100%" height="44">
            <path d="M22 46 A96 96 0 0 1 198 46" fill="none" stroke="#2d2416" strokeWidth="1.5" />
            <path d="M150 26 A96 96 0 0 1 198 46" fill="none" stroke="#b92a22" strokeWidth="2.4" />
            <line x1="110" y1="54" x2="146" y2="18" stroke="#1c1610" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="110" cy="54" r="5" fill="#2d2416" />
            <text x="102" y="40" fontSize="9" fontWeight="700" fill="#2d2416" fontFamily="monospace">
              VU
            </text>
            <text x="26" y="34" fontSize="7" fill="#4f402a" fontFamily="monospace">-20</text>
            <text x="106" y="14" fontSize="7" fill="#4f402a" fontFamily="monospace">0</text>
            <text x="176" y="32" fontSize="7" fill="#b92a22" fontFamily="monospace">+3</text>
          </svg>
        </div>
        <div className="rf-vu-row">
          {coverUrl ? (
            <img src={coverUrl} alt={title} className="rf-vu-art" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
          ) : (
            <div className="rf-vu-art">
              <Headphones size={18} />
            </div>
          )}
          <div className="audio-track-copy">
            <div className="audio-track-title">{title}</div>
            <div className="audio-track-artist">{artist || 'Studio Console'}</div>
          </div>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="rf-vu-btn"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'matte_sleeve') {
    return (
      <div className="rf-matte-sleeve" data-room-static-frame="true" dir="auto">
        <span className="rf-matte-hype">LIMITED PRESS</span>
        <div className="rf-lp-cover">
          {coverUrl ? (
            <img src={coverUrl} alt={title} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
          ) : (
            <Headphones size={28} />
          )}
        </div>
        <div className="rf-cd-row">
          <div className="audio-track-copy">
            <div className="audio-track-title" style={{ color: '#221912' }}>
              {title}
            </div>
            <div className="audio-track-artist" style={{ color: '#615240' }}>
              {artist || 'Matte Edition'}
            </div>
          </div>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="audio-play-circle"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'cassette_jcard') {
    return (
      <div className="rf-jcard" data-room-static-frame="true" dir="auto">
        <div className="rf-jcard-spine">SIDE A · CHROME 90</div>
        <div className="rf-jcard-main">
          <div className="rf-jcard-header">
            <span>CrO2 · STEREO</span>
            <span>{timeDisplay}</span>
          </div>
          <div className="rf-jcard-body">
            <div className="rf-cd-row">
              {coverUrl && (
                <img
                  src={coverUrl}
                  alt={title}
                  className="rf-md-art"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="audio-track-copy">
                <div className="audio-track-title" style={{ color: '#1f1b16' }}>
                  {title}
                </div>
                <div className="audio-track-artist" style={{ color: '#4d4436' }}>
                  {artist || 'NL Mixtape'}
                </div>
              </div>
              <PlayTrigger
                isPlaying={isPlaying}
                label={title}
                className="audio-play-circle"
                onClick={handlePlay}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (style === 'apple_dark_pill') {
    return (
      <div className="rf-noir-pill" data-room-static-frame="true" dir="auto">
        <div className="rf-noir-top">
          {coverUrl ? (
            <img src={coverUrl} alt={title} className="rf-noir-art" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
          ) : (
            <div className="rf-noir-art">
              <Headphones size={20} />
            </div>
          )}
          <div className="audio-track-copy">
            <div className="audio-track-title">{title}</div>
            <div className="audio-track-artist">{artist || 'NL Music'}</div>
          </div>
          <div className="rf-noir-eq" aria-hidden="true">
            <span style={{ height: '7px' }} />
            <span style={{ height: '16px' }} />
            <span style={{ height: '11px' }} />
            <span style={{ height: '21px' }} />
            <span style={{ height: '14px' }} />
            <span style={{ height: '19px' }} />
            <span style={{ height: '9px' }} />
            <span style={{ height: '13px' }} />
          </div>
        </div>
        <div className="rf-noir-progress">
          <div className="rf-noir-progress-fill" style={{ width: barWidth }} />
        </div>
        <div className="rf-noir-controls">
          <span style={{ fontSize: '11px', opacity: 0.72, fontFamily: 'monospace' }}>
            {timeDisplay}
          </span>
          <div className="rf-noir-btn-row">
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="rf-noir-btn is-primary"
              onClick={handlePlay}
            />
            <button
              type="button"
              className="rf-noir-btn"
              aria-label={isMuted ? 'Unmute track' : 'Mute track'}
              onClick={(e) => {
                e.stopPropagation();
                onSetMuted(!isMuted);
              }}
            >
              {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
          </div>
          <span style={{ fontSize: '11px', opacity: 0.72, fontFamily: 'monospace' }}>
            {item.duration || 'HI-FI'}
          </span>
        </div>
      </div>
    );
  }

  if (style === 'spotify_mini_bar') {
    return (
      <div className="rf-spotify-bar" data-room-static-frame="true" dir="auto">
        {coverUrl ? (
          <img src={coverUrl} alt={title} className="rf-spotify-art" loading="lazy" decoding="async" referrerPolicy="no-referrer" />
        ) : (
          <div className="rf-spotify-art">
            <Disc3 size={22} />
          </div>
        )}
        <div className="audio-track-copy">
          <div className="audio-track-title">{title}</div>
          <div className="audio-track-artist">{artist || 'Now Playing'}</div>
          <div className="rf-spotify-track">
            <div className="rf-spotify-fill" style={{ width: barWidth }} />
          </div>
        </div>
        <PlayTrigger
          isPlaying={isPlaying}
          label={title}
          className="rf-spotify-play"
          onClick={handlePlay}
        />
      </div>
    );
  }

  if (style === 'sage_turntable') {
    return (
      <div className="rf-sage-turntable" data-room-static-frame="true" dir="auto">
        <div className="rf-sage-deck">
          <div className="rf-sage-disc">
            <div className="rf-sage-label">
              {coverUrl ? (
                <img src={coverUrl} alt={title} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
              ) : (
                <Disc3 size={22} />
              )}
            </div>
          </div>
          <svg viewBox="0 0 60 112" className="rf-sage-arm" aria-hidden="true">
            <circle cx="42" cy="18" r="10" fill="#675d50" stroke="#f3deba" strokeWidth="2" />
            <path d="M42 26 L36 82 L20 96" fill="none" stroke="#e5dcc9" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="13" y="92" width="12" height="7" rx="1.5" fill="#2c241d" transform="rotate(-32 19 95)" />
          </svg>
        </div>
        <div className="rf-sage-foot">
          <div className="audio-track-copy">
            <div className="audio-track-title" style={{ color: '#211d18' }}>
              {title}
            </div>
            <div className="audio-track-artist" style={{ color: '#584f42' }}>
              {artist || 'Turntable'}
            </div>
          </div>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="audio-play-circle"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'eight_track') {
    return (
      <div className="rf-eight-track" data-room-static-frame="true" dir="auto">
        <div className="rf-8t-stripes" aria-hidden="true" />
        <div className="rf-8t-label">
          <div className="rf-8t-meta">
            <span>STEREO 8 · PROGRAM 1</span>
            <span>{timeDisplay}</span>
          </div>
          <div className="rf-cd-row">
            <div className="audio-track-copy">
              <div className="audio-track-title" style={{ color: '#1f1912' }}>
                {title}
              </div>
              <div className="audio-track-artist" style={{ color: '#5c4e3a' }}>
                {artist || '8-Track Cartridge'}
              </div>
            </div>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="audio-play-circle"
              onClick={handlePlay}
            />
          </div>
        </div>
      </div>
    );
  }

  if (style === 'sheet_folio') {
    return (
      <div className="rf-sheet-folio" data-room-static-frame="true" dir="auto">
        <svg viewBox="0 0 240 44" className="rf-sheet-staff" aria-hidden="true">
          <line x1="6" y1="10" x2="234" y2="10" stroke="#7d6c53" strokeWidth="0.9" />
          <line x1="6" y1="17" x2="234" y2="17" stroke="#7d6c53" strokeWidth="0.9" />
          <line x1="6" y1="24" x2="234" y2="24" stroke="#7d6c53" strokeWidth="0.9" />
          <line x1="6" y1="31" x2="234" y2="31" stroke="#7d6c53" strokeWidth="0.9" />
          <line x1="6" y1="38" x2="234" y2="38" stroke="#7d6c53" strokeWidth="0.9" />
          <circle cx="54" cy="27" r="3.5" fill="#221910" />
          <line x1="57.5" y1="27" x2="57.5" y2="9" stroke="#221910" strokeWidth="1.2" />
          <circle cx="92" cy="20" r="3.5" fill="#221910" />
          <line x1="95.5" y1="20" x2="95.5" y2="5" stroke="#221910" strokeWidth="1.2" />
          <circle cx="136" cy="24" r="3.5" fill="#221910" />
          <line x1="139.5" y1="24" x2="139.5" y2="8" stroke="#221910" strokeWidth="1.2" />
          <circle cx="176" cy="17" r="3.5" fill="#221910" />
          <line x1="179.5" y1="17" x2="179.5" y2="4" stroke="#221910" strokeWidth="1.2" />
        </svg>
        <div className="rf-sheet-row">
          <div className="audio-track-copy">
            <div className="audio-track-title" style={{ color: '#1e1710', fontFamily: 'Georgia, serif' }}>
              {title}
            </div>
            <div className="audio-track-artist" style={{ color: '#5f4e37' }}>
              {artist || 'Opus Folio'}
            </div>
          </div>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="audio-play-circle"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  /* ==================== 9 NEW VOICE FRAMES ==================== */

  if (style === 'broadcast_mic') {
    return (
      <div className="rf-broadcast-mic" data-room-static-frame="true" dir="auto">
        <svg viewBox="0 0 28 14" width="26" height="13" className="rf-bmic-eyelet" aria-hidden="true">
          <circle cx="14" cy="7" r="5" fill="#463726" stroke="#c8a85b" strokeWidth="2.2" />
        </svg>
        <div className="rf-bmic-head" aria-hidden="true">
          <span className="rf-bmic-slot" />
          <span className="rf-bmic-slot" />
          <span className="rf-bmic-slot" />
          <span className="rf-bmic-slot" />
          <span className="rf-bmic-slot" />
        </div>
        <div className="rf-bmic-tag">
          <div className="rf-bmic-stamp">ON AIR · VOICE LOG</div>
          <div className="rf-cd-row">
            <div className="audio-track-copy">
              <div className="audio-track-title" style={{ color: '#211912' }}>
                {title}
              </div>
              <div className="audio-track-artist" style={{ color: '#61503c' }}>
                {timeDisplay}
              </div>
            </div>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="rf-vu-btn"
              onClick={handlePlay}
            />
          </div>
        </div>
      </div>
    );
  }

  if (style === 'micro_dictaphone') {
    return (
      <div className="rf-micro-dicta" data-room-static-frame="true" dir="auto">
        <div className="rf-micro-window">
          <div className="rf-micro-spools" aria-hidden="true">
            <svg viewBox="0 0 110 30" width="100%" height="26">
              <circle cx="26" cy="15" r="11" fill="none" stroke="#9fa8b2" strokeWidth="1.5" />
              <circle cx="26" cy="15" r="4" fill="#d8dde2" />
              <circle cx="84" cy="15" r="11" fill="none" stroke="#9fa8b2" strokeWidth="1.5" />
              <circle cx="84" cy="15" r="4" fill="#d8dde2" />
              <line x1="37" y1="15" x2="73" y2="15" stroke="#5b626b" strokeWidth="2" />
            </svg>
          </div>
          <div className="audio-track-title">{title}</div>
          <div className="audio-track-artist">MC-60 · 2.4 cm/s · {timeDisplay}</div>
        </div>
        <div className="rf-micro-side">
          <span className="rf-rec-dot" aria-hidden="true" />
          <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
            {[6, 12, 18, 24, 30].map((cy) =>
              [6, 12, 18, 24, 30].map((cx) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.4" fill="#42474e" />
              )),
            )}
          </svg>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="audio-play-circle"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'reel_box') {
    return (
      <div className="rf-reel-box" data-room-static-frame="true" dir="auto">
        <div className="rf-reel-band">
          <span>1/4&quot; · 7.5 IPS · MONO</span>
          <span>{timeDisplay}</span>
        </div>
        <div className="rf-reel-body">
          <svg viewBox="0 0 64 64" className="rf-reel-watermark" aria-hidden="true">
            <circle cx="32" cy="32" r="28" fill="none" stroke="rgba(37, 77, 62, 0.16)" strokeWidth="2.5" />
            <circle cx="32" cy="32" r="9" fill="none" stroke="rgba(37, 77, 62, 0.2)" strokeWidth="2" />
            <line x1="32" y1="6" x2="32" y2="22" stroke="rgba(37, 77, 62, 0.18)" strokeWidth="3.5" />
            <line x1="10" y1="45" x2="24" y2="37" stroke="rgba(37, 77, 62, 0.18)" strokeWidth="3.5" />
            <line x1="54" y1="45" x2="40" y2="37" stroke="rgba(37, 77, 62, 0.18)" strokeWidth="3.5" />
          </svg>
          <div className="rf-cd-row">
            <div className="audio-track-copy">
              <div className="audio-track-title" style={{ color: '#1f1912' }}>
                {title}
              </div>
              <div className="audio-track-artist" style={{ color: '#4d4335' }}>
                {artist || 'Archival Reel'}
              </div>
            </div>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="audio-play-circle"
              onClick={handlePlay}
            />
          </div>
        </div>
      </div>
    );
  }

  if (style === 'oscilloscope_strip') {
    return (
      <div className="rf-oscilloscope" data-room-static-frame="true" dir="auto">
        <div className="rf-osc-crt" aria-hidden="true">
          <svg viewBox="0 0 220 46" width="100%" height="42">
            <path
              d="M2 23 L24 23 L34 11 L44 36 L56 8 L68 38 L80 16 L94 28 L108 23 L124 23 L136 9 L148 39 L160 12 L172 34 L184 19 L196 23 L218 23"
              fill="none"
              stroke="#5eead4"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className="rf-osc-label">
          <div className="audio-track-copy">
            <div className="audio-track-title" style={{ color: '#1d1a16' }}>
              {title}
            </div>
            <div className="audio-track-artist" style={{ color: '#554d40' }}>
              {timeDisplay}
            </div>
          </div>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="audio-play-circle"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'condenser_tag') {
    return (
      <div className="rf-condenser-wrap" data-room-static-frame="true" dir="auto">
        <div className="rf-condenser-tag">
          <svg viewBox="0 0 40 16" width="32" height="14" aria-hidden="true">
            <circle cx="20" cy="8" r="5" fill="#463726" stroke="#b0915c" strokeWidth="2" />
          </svg>
          <div className="rf-condenser-capsule" aria-hidden="true">
            <Mic size={16} strokeWidth={1.8} />
          </div>
          <div className="rf-condenser-bars" aria-hidden="true">
            <span style={{ height: '8px' }} />
            <span style={{ height: '16px' }} />
            <span style={{ height: '24px' }} />
            <span style={{ height: '14px' }} />
            <span style={{ height: '28px' }} />
            <span style={{ height: '20px' }} />
            <span style={{ height: '26px' }} />
            <span style={{ height: '15px' }} />
            <span style={{ height: '22px' }} />
            <span style={{ height: '12px' }} />
            <span style={{ height: '18px' }} />
            <span style={{ height: '9px' }} />
          </div>
          <div className="audio-track-title" style={{ color: '#2c241b', textAlign: 'center' }}>
            {title}
          </div>
          <div className="rf-cd-row" style={{ width: '100%', justifyContent: 'space-between' }}>
            <span style={{ fontFamily: 'monospace', fontSize: '11px', color: '#594b39' }}>
              {timeDisplay}
            </span>
            <PlayTrigger
              isPlaying={isPlaying}
              label={title}
              className="audio-play-circle"
              onClick={handlePlay}
            />
          </div>
        </div>
      </div>
    );
  }

  if (style === 'field_recorder') {
    return (
      <div className="rf-field-rec" data-room-static-frame="true" dir="auto">
        <div className="rf-field-top">
          <svg viewBox="0 0 44 44" width="42" height="42" aria-hidden="true">
            <rect x="2" y="2" width="40" height="40" rx="6" fill="#232925" stroke="#59645d" strokeWidth="1.2" />
            <circle cx="14" cy="14" r="2" fill="#8fa094" />
            <circle cx="22" cy="14" r="2" fill="#8fa094" />
            <circle cx="30" cy="14" r="2" fill="#8fa094" />
            <circle cx="14" cy="22" r="2" fill="#8fa094" />
            <circle cx="22" cy="22" r="2" fill="#8fa094" />
            <circle cx="30" cy="22" r="2" fill="#8fa094" />
            <circle cx="14" cy="30" r="2" fill="#8fa094" />
            <circle cx="22" cy="30" r="2" fill="#8fa094" />
            <circle cx="30" cy="30" r="2" fill="#8fa094" />
          </svg>
          <div className="rf-field-lcd">
            <div style={{ fontSize: '11px', fontWeight: 700 }}>{timeDisplay} · 48kHz</div>
            <div style={{ fontSize: '10px', opacity: 0.8 }}>FIELD LOG · STEREO</div>
          </div>
        </div>
        <div className="rf-field-dymo">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </span>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="rf-field-play"
            iconSize={13}
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'dictaphone_cart') {
    return (
      <div className="rf-dicta-cart" data-room-static-frame="true" dir="auto">
        <div className="rf-dicta-memo">
          <div className="audio-track-title" style={{ color: '#1c1d22' }}>
            {title}
          </div>
          <div className="audio-track-artist" style={{ color: '#4c5261' }}>
            MEMO · {timeDisplay}
          </div>
        </div>
        <div className="rf-dicta-window">
          <svg viewBox="0 0 110 26" width="110" height="24" aria-hidden="true">
            <circle cx="24" cy="13" r="9" fill="none" stroke="#c8b99e" strokeWidth="1.6" />
            <circle cx="86" cy="13" r="9" fill="none" stroke="#c8b99e" strokeWidth="1.6" />
            <line x1="33" y1="13" x2="77" y2="13" stroke="#85755e" strokeWidth="2" />
          </svg>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="audio-play-circle"
            onClick={handlePlay}
          />
        </div>
      </div>
    );
  }

  if (style === 'telephone_memo') {
    return (
      <div className="rf-tel-memo" data-room-static-frame="true" dir="auto">
        <div className="rf-tel-header">WHILE YOU WERE OUT</div>
        <div className="rf-cd-row">
          <div className="audio-track-copy">
            <div className="audio-track-title" style={{ color: '#3a1821' }}>
              {title}
            </div>
            <div className="audio-track-artist" style={{ color: '#6b2634' }}>
              VOICE MSG · {timeDisplay}
            </div>
          </div>
          <PlayTrigger
            isPlaying={isPlaying}
            label={title}
            className="rf-vu-btn"
            onClick={handlePlay}
          />
        </div>
        <div className="rf-tel-checks">
          <span>[X] TELEPHONED</span>
          <span>[ ] RETURN CALL</span>
        </div>
      </div>
    );
  }

  /* patchbay_plate */
  return (
    <div className="rf-patchbay" data-room-static-frame="true" dir="auto">
      <div className="rf-patchbay-row">
        <svg viewBox="0 0 110 28" width="110" height="26" aria-hidden="true">
          <circle cx="16" cy="14" r="9" fill="#121417" stroke="#9ea5b0" strokeWidth="2.4" />
          <circle cx="48" cy="14" r="9" fill="#121417" stroke="#9ea5b0" strokeWidth="2.4" />
          <circle cx="80" cy="14" r="9" fill="#121417" stroke="#c99b44" strokeWidth="2.4" />
        </svg>
        <PlayTrigger
          isPlaying={isPlaying}
          label={title}
          className="rf-field-play"
          iconSize={13}
          onClick={handlePlay}
        />
      </div>
      <div className="rf-patchbay-strip">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
          <Radio size={12} aria-hidden="true" />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {title}
          </span>
        </span>
        <span>{timeDisplay}</span>
      </div>
    </div>
  );
}

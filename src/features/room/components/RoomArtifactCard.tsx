import { memo, type CSSProperties } from 'react';
import type { RoomAudioPlayerState } from '../hooks/useRoomAudioPlayer';
import type { RoomItem, RoomLayoutEntry } from '../types/roomTypes';
import { AudioArtifact } from './artifacts/AudioArtifact';
import { CollectorCardArtifact } from './artifacts/CollectorCardArtifact';
import { FlowersSignature } from './artifacts/FlowersSignature';
import { NoteArtifact } from './artifacts/NoteArtifact';
import { PhotoArtifact } from './artifacts/PhotoArtifact';
import { VideoArtifact } from './artifacts/VideoArtifact';

export interface RoomArtifactCardProps {
  entry: RoomLayoutEntry;
  audioPlayer: RoomAudioPlayerState;
  onSelect: (item: RoomItem) => void;
}

export const RoomArtifactCard = memo(function RoomArtifactCard({
  entry,
  audioPlayer,
  onSelect,
}: RoomArtifactCardProps) {
  const { item } = entry;
  const usesWashiTape = item.type === 'photo' && item.style === 'washi_tape';
  const isAudioType =
    item.type === 'audio' || item.type === 'voice' || item.type === 'song';

  const cardStyle = {
    left: `${entry.x}px`,
    top: `${entry.y}px`,
    width: `${entry.w}px`,
    '--tilt': `${entry.tiltDeg}deg`,
    '--pin-color': entry.pinColor,
    '--cx': entry.cx,
    '--cy': entry.cy,
    '--sx': entry.sx,
    '--sy': entry.sy,
    '--sb': entry.sb,
    '--pin-sx': entry.pinSx,
    '--pin-sy': entry.pinSy,
    '--cass-scale': entry.cassScale,
  } as CSSProperties;

  const isPlaying = audioPlayer.playingItemId === item.id;

  const renderArtifact = () => {
    switch (item.type) {
      case 'note':
        return <NoteArtifact item={item} />;
      case 'photo':
      case 'photos':
        return <PhotoArtifact item={item} />;
      case 'card':
        return <CollectorCardArtifact item={item} />;
      case 'voice':
      case 'audio':
      case 'song':
        return (
          <AudioArtifact
            item={item}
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
        return <VideoArtifact item={item} />;
    }
  };

  return (
    <div
      className="nl-wall-item-wrap"
      style={cardStyle}
      role="button"
      tabIndex={0}
      aria-label={item.title || item.caption || `${item.type} memory`}
      onClick={() => onSelect(item)}
      onMouseEnter={
        isAudioType ? () => audioPlayer.startHoverPreview(item) : undefined
      }
      onMouseLeave={
        isAudioType ? () => audioPlayer.stopHoverPreview(item.id) : undefined
      }
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(item);
        }
      }}
    >
      <div className="nl-wall-item-inner">
        {!usesWashiTape && <div className="nl-pushpin" aria-hidden="true" />}
        {renderArtifact()}
        <FlowersSignature signature={item.signature} seed={item.id} />
      </div>
    </div>
  );
});

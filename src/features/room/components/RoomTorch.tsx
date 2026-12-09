import { memo } from 'react';
import type { RoomVirtualTorch } from '../types/roomTypes';

export interface RoomTorchProps {
  torch: RoomVirtualTorch;
  lightsOn: boolean;
  onToggleLights: () => void;
  onUnlitAbyssClick: () => void;
}

export const RoomTorch = memo(function RoomTorch({
  torch,
  lightsOn,
  onToggleLights,
  onUnlitAbyssClick,
}: RoomTorchProps) {
  return (
    <div
      className={`nl-torch-mount ${torch.isLit ? 'torch-lit' : 'torch-unlit'}`}
      style={{ top: `${torch.topPx}px` }}
    >
      <label
        className="torch-container"
        onClick={(e) => {
          e.preventDefault();
          if (!lightsOn || torch.isLit) onToggleLights();
          else onUnlitAbyssClick();
        }}
      >
        {torch.index === 0 && (
          <div className="simple-text">{lightsOn ? 'Turn Off' : 'Click to Light'}</div>
        )}
        <div className="torch-wall-wash" aria-hidden="true" />
        <div className="torch-wall-shadow" aria-hidden="true" />
        <div className="torch-sconce-shadow" aria-hidden="true" />
        <div className="torch">
          <div className="light-effect" />
          <div className="glow-effect" />
          <div className="head">
            <div className="face top"><div /><div /><div /><div /></div>
            <div className="face left"><div /><div /><div /><div /></div>
            <div className="face right"><div /><div /><div /><div /></div>
          </div>
          <div className="stick">
            <div className="side side-left">{Array.from({ length: 16 }).map((_, i) => <div key={i} />)}</div>
            <div className="side side-right">{Array.from({ length: 16 }).map((_, i) => <div key={i} />)}</div>
          </div>
        </div>
      </label>
    </div>
  );
});

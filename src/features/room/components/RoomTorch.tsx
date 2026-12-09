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
  const handleClick = () => {
    if (!lightsOn || torch.isLit) {
      onToggleLights();
    } else {
      onUnlitAbyssClick();
    }
  };

  return (
    <button
      type="button"
      className={`nl-torch-mount ${torch.isLit ? 'torch-lit' : 'torch-unlit'}`}
      style={{ top: `${torch.topPx}px` }}
      onClick={handleClick}
      aria-label={
        torch.isLit
          ? lightsOn
            ? 'Extinguish wall torches'
            : 'Ignite wall torches'
          : 'Unlit abyss torch'
      }
      title={
        torch.isLit
          ? lightsOn
            ? 'Turn off torches'
            : 'Ignite torches'
          : 'Unlit torch — ignites when memories reach this depth'
      }
    >
      <span className="torch-rig" aria-hidden="true">
        <span className="torch-halo" />
        <span className="torch-flame">
          <span className="torch-flame-core" />
        </span>
        <span className="torch-ember" />
        <span className="torch-bowl" />
        <span className="torch-shaft" />
        <span className="torch-bracket" />
      </span>
    </button>
  );
});

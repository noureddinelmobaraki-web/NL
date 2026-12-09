import { memo, type CSSProperties } from 'react';
import {
  Award,
  Disc3,
  Film,
  FileText,
  Image,
  Images,
  Mic,
  Music,
  Plus,
  Youtube,
} from 'lucide-react';
import { RADIAL_ROOM_ACTIONS } from '../constants/roomConfig';
import type { RoomItemType } from '../types/roomTypes';

export interface RoomRadialDockProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onSelectType: (type: RoomItemType) => void;
}

function renderActionIcon(iconName: string) {
  switch (iconName) {
    case 'FileText':
      return <FileText size={16} />;
    case 'Image':
      return <Image size={16} />;
    case 'Images':
      return <Images size={16} />;
    case 'Award':
      return <Award size={16} />;
    case 'Mic':
      return <Mic size={16} />;
    case 'Disc3':
      return <Disc3 size={16} />;
    case 'Music':
      return <Music size={16} />;
    case 'Film':
      return <Film size={16} />;
    case 'Youtube':
      return <Youtube size={16} />;
    default:
      return <Plus size={16} />;
  }
}

export const RoomRadialDock = memo(function RoomRadialDock({
  isOpen,
  onToggleOpen,
  onSelectType,
}: RoomRadialDockProps) {
  return (
    <nav
      className={`nl-radial-dock ${isOpen ? 'is-open' : ''}`}
      aria-label="Pin memory to wall"
    >
      {RADIAL_ROOM_ACTIONS.map((action, index) => (
        <button
          key={action.type}
          type="button"
          className={`nl-radial-action ${action.gradClass}`}
          style={{ '--i': index } as CSSProperties}
          title={action.label}
          aria-label={action.label}
          tabIndex={isOpen ? 0 : -1}
          onClick={() => onSelectType(action.type)}
        >
          {renderActionIcon(action.icon)}
          <span className="nl-radial-label">{action.label}</span>
        </button>
      ))}
      <button
        type="button"
        className="nl-radial-toggle"
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close creation menu' : 'Add to wall'}
        onClick={onToggleOpen}
      >
        <Plus size={24} />
      </button>
    </nav>
  );
});

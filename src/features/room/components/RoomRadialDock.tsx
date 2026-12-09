import React, { memo, type CSSProperties } from 'react';
import {
  Plus,
  StickyNote,
  Image as ImageIcon,
  Images,
  Award,
  Mic,
  Headphones,
  Music,
  Clapperboard,
  Youtube,
} from 'lucide-react';
import type { RoomItemType } from '../types/roomTypes';

export interface RoomRadialDockProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onSelectType: (type: RoomItemType) => void;
}

const DOCK_ITEMS: Array<{
  type: RoomItemType;
  label: string;
  gradClass: string;
  iconColor: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { type: 'note',    label: 'Note',    gradClass: 'grad-note',      iconColor: '#2a1804', Icon: StickyNote },
  { type: 'photo',   label: 'Photo',   gradClass: 'grad-photo',     iconColor: '#042f2e', Icon: ImageIcon },
  { type: 'photos',  label: 'Photos',  gradClass: 'grad-stack',     iconColor: '#ffffff', Icon: Images },
  { type: 'card',    label: 'Card',    gradClass: 'grad-collector', iconColor: '#2a1602', Icon: Award },
  { type: 'voice',   label: 'Voice',   gradClass: 'grad-voice',     iconColor: '#ffffff', Icon: Mic },
  { type: 'audio',   label: 'Audio',   gradClass: 'grad-upload',    iconColor: '#ffffff', Icon: Headphones },
  { type: 'song',    label: 'Song',    gradClass: 'grad-song',      iconColor: '#ffffff', Icon: Music },
  { type: 'video',   label: 'Video',   gradClass: 'grad-video',     iconColor: '#ffffff', Icon: Clapperboard },
  { type: 'youtube', label: 'YouTube', gradClass: 'grad-youtube',   iconColor: '#ffffff', Icon: Youtube },
];

export const RoomRadialDock = memo(function RoomRadialDock({
  isOpen,
  onToggleOpen,
  onSelectType,
}: RoomRadialDockProps) {
  return (
    <div className="radial-dock-wrap">
      <nav
        className={`menu-tooltip ${isOpen ? 'is-open' : ''}`}
        aria-label="Pin memory to wall"
      >
        <button
          type="button"
          className="toggle"
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Close creation menu' : 'Add to wall'}
          onClick={onToggleOpen}
        >
          <Plus size={26} strokeWidth={2.6} />
        </button>

        {DOCK_ITEMS.map((item, index) => {
          const { Icon } = item;
          return (
            <li
              key={item.type}
              className="circle-box"
              style={{ '--i': index } as CSSProperties}
            >
              <button
                type="button"
                className={`anchor ${item.gradClass}`}
                style={{ color: item.iconColor }}
                title={item.label}
                aria-label={item.label}
                tabIndex={isOpen ? 0 : -1}
                onClick={() => onSelectType(item.type)}
              >
                <Icon size={20} strokeWidth={2.15} />
                <span className="dock-hover-pill" aria-hidden="true">
                  {item.label}
                </span>
              </button>
            </li>
          );
        })}
      </nav>
    </div>
  );
});

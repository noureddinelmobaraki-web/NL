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
  Library,
} from 'lucide-react';
import type { RoomItemType } from '../types/roomTypes';

export interface RoomRadialDockProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onSelectType: (type: RoomItemType) => void;
  onOpenCatalogPicker?: () => void;
}

type DockActionKey = RoomItemType | 'catalog';

const DOCK_ITEMS: Array<{
  key: DockActionKey;
  label: string;
  gradClass: string;
  iconColor: string;
  Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { key: 'note',    label: 'Note',    gradClass: 'grad-note',      iconColor: '#2a1804', Icon: StickyNote },
  { key: 'photo',   label: 'Photo',   gradClass: 'grad-photo',     iconColor: '#042f2e', Icon: ImageIcon },
  { key: 'photos',  label: 'Photos',  gradClass: 'grad-stack',     iconColor: '#ffffff', Icon: Images },
  { key: 'card',    label: 'Card',    gradClass: 'grad-collector', iconColor: '#2a1602', Icon: Award },
  { key: 'voice',   label: 'Voice',   gradClass: 'grad-voice',     iconColor: '#ffffff', Icon: Mic },
  { key: 'audio',   label: 'Audio',   gradClass: 'grad-upload',    iconColor: '#ffffff', Icon: Headphones },
  { key: 'song',    label: 'Song',    gradClass: 'grad-song',      iconColor: '#ffffff', Icon: Music },
  { key: 'video',   label: 'Video',   gradClass: 'grad-video',     iconColor: '#ffffff', Icon: Clapperboard },
  { key: 'youtube', label: 'YouTube', gradClass: 'grad-youtube',   iconColor: '#ffffff', Icon: Youtube },
  { key: 'catalog', label: 'Catalog', gradClass: 'grad-catalog',   iconColor: '#2a1602', Icon: Library },
];

export const RoomRadialDock = memo(function RoomRadialDock({
  isOpen,
  onToggleOpen,
  onSelectType,
  onOpenCatalogPicker,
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
              key={item.key}
              className="circle-box"
              style={{ '--i': index } as CSSProperties}
              aria-hidden={!isOpen}
              inert={!isOpen}
            >
              <button
                type="button"
                className={`anchor ${item.gradClass}`}
                style={{ color: item.iconColor }}
                title={item.label}
                aria-label={item.label}
                tabIndex={isOpen ? 0 : -1}
                onClick={() => {
                  if (item.key === 'catalog') {
                    onOpenCatalogPicker?.();
                  } else {
                    onSelectType(item.key);
                  }
                }}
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

import { memo } from 'react';
import { Flame } from 'lucide-react';

export interface RoomManifestoModalProps {
  open: boolean;
  onEnterDark: () => void;
  onEnterLit: () => void;
}

export const RoomManifestoModal = memo(function RoomManifestoModal({
  open,
  onEnterDark,
  onEnterLit,
}: RoomManifestoModalProps) {
  if (!open) return null;

  return (
    <div
      className="nl-frameless-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nlRoomManifestoTitle"
    >
      <div className="nl-manifesto-card">
        <h2 id="nlRoomManifestoTitle" className="nl-manifesto-title">
          The Eternal Wall · الجدار الأبدي
        </h2>
        <p className="nl-manifesto-copy" dir="ltr">
          Everything pinned to this plaster wall stays forever — notes, photos, voice memos,
          cassettes, collector cards, and songs. Torches ignite naturally as memories descend
          down the wall.
        </p>
        <p className="nl-manifesto-copy is-ar" dir="rtl">
          كل ما يُعلَّق على هذا الجدار يبقى أبديًا — مذكرات، صور، تسجيلات صوتية، أشرطة،
          بطاقات ذهبية، وأغانٍ. المشاعل تشتعل تلقائيًا كلما امتدت الذكريات نحو الأسفل.
        </p>
        <div className="nl-manifesto-actions">
          <button
            type="button"
            className="nl-manifesto-btn is-dark"
            onClick={onEnterDark}
          >
            Enter in Darkness (10%)
          </button>
          <button
            type="button"
            className="nl-manifesto-btn is-lit"
            onClick={onEnterLit}
          >
            <span className="inline-flex items-center gap-1.5">
              Ignite Torches &amp; Enter
              <Flame className="w-4 h-4" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
});

import { memo } from 'react';
import type { NoteStyle, RoomItem } from '../../types/roomTypes';
import { getNoteAutoMetrics } from '../../utils/roomLayoutMath';

export interface NoteArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
}

const NOTE_CLASS_MAP: Record<NoteStyle, string> = {
  curled: 'note-page-curled',
  pink: 'note-page-pink',
  parchment: 'note-page-parchment',
};

export const NoteArtifact = memo(function NoteArtifact({
  item,
  isFocus = false,
}: NoteArtifactProps) {
  const rawStyle = item.style;
  const noteStyle: NoteStyle =
    rawStyle === 'pink' || rawStyle === 'parchment' ? rawStyle : 'curled';
  const { fontSize } = getNoteAutoMetrics(item);

  return (
    <article
      className={NOTE_CLASS_MAP[noteStyle]}
      style={{ fontSize: `${isFocus ? 21 : fontSize}px` }}
      dir="auto"
    >
      {noteStyle === 'curled' && <div className="margin-line" aria-hidden="true" />}
      {item.title && item.title.trim().length > 0 && (
        <h3 className="note-title">{item.title}</h3>
      )}
      {item.body && item.body.trim().length > 0 && (
        <p className="note-body">{item.body}</p>
      )}
      {item.subtitle && item.subtitle.trim().length > 0 && (
        <div className="note-subtitle">{item.subtitle}</div>
      )}
    </article>
  );
});

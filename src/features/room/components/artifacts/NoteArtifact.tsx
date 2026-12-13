import { memo, type ReactNode } from 'react';
import type { NoteStyle, RoomItem } from '../../types/roomTypes';
import { getNoteAutoMetrics } from '../../utils/roomLayoutMath';

export interface NoteArtifactProps {
  item: RoomItem;
  isFocus?: boolean;
}

const VALID_NOTE_STYLES = new Set<NoteStyle>([
  'curled',
  'pink',
  'parchment',
  'vintage_telegram',
  'thermal_receipt',
  'library_wax_card',
  'blueprint_slip',
  'ticket_stub',
  'archival_stamp',
  'school_margin',
  'crisp_lined',
  'dark_callout',
  'airmail_slip',
  'matchbook_note',
]);

export function resolveNoteStyle(raw: string | undefined): NoteStyle {
  if (raw && VALID_NOTE_STYLES.has(raw as NoteStyle)) {
    return raw as NoteStyle;
  }
  return 'curled';
}

export interface NoteFrameShellProps {
  noteStyle: NoteStyle;
  fontSize?: number;
  extraClassName?: string;
  children: ReactNode;
}

export function NoteFrameShell({
  noteStyle,
  fontSize,
  extraClassName = '',
  children,
}: NoteFrameShellProps) {
  const extra = extraClassName ? ` ${extraClassName}` : '';
  const fontStyle = fontSize ? { fontSize: `${fontSize}px` } : undefined;

  if (noteStyle === 'curled' || noteStyle === 'pink' || noteStyle === 'parchment') {
    return (
      <article
        className={`note-page-${noteStyle}${extra}`}
        style={fontStyle}
        dir="auto"
      >
        {noteStyle === 'curled' && <div className="margin-line" aria-hidden="true" />}
        {children}
      </article>
    );
  }

  if (noteStyle === 'vintage_telegram') {
    return (
      <article
        className={`rf-note-base note-page-vintage_telegram${extra}`}
        style={fontStyle}
        data-room-static-frame="true"
        dir="auto"
      >
        <svg viewBox="0 0 48 48" className="rf-telegram-postmark" aria-hidden="true">
          <circle cx="24" cy="24" r="20" fill="none" stroke="#6b2e1e" strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="24" cy="24" r="14" fill="none" stroke="#6b2e1e" strokeWidth="1" />
          <text x="11" y="26" fontSize="6.5" fontWeight="700" fill="#6b2e1e" fontFamily="monospace">
            DISPATCH
          </text>
        </svg>
        <div className="rf-telegram-mast">WESTERN TELEGRAM</div>
        {children}
      </article>
    );
  }

  if (noteStyle === 'thermal_receipt') {
    return (
      <div className={`rf-receipt-wrap${extra}`} data-room-static-frame="true">
        <article className="rf-note-base note-page-thermal_receipt" style={fontStyle} dir="auto">
          <div className="rf-receipt-head">NL ARCHIVE RECEIPT</div>
          <div className="rf-receipt-div" aria-hidden="true" />
          {children}
          <div className="rf-receipt-div" aria-hidden="true" />
          <svg viewBox="0 0 180 24" width="100%" height="22" aria-hidden="true">
            <rect x="10" y="2" width="3" height="20" fill="#242422" />
            <rect x="16" y="2" width="1.5" height="20" fill="#242422" />
            <rect x="22" y="2" width="4" height="20" fill="#242422" />
            <rect x="30" y="2" width="2" height="20" fill="#242422" />
            <rect x="37" y="2" width="5" height="20" fill="#242422" />
            <rect x="47" y="2" width="1.5" height="20" fill="#242422" />
            <rect x="53" y="2" width="3" height="20" fill="#242422" />
            <rect x="61" y="2" width="2" height="20" fill="#242422" />
            <rect x="68" y="2" width="4" height="20" fill="#242422" />
            <rect x="77" y="2" width="2" height="20" fill="#242422" />
            <rect x="84" y="2" width="5" height="20" fill="#242422" />
            <rect x="94" y="2" width="1.5" height="20" fill="#242422" />
            <rect x="100" y="2" width="3" height="20" fill="#242422" />
            <rect x="108" y="2" width="4" height="20" fill="#242422" />
            <rect x="117" y="2" width="2" height="20" fill="#242422" />
            <rect x="124" y="2" width="3" height="20" fill="#242422" />
            <rect x="132" y="2" width="1.5" height="20" fill="#242422" />
            <rect x="139" y="2" width="4" height="20" fill="#242422" />
            <rect x="148" y="2" width="2" height="20" fill="#242422" />
            <rect x="155" y="2" width="5" height="20" fill="#242422" />
            <rect x="165" y="2" width="3" height="20" fill="#242422" />
          </svg>
        </article>
      </div>
    );
  }

  if (noteStyle === 'library_wax_card') {
    return (
      <div className={`rf-wax-wrap${extra}`} data-room-static-frame="true">
        <article className="rf-note-base note-page-library_wax_card" style={fontStyle} dir="auto">
          {children}
        </article>
        <svg viewBox="0 0 44 44" className="rf-wax-seal" aria-hidden="true">
          <path
            d="M22 3 C27 3 31 6 35 9 C39 13 41 18 40 24 C39 30 35 36 29 39 C23 41 16 40 11 36 C6 32 3 26 4 19 C5 12 10 6 16 4 Z"
            fill="#9b1d20"
            stroke="#5f1113"
            strokeWidth="1.2"
          />
          <circle cx="22" cy="22" r="11" fill="none" stroke="#d97577" strokeWidth="1" opacity="0.7" />
          <text x="15" y="25" fontSize="9" fontWeight="700" fill="#f3c5c6" fontFamily="serif">
            NL
          </text>
        </svg>
      </div>
    );
  }

  if (noteStyle === 'blueprint_slip') {
    return (
      <article
        className={`rf-note-base note-page-blueprint_slip${extra}`}
        style={fontStyle}
        data-room-static-frame="true"
        dir="auto"
      >
        {children}
        <div className="rf-blueprint-foot" aria-hidden="true">
          <svg viewBox="0 0 80 12" width="76" height="10">
            <line x1="0" y1="10" x2="80" y2="10" stroke="#f4f9ff" strokeWidth="1" />
            <line x1="0" y1="4" x2="0" y2="10" stroke="#f4f9ff" strokeWidth="1" />
            <line x1="20" y1="6" x2="20" y2="10" stroke="#f4f9ff" strokeWidth="1" />
            <line x1="40" y1="4" x2="40" y2="10" stroke="#f4f9ff" strokeWidth="1" />
            <line x1="60" y1="6" x2="60" y2="10" stroke="#f4f9ff" strokeWidth="1" />
            <line x1="80" y1="4" x2="80" y2="10" stroke="#f4f9ff" strokeWidth="1" />
          </svg>
          <span className="rf-blueprint-block">SCALE 1:10 · DWG-04</span>
        </div>
      </article>
    );
  }

  if (noteStyle === 'ticket_stub') {
    return (
      <div className={`rf-ticket-wrap${extra}`} data-room-static-frame="true">
        <article className="rf-note-base note-page-ticket_stub" style={fontStyle} dir="auto">
          <div className="rf-ticket-main">{children}</div>
          <div className="rf-ticket-stub-col" aria-hidden="true">
            ADMIT ONE · NO. 0419
          </div>
        </article>
      </div>
    );
  }

  if (noteStyle === 'archival_stamp') {
    return (
      <div className={`rf-archival-wrap${extra}`} data-room-static-frame="true">
        <article
          className="rf-note-base note-page-archival_stamp"
          style={fontStyle}
          dir="auto"
        >
          <svg viewBox="0 0 84 34" className="rf-archival-stamp-svg" aria-hidden="true">
            <rect x="2" y="2" width="80" height="30" rx="3" fill="none" stroke="#9e2a2b" strokeWidth="2" />
            <text x="12" y="21" fontSize="11" fontWeight="700" fill="#9e2a2b" fontFamily="monospace" letterSpacing="1">
              ARCHIVED
            </text>
          </svg>
          {children}
        </article>
      </div>
    );
  }

  if (noteStyle === 'airmail_slip') {
    return (
      <article
        className={`rf-note-base note-page-airmail_slip${extra}`}
        style={fontStyle}
        data-room-static-frame="true"
        dir="auto"
      >
        <div className="rf-airmail-inner">
          <svg viewBox="0 0 70 24" className="rf-airmail-stamp" aria-hidden="true">
            <rect x="1" y="1" width="68" height="22" rx="2" fill="none" stroke="#214275" strokeWidth="1.5" />
            <text x="8" y="15" fontSize="8.5" fontWeight="700" fill="#214275" fontFamily="monospace">
              PAR AVION
            </text>
          </svg>
          {children}
        </div>
      </article>
    );
  }

  if (noteStyle === 'matchbook_note') {
    return (
      <article
        className={`rf-note-base note-page-matchbook_note${extra}`}
        style={fontStyle}
        data-room-static-frame="true"
        dir="auto"
      >
        <div className="rf-match-striker" aria-hidden="true" />
        <div className="rf-match-body">{children}</div>
      </article>
    );
  }

  /* school_margin | crisp_lined | dark_callout */
  return (
    <article
      className={`rf-note-base note-page-${noteStyle}${extra}`}
      style={fontStyle}
      data-room-static-frame="true"
      dir="auto"
    >
      {children}
    </article>
  );
}

export const NoteArtifact = memo(function NoteArtifact({
  item,
  isFocus = false,
}: NoteArtifactProps) {
  const noteStyle = resolveNoteStyle(item.style);
  const { fontSize } = getNoteAutoMetrics(item);

  return (
    <NoteFrameShell noteStyle={noteStyle} fontSize={isFocus ? 21 : fontSize}>
      {item.title && item.title.trim().length > 0 && (
        <h3 className="note-title">{item.title}</h3>
      )}
      {item.body && item.body.trim().length > 0 && (
        <p className="note-body">{item.body}</p>
      )}
      {item.subtitle && item.subtitle.trim().length > 0 && (
        <div className="note-subtitle">{item.subtitle}</div>
      )}
    </NoteFrameShell>
  );
});

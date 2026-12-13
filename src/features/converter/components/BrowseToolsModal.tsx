import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BracketsAngle,
  BracketsCurly,
  Clock,
  Code,
  CurrencyDollar,
  FileArchive,
  FileCsv,
  FileMd,
  FilePdf,
  FileSql,
  Fingerprint,
  GitDiff,
  Globe,
  Hash,
  Key,
  LockKey,
  MagnifyingGlass,
  Palette,
  QrCode,
  ShieldCheck,
  Star,
  TerminalWindow,
  TextAa,
  X,
} from '@phosphor-icons/react';
import {
  CONVERTER_TOOL_CATEGORIES,
  searchConverterTools,
} from '../tools/toolRegistry';
import type { ConverterToolCategory, ConverterToolDefinition } from '../tools/toolTypes';

interface BrowseToolsModalProps {
  open: boolean;
  initialQuery?: string;
  initialCategory?: ConverterToolCategory | 'all';
  favoriteIds: string[];
  recentIds: string[];
  onToggleFavorite: (toolId: string) => void;
  onSelectTool: (tool: ConverterToolDefinition) => void;
  onClose: () => void;
}

export function renderConverterToolIcon(iconName: string, size = 18): React.ReactNode {
  switch (iconName) {
    case 'FilePdf':
      return <FilePdf size={size} weight="duotone" />;
    case 'FileArchive':
      return <FileArchive size={size} weight="duotone" />;
    case 'BracketsCurly':
      return <BracketsCurly size={size} weight="duotone" />;
    case 'BracketsAngle':
      return <BracketsAngle size={size} weight="duotone" />;
    case 'FileCsv':
      return <FileCsv size={size} weight="duotone" />;
    case 'FileSql':
      return <FileSql size={size} weight="duotone" />;
    case 'FileMd':
      return <FileMd size={size} weight="duotone" />;
    case 'Key':
      return <Key size={size} weight="duotone" />;
    case 'Fingerprint':
      return <Fingerprint size={size} weight="duotone" />;
    case 'Palette':
      return <Palette size={size} weight="duotone" />;
    case 'CurrencyDollar':
      return <CurrencyDollar size={size} weight="duotone" />;
    case 'ShieldCheck':
      return <ShieldCheck size={size} weight="duotone" />;
    case 'LockKey':
      return <LockKey size={size} weight="duotone" />;
    case 'QrCode':
      return <QrCode size={size} weight="duotone" />;
    case 'Globe':
      return <Globe size={size} weight="duotone" />;
    case 'GitDiff':
      return <GitDiff size={size} weight="duotone" />;
    case 'TerminalWindow':
      return <TerminalWindow size={size} weight="duotone" />;
    case 'TextAa':
      return <TextAa size={size} weight="duotone" />;
    case 'Clock':
      return <Clock size={size} weight="duotone" />;
    case 'Hash':
      return <Hash size={size} weight="duotone" />;
    default:
      return <Code size={size} weight="duotone" />;
  }
}

export const BrowseToolsModal: React.FC<BrowseToolsModalProps> = ({
  open,
  initialQuery = '',
  initialCategory = 'all',
  favoriteIds,
  recentIds,
  onToggleFavorite,
  onSelectTool,
  onClose,
}) => {
  const [query, setQuery] = useState<string>(initialQuery);
  const [category, setCategory] = useState<ConverterToolCategory | 'all'>(initialCategory);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setCategory(initialCategory);
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [open, initialQuery, initialCategory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const tools = useMemo(() => searchConverterTools(query, category), [query, category]);

  if (!open) return null;

  return (
    <div
      className="cf-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Browse All Converter Tools"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cf-modal">
        <div className="cf-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <MagnifyingGlass size={18} weight="bold" />
            <span style={{ fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              CARTRIDGE LIBRARY — 26 LOCAL TOOLS
            </span>
          </div>
          <button type="button" className="cf-keycap cf-keycap--sm" onClick={onClose} aria-label="Close library">
            <X size={15} weight="bold" />
            ESC
          </button>
        </div>

        <div className="cf-modal-body">
          <input
            ref={searchInputRef}
            className="cf-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools (pdf, zip, yaml, sql, qr, cron, hash, diff, currency)..."
          />

          <div className="cf-segmented">
            {CONVERTER_TOOL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`cf-keycap cf-keycap--sm ${category === cat.id ? 'is-active' : ''}`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {tools.length === 0 ? (
            <div className="cf-banner">
              <span>No tool cartridge matched &quot;{query}&quot;. Try clearing the search filter.</span>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: '10px',
              }}
            >
              {tools.map((tool) => {
                const isFav = favoriteIds.includes(tool.id);
                const isRecent = recentIds.includes(tool.id);
                return (
                  <div
                    key={tool.id}
                    className="cf-cartridge"
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectTool(tool)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTool(tool);
                      }
                    }}
                  >
                    <div className="cf-cartridge-top">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        {renderConverterToolIcon(tool.iconName, 18)}
                        <span className="cf-spec-tag">{tool.badge || tool.category}</span>
                      </span>
                      <button
                        type="button"
                        className="cf-keycap cf-keycap--sm"
                        style={{ padding: '4px 6px' }}
                        aria-label={isFav ? `Unpin ${tool.shortName}` : `Pin ${tool.shortName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(tool.id);
                        }}
                      >
                        <Star size={13} weight={isFav ? 'fill' : 'regular'} />
                      </button>
                    </div>
                    <div className="cf-cartridge-name">{tool.name}</div>
                    <div className="cf-cartridge-desc">{tool.description}</div>
                    {isRecent && (
                      <span className="cf-mono-label" style={{ color: '#B53508' }}>
                        RECENTLY USED
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

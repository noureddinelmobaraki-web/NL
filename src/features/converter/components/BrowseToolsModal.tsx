import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
import { searchConverterTools } from '../tools/toolRegistry';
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

const COMPACT_CATEGORIES: Array<{ id: ConverterToolCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'pdf', label: 'PDF' },
  { id: 'media', label: 'Archive' },
  { id: 'data', label: 'Data' },
  { id: 'code', label: 'Code' },
  { id: 'security', label: 'Security' },
  { id: 'text', label: 'Text' },
  { id: 'time', label: 'Time' },
  { id: 'color', label: 'Color' },
  { id: 'finance', label: 'Finance' },
];

const COMPACT_TOOL_META: Record<string, { title: string; pair: string }> = {
  'pdf-studio': { title: 'PDF Studio', pair: 'MERGE · SPLIT · ROTATE' },
  'zip-archive': { title: 'ZIP', pair: 'INSPECT · PACK' },
  'json-format': { title: 'JSON', pair: 'FORMAT · VALIDATE' },
  'yaml-json': { title: 'YAML ↔ JSON', pair: 'YAML · JSON' },
  'xml-json': { title: 'XML ↔ JSON', pair: 'XML · JSON' },
  'csv-json': { title: 'CSV ↔ JSON', pair: 'CSV · TSV · JSON' },
  'sql-format': { title: 'SQL', pair: 'FORMAT · DIALECTS' },
  'markdown-html': { title: 'MD ↔ HTML', pair: 'MARKDOWN · HTML' },
  'json-to-ts': { title: 'JSON → TS', pair: 'INFER · TYPES' },
  'base64-codec': { title: 'Base64', pair: 'ENCODE · DECODE' },
  'jwt-decode': { title: 'JWT', pair: 'HEADER · CLAIMS' },
  'webcrypto-hash': { title: 'SHA-256', pair: 'SHA · DIGEST' },
  'hmac-sign': { title: 'HMAC', pair: 'SIGN · HEX · B64' },
  'id-password-gen': { title: 'UUID / ULID', pair: 'UUID · PASSWORDS' },
  'qr-generator': { title: 'QR Code', pair: 'SVG · PNG · WIFI' },
  'url-codec': { title: 'URL', pair: 'PARSE · ENCODE' },
  'html-unicode-codec': { title: 'HTML / Unicode', pair: 'ESCAPE · DECODE' },
  'text-diff': { title: 'Diff', pair: 'LINES · WORDS · JSON' },
  'regex-tester': { title: 'Regex', pair: 'MATCH · GROUPS' },
  'case-converter': { title: 'Case', pair: 'CAMEL · SNAKE · KEBAB' },
  'text-lines-inspector': { title: 'Lines', pair: 'STATS · DEDUPE · SORT' },
  'cron-explainer': { title: 'Cron', pair: 'SCHEDULE · PARSE' },
  'timestamp-converter': { title: 'Unix Time', pair: 'EPOCH · ISO-8601' },
  'number-base-bytes': { title: 'Number Base', pair: 'HEX · BIN · BYTES' },
  'color-convert': { title: 'Color', pair: 'HEX · RGB · HSL' },
  'currency-live': { title: 'Currency', pair: '150+ RATES' },
};

export function renderConverterToolIcon(iconName: string, size = 20): React.ReactNode {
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
    <section
      className="flex w-full flex-1 flex-col bg-white"
      aria-label="All Converter Tools"
    >
      {/* Minimal Top Control Bar */}
      <div className="flex flex-wrap items-center gap-2 border-y border-[#E5E7EB] px-3 py-2 sm:gap-3 sm:px-6 sm:py-3">
        <button
          type="button"
          onClick={onClose}
          className="nlc-icon-btn"
          aria-label="Back to dropzone"
        >
          <ArrowLeft size={15} weight="bold" />
          <span>Back</span>
        </button>

        <div className="relative min-w-0 flex-1 sm:min-w-[200px] sm:max-w-sm">
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7280]"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search formats or tools..."
            aria-label="Search formats or tools"
            className="h-11 sm:h-10 w-full rounded-md border border-[#E5E7EB] bg-white pl-9 pr-8 text-base sm:text-[13px] text-[#111111] placeholder:text-[#9CA3AF] focus:border-[#111111] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111111]"
            >
              <X size={13} weight="bold" />
            </button>
          )}
        </div>

        <div
          className="flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0"
          role="tablist"
          aria-label="Tool categories"
        >
          {COMPACT_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`min-h-[44px] sm:min-h-[36px] shrink-0 rounded-md px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11.5px] sm:text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#111111] text-white'
                    : 'bg-transparent text-[#52525B] hover:bg-[#F5F5F4] hover:text-[#111111]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Seamless Attached-Tile Grid */}
      {tools.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-6 py-16 text-sm text-[#6B7280]">
          No tools matched &quot;{query}&quot;.
        </div>
      ) : (
        <div className="w-full flex-1 pb-10">
          <div className="nlc-tile-grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {tools.map((tool) => {
              const isFav = favoriteIds.includes(tool.id);
              const meta = COMPACT_TOOL_META[tool.id] ?? {
                title: tool.shortName,
                pair: (tool.badge || tool.category).toUpperCase(),
              };

              return (
                <div
                  key={tool.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectTool(tool)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectTool(tool);
                    }
                  }}
                  className="nlc-tile group !p-3 sm:!p-4"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-[#111111]">
                      {renderConverterToolIcon(tool.iconName, 20)}
                    </span>
                    <button
                      type="button"
                      aria-label={isFav ? `Unpin ${meta.title}` : `Pin ${meta.title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(tool.id);
                      }}
                      className={`inline-flex h-11 w-11 -mr-2 -mt-2 sm:m-0 sm:h-7 sm:w-7 items-center justify-center rounded text-[#6B7280] transition-opacity hover:text-[#111111] ${
                        isFav ? 'opacity-100 text-[#111111]' : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100 focus-visible:opacity-100'
                      }`}
                    >
                      <Star size={14} weight={isFav ? 'fill' : 'regular'} />
                    </button>
                  </div>

                  <div className="w-full min-w-0">
                    <div className="truncate text-[13px] font-bold text-[#111111]">
                      {meta.title}
                    </div>
                    <div className="nlc-tile-sub mt-0.5">{meta.pair}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

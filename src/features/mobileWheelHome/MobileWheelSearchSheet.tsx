import { memo, useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { Search, X } from 'lucide-react';
import { MobileWheelIcon } from './MobileWheelIcon';
import type { MobileWheelItem, MobileWheelSlice } from './mobileWheelCatalog';
import { isNativeMultiTabClick, resolveWheelDestinationHref } from './wheelDestinationLink';
import { normalize } from '../music/utils/search';

interface SearchEntry {
  item: MobileWheelItem;
  worldTitle: string;
  searchHaystack: string;
}

export interface MobileWheelSearchSheetProps {
  slices: readonly MobileWheelSlice[];
  query: string;
  onQueryChange: (next: string) => void;
  onClose: () => void;
  isAdminUser: boolean;
  hiddenOrbSet: ReadonlySet<string>;
  onWarmItem: (item: MobileWheelItem) => void;
  onLaunchItem: (item: MobileWheelItem, e: MouseEvent<HTMLAnchorElement>) => void;
}

export const MobileWheelSearchSheet = memo(function MobileWheelSearchSheet({
  slices,
  query,
  onQueryChange,
  onClose,
  isAdminUser,
  hiddenOrbSet,
  onWarmItem,
  onLaunchItem,
}: MobileWheelSearchSheetProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function' ||
      !window.matchMedia('(pointer: fine)').matches
    ) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, []);

  const searchEntries = useMemo<readonly SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];
    for (const slice of slices) {
      for (const item of slice.items) {
        const rawParts = [
          item.id,
          item.label,
          item.sub,
          slice.title,
          item.route,
          ...(item.keywords ?? []),
        ].join(' ');
        entries.push({
          item,
          worldTitle: slice.title,
          searchHaystack: `${rawParts.toLowerCase()} ${normalize(rawParts)}`,
        });
      }
    }
    return entries;
  }, [slices]);

  const filteredEntries = useMemo(() => {
    const rawQ = query.trim().toLowerCase();
    const normQ = normalize(query);
    if (!rawQ && !normQ) return searchEntries;
    return searchEntries.filter(
      (entry) =>
        (rawQ.length > 0 && entry.searchHaystack.includes(rawQ)) ||
        (normQ.length > 0 && entry.searchHaystack.includes(normQ)),
    );
  }, [searchEntries, query]);

  return (
    <div
      className="mwh-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search destinations"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="mwh-sheet">
        <div className="mwh-search-bar">
          <Search size={18} strokeWidth={2.2} className="mwh-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            className="mwh-search-input"
            placeholder="Search all destinations..."
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            aria-label="Search destinations"
          />
          <button
            type="button"
            className="mwh-search-close"
            aria-label="Close search"
            onClick={onClose}
          >
            <X size={16} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>

        <div className="mwh-search-list">
          {filteredEntries.length === 0 ? (
            <div className="mwh-search-empty">No matching destinations</div>
          ) : (
            filteredEntries.map(({ item, worldTitle }) => {
              const isAdminHidden = isAdminUser && hiddenOrbSet.has(item.id);
              return (
                <a
                  key={`${worldTitle}:${item.id}`}
                  href={resolveWheelDestinationHref(item.route)}
                  className="mwh-search-row"
                  onPointerDown={() => onWarmItem(item)}
                  onFocus={() => onWarmItem(item)}
                  onClick={(e) => {
                    if (isNativeMultiTabClick(e)) return;
                    e.preventDefault();
                    onClose();
                    onLaunchItem(item, e);
                  }}
                >
                  <div className="mwh-search-row-left">
                    <MobileWheelIcon name={item.icon} size={20} active />
                    <div className="mwh-search-row-copy">
                      <span className="mwh-search-row-title">
                        {item.label}
                        {isAdminHidden && (
                          <span className="mwh-admin-hidden-tag"> · Hidden</span>
                        )}
                      </span>
                      <span className="mwh-search-row-sub">{item.sub}</span>
                    </div>
                  </div>
                  <span className="mwh-search-row-world">{worldTitle}</span>
                </a>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
});

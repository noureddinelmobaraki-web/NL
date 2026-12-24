import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { MobileWheelIcon } from './MobileWheelIcon';
import type { MobileWheelItem, MobileWheelSlice } from './mobileWheelCatalog';
import { resolveItemSkin } from './worldSkinPreviews';
import { isNativeMultiTabClick, resolveWheelDestinationHref } from './wheelDestinationLink';
import { normalize } from '../music/utils/search';

export interface MobileWheelAllWorldsSheetProps {
  slices: readonly MobileWheelSlice[];
  onClose: () => void;
  isAdminUser: boolean;
  hiddenOrbSet: ReadonlySet<string>;
  onWarmItem: (item: MobileWheelItem) => void;
  onLaunchItem: (item: MobileWheelItem, origin?: { clientX?: number; clientY?: number }) => void;
}

export function MobileWheelAllWorldsSheet({
  slices,
  onClose,
  isAdminUser,
  hiddenOrbSet,
  onWarmItem,
  onLaunchItem,
}: MobileWheelAllWorldsSheetProps) {
  const [filter, setFilter] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const totalCount = useMemo(
    () => slices.reduce((sum, slice) => sum + slice.items.length, 0),
    [slices],
  );

  const filteredSlices = useMemo(() => {
    const rawQ = filter.trim().toLowerCase();
    const normQ = normalize(filter);
    if (!rawQ && !normQ) return slices;
    const matchesText = (raw: string): boolean => {
      if (rawQ && raw.toLowerCase().includes(rawQ)) return true;
      if (normQ && normalize(raw).includes(normQ)) return true;
      return false;
    };
    return slices
      .map((slice) => {
        const sliceMatches = matchesText(`${slice.title} ${slice.tagline}`);
        const items = sliceMatches
          ? slice.items
          : slice.items.filter((item) =>
              matchesText(
                [item.id, item.label, item.sub, item.route, ...(item.keywords ?? [])].join(' '),
              ),
            );
        return { ...slice, items };
      })
      .filter((slice) => slice.items.length > 0);
  }, [filter, slices]);

  const handleCardClick = (item: MobileWheelItem, e: MouseEvent<HTMLAnchorElement>) => {
    if (isNativeMultiTabClick(e)) return;
    e.preventDefault();
    onClose();
    onLaunchItem(item, { clientX: e.clientX, clientY: e.clientY });
  };

  return (
    <div
      className="mwh-allworlds-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="All NL Worlds Directory"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mwh-allworlds-panel">
        <div className="mwh-allworlds-header">
          <div className="mwh-allworlds-title-wrap">
            <span className="mwh-allworlds-eyebrow">ALL WORLDS MAP</span>
            <h2 className="mwh-allworlds-title">{totalCount} Destinations across 7 Worlds</h2>
          </div>

          <div className="mwh-allworlds-controls">
            <label className="mwh-allworlds-search-box">
              <Search size={15} strokeWidth={2.2} aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                className="mwh-allworlds-search-input"
                placeholder="Filter worlds, labs, or routes..."
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label="Filter all NL worlds"
              />
            </label>

            <button
              type="button"
              className="mwh-allworlds-close"
              aria-label="Close All Worlds map"
              onClick={onClose}
            >
              <X size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mwh-allworlds-scroll">
          {filteredSlices.length === 0 ? (
            <div className="mwh-allworlds-empty">No matching destinations found.</div>
          ) : (
            <div className="mwh-allworlds-grid">
              {filteredSlices.map((slice) => (
                <section key={slice.id} className="mwh-allworlds-group">
                  <div className="mwh-allworlds-group-head">
                    <span className="mwh-allworlds-group-icon">
                      <MobileWheelIcon name={slice.icon} size={17} active />
                    </span>
                    <div className="mwh-allworlds-group-meta">
                      <h3 className="mwh-allworlds-group-title">{slice.title}</h3>
                      <span className="mwh-allworlds-group-count">{slice.items.length}</span>
                    </div>
                  </div>

                  <div className="mwh-allworlds-items">
                    {slice.items.map((item) => {
                      const isHidden = isAdminUser && hiddenOrbSet.has(item.id);
                      return (
                        <a
                          key={item.id}
                          href={resolveWheelDestinationHref(item.route)}
                          className="mwh-allworlds-card"
                          data-skin-preview={resolveItemSkin(item.id)}
                          onPointerEnter={() => onWarmItem(item)}
                          onFocus={() => onWarmItem(item)}
                          onClick={(e) => handleCardClick(item, e)}
                        >
                          <span className="mwh-allworlds-card-icon">
                            <MobileWheelIcon name={item.icon} size={18} />
                          </span>
                          <span className="mwh-allworlds-card-body">
                            <span className="mwh-allworlds-card-label">
                              {item.label}
                              {isHidden && <span className="mwh-admin-hidden-tag"> (Hidden)</span>}
                            </span>
                            <span className="mwh-allworlds-card-sub">{item.sub}</span>
                          </span>
                          <span className="mwh-allworlds-card-route">
                            <span>{item.route}</span>
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          <footer
            className="mwh-allworlds-footer mt-4 pt-3 border-t border-white/10"
            aria-label="Platform and Portals"
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/55 mb-2">
              المنصة والبوابات · Platform &amp; Portals
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { href: '/accounts', label: 'Accounts · الحسابات' },
                { href: '/portrait', label: 'Portrait · البورتريه' },
                { href: '/portal', label: 'Portal · البوابة' },
                { href: '/videos', label: 'Videos · الفيديو' },
                { href: '/series', label: 'Series · المسلسلات' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => onClose()}
                  className="mwh-allworlds-footer-link inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-white/12 bg-white/5 hover:bg-white/12 text-xs font-semibold text-white/85 transition"
                >
                  <span>{link.label}</span>
                  <ArrowUpRight size={12} strokeWidth={2.2} aria-hidden="true" />
                </a>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}

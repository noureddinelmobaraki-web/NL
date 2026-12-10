import { memo, useMemo, type MouseEvent, type RefObject } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { MobileWheelIcon } from './MobileWheelIcon';
import type { PaintedCardFrame } from './painterlyGeometry';
import type {
  MobileWheelItem,
  MobileWheelLayoutBlock,
  MobileWheelSlice,
} from './mobileWheelCatalog';

export interface MobileWheelBentoPanelProps {
  subPanelRef: RefObject<HTMLElement | null>;
  activeSlice: MobileWheelSlice | null;
  expanded: boolean;
  hasOpenedOnce: boolean;
  headerFrame: PaintedCardFrame;
  cardFrameMap: Record<string, PaintedCardFrame>;
  isAdminUser: boolean;
  hiddenOrbSet: ReadonlySet<string>;
  onCollapse: () => void;
  onWarmItem: (item: MobileWheelItem) => void;
  onLaunchItem: (item: MobileWheelItem, e: MouseEvent<HTMLButtonElement>) => void;
}

function CardBrushOverlay({ frame }: { frame: PaintedCardFrame }) {
  return (
    <svg
      className="mwh-card-brush-overlay"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polygon className="mwh-card-rim" points={frame.rimPoints} />
      {frame.tails.map((tailD, idx) => (
        <path key={idx} className="mwh-card-tail" d={tailD} />
      ))}
    </svg>
  );
}

export const MobileWheelBentoPanel = memo(function MobileWheelBentoPanel({
  subPanelRef,
  activeSlice,
  expanded,
  hasOpenedOnce,
  headerFrame,
  cardFrameMap,
  isAdminUser,
  hiddenOrbSet,
  onCollapse,
  onWarmItem,
  onLaunchItem,
}: MobileWheelBentoPanelProps) {
  const activeLayoutBlocks = useMemo<readonly MobileWheelLayoutBlock[]>(() => {
    if (!activeSlice) return [];
    if (activeSlice.layout && activeSlice.layout.length > 0) {
      return activeSlice.layout;
    }
    return activeSlice.items.map((item) => ({
      kind: 'single' as const,
      id: item.id,
      span2: activeSlice.items.length === 1,
    }));
  }, [activeSlice]);

  const activeItemById = useMemo(() => {
    const map = new Map<string, MobileWheelItem>();
    if (!activeSlice) return map;
    for (const item of activeSlice.items) {
      map.set(item.id, item);
    }
    return map;
  }, [activeSlice]);

  const isSingleItemWorld = Boolean(activeSlice && activeSlice.items.length === 1);

  return (
    <section
      ref={subPanelRef}
      className="mwh-subpanel"
      aria-label={activeSlice ? `${activeSlice.title} destinations` : 'Destinations'}
      aria-hidden={!expanded}
    >
      {hasOpenedOnce && activeSlice && (
        <>
          <div className="mwh-sub-header-wrap">
            <div className="mwh-sub-header" style={{ clipPath: headerFrame.cssClip }}>
              <div className="mwh-sub-header-left">
                <MobileWheelIcon name={activeSlice.icon} size={24} active={expanded} />
                <div className="mwh-sub-header-meta">
                  <h2 className="mwh-sub-title">{activeSlice.title}</h2>
                  <p className="mwh-sub-tagline">{activeSlice.tagline}</p>
                </div>
              </div>

              <button
                type="button"
                className="mwh-wheel-back-btn"
                onClick={onCollapse}
                aria-label="Return to full wheel"
              >
                <X size={14} strokeWidth={2.5} aria-hidden="true" />
                <span>Wheel</span>
              </button>
            </div>

            <CardBrushOverlay frame={headerFrame} />
          </div>

          <div className="mwh-grid">
            {activeLayoutBlocks.map((block) => {
              if (block.kind === 'single') {
                const item = activeItemById.get(block.id);
                if (!item) return null;

                const key = `${activeSlice.id}:s:${block.id}`;
                const frame = cardFrameMap[key] ?? headerFrame;
                const isSpan2 = Boolean(block.span2 || isSingleItemWorld);
                const isAdminHidden = isAdminUser && hiddenOrbSet.has(item.id);

                return (
                  <div key={key} className={`mwh-card-wrap${isSpan2 ? ' span-2' : ''}`}>
                    <button
                      type="button"
                      className={`mwh-card${isSingleItemWorld ? ' is-hero' : isSpan2 ? ' is-wide' : ''}`}
                      style={{ clipPath: frame.cssClip }}
                      onPointerDown={() => onWarmItem(item)}
                      onClick={(e) => onLaunchItem(item, e)}
                    >
                      {isSpan2 ? (
                        <>
                          <div className="mwh-card-lead">
                            <MobileWheelIcon
                              name={item.icon}
                              size={isSingleItemWorld ? 28 : 22}
                              active={expanded}
                            />
                            <div className="mwh-card-copy">
                              <span className="mwh-card-title">
                                {item.label}
                                {isAdminHidden && (
                                  <span className="mwh-admin-hidden-tag"> · Hidden</span>
                                )}
                              </span>
                              <span className="mwh-card-sub">{item.sub}</span>
                            </div>
                          </div>
                          <ArrowUpRight
                            size={16}
                            strokeWidth={2.2}
                            className="mwh-card-arrow"
                            aria-hidden="true"
                          />
                        </>
                      ) : (
                        <>
                          <div className="mwh-card-head">
                            <MobileWheelIcon name={item.icon} size={21} active={expanded} />
                            <ArrowUpRight
                              size={13}
                              strokeWidth={2.2}
                              className="mwh-card-arrow"
                              aria-hidden="true"
                            />
                          </div>
                          <div className="mwh-card-copy">
                            <span className="mwh-card-title">
                              {item.label}
                              {isAdminHidden && (
                                <span className="mwh-admin-hidden-tag"> · Hidden</span>
                              )}
                            </span>
                            <span className="mwh-card-sub">{item.sub}</span>
                          </div>
                        </>
                      )}
                    </button>

                    <CardBrushOverlay frame={frame} />
                  </div>
                );
              }

              const firstItem = activeItemById.get(block.ids[0]);
              const secondItem = activeItemById.get(block.ids[1]);
              if (!firstItem && !secondItem) return null;

              const groupKey = `${activeSlice.id}:g:${block.title}:${block.ids.join('-')}`;
              const frame = cardFrameMap[groupKey] ?? headerFrame;
              const pair = [firstItem, secondItem].filter(
                (entry): entry is MobileWheelItem => Boolean(entry),
              );

              return (
                <div key={groupKey} className="mwh-card-wrap">
                  <div className="mwh-ios-group" style={{ clipPath: frame.cssClip }}>
                    <div className="mwh-ios-group-title">{block.title}</div>
                    <div className="mwh-ios-group-row">
                      {pair.map((item) => {
                        const isAdminHidden = isAdminUser && hiddenOrbSet.has(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className="mwh-ios-mini"
                            onPointerDown={() => onWarmItem(item)}
                            onClick={(e) => onLaunchItem(item, e)}
                          >
                            <MobileWheelIcon name={item.icon} size={18} active={expanded} />
                            <span className="mwh-ios-mini-label">
                              {item.label}
                              {isAdminHidden && <span className="mwh-admin-hidden-tag"> ·</span>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <CardBrushOverlay frame={frame} />
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
});

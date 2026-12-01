import { memo } from 'react';
import { m, AnimatePresence } from 'framer-motion';
import { Compass, ChevronDown } from 'lucide-react';
import type { SwitcherDest, SwitcherBranch } from './notch.types';
import { SmartLink } from '../common/SmartLink';

const springExpand = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 30,
  mass: 0.75,
};

interface Props {
  destinations: SwitcherDest[];
  reduceMotion: boolean;
  isMobile: boolean;
  branch: SwitcherBranch | null;
  onBranch: (b: SwitcherBranch) => void;
}

function SwitcherPanelBase({ destinations, reduceMotion, isMobile, branch, onBranch }: Props) {
  if (isMobile) {
    return (
      <div className="notch-cc" dir="ltr" role="none">
        {/* Destinations / Go To (4-column Control Center App Plinths) */}
        <section className="notch-cc__module" aria-label="Destinations">
          <header className="notch-cc__module-head">
            <span className="notch-cc__module-ico">
              <Compass size={13} />
            </span>
            <span className="notch-cc__module-title">Go To</span>
            <span className="notch-cc__module-badge">
              {destinations.length} Apps
            </span>
          </header>
          <div className="notch-cc__dest-grid" role="group" aria-label="Destinations">
            {destinations.map((d) =>
              d.href ? (
                <SmartLink
                  key={d.id}
                  href={d.href}
                  role="menuitem"
                  className={`notch-cc__dest-tile no-underline ${d.isActive ? 'is-active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                  onNavigate={() => {
                    d.onClick();
                  }}
                  aria-label={d.ariaLabel ?? d.label}
                  title={d.title ?? d.label}
                >
                  <span className="notch-tile__lum" aria-hidden="true" />
                  <span className="notch-cc__dest-orb">{d.icon}</span>
                  <span className="notch-cc__dest-label">{d.label}</span>
                </SmartLink>
              ) : (
                <button
                  key={d.id}
                  type="button"
                  role="menuitem"
                  className={`notch-cc__dest-tile ${d.isActive ? 'is-active' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    d.onClick();
                  }}
                  aria-label={d.ariaLabel ?? d.label}
                  title={d.title ?? d.label}
                >
                  <span className="notch-tile__lum" aria-hidden="true" />
                  <span className="notch-cc__dest-orb">{d.icon}</span>
                  <span className="notch-cc__dest-label">{d.label}</span>
                </button>
              ),
            )}
          </div>
        </section>
      </div>
    );
  }

  const isOpen = branch === 'dest';
  const gridInitial = reduceMotion ? false : { opacity: 0, height: 0, scale: 0.96 };
  const gridAnimate = reduceMotion ? {} : { opacity: 1, height: 'auto', scale: 1 };
  const gridExit = reduceMotion ? {} : { opacity: 0, height: 0, scale: 0.96 };
  const gridTransition = reduceMotion ? { duration: 0 } : springExpand;

  return (
    <div className="notch-tree is-desktop" dir="ltr" role="none">
      <div className="notch-tree__branch" data-branch="dest" data-open={isOpen}>
        <button
          type="button"
          className={`notch-tree__root ${isOpen ? 'is-open' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onBranch('dest');
          }}
          aria-expanded={isOpen}
        >
          <span className="notch-tree__ico">
            <Compass size={16} />
          </span>
          <span className="notch-tree__label">Go to</span>
          <ChevronDown
            className={`notch-tree__caret ${isOpen ? 'is-open' : ''}`}
            size={14}
            aria-hidden="true"
          />
        </button>
        <AnimatePresence initial={false}>
          {isOpen && (
            <m.div
              key="dest-grid"
              className="notch-tree__grid"
              role="menu"
              initial={gridInitial}
              animate={gridAnimate}
              exit={gridExit}
              transition={gridTransition}
            >
              <div className="notch-tree__grid-inner" data-branch="dest">
                {destinations.map((d) =>
                  d.href ? (
                    <SmartLink
                      key={d.id}
                      href={d.href}
                      role="menuitem"
                      className={`notch-tree__leaf no-underline ${d.isActive ? 'is-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                      }}
                      onNavigate={() => {
                        d.onClick();
                      }}
                      aria-label={d.ariaLabel ?? d.label}
                      title={d.title ?? d.label}
                    >
                      <span className="notch-tile__lum" aria-hidden="true" />
                      <span className="notch-tree__ico">{d.icon}</span>
                      <span className="notch-tree__label">{d.label}</span>
                    </SmartLink>
                  ) : (
                    <button
                      key={d.id}
                      type="button"
                      role="menuitem"
                      className={`notch-tree__leaf ${d.isActive ? 'is-active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        d.onClick();
                      }}
                      aria-label={d.ariaLabel ?? d.label}
                      title={d.title ?? d.label}
                    >
                      <span className="notch-tile__lum" aria-hidden="true" />
                      <span className="notch-tree__ico">{d.icon}</span>
                      <span className="notch-tree__label">{d.label}</span>
                    </button>
                  ),
                )}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export const SwitcherPanel = memo(SwitcherPanelBase);
export default SwitcherPanel;

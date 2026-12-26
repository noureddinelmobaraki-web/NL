import { memo, useState, useEffect, useCallback, useRef, type MouseEvent } from "react";
import { useDeviceType } from "../hooks/useDeviceType";
import { Home, Music2, Camera, Aperture, Pause, Play, Gamepad2, Film, Monitor, AudioLines, Users, LayoutGrid, X } from 'lucide-react';
import { useTranslation } from "react-i18next";
import { setGenieOriginFromElement } from "../transitions/genieOrigin";
import { useAppActions } from '../context/AppContext';
import { useBackToClose } from '../hooks/useBackToClose';
import { buildNlUrl } from '../utils/nlRouter';
import { SmartLink } from './common/SmartLink';

interface MobileNavBarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  isBgPlaying: boolean;
  onToggleBg: () => void;
}

interface NavTabItem {
  id: string;
  Icon: typeof Home;
  label: string;
  href?: string;
  isGames?: boolean;
  isMovies?: boolean;
  isXp?: boolean;
  isMusic?: boolean;
  isAccounts?: boolean;
  isAction?: boolean;
  isMore?: boolean;
}

export const MobileNavBar = memo(function MobileNavBar({
  currentPage,
  onNavigate,
  isBgPlaying,
  onToggleBg,
}: MobileNavBarProps) {
  const { isMobile, isTablet } = useDeviceType();
  const { t, i18n } = useTranslation();
  const { openGames, openMovies, openXp, openMusic, openAccounts } = useAppActions();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const wasMoreOpenRef = useRef(false);

  const closeMore = useCallback(() => setIsMoreOpen(false), []);
  useBackToClose(isMoreOpen, closeMore, {
    priority: 35,
    layerId: 'nl-mobile-more-sheet',
  });

  useEffect(() => {
    if (!isMoreOpen) {
      if (wasMoreOpenRef.current) {
        wasMoreOpenRef.current = false;
        moreButtonRef.current?.focus();
      }
      return undefined;
    }
    wasMoreOpenRef.current = true;
    closeButtonRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMoreOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !sheetRef.current) return;
      const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMoreOpen]);

  if (!isMobile && !isTablet) return null;

  const MusicIcon = isBgPlaying ? Pause : Play;
  const lang = i18n.resolvedLanguage || i18n.language || 'en';
  const moreLabel = i18n.exists('nav.more')
    ? t('nav.more')
    : lang.startsWith('ar')
      ? 'الأقسام'
      : lang.startsWith('fr')
        ? 'Plus'
        : 'More';

  const primaryTabs: NavTabItem[] = [
    { id: 'home', Icon: Home, label: t('nav.home'), href: buildNlUrl({ page: 'home' }) },
    { id: 'songs', Icon: Music2, label: t('nav.songs') },
    {
      id: 'movies',
      Icon: Film,
      href: buildNlUrl({ page: 'cinema', cinemaTab: 'movies' }),
      label: i18n.exists('nav.movies_and_series')
        ? t('nav.movies_and_series')
        : i18n.exists('nav.movies') && i18n.exists('nav.series')
          ? `${t('nav.movies')} & ${t('nav.series')}`
          : 'Movies & Series',
      isMovies: true,
    },
    { id: 'music', Icon: AudioLines, label: t('nav.music'), href: buildNlUrl({ page: 'music' }), isMusic: true },
    {
      id: 'music-toggle',
      Icon: MusicIcon,
      label: isBgPlaying ? t('nav.pause') : t('nav.play'),
      isAction: true,
    },
    { id: 'more', Icon: LayoutGrid, label: moreLabel, isMore: true },
  ];

  const secondaryTabs: NavTabItem[] = [
    { id: 'games', Icon: Gamepad2, label: t('nav.games'), href: buildNlUrl({ page: 'games' }), isGames: true },
    { id: 'mebit', Icon: Camera, label: t('nav.mebit') },
    { id: 'lens', Icon: Aperture, label: t('nav.lens') },
    { id: 'xp', Icon: Monitor, label: t('xp.nav'), href: buildNlUrl({ page: 'xp' }), isXp: true },
    {
      id: 'accounts',
      Icon: Users,
      href: buildNlUrl({ page: 'accounts' }),
      label: i18n.exists('nav.accounts') ? t('nav.accounts') : 'Accounts',
      isAccounts: true,
    },
  ];

  const isSecondaryActive = secondaryTabs.some((tab) => tab.id === currentPage);

  const handleTabActivate = (tab: NavTabItem, e: MouseEvent<HTMLElement>) => {
    setGenieOriginFromElement(e.currentTarget);
    if (tab.isMore) {
      setIsMoreOpen((prev) => !prev);
      return;
    }
    setIsMoreOpen(false);
    if (tab.isAction) onToggleBg();
    else if (tab.isGames) openGames();
    else if (tab.isMovies) openMovies();
    else if (tab.isXp) openXp();
    else if (tab.isMusic) openMusic();
    else if (tab.isAccounts) openAccounts();
    else onNavigate(tab.id);
  };

  return (
    <>
      {isMoreOpen && (
        <div
          className="fixed inset-0 z-[8990] bg-black/60 overscroll-contain flex items-end justify-center"
          onClick={() => setIsMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={moreLabel}
        >
          <div
            ref={sheetRef}
            className="w-full max-w-md rounded-t-3xl border-t border-white/15 bg-zinc-950/90 backdrop-blur-xl px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] shadow-2xl overscroll-contain"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/70">
                {moreLabel}
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setIsMoreOpen(false)}
                aria-label="Close menu"
                className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-xl text-white/70 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {secondaryTabs.map((tab) => {
                const isActive = currentPage === tab.id;
                const cls = `min-h-[64px] min-w-[48px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-2 py-2.5 text-xs font-medium transition-colors no-underline ${
                  isActive
                    ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
                    : 'border-white/10 bg-white/5 text-white/85 hover:bg-white/10'
                }`;
                if (tab.href) {
                  return (
                    <SmartLink
                      key={tab.id}
                      href={tab.href}
                      onNavigate={(e) => handleTabActivate(tab, e)}
                      aria-current={isActive ? 'page' : undefined}
                      className={cls}
                    >
                      <tab.Icon size={20} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                      <span className="truncate max-w-full">{tab.label}</span>
                    </SmartLink>
                  );
                }
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={(e) => handleTabActivate(tab, e)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cls}
                  >
                    <tab.Icon size={20} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                    <span className="truncate max-w-full">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav className="nl-bottom-nav" lang={lang} aria-label="Mobile Navigation">
        <div className="nl-bottom-nav__rail">
          {primaryTabs.map((tab) => {
            const isActive = tab.isMore ? isMoreOpen || isSecondaryActive : currentPage === tab.id;
            const cls = `nl-bottom-nav__item min-h-[48px] min-w-[48px] no-underline ${isActive ? 'is-active' : ''} ${tab.isAction ? 'is-music-toggle' : ''}`;
            if (tab.href) {
              return (
                <SmartLink
                  key={tab.id}
                  href={tab.href}
                  onNavigate={(e) => handleTabActivate(tab, e)}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={tab.label}
                  className={cls}
                >
                  <div className="nl-bottom-nav__icon">
                    <tab.Icon size={isActive ? 20 : 19} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                  </div>
                  <span className="nl-bottom-nav__label">{tab.label}</span>
                </SmartLink>
              );
            }
            return (
              <button
                key={tab.id}
                ref={tab.isMore ? moreButtonRef : undefined}
                type="button"
                onClick={(e) => handleTabActivate(tab, e)}
                aria-current={isActive && !tab.isMore ? 'page' : undefined}
                aria-expanded={tab.isMore ? isMoreOpen : undefined}
                aria-label={tab.label}
                className={cls}
              >
                <div className="nl-bottom-nav__icon">
                  <tab.Icon size={isActive ? 20 : 19} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
                </div>
                <span className="nl-bottom-nav__label">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
});


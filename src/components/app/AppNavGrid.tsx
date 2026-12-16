import { memo } from 'react';
import { m } from 'framer-motion';
import { Camera, Music2, Pencil, Aperture, Gamepad2, Clapperboard, Tv, Monitor, AudioLines, Users } from 'lucide-react';
import { NavButton } from '../NavButton';
import { audioManager } from '../../audio/audioManager';
import { itemVariants } from './appConstants';
import { useTranslation } from 'react-i18next';
import { setGenieOriginFromElement } from '../../transitions/genieOrigin';
import { useAppActions } from '../../context/AppContext';
import { buildNlUrl } from '../../utils/nlRouter';

interface AppNavGridProps {
  resolvedTheme: string;
  onScrollToSection: (id: string) => void;
  onOpenLens: () => void;
}

export const AppNavGrid = memo(function AppNavGrid({
  resolvedTheme,
  onScrollToSection,
  onOpenLens,
}: AppNavGridProps) {
  const { t, i18n } = useTranslation();
  const { openGames, openMovies, openTv, openXp, openMusic, openAccounts } = useAppActions();

  const moviesSeriesLabel = i18n.exists('nav.movies_and_series') ? t('nav.movies_and_series') : 
    (i18n.exists('nav.movies') && i18n.exists('nav.series') 
      ? `${t('nav.movies')} & ${t('nav.series')}` 
      : "Movies & Series");

  return (
    <m.div 
      variants={itemVariants} 
      className="nl-top-nav nl-top-nav--serene-dock"
      role="navigation"
      aria-label="Primary Sections"
    >
      <div className="nl-top-nav__grid">


        <NavButton 
          index={0}
          icon={Camera} 
          label={t('nav.mebit').toUpperCase()} 
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            onScrollToSection('me-bit-gallery');
          }} 
          theme={resolvedTheme} 
        />
        <NavButton 
          index={1}
          icon={Music2} 
          label={t('nav.songs').toUpperCase()} 
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            onScrollToSection('my-songs-section');
          }} 
          theme={resolvedTheme} 
        />
        <NavButton 
          index={2}
          icon={Pencil} 
          label={t('nav.drawings').toUpperCase()} 
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            onScrollToSection('drawings-section');
          }} 
          theme={resolvedTheme} 
        />
        <NavButton 
          index={3}
          icon={Aperture} 
          label={t('nav.lens').toUpperCase()} 
          onClick={(e) => { 
            setGenieOriginFromElement(e.currentTarget);
            audioManager.play('lens'); 
            onOpenLens(); 
          }} 
          theme={resolvedTheme} 
        />
        <NavButton 
          index={4}
          icon={Gamepad2} 
          label={t('nav.games').toUpperCase()} 
          href={buildNlUrl({ page: 'games' })}
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            openGames();
          }} 
          onMouseEnter={() => {
            import('../Games/GamesPage').catch(() => {});
          }}
          onPointerDown={() => {
            import('../Games/GamesPage').catch(() => {});
          }}
          theme={resolvedTheme} 
        />
        <NavButton 
          index={5}
          icon={Clapperboard} 
          label={moviesSeriesLabel.toUpperCase()} 
          href={buildNlUrl({ page: 'cinema', cinemaTab: 'movies' })}
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            openMovies();
          }} 
          onMouseEnter={() => {
            import('../Movies/MoviesPage').catch(() => {});
          }}
          onPointerDown={() => {
            import('../Movies/MoviesPage').catch(() => {});
          }}
          theme={resolvedTheme} 
        />
        <NavButton
          index={6}
          icon={Users}
          label={(i18n.exists('nav.accounts') ? t('nav.accounts') : 'Accounts').toUpperCase()}
          href={buildNlUrl({ page: 'accounts' })}
          onClick={(e) => { setGenieOriginFromElement(e.currentTarget); openAccounts(); }}
          onMouseEnter={() => { import('../../features/accounts/AccountsPage').catch(() => {}); }}
          onPointerDown={() => { import('../../features/accounts/AccountsPage').catch(() => {}); }}
          theme={resolvedTheme}
        />
        <NavButton 
          index={7}
          icon={Tv} 
          label={t('nav.nltv').toUpperCase()} 
          href={buildNlUrl({ page: 'tv' })}
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            openTv();
          }} 
          onMouseEnter={() => {
            import('../NlTv/NlTvPage').catch(() => {});
          }}
          onPointerDown={() => {
            import('../NlTv/NlTvPage').catch(() => {});
          }}
          theme={resolvedTheme} 
        />
        <NavButton 
          index={8}
          icon={Monitor} 
          label={t('xp.nav').toUpperCase()} 
          href={buildNlUrl({ page: 'xp' })}
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            openXp();
          }} 
          onMouseEnter={() => {
            import('../WindowsXp/WindowsXpPage').catch(() => {});
          }}
          onPointerDown={() => {
            import('../WindowsXp/WindowsXpPage').catch(() => {});
          }}
          theme={resolvedTheme} 
        />
        <NavButton 
          index={9}
          icon={AudioLines} 
          label={t('nav.music').toUpperCase()} 
          href={buildNlUrl({ page: 'music' })}
          onClick={(e) => {
            setGenieOriginFromElement(e.currentTarget);
            openMusic();
          }} 
          onMouseEnter={() => {
            import('../../features/music/MusicPage').catch(() => {});
          }}
          onPointerDown={() => {
            import('../../features/music/MusicPage').catch(() => {});
          }}
          theme={resolvedTheme} 
        />
      </div>
    </m.div>
  );
});

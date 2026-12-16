/**
 * Cosmic Solar Launcher HUD Top-Right Bar
 * - Accounts → openAccounts() (icon: users, warp anim: ai-tools)
 * - Home     → setTheme('midnight'); setLoaded(true); (icon: home, warp anim: watch)
 * - Login    → openAuthModal() when signed out
 * - ProfileOrb
 */

import { memo } from 'react';
import { m } from 'framer-motion';
import { LogIn } from 'lucide-react';
import { useAuthActions, useAuthSession } from '../../context/AuthContext';
import { useAppActions } from '../../context/AppContext';
import { setGenieOriginFromElement } from '../../transitions/genieOrigin';
import { ProfileOrb } from '../../features/account/ProfileOrb';
import { useGlassTier } from './glass/useGlassTier';
import { AnimatedIcon } from './icons/AnimatedIcon';
import type { CapsuleId } from './engines/engineRegistry';
import type { SolarDestinationAction, WarpStyle } from './solarCatalog';
import { getSolarActionHref, isModifiedOrAuxClick } from './solarRoutes';

const LIQUID_HOVER = { scale: 1.03 };
const LIQUID_TAP = { scaleX: 1.045, scaleY: 0.93 };
const LIQUID_SPRING = { type: 'spring' as const, stiffness: 520, damping: 24, mass: 0.6 };

const FROST_TAP = { scale: 0.97 };
const FROST_TWEEN = { type: 'tween' as const, duration: 0.12 };

const LITE_TAP = { opacity: 0.8 };
const LITE_TWEEN = { type: 'tween' as const, duration: 0.08 };

const ORB_LIQUID_HOVER = { scale: 1.06 };
const ORB_LIQUID_TAP = { scale: 0.94 };

export interface LauncherHeaderProps {
  onLaunch?: (
    action: SolarDestinationAction,
    animId: CapsuleId,
    warpStyle: WarpStyle,
    originX: number,
    originY: number,
  ) => void;
}

export const LauncherHeader = memo(function LauncherHeader({ onLaunch }: LauncherHeaderProps) {
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthActions();
  const { openAccounts, setTheme, setLoaded } = useAppActions();
  const glassTier = useGlassTier();

  const onAccounts = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedOrAuxClick(e)) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setGenieOriginFromElement(e.currentTarget);
    if (onLaunch) {
      onLaunch(
        { kind: 'open', handler: 'openAccounts' },
        'ai-tools',
        'prism',
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.5,
      );
      return;
    }
    openAccounts();
    setLoaded(true);
  };

  const onHome = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedOrAuxClick(e)) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setGenieOriginFromElement(e.currentTarget);
    if (onLaunch) {
      onLaunch(
        { kind: 'home' },
        'watch',
        'iris',
        rect.left + rect.width * 0.5,
        rect.top + rect.height * 0.5,
      );
      return;
    }
    setTheme('midnight');
    setLoaded(true);
  };

  const warmAccounts = () => {
    import('../../features/accounts/AccountsPage').catch(() => {});
  };

  const hoverProps = glassTier === 'liquid' ? LIQUID_HOVER : undefined;
  const tapProps =
    glassTier === 'liquid' ? LIQUID_TAP : glassTier === 'frost' ? FROST_TAP : LITE_TAP;
  const transitionProps =
    glassTier === 'liquid' ? LIQUID_SPRING : glassTier === 'frost' ? FROST_TWEEN : LITE_TWEEN;

  const orbHoverProps = glassTier === 'liquid' ? ORB_LIQUID_HOVER : undefined;
  const orbTapProps =
    glassTier === 'liquid' ? ORB_LIQUID_TAP : glassTier === 'frost' ? FROST_TAP : LITE_TAP;

  return (
    <div className="nl-launcher-topbar">
      <m.a
        href={getSolarActionHref({ kind: 'home' })}
        draggable={false}
        onDragStart={(ev) => ev.preventDefault()}
        whileHover={hoverProps}
        whileTap={tapProps}
        transition={transitionProps}
        onClick={onHome}
        className="nl-topbar-btn nl-topbar-btn--home"
        title="Home"
        aria-label="Home"
      >
        <AnimatedIcon name="home" size={14} variant="hud" />
        <span className="nl-topbar-label nl-topbar-label--always">Home</span>
      </m.a>

      <m.a
        href={getSolarActionHref({ kind: 'open', handler: 'openAccounts' })}
        draggable={false}
        onDragStart={(ev) => ev.preventDefault()}
        whileHover={hoverProps}
        whileTap={tapProps}
        transition={transitionProps}
        onClick={onAccounts}
        onMouseEnter={warmAccounts}
        onPointerDown={warmAccounts}
        className="nl-topbar-btn nl-topbar-btn--accounts"
        title="Accounts"
        aria-label="Accounts"
      >
        <AnimatedIcon name="users" size={14} variant="hud" />
        <span className="nl-topbar-label">Accounts</span>
      </m.a>

      {!user && (
        <m.button
          type="button"
          whileHover={hoverProps}
          whileTap={tapProps}
          transition={transitionProps}
          onClick={openAuthModal}
          className="nl-topbar-btn is-primary"
        >
          <LogIn size={14} aria-hidden="true" />
          <span className="nl-topbar-label">Login</span>
        </m.button>
      )}

      <m.div
        whileHover={orbHoverProps}
        whileTap={orbTapProps}
        transition={transitionProps}
        className="nl-topbar-orb"
      >
        <ProfileOrb variant="welcome" />
      </m.div>
    </div>
  );
});

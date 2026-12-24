import { useSyncExternalStore, useRef } from 'react';
import { createPortal } from 'react-dom';
import { UserRound } from 'lucide-react';
import { useAuthActions, useAuthSession } from '../../context/AuthContext';
import { useBubbleAvoidance } from '../../system/useBubbleAvoidance';

function useActivePage(): string {
  return useSyncExternalStore(
    (cb) => {
      const el = document.documentElement;
      const obs = new MutationObserver(cb);
      obs.observe(el, { attributes: true, attributeFilter: ['data-active-page'] });
      return () => obs.disconnect();
    },
    () => document.documentElement.dataset.activePage ?? 'welcome',
    () => 'welcome',
  );
}

interface Props { variant?: 'auto' | 'hero' | 'gate' | 'welcome'; }

export function ProfileOrb({ variant = 'auto' }: Props) {
  const { user, profileDisplayName, profileAvatarUrl } = useAuthSession();
  const { openAuthModal, openProfile } = useAuthActions();
  const activePage = useActivePage();
  const btnRef = useRef<HTMLButtonElement>(null);
  const docked = variant === 'auto';
  useBubbleAvoidance(btnRef, docked); // PART C — only the fixed docked orb dodges buttons

  // The global (auto) orb is hidden on the welcome screen — the gate handles entry.
  if (variant === 'auto' && activePage === 'welcome') return null;

  const userMeta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const avatarUrl =
    profileAvatarUrl ??
    (typeof userMeta.avatar_url === 'string' && userMeta.avatar_url.trim()
      ? userMeta.avatar_url.trim()
      : typeof userMeta.picture === 'string' && userMeta.picture.trim()
        ? userMeta.picture.trim()
        : null);
  const name =
    profileDisplayName ??
    (typeof userMeta.display_name === 'string' && userMeta.display_name.trim()
      ? userMeta.display_name.trim()
      : typeof userMeta.full_name === 'string' && userMeta.full_name.trim()
        ? userMeta.full_name.trim()
        : typeof userMeta.name === 'string' && userMeta.name.trim()
          ? userMeta.name.trim()
          : '');

  const onClick = () => { if (user) openProfile(); else openAuthModal(); };
  const initials = (name || 'NL').slice(0, 2).toUpperCase();
  const cls = variant === 'auto'
    ? ' is-docked'
    : variant === 'gate'
      ? ' profile-orb--gate'
      : variant === 'welcome'
        ? ' profile-orb--welcome'
        : ' profile-orb--hero';

  const orb = (
    <button
      ref={btnRef}
      data-bubble=""
      className={`profile-orb${cls}${user ? '' : ' is-guest'}`}
      onClick={onClick}
      aria-label={user ? 'Open Profile' : 'Login'}
    >
      <span className="profile-orb-ring" aria-hidden="true" />
      <span className="profile-orb-inner">
        {user && avatarUrl
          ? <img src={avatarUrl} alt="" />
          : user
            ? <span className="profile-orb-initials">{initials}</span>
            : <UserRound className="profile-orb-guest" strokeWidth={1.75} />}
      </span>
    </button>
  );

  return docked ? createPortal(orb, document.body) : orb;
}



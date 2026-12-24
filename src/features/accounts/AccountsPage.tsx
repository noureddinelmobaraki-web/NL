import { Suspense, memo, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Star, Users } from 'lucide-react';
import { useBackToClose } from '../../hooks/useBackToClose';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { buildNlUrl, parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { SmartLink } from '../../components/common/SmartLink';
import { AvatarFrame, SmoothAvatarImg } from '../account/components/AvatarFrame';
import { ProfileCoverMedia } from '../account/components/ProfileCoverMedia';
import {
  acquireCoverVideoPauseLock,
  setCoverVideoHoverPriority,
} from '../account/utils/coverVideoCoordinator';
import { useCoverPlaylistRotator } from '../account/hooks/useCoverPlaylistRotator';
import { RoleBadgeChips } from '../account/roleBadge';
import { useAccountsDirectory, type DirectoryRow } from './useAccountsDirectory';
import { AccountsBackgroundVideo } from './AccountsBackgroundVideo';
import { isUuid, resolveProfileIdentifier } from './profileCache';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import '../../styles/components/accounts.css';
import '../../styles/components/profile-mobile-fit.css';
import './accounts-aero.css';

const PublicProfilePanel = lazyWithRetry(
  () => import('./PublicProfilePanel').then((m) => ({ default: m.PublicProfilePanel })),
  'PublicProfilePanel',
);

const CARD_CONTENT_VISIBILITY_STYLE = {
  contentVisibility: 'auto' as const,
  containIntrinsicSize: 'auto 260px',
};

const AccountDirectoryCard = memo(function AccountDirectoryCard({
  user: u,
  index,
  onSelect,
}: {
  user: DirectoryRow;
  index: number;
  onSelect: (slugOrId: string, id: string) => void;
}) {
  const slugOrId = u.username_slug?.trim() || u.id;
  const rotator = useCoverPlaylistRotator(u.cover_url, u.cover_playlist);
  const hasCover = Boolean(rotator.activeUrl);
  const isPriorityCard = index < 6;
  const coordinatorId = `accounts-card:${u.id}`;

  return (
    <SmartLink
      href={buildNlUrl({ page: 'accounts', itemId: slugOrId })}
      className={`nl-acc-card nl-acct-card no-underline${hasCover ? ' has-cover' : ''}`}
      style={CARD_CONTENT_VISIBILITY_STYLE}
      onNavigate={() => onSelect(slugOrId, u.id)}
      onMouseEnter={hasCover ? () => setCoverVideoHoverPriority(coordinatorId, true) : undefined}
      onMouseLeave={hasCover ? () => setCoverVideoHoverPriority(coordinatorId, false) : undefined}
      onFocus={hasCover ? () => setCoverVideoHoverPriority(coordinatorId, true) : undefined}
      onBlur={hasCover ? () => setCoverVideoHoverPriority(coordinatorId, false) : undefined}
    >
      {rotator.activeUrl && (
        <>
          <ProfileCoverMedia
            url={rotator.activeUrl}
            mediaType={rotator.activeItem?.mediaType}
            className="nl-acc-card__cover-media"
            coordinated={true}
            coordinatorId={coordinatorId}
            thumbhash={u.cover_thumbhash ?? null}
            eager={isPriorityCard}
          />
          <div aria-hidden="true" className="nl-acc-card__cover-scrim" />
        </>
      )}

      <div className="nl-acc-card__content">
        <AvatarFrame frame={u.frame} size={72} thumbhash={u.avatar_thumbhash ?? null}>
          {u.avatar_url ? (
            <SmoothAvatarImg
              src={u.avatar_url}
              alt=""
              hasThumbhash={Boolean(u.avatar_thumbhash)}
              loading={isPriorityCard ? 'eager' : 'lazy'}
              decoding="async"
              fetchPriority={isPriorityCard ? 'high' : undefined}
            />
          ) : (
            <span className="nl-acc-card__ph">
              {(u.display_name || 'NL').slice(0, 2).toUpperCase()}
            </span>
          )}
        </AvatarFrame>
        <span className="nl-acc-card__name" title={u.display_name || 'User'}>
          {u.display_name || 'User'}
        </span>
        <RoleBadgeChips role={u.role} badge={u.badge} maxVisible={3} />
        <span className={`nl-acc-card__stars${u.starred_by_me ? ' is-on' : ''}`}>
          <Star size={13} fill={u.starred_by_me ? 'currentColor' : 'none'} /> {u.star_count}
        </span>
      </div>
    </SmartLink>
  );
});

export default function AccountsPage({ onClose }: { onClose: () => void }) {
  const { rows, loading, error, search, setSearch, reload } = useAccountsDirectory();
  const [openIdentifier, setOpenIdentifier] = useState<string | null>(() => {
    const parsed = parseNlLocation();
    return parsed.page === 'accounts' && parsed.itemId ? parsed.itemId : null;
  });
  const [resolvedId, setResolvedId] = useState<string | null>(() => {
    const parsed = parseNlLocation();
    const raw = parsed.page === 'accounts' && parsed.itemId ? parsed.itemId : null;
    return raw && isUuid(raw) ? raw : null;
  });

  const [openListSlug, setOpenListSlug] = useState<string | null>(() => {
    const parsed = parseNlLocation();
    return parsed.page === 'accounts' && parsed.listSlug ? parsed.listSlug : null;
  });

  const closeProfile = useCallback(() => {
    setOpenIdentifier(null);
    setResolvedId(null);
    setOpenListSlug(null);
  }, []);

  useBackToClose(Boolean(openIdentifier), closeProfile, {
    priority: 25,
    layerId: 'nl-accounts-profile',
  });

  useOverlayPageFrame({
    onClose,
    isInnerLayerOpen: () => Boolean(openIdentifier),
  });

  useEffect(() => {
    if (!openIdentifier) {
      setResolvedId(null);
      return undefined;
    }
    if (isUuid(openIdentifier)) {
      setResolvedId(openIdentifier);
      return undefined;
    }

    const lower = openIdentifier.toLowerCase();
    const matched = rows.find(
      (r) => typeof r.username_slug === 'string' && r.username_slug.toLowerCase() === lower,
    );
    if (matched) {
      setResolvedId(matched.id);
      return undefined;
    }

    if (loading) {
      return undefined;
    }

    const controller = new AbortController();
    void resolveProfileIdentifier(openIdentifier, { signal: controller.signal })
      .then((id) => {
        if (controller.signal.aborted) return;
        if (id) {
          setResolvedId(id);
        } else {
          setOpenIdentifier(null);
          setResolvedId(null);
        }
      })
      .catch(() => {
        // Ignore abort errors on unmount/navigation
      });
    return () => {
      controller.abort();
    };
  }, [openIdentifier, rows, loading]);

  // Global pause lock: pause & unload all background grid cover videos whenever PublicProfilePanel is open
  useEffect(() => {
    if (!openIdentifier && !resolvedId) return undefined;
    return acquireCoverVideoPauseLock('accounts-public-profile');
  }, [openIdentifier, resolvedId]);

  useEffect(() => {
    if (!openIdentifier) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeProfile();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [openIdentifier, closeProfile]);

  useEffect(() => {
    syncCleanUrl(
      {
        page: 'accounts',
        itemId: openIdentifier ?? undefined,
        listSlug: openIdentifier && openListSlug ? openListSlug : undefined,
      },
      'replace',
    );
  }, [openIdentifier, openListSlug]);

  const handleProfileSlugResolved = useCallback((slug: string) => {
    const clean = slug.trim();
    if (!clean) return;
    setOpenIdentifier((prev) => (prev && isUuid(prev) ? clean : prev));
  }, []);

  const accountsRef = useRef({
    rows,
    loading,
    error,
    search,
    openIdentifier,
    resolvedId,
    setSearch,
    setOpenIdentifier,
    setResolvedId,
    closeProfile,
  });
  accountsRef.current = {
    rows,
    loading,
    error,
    search,
    openIdentifier,
    resolvedId,
    setSearch,
    setOpenIdentifier,
    setResolvedId,
    closeProfile,
  };

  useEffect(() => {
    const readState = (): Record<string, unknown> => {
      const s = accountsRef.current;
      return {
        loading: s.loading,
        error: s.error || null,
        search: s.search,
        totalMatches: s.rows.length,
        openProfileIdentifier: s.openIdentifier,
        previewProfiles: s.rows.slice(0, 12).map((r) => ({
          id: r.id,
          slug: r.username_slug || null,
          displayName: r.display_name || 'User',
          role: r.role || null,
          stars: r.star_count,
        })),
      };
    };

    const handler = (command: string, params?: Record<string, unknown>) => {
      const s = accountsRef.current;
      const cmd = command.trim().toLowerCase();

      if (cmd === 'read_state') {
        return {
          ok: true,
          message: 'Accounts directory state loaded.',
          data: readState(),
        };
      }

      if (cmd === 'search_accounts') {
        const query = typeof params?.query === 'string' ? params.query.trim() : '';
        s.setSearch(query);
        return {
          ok: true,
          message: query ? `Searching accounts for "${query}".` : 'Showing all accounts.',
        };
      }

      if (cmd === 'clear_search') {
        s.setSearch('');
        return { ok: true, message: 'Cleared account search.' };
      }

      if (cmd === 'open_public_profile') {
        const raw = typeof params?.identifier === 'string' ? params.identifier.trim() : '';
        if (!raw) {
          return { ok: false, message: 'Missing account name or identifier.' };
        }
        const lower = raw.toLowerCase();
        const match = s.rows.find(
          (r) =>
            r.id === raw ||
            (typeof r.username_slug === 'string' && r.username_slug.toLowerCase() === lower) ||
            (typeof r.display_name === 'string' && r.display_name.toLowerCase() === lower) ||
            (typeof r.display_name === 'string' && r.display_name.toLowerCase().includes(lower)),
        );
        if (match) {
          const slugOrId = match.username_slug?.trim() || match.id;
          s.setOpenIdentifier(slugOrId);
          s.setResolvedId(match.id);
          return {
            ok: true,
            message: `Opened public profile for ${match.display_name || 'User'}.`,
            data: { id: match.id, slug: match.username_slug || null },
          };
        }
        s.setOpenIdentifier(raw);
        if (isUuid(raw)) {
          s.setResolvedId(raw);
        }
        return { ok: true, message: `Opening public profile "${raw}".` };
      }

      if (cmd === 'close_public_profile') {
        s.closeProfile();
        return { ok: true, message: 'Closed public profile.' };
      }

      if (cmd === 'share_profile') {
        const id = s.openIdentifier;
        if (!id) {
          return { ok: false, message: 'No public profile is currently open.' };
        }
        const url =
          typeof window !== 'undefined'
            ? `${window.location.origin}/NL/accounts/${encodeURIComponent(id)}`
            : '';
        if (url && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(url).catch(() => {});
        }
        return { ok: true, message: 'Public profile link copied.', data: { url } };
      }

      return { ok: false, message: `Unsupported accounts command: ${command}` };
    };

    const unregisterHandler = registerPageCommandHandler('accounts', handler);
    const unregisterReader = registerPageStateReader('accounts', readState);
    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  return createPortal(
    <div className={`nl-accounts${resolvedId ? ' is-profile-open' : ''}`} dir="rtl">
      <AccountsBackgroundVideo paused={Boolean(openIdentifier || resolvedId)} />
      <header className="nl-accounts__bar">
        <div className="nl-accounts__title"><Users size={20} /> Accounts</div>
        <label className="nl-accounts__search">
          <Search size={16} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for user..." />
        </label>
        <button type="button" className="nl-accounts__close" data-compact-touch="true" onClick={onClose} aria-label="Close"><X size={20} /></button>
      </header>

      {error && <p className="nl-accounts__error">{error}</p>}
      {loading ? (
        <p className="nl-accounts__hint">Loading...</p>
      ) : rows.length === 0 ? (
        <p className="nl-accounts__hint">No matching accounts.</p>
      ) : (
        <div className="nl-accounts__grid">
          {rows.map((u, idx) => (
            <AccountDirectoryCard
              key={u.id}
              user={u}
              index={idx}
              onSelect={(slugOrId, id) => {
                setOpenIdentifier(slugOrId);
                setResolvedId(id);
              }}
            />
          ))}
        </div>
      )}

      {resolvedId && (
        <Suspense fallback={null}>
          <PublicProfilePanel
            id={resolvedId}
            onClose={closeProfile}
            onChanged={reload}
            onResolvedSlug={handleProfileSlugResolved}
            initialListSlug={openListSlug}
            onListSlugChange={setOpenListSlug}
          />
        </Suspense>
      )}
    </div>,
    document.body,
  );
}

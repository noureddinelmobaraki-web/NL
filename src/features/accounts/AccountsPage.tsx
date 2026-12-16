import { memo, useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Star, Users } from 'lucide-react';
import { useBackToClose } from '../../hooks/useBackToClose';
import { useOverlayPageFrame } from '../../hooks/useOverlayPageFrame';
import { buildNlUrl, parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { SmartLink } from '../../components/common/SmartLink';
import { AvatarFrame } from '../account/components/AvatarFrame';
import { ProfileCoverMedia } from '../account/components/ProfileCoverMedia';
import { useCoverPlaylistRotator } from '../account/hooks/useCoverPlaylistRotator';
import { RoleBadgeChips } from '../account/roleBadge';
import { useAccountsDirectory, type DirectoryRow } from './useAccountsDirectory';
import { PublicProfilePanel } from './PublicProfilePanel';
import { AccountsBackgroundVideo } from './AccountsBackgroundVideo';
import { isUuid, resolveProfileIdentifier } from './profileCache';
import '../../styles/components/accounts.css';
import '../../styles/components/profile-mobile-fit.css';
import './accounts-aero.css';

const AccountDirectoryCard = memo(function AccountDirectoryCard({
  user: u,
  onSelect,
}: {
  user: DirectoryRow;
  onSelect: (slugOrId: string, id: string) => void;
}) {
  const slugOrId = u.username_slug?.trim() || u.id;
  const rotator = useCoverPlaylistRotator(u.cover_url, u.cover_playlist);
  const hasCover = Boolean(rotator.activeUrl);

  return (
    <SmartLink
      href={buildNlUrl({ page: 'accounts', itemId: slugOrId })}
      className={`nl-acc-card nl-acct-card no-underline${hasCover ? ' has-cover' : ''}`}
      onNavigate={() => onSelect(slugOrId, u.id)}
    >
      {rotator.activeUrl && (
        <>
          <ProfileCoverMedia
            url={rotator.activeUrl}
            mediaType={rotator.activeItem?.mediaType}
            className="nl-acc-card__cover-media"
          />
          <div aria-hidden="true" className="nl-acc-card__cover-scrim" />
        </>
      )}

      <div className="nl-acc-card__content">
        <AvatarFrame frame={u.frame} size={72}>
          {u.avatar_url ? (
            <img src={u.avatar_url} alt="" />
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

    let cancelled = false;
    void resolveProfileIdentifier(openIdentifier).then((id) => {
      if (cancelled) return;
      if (id) {
        setResolvedId(id);
      } else {
        setOpenIdentifier(null);
        setResolvedId(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [openIdentifier, rows]);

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

  return createPortal(
    <div className={`nl-accounts${resolvedId ? ' is-profile-open' : ''}`} dir="rtl">
      <AccountsBackgroundVideo paused={Boolean(resolvedId)} />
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
          {rows.map((u) => (
            <AccountDirectoryCard
              key={u.id}
              user={u}
              onSelect={(slugOrId, id) => {
                setOpenIdentifier(slugOrId);
                setResolvedId(id);
              }}
            />
          ))}
        </div>
      )}

      {resolvedId && (
        <PublicProfilePanel
          id={resolvedId}
          onClose={closeProfile}
          onChanged={reload}
          onResolvedSlug={handleProfileSlugResolved}
          initialListSlug={openListSlug}
          onListSlugChange={setOpenListSlug}
        />
      )}
    </div>,
    document.body,
  );
}

/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Regression tests for the Unified 360-Degree User Inspector Drawer:
 * - Renders portaled `role="dialog"` with user identity & combined stats (`play_count`).
 * - Switches smoothly across all 5 internal tabs (`overview`, `identity`, `library`, `archive`, `security`).
 * - Renders embedded `UserArchiveContent` category pills inside the `archive` tab.
 * - Unbanning clears `ban_reason: null` and `banned_until: null`.
 * - Closes cleanly via Close button and Escape key.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { FullAdminUser } from '../types/adminCommandCenter.types';
import { UserInspector360Drawer } from '../components/users/UserInspector360Drawer';

const mockSetRestrictions = vi.fn();
const mockFetchArchive = vi.fn();
const mockFetchLiveErrorLogs = vi.fn();
const mockFetchAvatarHistory = vi.fn();

vi.mock('../../admin/useAdminUser', () => ({
  useAdminUser: () => ({
    data: {
      profile: {
        id: 'u-target-1',
        display_name: 'Lina',
        avatar_url: null,
        bio: 'Cinema fan',
        created_at: '2026-01-10T00:00:00.000Z',
        frame: 'none',
        role: null,
        badge: null,
        admin_note: 'Follow up',
        display_name_changed_at: '2026-02-01T00:00:00.000Z',
        email: 'lina@example.com',
        admin_note_updated_at: '2026-03-01T00:00:00.000Z',
      },
      song_favorites: [
        { song_id: 'song-1', added_at: '2026-02-02T00:00:00.000Z', is_featured: false, featured_rank: null },
      ],
      movie_items: [
        { tmdb_id: 42, media_type: 'movie', status: 'watched', title: 'Inception', poster_path: '/p.jpg' },
      ],
      stats: { song_count: 1, movie_count: 1, play_count: 77 },
    },
    loading: false,
    error: null,
    reload: vi.fn(),
    deleteSong: vi.fn().mockResolvedValue(undefined),
    deleteMovie: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock('../services/adminCommandService', () => ({
  setAdminUserRestrictions: (...args: unknown[]) => mockSetRestrictions(...args),
  clearAdminUserThemeSong: vi.fn().mockResolvedValue(undefined),
  setAdminUserAvatar: vi.fn().mockResolvedValue(undefined),
  updateAdminUserProfile: vi.fn().mockResolvedValue(undefined),
  deleteAdminUserPermanent: vi.fn().mockResolvedValue(undefined),
  fetchLiveErrorLogs: (...args: unknown[]) => mockFetchLiveErrorLogs(...args),
}));

vi.mock('../../universalVault/universalVaultClient', () => ({
  fetchAdminUniversalArchive: (...args: unknown[]) => mockFetchArchive(...args),
  restoreAdminUniversalItem: vi.fn().mockResolvedValue(true),
  purgeAdminUniversalItem: vi.fn().mockResolvedValue(true),
}));

vi.mock('../../account/utils/avatarStorage', () => ({
  fetchAdminAvatarHistory: (...args: unknown[]) => mockFetchAvatarHistory(...args),
  uploadAvatarBlob: vi.fn(),
  uploadProfileCoverFile: vi.fn(),
  clearProfileCover: vi.fn(),
  saveProfileCoverPlaylist: vi.fn(),
  deleteOldAvatarIfOwned: vi.fn(),
  deleteAdminAvatarFile: vi.fn(),
}));

vi.mock('../../music/store/musicStore', () => ({
  useMusicStore: (selector: (s: { tracks: Array<{ id: string; title: string; artist: string }>; hydrateTracks: () => Promise<void> }) => unknown) =>
    selector({
      tracks: [{ id: 'song-1', title: 'Midnight Echo', artist: 'NL Band' }],
      hydrateTracks: vi.fn().mockResolvedValue(undefined),
    }),
}));

const TARGET_USER: FullAdminUser = {
  id: 'u-target-1',
  email: 'lina@example.com',
  display_name: 'Lina',
  avatar_url: null,
  bio: 'Cinema fan',
  frame: 'none',
  role: null,
  badge: null,
  admin_note: 'Follow up',
  is_banned: true,
  ban_reason: 'Stale reason',
  banned_until: '2026-12-31T00:00:00.000Z',
  restricted_features: { reviews: true },
  created_at: '2026-01-10T00:00:00.000Z',
  last_sign_in_at: '2026-05-20T12:00:00.000Z',
  song_favorites: 1,
  movie_favorites: 1,
  watched: 4,
  watchlist: 3,
  playlists: 2,
};

describe('UserInspector360Drawer — 5 Tabs, Archive Embed & Unban Fix', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockSetRestrictions.mockResolvedValue(undefined);
    mockFetchArchive.mockResolvedValue({ items: [] });
    mockFetchLiveErrorLogs.mockResolvedValue([]);
    mockFetchAvatarHistory.mockResolvedValue({ history: [] });
  });

  it('renders dialog with combined stats, switches all 5 tabs, and clears ban_reason on unban', async () => {
    const onClose = vi.fn();
    const onRefresh = vi.fn().mockResolvedValue(undefined);

    render(
      <UserInspector360Drawer
        user={TARGET_USER}
        adminEmail="noureddinelmobaraki@gmail.com"
        currentAdminUserId="u-admin"
        onClose={onClose}
        onRefresh={onRefresh}
        onOpenFullArchive={vi.fn()}
      />,
    );

    // Dialog & combined stats (including play_count = 77 from admin_user_detail)
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Lina')).toBeTruthy();
    expect(screen.getByText('77')).toBeTruthy();

    // Switch to Identity tab
    fireEvent.click(screen.getByRole('tab', { name: 'الهوية والوسائط' }));
    expect(screen.getByText('حفظ بيانات الهوية')).toBeTruthy();

    // Switch to Library tab (resolves song name & movie title)
    fireEvent.click(screen.getByRole('tab', { name: 'المكتبة والنشاط' }));
    expect(screen.getByText('Midnight Echo — NL Band')).toBeTruthy();
    expect(screen.getByText('Inception')).toBeTruthy();

    // Switch to Archive tab (embedded UserArchiveContent category pills)
    fireEvent.click(screen.getByRole('tab', { name: 'أرشيف HF' }));
    await waitFor(() => {
      expect(mockFetchArchive).toHaveBeenCalled();
    });
    expect(screen.getAllByRole('button', { name: 'الكل' }).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'فتح في الأرشيف الكامل' })).toBeTruthy();

    // Switch to Security tab and trigger unban -> must explicitly clear ban_reason & banned_until
    fireEvent.click(screen.getByRole('tab', { name: 'الأمان والقيود' }));
    fireEvent.click(screen.getByRole('button', { name: 'فك الحظر الآن' }));

    await waitFor(() => {
      expect(mockSetRestrictions).toHaveBeenCalledWith({
        targetUserId: 'u-target-1',
        is_banned: false,
        ban_reason: null,
        banned_until: null,
        restricted_features: { reviews: true },
      });
    });

    // Close via Close button
    fireEvent.click(screen.getByRole('button', { name: 'إغلاق' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes cleanly on Escape key press', () => {
    const onClose = vi.fn();
    render(
      <UserInspector360Drawer
        user={TARGET_USER}
        adminEmail="noureddinelmobaraki@gmail.com"
        currentAdminUserId="u-admin"
        onClose={onClose}
        onRefresh={vi.fn()}
        onOpenFullArchive={vi.fn()}
      />,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

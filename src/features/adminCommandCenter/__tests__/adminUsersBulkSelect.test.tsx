/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Regression tests for Multi-User Bulk Selection & Batch Actions in `AdminUsersControlTab`:
 * - Individual checkbox toggle and sticky `AdminUsersBulkBar` visibility.
 * - Header "Select All Filtered" respecting active search / status filters.
 * - Bulk ban calling `setAdminUserRestrictions` with preserved `restricted_features`.
 * - Owner-admin self-protection auto-skipping `noureddinelmobaraki@gmail.com`.
 * - Single `onRefresh` invocation after batch completion.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import type { FullAdminUser } from '../types/adminCommandCenter.types';
import { AdminUsersControlTab } from '../components/tabs/AdminUsersControlTab';

const mockSetRestrictions = vi.fn();
const mockLogAudit = vi.fn();

vi.mock('../../../context/AuthContext', () => ({
  useAuthSessionOptional: () => ({
    user: { id: 'u-admin', email: 'noureddinelmobaraki@gmail.com' },
    loading: false,
    session: null,
  }),
}));

vi.mock('../services/adminCommandService', () => ({
  setAdminUserRestrictions: (...args: unknown[]) => mockSetRestrictions(...args),
  updateAdminUserProfile: vi.fn().mockResolvedValue(undefined),
  clearAdminUserThemeSong: vi.fn().mockResolvedValue(undefined),
  saveAnnouncement: vi.fn().mockResolvedValue({}),
  logAdminAuditEvent: (...args: unknown[]) => mockLogAudit(...args),
  setAdminUserAvatar: vi.fn().mockResolvedValue(undefined),
  deleteAdminUserPermanent: vi.fn().mockResolvedValue(undefined),
  fetchLiveErrorLogs: vi.fn().mockResolvedValue([]),
}));

vi.mock('../../admin/useAdminUser', () => ({
  useAdminUser: () => ({
    data: null,
    loading: false,
    error: null,
    reload: vi.fn(),
    deleteSong: vi.fn(),
    deleteMovie: vi.fn(),
  }),
}));

const FIXTURE_USERS: FullAdminUser[] = [
  {
    id: 'u-admin',
    email: 'noureddinelmobaraki@gmail.com',
    display_name: 'Owner Admin',
    avatar_url: null,
    bio: null,
    frame: 'none',
    role: 'founder',
    badge: null,
    admin_note: null,
    is_banned: false,
    ban_reason: null,
    banned_until: null,
    restricted_features: {},
    created_at: '2026-01-01T00:00:00.000Z',
    last_sign_in_at: '2026-06-01T10:00:00.000Z',
    song_favorites: 5,
    movie_favorites: 3,
    watched: 2,
    watchlist: 1,
    playlists: 1,
  },
  {
    id: 'u-active-1',
    email: 'alice@example.com',
    display_name: 'Alice',
    avatar_url: null,
    bio: null,
    frame: 'none',
    role: null,
    badge: 'vip',
    admin_note: 'Trusted member',
    is_banned: false,
    ban_reason: null,
    banned_until: null,
    restricted_features: { chat: true },
    created_at: '2026-02-01T00:00:00.000Z',
    last_sign_in_at: '2026-06-02T12:00:00.000Z',
    song_favorites: 2,
    movie_favorites: 4,
    watched: 1,
    watchlist: 2,
    playlists: 0,
  },
  {
    id: 'u-banned-1',
    email: 'bob@example.com',
    display_name: 'Bob',
    avatar_url: null,
    bio: null,
    frame: 'none',
    role: null,
    badge: null,
    admin_note: null,
    is_banned: true,
    ban_reason: 'Spam',
    banned_until: null,
    restricted_features: { uploads: true },
    created_at: '2026-03-01T00:00:00.000Z',
    last_sign_in_at: null,
    song_favorites: 0,
    movie_favorites: 1,
    watched: 0,
    watchlist: 0,
    playlists: 0,
  },
];

describe('AdminUsersControlTab — Multi-User Bulk Selection & Batch Runner', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockSetRestrictions.mockResolvedValue(undefined);
    mockLogAudit.mockResolvedValue(undefined);
  });

  it('toggles individual checkboxes and reveals sticky bulk bar', () => {
    const onRefresh = vi.fn();
    render(
      <AdminUsersControlTab
        users={FIXTURE_USERS}
        loading={false}
        error={null}
        onRefresh={onRefresh}
        onOpenUserArchive={vi.fn()}
      />,
    );

    expect(document.querySelector('[data-nl-admin-bulk-bar="true"]')).toBeNull();

    const aliceCheckbox = screen.getByLabelText('تحديد المستخدم Alice');
    fireEvent.click(aliceCheckbox);

    const bulkBar = document.querySelector('[data-nl-admin-bulk-bar="true"]');
    expect(bulkBar).not.toBeNull();
    expect(screen.getByText('تم تحديد 1 مستخدم')).toBeTruthy();
  });

  it('respects active filter when using header Select All Filtered checkbox', () => {
    render(
      <AdminUsersControlTab
        users={FIXTURE_USERS}
        loading={false}
        error={null}
        onRefresh={vi.fn()}
        onOpenUserArchive={vi.fn()}
      />,
    );

    // Filter to banned users only (1 user: Bob)
    fireEvent.click(screen.getByRole('button', { name: 'محظور' }));

    const selectAll = screen.getByLabelText('تحديد جميع المستخدمين الظاهرين');
    fireEvent.click(selectAll);

    expect(screen.getByText('تم تحديد 1 مستخدم')).toBeTruthy();
    expect((screen.getByLabelText('تحديد المستخدم Bob') as HTMLInputElement).checked).toBe(true);
  });

  it('runs bulk ban preserving restricted_features, auto-skips owner admin, and refreshes once', async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(
      <AdminUsersControlTab
        users={FIXTURE_USERS}
        loading={false}
        error={null}
        onRefresh={onRefresh}
        onOpenUserArchive={vi.fn()}
      />,
    );

    // Select both Owner Admin and Alice
    fireEvent.click(screen.getByLabelText('تحديد المستخدم Owner Admin'));
    fireEvent.click(screen.getByLabelText('تحديد المستخدم Alice'));

    // Open bulk ban modal from sticky bar
    const banButtons = screen.getAllByRole('button', { name: 'حظر' });
    fireEvent.click(banButtons[0]);

    const reasonInput = screen.getByPlaceholderText('مثال: مخالفة شروط الاستخدام');
    fireEvent.change(reasonInput, { target: { value: 'Violation test' } });

    fireEvent.click(screen.getByRole('button', { name: /تأكيد التنفيذ \(2\)/ }));

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });

    // Owner Admin must be skipped; only Alice should receive setAdminUserRestrictions
    expect(mockSetRestrictions).toHaveBeenCalledTimes(1);
    expect(mockSetRestrictions).toHaveBeenCalledWith({
      targetUserId: 'u-active-1',
      is_banned: true,
      ban_reason: 'Violation test',
      banned_until: null,
      restricted_features: { chat: true },
    });

    // Skip reason visible in ledger
    expect(
      screen.getByText('لا يمكن تطبيق هذا الإجراء على حساب المشرف الرئيسي'),
    ).toBeTruthy();
  });
});

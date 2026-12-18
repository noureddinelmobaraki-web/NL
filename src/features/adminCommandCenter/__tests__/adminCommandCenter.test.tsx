/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unit tests for Stage 2 Full-Screen `/admin` NL Command Center:
 * 1. Strict stealth zero-leakage guard for non-admin users & guests.
 * 2. Solar Launcher orb visibility resolution (`resolveSolarOrbsVisibility`).
 * 3. Archived AI chat JSON parsing & safe text rendering (`ChatTranscriptViewer`).
 * 4. URL scheme sanitization (`sanitizeSafeHref`) and `/admin` router mapping.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SOLAR_ORBS } from '../../../components/launcher/solarCatalog';
import { resolveSolarOrbsVisibility } from '../hooks/useSiteControlRuntime';
import { sanitizeSafeHref } from '../types/adminCommandCenter.types';
import {
  ChatTranscriptViewer,
  parseArchivedChatMessages,
} from '../components/archiveViewers/ChatTranscriptViewer';
import { parseNlLocation, buildNlUrl } from '../../../utils/nlRouter';
import { AdminCommandCenterPage } from '../AdminCommandCenterPage';
import type { UniversalVaultRecord } from '../../universalVault/universalVaultTypes';

const mockUseAuthOptional = vi.fn();
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => mockUseAuthOptional(),
  useAuthOptional: () => mockUseAuthOptional(),
  useAuthSession: () => mockUseAuthOptional(),
  useAuthSessionOptional: () => mockUseAuthOptional(),
  useAuthActions: () => mockUseAuthOptional(),
  useAuthActionsOptional: () => mockUseAuthOptional(),
}));

const mockFetchAdminVaultJson = vi.fn();
vi.mock('../../universalVault/universalVaultClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../universalVault/universalVaultClient')>();
  return {
    ...actual,
    fetchAdminVaultJson: (...args: unknown[]) => mockFetchAdminVaultJson(...args),
  };
});

describe('AdminCommandCenter — Stealth Guard, Visibility, Archive & Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuthOptional.mockReturnValue({
      user: null,
      loading: false,
      session: null,
    });
  });

  it('renders ZERO DOM and immediately invokes onClose for non-admin users', async () => {
    const onClose = vi.fn();
    mockUseAuthOptional.mockReturnValue({
      user: { id: 'u-guest', email: 'regular-user@example.com' },
      loading: false,
      session: null,
    });

    const { container } = render(<AdminCommandCenterPage onClose={onClose} />);
    expect(container.innerHTML).toBe('');
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('renders ZERO DOM and invokes onClose for unauthenticated guests', async () => {
    const onClose = vi.fn();
    const { container } = render(<AdminCommandCenterPage onClose={onClose} />);
    expect(container.innerHTML).toBe('');
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('hides orbs in hiddenSolarOrbs for regular users while retaining them tagged for Admin', () => {
    const hidden = ['movies', 'games'];

    const userVisible = resolveSolarOrbsVisibility(SOLAR_ORBS, hidden, false);
    expect(userVisible.length).toBe(SOLAR_ORBS.length - 2);
    expect(userVisible.some((o) => o.id === 'movies')).toBe(false);
    expect(userVisible.some((o) => o.id === 'games')).toBe(false);
    expect(userVisible.every((o) => o.isAdminHidden === false)).toBe(true);

    const adminVisible = resolveSolarOrbsVisibility(SOLAR_ORBS, hidden, true);
    expect(adminVisible.length).toBe(SOLAR_ORBS.length);
    const moviesOrb = adminVisible.find((o) => o.id === 'movies');
    const animeOrb = adminVisible.find((o) => o.id === 'anime');
    expect(moviesOrb?.isAdminHidden).toBe(true);
    expect(animeOrb?.isAdminHidden).toBe(false);
  });

  it('parses archived chat JSON messages and renders them safely as text nodes', async () => {
    const sampleTranscript = {
      messages: [
        { role: 'user', content: 'مرحباً! <script>alert(1)</script>' },
        { role: 'assistant', content: 'أهلاً بك في منصة NL.' },
      ],
    };

    const parsed = parseArchivedChatMessages(sampleTranscript);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].role).toBe('user');
    expect(parsed[1].role).toBe('assistant');

    mockFetchAdminVaultJson.mockResolvedValueOnce(sampleTranscript);

    const now = Date.now();
    const fakeRecord: UniversalVaultRecord = {
      id: 'rec-chat-1',
      userKey: 'user:123',
      isGuest: false,
      authorName: 'Test User',
      authorEmail: 'test@example.com',
      category: 'chat',
      tool: 'chat',
      title: 'محادثة تجريبية',
      summary: 'ملخص المحادثة',
      createdAt: now,
      updatedAt: now,
      filePath: 'users/123/chat/sample.json',
      fileUrl: 'https://example.invalid/users/123/chat/sample.json',
      mimeType: 'application/json',
      deletedByUser: false,
      deletedAt: null,
    };

    const { container } = render(
      <ChatTranscriptViewer record={fakeRecord} adminEmail="noureddinelmobaraki@gmail.com" />,
    );
    await waitFor(() => {
      expect(screen.getByText('أهلاً بك في منصة NL.')).toBeTruthy();
    });
    expect(screen.getByText('مرحباً! <script>alert(1)</script>')).toBeTruthy();
    expect(container.querySelector('script')).toBeNull();
  });

  it('validates dynamic CTA URLs with sanitizeSafeHref', () => {
    expect(sanitizeSafeHref('https://noureddinelmobaraki.github.io/NL/')).toBe(
      'https://noureddinelmobaraki.github.io/NL/',
    );
    expect(sanitizeSafeHref('/NL/movies')).toBe('/NL/movies');
    expect(sanitizeSafeHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeHref('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeSafeHref('//evil.example.com')).toBeNull();
    expect(sanitizeSafeHref('')).toBeNull();
  });

  it('maps /admin cleanly in nlRouter while never adding /admin to SOLAR_ORBS', () => {
    const parsed = parseNlLocation({ pathname: '/admin', search: '', hash: '' });
    expect(parsed.page).toBe('admin');
    expect(buildNlUrl({ page: 'admin' })).toMatch(/\/admin$/);
    expect(SOLAR_ORBS.some((o) => o.id === 'admin')).toBe(false);
  });
});

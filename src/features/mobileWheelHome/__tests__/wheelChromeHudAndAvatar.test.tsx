/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Regression tests for the unified World Wheel Corner/Notch HUD,
 * live user profile avatar button, and same-tab PROFILE_UPDATED sync.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { WheelChromeHud, type WheelChromeHudProps } from '../WheelChromeHud';
import { WheelProfileAvatarButton } from '../WheelProfileAvatarButton';
import { broadcastNlEvent, subscribeNlEvents, type NlSyncEvent } from '../../../utils/nlBroadcastSync';

const mockAuthSession = vi.fn();

vi.mock('../../../context/AuthContext', () => ({
  useAuthSessionOptional: () => mockAuthSession(),
}));

vi.mock('../ElohimWheelAvatarButton', () => ({
  ElohimWheelAvatarButton: ({ onClick }: { onClick: () => void }) => (
    <button
      type="button"
      className="mwh-top-btn mwh-elohim-glass-btn"
      aria-label="Open Elohim Concierge"
      onClick={onClick}
    >
      Elohim
    </button>
  ),
}));

function buildHudProps(overrides: Partial<WheelChromeHudProps> = {}): WheelChromeHudProps {
  return {
    isOverlay: false,
    isInteractive: true,
    isAdminUser: false,
    allWorldsOpen: false,
    searchOpen: false,
    totalDestinations: 47,
    isIntroPlaying: true,
    onOpenAllWorlds: vi.fn(),
    onOpenSearch: vi.fn(),
    onToggleIntro: vi.fn(),
    onOpenHotline: vi.fn(),
    onOpenClassicHome: vi.fn(),
    onOpenElohimSanctum: vi.fn(),
    onWarmAccounts: vi.fn(),
    onOpenAccounts: vi.fn(),
    onOpenProfile: vi.fn(),
    onOpenAdmin: vi.fn(),
    ...overrides,
  };
}

describe('WheelChromeHud, WheelProfileAvatarButton & nlBroadcastSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthSession.mockReturnValue({
      user: null,
      profileAvatarUrl: null,
      profileAvatarThumbhash: null,
      profileFrame: null,
      profileDisplayName: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders zero .mwh-brand-pill nodes and required accessible controls in home mode with zero emojis', () => {
    const { container } = render(<WheelChromeHud {...buildHudProps({ isOverlay: false })} />);

    expect(container.querySelector('.mwh-brand-pill')).toBeNull();
    expect(screen.getByRole('button', { name: 'All Worlds' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Search destinations' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Classic Home' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Accounts' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mute background music' })).toBeTruthy();
    expect(container.querySelector('[data-nl-admin-wheel-btn="true"]')).toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || '')).toBe(false);
  });

  it('renders overlay hotline + paused indicator, zero .mwh-brand-pill nodes, and signed-in Open Profile', () => {
    mockAuthSession.mockReturnValue({
      user: { id: 'u-1', email: 'member@example.com' },
      profileAvatarUrl: null,
      profileAvatarThumbhash: null,
      profileFrame: null,
      profileDisplayName: 'Member',
    });

    const { container } = render(
      <WheelChromeHud {...buildHudProps({ isOverlay: true, isAdminUser: true })} />,
    );

    expect(container.querySelector('.mwh-brand-pill')).toBeNull();
    expect(screen.getByText('PAUSED · SWITCH WORLD')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open AI Hotline' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Profile' })).toBeTruthy();
    expect(container.querySelector('[data-nl-admin-wheel-btn="true"]')).not.toBeNull();
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || '')).toBe(false);
  });

  it('renders default User SVG for guests and users without an avatar', () => {
    const onClick = vi.fn();
    const { container, rerender } = render(<WheelProfileAvatarButton onClick={onClick} />);

    const guestBtn = screen.getByRole('button', { name: 'Sign In' });
    expect(guestBtn.getAttribute('data-has-avatar')).toBe('false');
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();

    mockAuthSession.mockReturnValue({
      user: { id: 'u-2', email: 'noavatar@example.com', user_metadata: {} },
      profileAvatarUrl: null,
      profileAvatarThumbhash: null,
      profileFrame: 'none',
      profileDisplayName: 'No Avatar',
    });

    rerender(<WheelProfileAvatarButton onClick={onClick} />);
    const memberBtn = screen.getByRole('button', { name: 'Open Profile' });
    expect(memberBtn.getAttribute('data-has-avatar')).toBe('false');
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('renders live profile avatar image and falls back to default icon on image error', () => {
    const avatarUrl = 'https://cdn.nlmedia.dpdns.org/blobs/avatar-123.webp';
    mockAuthSession.mockReturnValue({
      user: { id: 'u-3', email: 'avatar@example.com', user_metadata: {} },
      profileAvatarUrl: avatarUrl,
      profileAvatarThumbhash: null,
      profileFrame: 'gold',
      profileDisplayName: 'Noureddin',
    });

    const { container } = render(<WheelProfileAvatarButton onClick={vi.fn()} />);
    const btn = screen.getByRole('button', { name: 'Open Profile' });
    expect(btn.getAttribute('data-has-avatar')).toBe('true');

    const img = container.querySelector('img') as HTMLImageElement | null;
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe(avatarUrl);

    fireEvent.error(img!);
    expect(btn.getAttribute('data-has-avatar')).toBe('false');
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('delivers PROFILE_UPDATED events immediately to same-tab subscribers without BroadcastChannel', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const received: NlSyncEvent[] = [];
    const unsubscribe = subscribeNlEvents((event) => {
      received.push(event);
    });

    try {
      const payload: NlSyncEvent = {
        type: 'PROFILE_UPDATED',
        userId: 'u-sync-1',
        patch: { avatar_url: 'https://cdn.nlmedia.dpdns.org/blobs/new-avatar.webp' },
      };
      broadcastNlEvent(payload);
      expect(received).toHaveLength(1);
      expect(received[0]).toEqual(payload);
    } finally {
      unsubscribe();
    }
  });
});

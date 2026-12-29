/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Regression tests for the Admin-Only World Wheel Quick-Access Button:
 * - Zero DOM nodes and untouched 7 wheel slices for guests and regular users.
 * - Renders `[data-nl-admin-wheel-btn="true"]` outside `.mwh-wheel-svg` for owner admin.
 * - Zero Unicode emojis anywhere in rendered text.
 * - Clicking triggers overlay close + openAdminCommandCenter + setTheme('midnight') + setLoaded(true).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MOBILE_WHEEL_SLICES } from '../mobileWheelCatalog';
import { MobileWheelHomeScreen } from '../MobileWheelHomeScreen';

const mockAuthSession = vi.fn();
const mockAuthActions = vi.fn();
const mockAppActions = {
  openAdminCommandCenter: vi.fn(),
  setTheme: vi.fn(),
  setLoaded: vi.fn(),
  openCall: vi.fn(),
  navigateTo: vi.fn(),
  returnToWelcome: vi.fn(),
};
const mockOpenDestination = vi.fn();
const mockOpenAccounts = vi.fn();

vi.mock('../../../context/AuthContext', () => ({
  useAuthSessionOptional: () => mockAuthSession(),
  useAuthActionsOptional: () => mockAuthActions(),
}));

vi.mock('../../../context/AppContext', () => ({
  useAppActions: () => mockAppActions,
}));

vi.mock('../useMobileWheelNavigation', () => ({
  useMobileWheelNavigation: () => ({
    slices: MOBILE_WHEEL_SLICES,
    hiddenSolarOrbs: [],
    isAdminUser: mockAuthSession()?.user?.email === 'noureddinelmobaraki@gmail.com',
    openDestination: mockOpenDestination,
    openAccounts: mockOpenAccounts,
    warmDestination: vi.fn(),
  }),
}));

vi.mock('../../../hooks/useIntroMusic', () => ({
  useIntroMusic: () => ({ isPlaying: false, toggle: vi.fn() }),
}));

vi.mock('../../shared/PageSkinBackdrop', () => ({
  PageSkinBackdrop: () => null,
}));

vi.mock('../ElohimWheelAvatarButton', () => ({
  ElohimWheelAvatarButton: () => <button type="button">Elohim</button>,
}));

vi.mock('../spiritCards/SpiritConstellationStage', () => ({
  SpiritConstellationStage: () => null,
}));

vi.mock('../wheelAudioEngine', () => ({
  playExpandSound: vi.fn(),
  playLaunchChord: vi.fn(),
  playWheelNote: vi.fn(),
  playSpaceDetent: vi.fn(),
  playWorldPortal: vi.fn(),
  playSpaceLaunch: vi.fn(),
  playMagneticBrake: vi.fn(),
  playTimeFreezeWhoosh: vi.fn(),
  updateWheelSpinAudio: vi.fn(),
  unlockWheelAudio: vi.fn(),
  silenceWheelAudio: vi.fn(),
  disposeSpinAudio: vi.fn(),
}));

vi.mock('../../../transitions/luminousFlash', () => ({
  triggerLuminousFlash: vi.fn(),
}));

describe('MobileWheelHomeScreen — Admin-Only Quick-Access Button', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthActions.mockReturnValue({
      openProfile: vi.fn(),
      openAuthModal: vi.fn(),
    });
  });

  it('renders ZERO Admin button DOM nodes and keeps 7 wheel slices for unauthenticated guests', () => {
    mockAuthSession.mockReturnValue({ user: null, loading: false, session: null });

    const { container } = render(<MobileWheelHomeScreen mode="home" />);
    expect(screen.queryByRole('button', { name: /admin/i })).toBeNull();
    expect(container.querySelector('[data-nl-admin-wheel-btn="true"]')).toBeNull();
    expect(container.querySelectorAll('.mwh-wheel-svg [role="menuitem"]').length).toBe(7);
  });

  it('renders ZERO Admin button DOM nodes and keeps 7 wheel slices for regular users', () => {
    mockAuthSession.mockReturnValue({
      user: { id: 'u-regular', email: 'regular-user@example.com' },
      loading: false,
      session: null,
    });

    const { container } = render(<MobileWheelHomeScreen mode="overlay" isOverlayOpen />);
    expect(screen.queryByRole('button', { name: /admin/i })).toBeNull();
    expect(container.querySelector('[data-nl-admin-wheel-btn="true"]')).toBeNull();
    expect(container.querySelectorAll('.mwh-wheel-svg [role="menuitem"]').length).toBe(7);
  });

  it('renders Admin button outside wheel SVG with zero emojis and opens /admin in overlay mode', () => {
    mockAuthSession.mockReturnValue({
      user: { id: 'u-owner', email: 'noureddinelmobaraki@gmail.com' },
      loading: false,
      session: null,
    });
    const onCloseOverlay = vi.fn();

    const { container } = render(
      <MobileWheelHomeScreen mode="overlay" isOverlayOpen onCloseOverlay={onCloseOverlay} />,
    );

    const adminBtn = container.querySelector(
      '[data-nl-admin-wheel-btn="true"]',
    ) as HTMLButtonElement | null;
    expect(adminBtn).not.toBeNull();
    expect(container.querySelector('.mwh-wheel-svg [data-nl-admin-wheel-btn="true"]')).toBeNull();
    expect(container.querySelectorAll('.mwh-wheel-svg [role="menuitem"]').length).toBe(7);

    // Zero Unicode emojis contract
    expect(/\p{Extended_Pictographic}/u.test(container.textContent || '')).toBe(false);

    fireEvent.click(adminBtn!);
    expect(onCloseOverlay).toHaveBeenCalledWith({ navigated: true });
    expect(mockAppActions.openAdminCommandCenter).toHaveBeenCalledTimes(1);
    expect(mockAppActions.setTheme).toHaveBeenCalledWith('midnight');
    expect(mockAppActions.setLoaded).toHaveBeenCalledWith(true);
  });
});

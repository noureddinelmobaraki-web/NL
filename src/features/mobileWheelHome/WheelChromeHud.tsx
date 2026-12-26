/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Unified zero-JS fluid Corner/Notch HUD for the NL World Wheel.
 */

import React from 'react';
import {
  Home,
  LayoutGrid,
  Phone,
  Search,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ElohimWheelAvatarButton } from './ElohimWheelAvatarButton';
import { WheelProfileAvatarButton } from './WheelProfileAvatarButton';

export interface WheelChromeHudProps {
  isOverlay: boolean;
  isInteractive: boolean;
  isAdminUser: boolean;
  allWorldsOpen: boolean;
  searchOpen: boolean;
  totalDestinations: number;
  isIntroPlaying: boolean;
  onOpenAllWorlds: () => void;
  onOpenSearch: () => void;
  onToggleIntro: () => void;
  onOpenHotline: () => void;
  onOpenClassicHome: () => void;
  onOpenElohimSanctum: () => void;
  onWarmAccounts: () => void;
  onOpenAccounts: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onOpenProfile: () => void;
  onOpenAdmin: () => void;
}

export const WheelChromeHud: React.FC<WheelChromeHudProps> = React.memo(
  ({
    isOverlay,
    isInteractive,
    isAdminUser,
    allWorldsOpen,
    searchOpen,
    totalDestinations,
    isIntroPlaying,
    onOpenAllWorlds,
    onOpenSearch,
    onToggleIntro,
    onOpenHotline,
    onOpenClassicHome,
    onOpenElohimSanctum,
    onWarmAccounts,
    onOpenAccounts,
    onOpenProfile,
    onOpenAdmin,
  }) => {
    return (
      <header
        className="mwh-topbar mwh-hud-grid"
        data-hud-mode={isOverlay ? 'overlay' : 'home'}
        aria-hidden={searchOpen || allWorldsOpen || undefined}
      >
        <ElohimWheelAvatarButton
          variant="topbar"
          active={isInteractive}
          onClick={onOpenElohimSanctum}
        />

        {isOverlay && (
          <span className="mwh-overlay-paused-pill mwh-hud-slot--paused">
            PAUSED · SWITCH WORLD
          </span>
        )}

        <button
          type="button"
          data-compact-touch="true"
          className="mwh-top-pill-btn mwh-hud-slot--allworlds mwh-optic-invert"
          aria-label="All Worlds"
          aria-haspopup="dialog"
          aria-expanded={allWorldsOpen}
          onClick={onOpenAllWorlds}
        >
          <LayoutGrid size={16} strokeWidth={2.2} aria-hidden="true" />
          <span className="mwh-top-pill-label">All Worlds</span>
          <span className="mwh-top-pill-count">{totalDestinations}</span>
        </button>

        <button
          type="button"
          data-compact-touch="true"
          className="mwh-top-btn mwh-hud-slot--search mwh-optic-invert"
          aria-label="Search destinations"
          aria-haspopup="dialog"
          aria-expanded={searchOpen}
          onClick={onOpenSearch}
        >
          <Search size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          type="button"
          data-compact-touch="true"
          className="mwh-top-btn mwh-home-nav-btn mwh-hud-slot--home mwh-optic-invert"
          aria-label="Open Classic Home"
          title="Classic Home (/home)"
          onClick={onOpenClassicHome}
        >
          <Home size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <WheelProfileAvatarButton onClick={onOpenProfile} />

        <button
          type="button"
          data-compact-touch="true"
          className="mwh-top-btn mwh-hud-slot--accounts mwh-optic-invert"
          aria-label="Open Accounts"
          title="Accounts (/accounts)"
          onPointerDown={onWarmAccounts}
          onClick={onOpenAccounts}
        >
          <Users size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>

        {isOverlay ? (
          <button
            type="button"
            data-compact-touch="true"
            className="mwh-top-btn mwh-hud-slot--audio mwh-hud-slot--hotline mwh-optic-invert"
            aria-label="Open AI Hotline"
            title="AI Hotline"
            onClick={onOpenHotline}
          >
            <Phone size={18} strokeWidth={2.2} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            data-compact-touch="true"
            className={`mwh-top-btn mwh-hud-slot--audio mwh-optic-invert${isIntroPlaying ? '' : ' is-muted'}`}
            aria-label={isIntroPlaying ? 'Mute background music' : 'Play background music'}
            aria-pressed={isIntroPlaying}
            title={isIntroPlaying ? 'Background music on' : 'Play background music'}
            onClick={onToggleIntro}
          >
            {isIntroPlaying ? (
              <Volume2 size={18} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <VolumeX size={18} strokeWidth={2.2} aria-hidden="true" />
            )}
          </button>
        )}

        {isAdminUser && (
          <button
            type="button"
            data-compact-touch="true"
            data-nl-admin-wheel-btn="true"
            className="mwh-admin-quick-btn mwh-hud-slot--admin"
            aria-label="Open Admin Command Center"
            title="Admin Command Center (/admin)"
            onClick={onOpenAdmin}
          >
            <ShieldCheck size={14} strokeWidth={2.2} aria-hidden="true" />
            <span className="mwh-admin-quick-label">Admin</span>
          </button>
        )}
      </header>
    );
  },
);

WheelChromeHud.displayName = 'WheelChromeHud';

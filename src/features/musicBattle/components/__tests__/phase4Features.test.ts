import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  preloadAndVerifyPortraitCached,
  readCachedPortraits,
  resetOrbitalPortraitCacheForTests,
  saveCachedPortrait,
} from '../../preload/OrbitalPortraitCache';
import { computeAtlasGlobalTotals, type AtlasManifest } from '../../services/musicAtlasClient';
import type { BattleCompetitor } from '../../types/battleTypes';
import { BattleContenderCard } from '../stage/BattleContenderCard';
import { BattleIntroSplash } from '../stage/BattleIntroSplash';
import { BattleAudioDeckBar } from '../stage/BattleStageChrome';

function makeCompetitor(idNum: number): BattleCompetitor {
  return {
    id: `comp-${idNum}`,
    provider: 'itunes',
    externalId: String(idNum),
    competitorType: 'track',
    title: `Track ${idNum}`,
    artistName: `Artist ${idNum}`,
    countryCode: 'US',
    coverUrl: `https://is1-ssl.mzstatic.com/image/thumb/cover-${idNum}/600x600bb.jpg`,
    artistPortraitUrl: `https://cdn-images.dzcdn.net/images/artist/${idNum}/500x500-000000-80-0-0.jpg`,
    previewUrl: `https://audio-ssl.itunes.apple.com/preview-${idNum}.m4a`,
    backupSources: [],
    eloRating: 1500,
    rd: 220,
    matchesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    votesFor: 0,
    votesAgainst: 0,
    division: 1,
    recentForm: [],
    isActive: true,
    isPinned: false,
    seed: idNum,
    primaryGenre: 'pop',
    releaseYear: 2024,
  };
}

describe('NL Music Battle — Phase 4 Core Systems', () => {
  const originalImage = globalThis.Image;

  beforeEach(() => {
    resetOrbitalPortraitCacheForTests();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    globalThis.Image = originalImage;
    vi.restoreAllMocks();
  });

  it('persists verified orbital portraits in localStorage and deduplicates in-flight verifications', async () => {
    saveCachedPortrait('artist a', 'https://cdn-images.dzcdn.net/images/artist/a/500x500-000000-80-0-0.jpg');
    expect(readCachedPortraits()).toEqual({
      'artist a': 'https://cdn-images.dzcdn.net/images/artist/a/500x500-000000-80-0-0.jpg',
    });

    let loadCount = 0;
    class MockImage {
      naturalWidth = 500;
      referrerPolicy = '';
      decoding = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      private _src = '';

      set src(val: string) {
        this._src = val;
        loadCount += 1;
        setTimeout(() => this.onload?.(), 10);
      }

      get src(): string {
        return this._src;
      }

      decode(): Promise<void> {
        return Promise.resolve();
      }
    }

    globalThis.Image = MockImage as unknown as typeof Image;

    const url = 'https://cdn-images.dzcdn.net/images/artist/b/500x500-000000-80-0-0.jpg';
    const [ok1, ok2] = await Promise.all([
      preloadAndVerifyPortraitCached('Artist B', url),
      preloadAndVerifyPortraitCached('Artist B', url),
    ]);

    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(loadCount).toBe(1);
    expect(readCachedPortraits()['artist b']).toBe(url);
  });

  it('computes live atlas totals from manifest.totals first, then country sum, then global fallback', () => {
    const withTotals: AtlasManifest = {
      v: 20261214,
      generatedAt: '2026-12-14T00:00:00Z',
      countries: {
        MA: { artists: 200, albums: 400, tracks: 1000 },
        JP: { artists: 300, albums: 600, tracks: 1500 },
      },
      genres: {},
      global: { artists: 323, albums: 1440, tracks: 1800 },
      totals: { countries: 2, artists: 480, albums: 980, tracks: 2450 },
    };
    expect(computeAtlasGlobalTotals(withTotals)).toEqual({
      countries: 2,
      artists: 480,
      albums: 980,
      tracks: 2450,
    });

    const withoutTotals: AtlasManifest = {
      ...withTotals,
      totals: undefined,
    };
    expect(computeAtlasGlobalTotals(withoutTotals)).toEqual({
      countries: 2,
      artists: 500,
      albums: 1000,
      tracks: 2500,
    });
  });

  it('removes 30s Preview from BattleAudioDeckBar and renders expanding +25s split vote wing on BattleContenderCard', () => {
    const { rerender } = render(
      React.createElement(BattleAudioDeckBar, {
        deck: {
          matchId: 'm1',
          activeSide: 'A',
          isPlaying: true,
          isBuffering: false,
          listenAMs: 2000,
          listenBMs: 1000,
          progressA: 40,
          progressB: 20,
          gateStatus: { valid: false, requiredMs: 5000, remainingAMs: 3000, remainingBMs: 4000 },
          errorSide: null,
          needsGestureSide: null,
        },
        onToggleSide: vi.fn(),
        onPauseAudio: vi.fn(),
      }),
    );

    expect(screen.queryByRole('button', { name: /30s preview/i })).toBeNull();
    expect(screen.getByRole('toolbar', { name: 'Duel audio deck controls' })).toBeTruthy();

    const compA = makeCompetitor(1);
    const onExtendTo30s = vi.fn();
    const onVote = vi.fn();

    rerender(
      React.createElement(BattleContenderCard, {
        side: 'A',
        competitor: compA,
        isActive: true,
        isPlaying: true,
        isBuffering: false,
        hasError: false,
        warmStatus: 'ready',
        listenMs: 2500,
        progressPct: 50,
        durationTierSec: 5,
        gateStatus: { valid: false, requiredMs: 5000, remainingAMs: 2500, remainingBMs: 5000 },
        blindMode: false,
        isRevealed: true,
        voteUnlocked: false,
        fullPreviewEnabled: false,
        onExtendTo30s,
        onTogglePlay: vi.fn(),
        onVote,
      }),
    );

    const lockedWing = document.querySelector('.gm-extend-30-wing');
    expect(lockedWing?.getAttribute('data-expanded')).toBe('false');

    rerender(
      React.createElement(BattleContenderCard, {
        side: 'A',
        competitor: compA,
        isActive: true,
        isPlaying: true,
        isBuffering: false,
        hasError: false,
        warmStatus: 'ready',
        listenMs: 5000,
        progressPct: 100,
        durationTierSec: 5,
        gateStatus: { valid: true, requiredMs: 5000, remainingAMs: 0, remainingBMs: 0 },
        blindMode: false,
        isRevealed: true,
        voteUnlocked: true,
        fullPreviewEnabled: false,
        onExtendTo30s,
        onTogglePlay: vi.fn(),
        onVote,
      }),
    );

    const expandedWing = screen.getByRole('button', {
      name: /Extend Contender A audio preview by 25 seconds to 30 seconds/i,
    });
    expect(expandedWing.getAttribute('data-expanded')).toBe('true');
    expect(expandedWing.textContent).toBe('+25s');
    fireEvent.click(expandedWing);
    expect(onExtendTo30s).toHaveBeenCalledTimes(1);
  });

  it('renders painterly Royal Gold SVG discipline cards and live global atlas country totals in BattleIntroSplash', () => {
    const manifest: AtlasManifest = {
      v: 20261214,
      generatedAt: '2026-12-14T00:00:00Z',
      countries: {
        MA: { artists: 400, albums: 800, tracks: 1600 },
        US: { artists: 500, albums: 1000, tracks: 2000 },
      },
      genres: {},
      global: { artists: 323, albums: 1440, tracks: 1800 },
      totals: { countries: 2, artists: 880, albums: 1750, tracks: 3500 },
    };

    render(
      React.createElement(BattleIntroSplash, {
        countries: [
          {
            code: 'ALL',
            nameEn: 'All Countries',
            nameAr: 'كل الدول',
            region: 'ALL',
            appleStorefront: 'us',
            deezerHint: 'global',
            featuredGenres: ['pop'],
            isPinned: true,
          },
        ],
        config: {
          leagueSlug: 'global-all',
          leagueTitleEn: 'Global Arena',
          leagueTitleAr: 'الساحة العالمية',
          format: 'knockout',
          scope: 'track',
          durationTierSec: 5,
          bracketSize: 16,
          countryCode: 'ALL',
          genreId: 'all',
          blindMode: false,
        },
        status: 'ready',
        errorMessage: null,
        eraExpandedNotice: null,
        session: null,
        atlasManifest: manifest,
        onUpdateConfig: vi.fn(),
        onEnterArena: vi.fn(),
        onRestart: vi.fn(),
        onBroadenFilters: vi.fn(),
      }),
    );

    expect(screen.getByRole('button', { name: 'Select Artists mode' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Select Tracks mode' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Select Albums mode' })).toBeTruthy();

    const counter = screen.getByLabelText('Live Atlas Catalog Counter');
    expect(counter.textContent).toContain('2 Countries');
    expect(counter.textContent).toContain('880 Artists');
    expect(counter.textContent).toContain('3,500 Tracks');
    expect(counter.textContent).toContain('1,750 Albums');
  });
});

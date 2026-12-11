import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  BATTLE_ERA_PRESETS,
  classifyYearToEra,
  getBattleEraPresetById,
} from '../battleEras';
import { createChampionshipSession } from '../../engine/championshipEngine';
import { workerHybridCatalogProvider } from '../../services/battleApiClient';
import type { BattleCompetitor, BattleSessionConfig } from '../../types/battleTypes';

function makeCompetitor(id: string, releaseYear: number): BattleCompetitor {
  return {
    id,
    provider: 'deezer',
    externalId: id,
    backupSources: [],
    competitorType: 'track',
    title: `Track ${id}`,
    artistName: `Artist ${id}`,
    releaseYear,
    countryCode: 'US',
    previewUrl: `https://cdns-preview-d.dzcdn.net/stream/${id}.mp3`,
    eloRating: 1500,
    rd: 350,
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
  };
}

describe('Music Battle Generations & Decades Registry (battleEras)', () => {
  it('classifies release years accurately across all 5 era buckets', () => {
    expect(classifyYearToEra(1984)?.id).toBe('classic');
    expect(classifyYearToEra(1996)?.id).toBe('1990s');
    expect(classifyYearToEra(2005)?.id).toBe('2000s');
    expect(classifyYearToEra(2017)?.id).toBe('2010s');
    expect(classifyYearToEra(2024)?.id).toBe('2020s');
    expect(classifyYearToEra(null)).toBeNull();
    expect(classifyYearToEra(undefined)).toBeNull();
    expect(classifyYearToEra(1880)).toBeNull();
  });

  it('resolves presets by id and falls back to all eras for unknown values', () => {
    expect(BATTLE_ERA_PRESETS).toHaveLength(6);
    expect(getBattleEraPresetById('1990s').yearFilter).toEqual({ from: 1990, to: 1999 });
    expect(getBattleEraPresetById('classic').yearFilter).toEqual({ from: 1950, to: 1989 });
    expect(getBattleEraPresetById('unknown-id').id).toBe('all');
    expect(getBattleEraPresetById(null).yearFilter).toBeNull();
  });

  it('applies yearFilter across non-year_cup formats when creating a championship session', () => {
    const roster: BattleCompetitor[] = [
      makeCompetitor('90s-1', 1993),
      makeCompetitor('90s-2', 1995),
      makeCompetitor('90s-3', 1997),
      makeCompetitor('90s-4', 1999),
      makeCompetitor('20s-1', 2021),
      makeCompetitor('20s-2', 2023),
      makeCompetitor('20s-3', 2024),
      makeCompetitor('20s-4', 2025),
    ];

    const config: BattleSessionConfig = {
      leagueSlug: 'global-music-cup',
      leagueTitleEn: 'Global Music Cup',
      leagueTitleAr: 'كأس الموسيقى العالمي',
      format: 'knockout',
      scope: 'track',
      durationTierSec: 10,
      bracketSize: 8,
      countryCode: 'ALL',
      genreId: 'hiphop_rap',
      blindMode: false,
      eraPreset: '1990s',
      yearFilter: { from: 1990, to: 1999 },
    };

    const session = createChampionshipSession(config, roster, { seed: 42 });
    expect(session.roster).toHaveLength(4);
    expect(session.roster.every((c) => (c.releaseYear ?? 0) >= 1990 && (c.releaseYear ?? 0) <= 1999)).toBe(true);
  });

  it('forwards yearFrom and yearTo params to /battle/catalog when yearFilter is active', async () => {
    const originalFetch = globalThis.fetch;
    let capturedUrl = '';
    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify({ ok: true, items: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    try {
      await workerHybridCatalogProvider.fetchCatalog({
        countryCode: 'US',
        genreId: 'hiphop_rap',
        scope: 'track',
        limit: 16,
        yearFilter: { from: 1990, to: 1999 },
      });
      const parsed = new URL(capturedUrl);
      expect(parsed.searchParams.get('yearFrom')).toBe('1990');
      expect(parsed.searchParams.get('yearTo')).toBe('1999');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('contains zero emojis in era registry and tests', () => {
    const files = [
      'src/features/musicBattle/data/battleEras.ts',
      'src/features/musicBattle/data/__tests__/battleEras.test.ts',
    ];
    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const relPath of files) {
      const content = fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
      expect(emojiRegex.test(content), `Found emoji in ${relPath}`).toBe(false);
    }
  });
});

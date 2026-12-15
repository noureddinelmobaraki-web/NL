import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildChampionExportFilename } from '../champion/championCardCanvasExporter';

describe('NL Music Battle Arena — Stage 06 Views & Champion Exporter', () => {
  it('sanitizes English, Arabic, and special-character names into clean lowercase ASCII PNG filenames', () => {
    const english = buildChampionExportFilename({
      artistName: 'Kendrick Lamar & SZA',
      title: 'All The Stars (Deluxe)!',
    });
    expect(english).toBe('nl-music-battle-champion-kendrick-lamar-sza-all-the-stars-deluxe.png');
    expect(/^nl-music-battle-champion-[a-z0-9-]+\.png$/.test(english)).toBe(true);

    const arabic = buildChampionExportFilename({
      artistName: 'عمرو دياب',
      title: 'تملي معاك / Remix',
    });
    expect(/^nl-music-battle-champion-[a-z0-9-]+\.png$/.test(arabic)).toBe(true);
    expect(arabic).toContain('remix');

    const symbolsOnly = buildChampionExportFilename({
      artistName: '$$$ ###',
      title: '!!!',
    });
    expect(symbolsOnly).toBe('nl-music-battle-champion-winner.png');
  });

  it('enforces the Zero-Emoji contract across all Stage 06 TypeScript and TSX files', () => {
    const stage06Files = [
      'src/features/musicBattle/components/path/ChampionshipPathView.tsx',
      'src/features/musicBattle/components/path/SymmetricalTournamentBracket.tsx',
      'src/features/musicBattle/components/standings/LeagueStandingsView.tsx',
      'src/features/musicBattle/components/dashboard/PlayerDashboardView.tsx',
      'src/features/musicBattle/components/champion/championCardCanvasExporter.ts',
      'src/features/musicBattle/components/champion/ChampionArtistShowcaseCard.tsx',
      'src/features/musicBattle/components/stage/BattleIntroSplash.tsx',
      'src/features/musicBattle/components/stage/BattleRoundSplash.tsx',
      'src/features/musicBattle/components/stage/BattleContenderCard.tsx',
      'src/features/musicBattle/components/stage/BattleStageChrome.tsx',
      'src/features/musicBattle/components/stage/BattleArenaStage.tsx',
      'src/features/musicBattle/components/stage/ArenaDualPortalBackdrop.tsx',
      'src/features/musicBattle/components/stage/art/ArtistsCardArt.tsx',
      'src/features/musicBattle/components/stage/art/TracksCardArt.tsx',
      'src/features/musicBattle/components/stage/art/AlbumsCardArt.tsx',
      'src/features/musicBattle/components/topbar/BattleTopControlBar.tsx',
      'src/features/musicBattle/preload/OrbitalPortraitCache.ts',
      'src/features/musicBattle/hooks/useOrbitalPortraitRelay.ts',
      'src/features/musicBattle/hooks/useArenaPortalBackdrop.ts',
      'src/features/musicBattle/hooks/useMusicBattleArena.ts',
      'src/features/musicBattle/services/musicAtlasClient.ts',
      'src/features/musicBattle/MusicBattlePage.tsx',
      'src/features/musicBattle/components/__tests__/stage06Views.test.ts',
      'src/features/musicBattle/components/__tests__/phase4Features.test.ts',
    ];

    const emojiRegex = /\p{Extended_Pictographic}/u;
    for (const relPath of stage06Files) {
      const fullPath = path.resolve(process.cwd(), relPath);
      const content = fs.readFileSync(fullPath, 'utf8');
      expect(emojiRegex.test(content), `Found emoji in ${relPath}`).toBe(false);
    }
  });
});

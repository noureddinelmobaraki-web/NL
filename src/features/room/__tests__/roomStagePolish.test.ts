import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeRoomWallLayout } from '../utils/roomLayoutMath';
import { mapRowToRoomItem } from '../services/roomService';
import { resolveRoomItemAudioUrl } from '../hooks/useRoomAudioPlayer';
import {
  getStyleChoicesForType,
  MUSIC_STYLE_CHOICES,
  NOTE_STYLE_CHOICES,
  PHOTO_STYLE_CHOICES,
  VIDEO_STYLE_CHOICES,
  VOICE_STYLE_CHOICES,
} from '../components/editor/DirectArtifactBodies';
import type { RoomItem, RoomItemType } from '../types/roomTypes';

function makeItem(
  index: number,
  type: RoomItemType,
  overrides: Partial<RoomItem> = {},
): RoomItem {
  return {
    id: `item-${index}`,
    type,
    title: `Title ${index}`,
    body: type === 'note' ? 'A handwritten memory pinned to the wall.' : undefined,
    caption: type === 'photo' ? 'Captured moment' : undefined,
    mediaUrls:
      type === 'photo' || type === 'photos' || type === 'card'
        ? [`https://example.com/p-${index}.jpg`]
        : [],
    posterUrl:
      type === 'movie' ||
      type === 'series' ||
      type === 'anime' ||
      type === 'manga' ||
      type === 'art'
        ? `https://example.com/poster-${index}.jpg`
        : undefined,
    youtubeId: type === 'youtube' ? 'dQw4w9WgXcQ' : undefined,
    aspectRatio: type === 'photo' ? (index % 2 === 0 ? 1.5 : 0.75) : undefined,
    catalogMeta:
      type === 'movie' ||
      type === 'series' ||
      type === 'anime' ||
      type === 'manga' ||
      type === 'art'
        ? {
            kind: type,
            sourceId: `src-${index}`,
            title: `Work ${index}`,
            posterUrl: `https://example.com/poster-${index}.jpg`,
            routeUrl: `/cinema/movies/${index}`,
          }
        : undefined,
    hfPaths: [],
    createdAt: `2026-01-01T00:${String(index % 60).padStart(2, '0')}:00.000Z`,
    ...overrides,
  };
}

describe('Room 4-Stage Implementation & Polish Verification', () => {
  it('Stage 1: registers /room and /room/* SPA routes in _redirects and 404.html', () => {
    const redirects = fs.readFileSync(
      path.resolve(process.cwd(), 'public/_redirects'),
      'utf8',
    );
    const html404 = fs.readFileSync(
      path.resolve(process.cwd(), 'public/404.html'),
      'utf8',
    );

    expect(redirects).toMatch(/^\/room\s+\/index\.html\s+200$/m);
    expect(redirects).toMatch(/^\/room\/\*\s+\/index\.html\s+200$/m);
    expect(html404).toMatch(/\broom:\s*1\b/);
  });

  it('Stage 1 & Perf: places 80 mixed artifacts with zero overlapping bounding boxes', () => {
    const types: RoomItemType[] = [
      'note',
      'photo',
      'photos',
      'card',
      'song',
      'youtube',
      'movie',
      'series',
      'anime',
      'manga',
      'art',
    ];
    const items: RoomItem[] = Array.from({ length: 80 }, (_, idx) =>
      makeItem(idx, types[idx % types.length]),
    );

    const layout = computeRoomWallLayout(items, 1280);
    expect(layout.entries).toHaveLength(80);

    for (let i = 0; i < layout.entries.length; i += 1) {
      const a = layout.entries[i];
      for (let j = i + 1; j < layout.entries.length; j += 1) {
        const b = layout.entries[j];
        const overlapsX = a.x < b.x + b.w && a.x + a.w > b.x;
        const overlapsY = a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlapsX && overlapsY).toBe(false);
      }
    }
  });

  it('Stage 2 & Perf: preserves exact placement via clientSeed when optimistic ID becomes cloud UUID', () => {
    const baseItems = [makeItem(1, 'note'), makeItem(2, 'movie')];
    const optimistic = makeItem(3, 'photo', {
      id: 'optimistic_seed_42',
      clientSeed: 'optimistic_seed_42',
      isPendingUpload: true,
    });
    const settled = makeItem(3, 'photo', {
      id: 'c8f9103c-5e2b-47a0-a4f1-9d4e31e9a111',
      clientSeed: 'optimistic_seed_42',
      isPendingUpload: false,
    });

    const before = computeRoomWallLayout([...baseItems, optimistic], 1280);
    const after = computeRoomWallLayout([...baseItems, settled], 1280);

    const placedBefore = before.entries[2];
    const placedAfter = after.entries[2];

    expect(placedAfter.x).toBe(placedBefore.x);
    expect(placedAfter.y).toBe(placedBefore.y);
    expect(placedAfter.w).toBe(placedBefore.w);
    expect(placedAfter.tiltDeg).toBe(placedBefore.tiltDeg);
    expect(placedAfter.pinColor).toBe(placedBefore.pinColor);
  });

  it('Stage 4: maps catalog_meta, aspect_ratio, and is_hidden accurately in mapRowToRoomItem', () => {
    const mapped = mapRowToRoomItem({
      id: 'row-art-1',
      type: 'art',
      title: 'Starry Night',
      aspect_ratio: 1.26,
      is_hidden: true,
      poster_url: 'https://example.com/starry.jpg',
      catalog_meta: {
        kind: 'art',
        sourceId: 'aic-123',
        title: 'Starry Night',
        posterUrl: 'https://example.com/starry.jpg',
        backdropUrl: 'https://example.com/starry-hd.jpg',
        artist: 'Vincent van Gogh',
        museum: 'MoMA',
        routeUrl: '/art/aic-123',
      },
      created_at: '2026-04-01T12:00:00.000Z',
    });

    expect(mapped.type).toBe('art');
    expect(mapped.aspectRatio).toBe(1.26);
    expect(mapped.isHidden).toBe(true);
    expect(mapped.catalogMeta?.artist).toBe('Vincent van Gogh');
    expect(mapped.catalogMeta?.museum).toBe('MoMA');
    expect(mapped.catalogMeta?.backdropUrl).toBe('https://example.com/starry-hd.jpg');
  });

  it('Stages 2 & 3: enforces Worker CORS header, commit-only 412 retry, streaming RAM release & ZeroGPU deadline', () => {
    const workerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'cloudflare/worker.js'),
      'utf8',
    );

    const corsBlock = workerSrc.slice(0, 2200);
    expect(corsBlock).toContain('X-NL-Admin-ZeroGPU');

    const commitIdx = workerSrc.indexOf('async function commitNdjsonOpsToHfWithRetry');
    expect(commitIdx).toBeGreaterThan(-1);
    const commitBlock = workerSrc.slice(commitIdx, commitIdx + 1800);
    expect(commitBlock).toContain('lastStatus === 412');
    expect(commitBlock).toContain('lastStatus === 409');

    const batchIdx = workerSrc.indexOf('async function handleRoomUploadBatch');
    expect(batchIdx).toBeGreaterThan(-1);
    const batchBlock = workerSrc.slice(batchIdx, batchIdx + 3600);
    expect(batchBlock).toContain('uploadSingleFileToHfLfs');
    expect(batchBlock).toContain('bytes = null');
    expect(batchBlock).toContain('commitNdjsonOpsToHfWithRetry');

    const genIdx = workerSrc.indexOf('async function handleStudioImageGenerate');
    const zeroIdx = workerSrc.indexOf('ZERO_GPU_DEADLINE_MS');
    expect(genIdx).toBeGreaterThan(-1);
    expect(zeroIdx).toBeGreaterThan(genIdx);
    const zeroBlock = workerSrc.slice(genIdx, zeroIdx + 2400);
    expect(zeroBlock).toContain('isAuthorizedPoemAudioAdmin');
    expect(zeroBlock).toContain('adminZeroGpuActive');
    expect(zeroBlock).toContain('signal: request.signal');
    expect(zeroBlock).toContain('HF ZeroGPU 14-Pool');
  });

  it('Stage 4 UI: PinToRoomButton portals to document.body with SPA nav and CinemaDetailModal supports guests', () => {
    const pinSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/room/components/PinToRoomButton.tsx'),
      'utf8',
    );
    expect(pinSrc).toContain('createPortal');
    expect(pinSrc).toContain("window.history.pushState({}, '', '/room')");
    expect(pinSrc).not.toContain('href="/room"');

    const cinemaSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/Movies/components/CinemaDetailModal.tsx'),
      'utf8',
    );
    const pinCount = (cinemaSrc.match(/\{pinToRoomButton\}/g) || []).length;
    expect(pinCount).toBe(2);
  });

  it('Expansion Part 1: resolves hidden soundtrack URLs for photo and photos items', () => {
    const photoWithSong = makeItem(201, 'photo', {
      songMeta: {
        id: 'track-1',
        title: 'Midnight Waltz',
        artist: 'NL Artist',
        source: 'jamendo',
        url: 'https://example.com/tracks/midnight-waltz.mp3',
        coverUrl: 'https://example.com/covers/waltz.jpg',
      },
    });
    const stackWithSong = makeItem(202, 'photos', {
      mediaUrls: [
        'https://example.com/p1.jpg',
        'https://example.com/p2.jpg',
      ],
      songMeta: {
        id: 'track-2',
        title: 'Rain Loop',
        artist: 'NL Artist',
        source: 'jamendo',
        url: 'https://example.com/tracks/rain-loop.mp3',
      },
    });
    const plainPhoto = makeItem(203, 'photo');

    expect(resolveRoomItemAudioUrl(photoWithSong)).toBe(
      'https://example.com/tracks/midnight-waltz.mp3',
    );
    expect(resolveRoomItemAudioUrl(stackWithSong)).toBe(
      'https://example.com/tracks/rain-loop.mp3',
    );
    expect(resolveRoomItemAudioUrl(plainPhoto)).toBeNull();
  });

  it('Expansion Part 3: places all newly added static Photo, Music, Voice, Note, and Video frames with zero overlaps', () => {
    const items: RoomItem[] = [];
    let idx = 300;

    for (const choice of PHOTO_STYLE_CHOICES) {
      items.push(makeItem(idx++, 'photo', { style: choice.value }));
    }
    for (const choice of MUSIC_STYLE_CHOICES) {
      items.push(makeItem(idx++, 'song', { style: choice.value }));
    }
    for (const choice of VOICE_STYLE_CHOICES) {
      items.push(makeItem(idx++, 'voice', { style: choice.value }));
    }
    for (const choice of NOTE_STYLE_CHOICES) {
      items.push(makeItem(idx++, 'note', { style: choice.value }));
    }
    for (const choice of VIDEO_STYLE_CHOICES) {
      items.push(makeItem(idx++, 'video', { style: choice.value }));
    }

    const layout = computeRoomWallLayout(items, 1280);
    expect(layout.entries).toHaveLength(items.length);

    for (let i = 0; i < layout.entries.length; i += 1) {
      const a = layout.entries[i];
      for (let j = i + 1; j < layout.entries.length; j += 1) {
        const b = layout.entries[j];
        const overlapsX = a.x < b.x + b.w && a.x + a.w > b.x;
        const overlapsY = a.y < b.y + b.h && a.y + a.h > b.y;
        expect(overlapsX && overlapsY).toBe(false);
      }
    }
  });

  it('Expansion Part 3: returns expanded style choices for photo, photos, song, audio, voice, note, video, and youtube', () => {
    expect(getStyleChoicesForType('photo')).toHaveLength(17);
    expect(getStyleChoicesForType('photos')).toHaveLength(17);
    expect(getStyleChoicesForType('song')).toHaveLength(14);
    expect(getStyleChoicesForType('audio')).toHaveLength(14);
    expect(getStyleChoicesForType('voice')).toHaveLength(11);
    expect(getStyleChoicesForType('note')).toHaveLength(14);
    expect(getStyleChoicesForType('video')).toHaveLength(8);
    expect(getStyleChoicesForType('youtube')).toHaveLength(8);
  });
});

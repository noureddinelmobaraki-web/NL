import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { render, screen, cleanup } from '@testing-library/react';
import {
  buildShowcaseItemKey,
  normalizeShowcaseConfig,
} from '../useProfileShowcase';
import { useShowcaseFiltering, type ShowcaseCardModel } from '../hooks/useShowcaseFiltering';

const { mockRpc, mockUpdate } = vi.hoisted(() => {
  const eq = vi.fn().mockResolvedValue({ error: null });
  return {
    mockRpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    mockUpdate: vi.fn(() => ({ eq })),
  };
});

vi.mock('../../../config/supabase', () => ({
  supabase: {
    rpc: mockRpc,
    from: vi.fn(() => ({
      update: mockUpdate,
    })),
  },
  isSupabaseConfigured: true,
}));

vi.mock('../../music/store/musicStore', () => ({
  useMusicStore: (selector: (s: any) => any) =>
    selector({
      tracks: [
        { id: 'nl-01', title: 'Track One', artist: 'Artist', coverUrl: 'https://cdn.example/s1.jpg' },
      ],
      hydrateTracks: vi.fn(),
    }),
}));

describe('showcaseVisibilityAndCover', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    cleanup();
  });

  it('normalizes hiddenItemKeys and builds deterministic visibility keys', () => {
    expect(buildShowcaseItemKey('movies', '550', 'movie')).toBe('movie:movie:550');
    expect(buildShowcaseItemKey('series', '1399', 'tv')).toBe('movie:tv:1399');
    expect(buildShowcaseItemKey('songs', 'nl-01')).toBe('song:nl-01');
    expect(buildShowcaseItemKey('poetry', 'p-7')).toBe('poem:p-7');
    expect(buildShowcaseItemKey('art', 'art-9')).toBe('art:art-9');

    const cfg = normalizeShowcaseConfig({
      maxPerCategory: 8,
      hiddenCategories: ['art'],
      hidden_item_keys: ['movie:movie:550', 'song:nl-01', 'movie:movie:550', ''],
      useCuratedOnly: true,
    });
    expect(cfg).toEqual({
      maxPerCategory: 8,
      hiddenCategories: ['art'],
      hiddenItemKeys: ['movie:movie:550', 'song:nl-01'],
      useCuratedOnly: true,
    });
  });

  it('filters hiddenItemKeys in Public View while keeping all items in Owner Edit Mode with accurate publicCounts', () => {
    const items: ShowcaseCardModel[] = [
      {
        key: 'movies::550::favorite',
        visibilityKey: buildShowcaseItemKey('movies', '550', 'movie'),
        tabGroup: 'cinema',
        category: 'movies',
        itemId: '550',
        title: 'Fight Club',
        badgeLabel: 'Movie',
        listType: 'favorite',
      },
      {
        key: 'movies::603::favorite',
        visibilityKey: buildShowcaseItemKey('movies', '603', 'movie'),
        tabGroup: 'cinema',
        category: 'movies',
        itemId: '603',
        title: 'The Matrix',
        badgeLabel: 'Movie',
        listType: 'favorite',
      },
      {
        key: 'movies::27205::watchlist',
        visibilityKey: buildShowcaseItemKey('movies', '27205', 'movie'),
        tabGroup: 'cinema',
        category: 'movies',
        itemId: '27205',
        title: 'Inception',
        badgeLabel: 'Movie',
        listType: 'watchlist',
      },
    ];

    const ownerHook = renderHook(() =>
      useShowcaseFiltering({
        items,
        pinned: [],
        hiddenCategories: [],
        hiddenItemKeys: ['movie:movie:550'],
        useCuratedOnly: false,
        isOwner: true,
        isAdminViewer: false,
        isPublicView: false,
        activeTab: 'cinema',
        mediaSub: 'favorite',
        diaryCount: 0,
        visibleListsCount: 0,
        reviewsCount: 0,
      }),
    );

    expect(ownerHook.result.current.filteredCards).toHaveLength(3);
    expect(ownerHook.result.current.counts.cinema).toBe(3);
    expect(ownerHook.result.current.publicCounts.cinema).toBe(2);

    const publicHook = renderHook(() =>
      useShowcaseFiltering({
        items,
        pinned: [],
        hiddenCategories: [],
        hiddenItemKeys: ['movie:movie:550'],
        useCuratedOnly: false,
        isOwner: true,
        isAdminViewer: true,
        isPublicView: true,
        activeTab: 'cinema',
        mediaSub: 'favorite',
        diaryCount: 0,
        visibleListsCount: 0,
        reviewsCount: 0,
      }),
    );

    expect(publicHook.result.current.filteredCards).toHaveLength(2);
    expect(publicHook.result.current.counts.cinema).toBe(2);
    expect(publicHook.result.current.subFilterCounts.favorite).toBe(1);
    expect(publicHook.result.current.subFilterCounts.watchlist).toBe(1);
  });

  it('uploadProfileCoverFile enforces type/size and calls worker + admin_set_profile_cover RPC', async () => {
    const { uploadProfileCoverFile, clearProfileCover } = await import('../utils/avatarStorage');
    const badFile = new File(['abc'], 'bad.txt', { type: 'text/plain' });
    await expect(uploadProfileCoverFile('u1', badFile, 'admin@example.com')).rejects.toThrow();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          kind: 'cover',
          archivePath: 'profiles/11111111-1111-1111-1111-111111111111/covers/1700000000000.webp',
          publicUrl:
            'https://broad-block-7bd7.nordinegb2018.workers.dev/studio/avatars/file?path=profiles%2F11111111-1111-1111-1111-111111111111%2Fcovers%2F1700000000000.webp',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    try {
      const okFile = new File([new Uint8Array(64)], 'cover.webp', { type: 'image/webp' });
      const res = await uploadProfileCoverFile(
        '11111111-1111-1111-1111-111111111111',
        okFile,
        'admin@example.com',
      );
      expect(res.archivePath).toContain('/covers/');
      expect(mockRpc).toHaveBeenCalledWith('admin_set_profile_cover', {
        target: '11111111-1111-1111-1111-111111111111',
        p_cover_url: res.publicUrl,
        p_cover_archive_path: res.archivePath,
        p_clear_cover: false,
      });

      await clearProfileCover('11111111-1111-1111-1111-111111111111');
      expect(mockRpc).toHaveBeenCalledWith('admin_set_profile_cover', {
        target: '11111111-1111-1111-1111-111111111111',
        p_cover_url: null,
        p_cover_archive_path: null,
        p_clear_cover: true,
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('renders ArtifactCard dimmed with hidden badge in Owner Edit Mode', async () => {
    const { ArtifactCard } = await import('../components/artifacts/ArtifactCard');
    const card: ShowcaseCardModel = {
      key: 'movies::550::favorite',
      visibilityKey: 'movie:movie:550',
      tabGroup: 'cinema',
      category: 'movies',
      itemId: '550',
      title: 'Fight Club',
      badgeLabel: 'Movie',
      listType: 'favorite',
    };
    render(
      <ArtifactCard
        card={card}
        isPinned={false}
        isOwner={true}
        canModerate={true}
        editingPinned={false}
        isHiddenFromPublic={true}
        onInspect={vi.fn()}
        onToggleVisibility={vi.fn()}
      />,
    );
    expect(screen.getByText('مخفي عن العامة')).toBeTruthy();
    expect(screen.getByLabelText('إظهار Fight Club للعامة')).toBeTruthy();
  });

  it('detects video cover URLs (query path & direct extensions) and renders sharp video vs image in ProfileCoverMedia', async () => {
    const { isVideoCoverUrl, ProfileCoverMedia } = await import(
      '../components/ProfileCoverMedia'
    );

    const workerMp4Url =
      'https://broad-block-7bd7.nordinegb2018.workers.dev/studio/avatars/file?path=profiles%2F11111111-1111-1111-1111-111111111111%2Fcovers%2Fvideos%2F1700000000000.mp4';
    const workerGifUrl =
      'https://broad-block-7bd7.nordinegb2018.workers.dev/studio/avatars/file?path=profiles%2F11111111-1111-1111-1111-111111111111%2Fcovers%2Fimages%2F1700000000000.gif';

    expect(isVideoCoverUrl(workerMp4Url)).toBe(true);
    expect(isVideoCoverUrl('https://cdn.example/clip.webm?v=2')).toBe(true);
    expect(isVideoCoverUrl('https://cdn.example/clip.mov')).toBe(true);
    expect(isVideoCoverUrl(workerGifUrl)).toBe(false);
    expect(isVideoCoverUrl('https://cdn.example/banner.webp')).toBe(false);

    const { container: videoContainer } = render(<ProfileCoverMedia url={workerMp4Url} />);
    const videoEl = videoContainer.querySelector('video');
    expect(videoEl).toBeTruthy();
    expect(videoEl?.getAttribute('src')).toBe(workerMp4Url);
    expect(videoEl?.hasAttribute('loop')).toBe(true);
    cleanup();

    const { container: imgContainer } = render(<ProfileCoverMedia url={workerGifUrl} />);
    expect(imgContainer.querySelector('img')?.getAttribute('src')).toBe(workerGifUrl);
    cleanup();

    const { container: unsafeContainer } = render(
      <ProfileCoverMedia url="javascript:alert(1)" />,
    );
    expect(unsafeContainer.firstChild).toBeNull();
  });

  it('accepts MP4/WebM video covers in uploadProfileCoverFile and rejects unsupported types', async () => {
    const { uploadProfileCoverFile, COVER_MAX_BYTES } = await import('../utils/avatarStorage');
    expect(COVER_MAX_BYTES).toBe(20 * 1024 * 1024);

    const pdfFile = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' });
    await expect(uploadProfileCoverFile('u1', pdfFile, 'admin@example.com')).rejects.toThrow();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          kind: 'cover',
          mediaType: 'video',
          archivePath:
            'profiles/11111111-1111-1111-1111-111111111111/covers/videos/1700000000000.mp4',
          publicUrl:
            'https://broad-block-7bd7.nordinegb2018.workers.dev/studio/avatars/file?path=profiles%2F11111111-1111-1111-1111-111111111111%2Fcovers%2Fvideos%2F1700000000000.mp4',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    try {
      const mp4File = new File([new Uint8Array(64)], 'loop.mp4', { type: 'video/mp4' });
      const res = await uploadProfileCoverFile(
        '11111111-1111-1111-1111-111111111111',
        mp4File,
        'admin@example.com',
      );
      expect(res.archivePath).toContain('/covers/videos/');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('renders TasteStatsCard with Taste DNA breakdown, structured Rating Spread, and aqua backdrop', async () => {
    const { TasteStatsCard } = await import('../components/showcase/TasteStatsCard');
    const { container } = render(
      <TasteStatsCard
        stats={{
          total_diary: 0,
          total_lists: 2,
          total_reviews: 1,
          avg_rating: 0,
          histogram: {},
        }}
        reviewCountFallback={3}
        watchedCount={12}
        totalSavedItems={18}
        mediaBreakdown={[
          { id: 'cinema', label: 'Movies & Series', count: 10 },
          { id: 'audio', label: 'Music & Sharat', count: 8 },
        ]}
        backdropUrl="https://cdn.example/poster.jpg"
      />,
    );

    expect(container.querySelector('.nl-aqua-glass-pane')).toBeTruthy();
    expect(container.querySelector('.nl-aqua-backdrop-img')?.getAttribute('src')).toBe(
      'https://cdn.example/poster.jpg',
    );
    expect(container.querySelector('.nl-aqua-caustics')).toBeTruthy();
    expect(screen.getByText('Taste DNA')).toBeTruthy();
    expect(screen.getByText('Movies & Series')).toBeTruthy();
    expect(screen.getByText('Rating Spread')).toBeTruthy();
    expect(screen.getByText('No ratings yet')).toBeTruthy();
    expect(screen.getByText('18 items')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
  });
});


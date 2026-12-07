/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Master Quran Experience Orchestrator (`/quran`):
 * - Coordinates Shelf <-> Open Warm Parchment Mushaf <-> Standalone Classical Tafsir Book Reader
 *   using Framer Motion <LayoutGroup> shared-element spring transitions
 * - Suppresses ambient site background music cleanly during reading & recitation
 * - Exposes zero Unicode emojis and keeps Dynamic Island free of recitation clutter
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGroup } from 'framer-motion';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { BottomBooksDock } from './components/BottomBooksDock';
import { MushafDualPageBook } from './components/MushafDualPageBook';
import { MushafMobilePage } from './components/MushafMobilePage';
import { QuranLibraryShelf } from './components/QuranLibraryShelf';
import { QuranPrayerTimesDrawer } from './components/QuranPrayerTimesDrawer';
import { QuranProgressDrawer } from './components/QuranProgressDrawer';
import { QuranTopControlBar } from './components/QuranTopControlBar';
import { SurahMatrixModal } from './components/SurahMatrixModal';
import { TafsirBookStandaloneView } from './components/TafsirBookStandaloneView';
import { getSurahForPage } from './constants/quranSurahMeta';
import { useQuranAudioEngine } from './hooks/useQuranAudioEngine';
import { useQuranKhatmahProgress } from './hooks/useQuranKhatmahProgress';
import { useQuranMushafState } from './hooks/useQuranMushafState';
import { loadKhatmahState } from './services/quranProgressVault';
import type {
  QuranActiveBookView,
  QuranAyahItem,
  QuranRepeatMode,
  QuranSearchHit,
  TafsirBookId,
} from './types/quran.types';
import './styles/quran-mushaf.css';

const PRIMARY_BG_URL = 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/quran.webp';
const FALLBACK_BG_URL =
  'https://raw.githubusercontent.com/noureddinelmobaraki-web/nl-audio-cdn/main/quran.webp';

export interface QuranPageProps {
  onClose?: () => void;
}

export const QuranPage: React.FC<QuranPageProps> = ({ onClose }) => {
  const initialStored = useMemo(() => loadKhatmahState(), []);
  const initialPage =
    initialStored.pinnedPage > 1 ? initialStored.pinnedPage : initialStored.lastVisitedPage;

  const [bgSrc, setBgSrc] = useState(PRIMARY_BG_URL);
  const [viewMode, setViewMode] = useState<QuranActiveBookView>('shelf');
  const [activeTafsirBook, setActiveTafsirBook] = useState<TafsirBookId | null>(null);
  const [standaloneTafsirBook, setStandaloneTafsirBook] = useState<TafsirBookId>('ibn_kathir');
  const [standaloneTafsirSurah, setStandaloneTafsirSurah] = useState<number>(() =>
    getSurahForPage(initialPage).number,
  );
  const [standaloneSurahAyahs, setStandaloneSurahAyahs] = useState<QuranAyahItem[]>([]);
  const [isSurahMatrixOpen, setIsSurahMatrixOpen] = useState(false);
  const [isProgressDrawerOpen, setIsProgressDrawerOpen] = useState(false);
  const [isPrayerDrawerOpen, setIsPrayerDrawerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  const pendingAutoPlayPageRef = useRef<number | null>(null);

  const mushaf = useQuranMushafState(initialPage);
  const khatmah = useQuranKhatmahProgress(mushaf.currentPage);

  const handleRequestPageTurn = useCallback(
    (nextPage: number, autoPlayFirstAyah: boolean) => {
      if (autoPlayFirstAyah) {
        pendingAutoPlayPageRef.current = nextPage;
      }
      mushaf.goToPage(nextPage);
    },
    [mushaf],
  );

  const audio = useQuranAudioEngine({
    reciters: mushaf.reciters,
    selectedReciterId: mushaf.selectedReciterId,
    onSelectReciter: mushaf.setSelectedReciterId,
    onRequestPageTurn: handleRequestPageTurn,
  });

  // Responsive viewport listener (< 768px -> mobile vertical page)
  useEffect(() => {
    const onResize = () => {
      setIsMobileViewport(window.innerWidth < 768);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Suppress site background audio on enter & release cleanly on exit
  useEffect(() => {
    try {
      introAudioController.fadeOut(350);
    } catch {
      // ignore intro audio state
    }
    audioManager.suppressBg('quran_reading');
    return () => {
      audio.stopAudio();
      audioManager.releaseBg('quran_reading');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Continue continuous page-turn recitation automatically once newly turned page finishes loading
  useEffect(() => {
    const targetPage = pendingAutoPlayPageRef.current;
    if (targetPage === null) return;

    const matchingPage =
      mushaf.rightPageData?.pageNumber === targetPage
        ? mushaf.rightPageData
        : mushaf.leftPageData?.pageNumber === targetPage
          ? mushaf.leftPageData
          : null;

    if (matchingPage && matchingPage.ayahs.length > 0) {
      pendingAutoPlayPageRef.current = null;
      const queue = isMobileViewport ? matchingPage.ayahs : mushaf.spreadAyahsQueue;
      audio.playAyah(matchingPage.ayahs[0], queue);
    }
  }, [
    mushaf.rightPageData,
    mushaf.leftPageData,
    mushaf.spreadAyahsQueue,
    isMobileViewport,
    audio,
  ]);

  // Keyboard navigation inside Mushaf or Standalone Tafsir Book
  useEffect(() => {
    if (viewMode === 'shelf') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (isSurahMatrixOpen) {
          setIsSurahMatrixOpen(false);
        } else if (isProgressDrawerOpen) {
          setIsProgressDrawerOpen(false);
        } else if (viewMode === 'mushaf' && activeTafsirBook) {
          setActiveTafsirBook(null);
        } else {
          setViewMode('shelf');
        }
      } else if (viewMode === 'mushaf' && e.key === 'ArrowLeft') {
        if (isMobileViewport) mushaf.nextMobilePage();
        else mushaf.nextSpread();
      } else if (viewMode === 'mushaf' && e.key === 'ArrowRight') {
        if (isMobileViewport) mushaf.prevMobilePage();
        else mushaf.prevSpread();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewMode,
    isSurahMatrixOpen,
    isProgressDrawerOpen,
    activeTafsirBook,
    isMobileViewport,
    mushaf,
  ]);

  const activeQueue = useMemo(() => {
    if (viewMode === 'tafsir_book' && standaloneSurahAyahs.length > 0) {
      return standaloneSurahAyahs;
    }
    return isMobileViewport
      ? mushaf.activeSinglePageData?.ayahs ?? []
      : mushaf.spreadAyahsQueue;
  }, [
    viewMode,
    standaloneSurahAyahs,
    isMobileViewport,
    mushaf.activeSinglePageData,
    mushaf.spreadAyahsQueue,
  ]);

  const bookmarkedKeys = useMemo(
    () => new Set(khatmah.khatmahState.bookmarks.map((b) => b.id)),
    [khatmah.khatmahState.bookmarks],
  );

  const activeSurahMeta = useMemo(
    () => getSurahForPage(mushaf.currentPage),
    [mushaf.currentPage],
  );

  const handleOpenMushaf = useCallback(
    (pageNo?: number) => {
      if (typeof pageNo === 'number') {
        mushaf.goToPage(pageNo);
      }
      setViewMode('mushaf');
    },
    [mushaf],
  );

  // Clicking a Tafsir book on the Library Shelf transitions directly into Standalone Tafsir Book Mode
  const handleOpenStandaloneTafsirBook = useCallback(
    (bookId: TafsirBookId) => {
      setStandaloneTafsirBook(bookId);
      setStandaloneTafsirSurah(getSurahForPage(mushaf.currentPage).number);
      setViewMode('tafsir_book');
    },
    [mushaf.currentPage],
  );

  const handleSelectSearchHit = useCallback(
    (hit: QuranSearchHit) => {
      mushaf.goToPage(hit.page, { surah: hit.surahNumber, ayah: hit.ayahNumber });
      if (viewMode === 'tafsir_book') {
        setStandaloneTafsirSurah(hit.surahNumber);
      } else {
        setViewMode('mushaf');
      }
      mushaf.runSearch('');
    },
    [mushaf, viewMode],
  );

  const handlePlayAyah = useCallback(
    (ayah: QuranAyahItem, customQueue?: QuranAyahItem[]) => {
      audio.playAyah(ayah, customQueue ?? activeQueue);
    },
    [audio, activeQueue],
  );

  const handleRepeatAyah = useCallback(
    (ayah: QuranAyahItem) => {
      audio.setRepeatMode('repeat_ayah_3');
      audio.playAyah(ayah, activeQueue);
    },
    [audio, activeQueue],
  );

  const handleCycleRepeatMode = useCallback(() => {
    const order: QuranRepeatMode[] = [
      'continuous_surah',
      'repeat_ayah_1',
      'repeat_ayah_3',
      'repeat_ayah_5',
      'repeat_ayah_inf',
      'repeat_range',
      'none',
    ];
    const idx = order.indexOf(audio.repeatMode);
    audio.setRepeatMode(order[(idx + 1) % order.length]);
  }, [audio]);

  const handleSelectAyah = useCallback(
    (ayah: QuranAyahItem) => {
      mushaf.setSelectedAyah(ayah);
      if (audio.isPlaying) {
        audio.playAyah(ayah, activeQueue);
      }
    },
    [mushaf, audio, activeQueue],
  );

  const handleStepTafsirAyah = useCallback(
    (delta: -1 | 1) => {
      const current = mushaf.selectedAyah ?? activeQueue[0];
      if (!current) return;
      const idx = activeQueue.findIndex(
        (a) => a.surahNumber === current.surahNumber && a.ayahInSurah === current.ayahInSurah,
      );
      if (idx >= 0) {
        const nextIdx = idx + delta;
        if (nextIdx >= 0 && nextIdx < activeQueue.length) {
          mushaf.setSelectedAyah(activeQueue[nextIdx]);
          return;
        }
      }
      if (delta === 1 && mushaf.currentPage < 604) {
        mushaf.goToPage(mushaf.currentPage + 1);
      } else if (delta === -1 && mushaf.currentPage > 1) {
        mushaf.goToPage(mushaf.currentPage - 1);
      }
    },
    [mushaf, activeQueue],
  );

  return (
    <div
      dir="rtl"
      className="nl-quran-page fixed inset-0 z-20 h-[100dvh] w-full overflow-y-auto overflow-x-hidden overscroll-contain bg-[#0b0805] text-amber-50 [scrollbar-width:thin]"
    >
      {/* Full-Viewport Background Image with Automatic Raw CDN Fallback */}
      <img
        src={bgSrc}
        onError={() => {
          if (bgSrc !== FALLBACK_BG_URL) {
            setBgSrc(FALLBACK_BG_URL);
          }
        }}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/65 via-black/45 to-[#090603]/90"
      />

      {/* Admin Quick Archive Trigger */}
      <div className="fixed bottom-4 left-4 z-30">
        <AdminArchiveDrawerButton toolScope="quran" />
      </div>

      {/* Persistent Global Search, Audio, Language, Tajweed & Khatmah Top Bar */}
      <QuranTopControlBar
        viewMode={viewMode}
        onBackToShelf={() => {
          setActiveTafsirBook(null);
          setViewMode('shelf');
        }}
        onExitPage={() => {
          audio.stopAudio();
          onClose?.();
        }}
        searchQuery={mushaf.searchQuery}
        searchHits={mushaf.searchHits}
        isSearching={mushaf.isSearching}
        onSearchChange={(q) => void mushaf.runSearch(q)}
        onSelectSearchHit={handleSelectSearchHit}
        reciters={mushaf.reciters}
        selectedReciterId={mushaf.selectedReciterId}
        onSelectReciter={mushaf.setSelectedReciterId}
        isPlaying={audio.isPlaying}
        isLoadingAudio={audio.isLoadingAudio}
        repeatMode={audio.repeatMode}
        onSelectRepeatMode={audio.setRepeatMode}
        rangeStartAyah={audio.rangeStartAyah}
        rangeEndAyah={audio.rangeEndAyah}
        onChangeRangeStartAyah={audio.setRangeStartAyah}
        onChangeRangeEndAyah={audio.setRangeEndAyah}
        onStartRangeRepeat={(start, end) => audio.playAyahRange(start, end, activeQueue)}
        onStartContinuousSurah={() => {
          audio.setRepeatMode('continuous_surah');
          if (!audio.isPlaying && activeQueue.length > 0) {
            const target = mushaf.selectedAyah ?? activeQueue[0];
            audio.playAyah(target, activeQueue);
          }
        }}
        playbackRate={audio.playbackRate}
        onTogglePlayPause={() => audio.togglePlayPause(activeQueue)}
        onStopAudio={audio.stopAudio}
        onCycleRepeatMode={handleCycleRepeatMode}
        onChangePlaybackRate={audio.setPlaybackRate}
        languages={mushaf.languages}
        selectedLanguageEdition={mushaf.languageEdition}
        onSelectLanguageEdition={mushaf.setLanguageEdition}
        tajweed={mushaf.tajweed}
        onToggleTajweed={() => mushaf.setTajweed((t) => !t)}
        onIncreaseFont={mushaf.increaseFont}
        onDecreaseFont={mushaf.decreaseFont}
        completionPct={khatmah.completionPct}
        onOpenProgressDrawer={() => setIsProgressDrawerOpen(true)}
        onOpenPrayerDrawer={() => setIsPrayerDrawerOpen(true)}
      />

      {/* Shared-Element Spring Morphing Workspace */}
      <LayoutGroup id="nl-quran-library">
        {viewMode === 'shelf' ? (
          <QuranLibraryShelf
            lastVisitedPage={khatmah.khatmahState.lastVisitedPage}
            pinnedPage={khatmah.khatmahState.pinnedPage}
            completionPct={khatmah.completionPct}
            onOpenMushaf={handleOpenMushaf}
            onOpenMushafWithTafsir={handleOpenStandaloneTafsirBook}
            onOpenProgress={() => setIsProgressDrawerOpen(true)}
          />
        ) : viewMode === 'tafsir_book' ? (
          <TafsirBookStandaloneView
            bookId={standaloneTafsirBook}
            surahNumber={standaloneTafsirSurah}
            fontScale={mushaf.fontScale}
            activeRecitingAyahKey={audio.activeSurahAyahKey}
            isAudioPlaying={audio.isPlaying}
            onSelectBook={setStandaloneTafsirBook}
            onSelectSurah={setStandaloneTafsirSurah}
            onOpenSurahMatrix={() => setIsSurahMatrixOpen(true)}
            onPlayAyah={(ayah, queue) => handlePlayAyah(ayah, queue)}
            onOpenMushafAtPage={(pageNo) => {
              mushaf.goToPage(pageNo);
              setViewMode('mushaf');
            }}
            onReturnToShelf={() => {
              setActiveTafsirBook(null);
              setViewMode('shelf');
            }}
            onLoadedSurahAyahs={setStandaloneSurahAyahs}
          />
        ) : (
          <>
            {isMobileViewport ? (
              <MushafMobilePage
                pageData={mushaf.activeSinglePageData}
                pageNumber={mushaf.currentPage}
                isLoading={mushaf.isLoadingPages}
                error={mushaf.pageError || audio.audioError}
                fontScale={mushaf.fontScale}
                tajweed={mushaf.tajweed}
                selectedAyah={mushaf.selectedAyah}
                highlightedAyahKey={mushaf.highlightedAyahKey}
                activeRecitingAyahKey={audio.activeSurahAyahKey}
                pinnedPage={khatmah.khatmahState.pinnedPage}
                bookmarkedKeys={bookmarkedKeys}
                onSelectAyah={handleSelectAyah}
                onPlayAyah={(ayah) => handlePlayAyah(ayah)}
                onOpenTafsirForAyah={(ayah) => {
                  mushaf.setSelectedAyah(ayah);
                  setActiveTafsirBook((cur) => cur ?? 'ibn_kathir');
                }}
                onRepeatAyah={handleRepeatAyah}
                onPinAyah={(ayah) =>
                  khatmah.pinReadingSpot(ayah.page, ayah.surahNumber, ayah.ayahInSurah)
                }
                onToggleBookmark={khatmah.toggleBookmark}
                onOpenSurahMatrix={() => setIsSurahMatrixOpen(true)}
                onNextPage={mushaf.nextMobilePage}
                onPrevPage={mushaf.prevMobilePage}
              />
            ) : (
              <MushafDualPageBook
                rightPage={mushaf.rightPageData}
                leftPage={mushaf.leftPageData}
                rightPageNumber={mushaf.spread.rightPage}
                leftPageNumber={mushaf.spread.leftPage}
                isLoading={mushaf.isLoadingPages}
                error={mushaf.pageError || audio.audioError}
                fontScale={mushaf.fontScale}
                tajweed={mushaf.tajweed}
                selectedAyah={mushaf.selectedAyah}
                highlightedAyahKey={mushaf.highlightedAyahKey}
                activeRecitingAyahKey={audio.activeSurahAyahKey}
                isAudioPlaying={audio.isPlaying}
                pinnedPage={khatmah.khatmahState.pinnedPage}
                bookmarkedKeys={bookmarkedKeys}
                onSelectAyah={handleSelectAyah}
                onPlayAyah={(ayah) => handlePlayAyah(ayah)}
                onOpenTafsirForAyah={(ayah) => {
                  mushaf.setSelectedAyah(ayah);
                  setActiveTafsirBook((cur) => cur ?? 'ibn_kathir');
                }}
                onRepeatAyah={handleRepeatAyah}
                onPinAyah={(ayah) =>
                  khatmah.pinReadingSpot(ayah.page, ayah.surahNumber, ayah.ayahInSurah)
                }
                onToggleBookmark={khatmah.toggleBookmark}
                onOpenSurahMatrix={() => setIsSurahMatrixOpen(true)}
                onNextSpread={mushaf.nextSpread}
                onPrevSpread={mushaf.prevSpread}
              />
            )}

            <BottomBooksDock
              activeTafsirBook={activeTafsirBook}
              selectedAyah={mushaf.selectedAyah}
              fallbackAyah={activeQueue[0] ?? null}
              onSelectTafsirBook={setActiveTafsirBook}
              onStepTafsirAyah={handleStepTafsirAyah}
              onReturnToShelf={() => {
                setActiveTafsirBook(null);
                setViewMode('shelf');
              }}
            />
          </>
        )}
      </LayoutGroup>

      {/* Detached 114-Surah Matrix Modal */}
      <SurahMatrixModal
        open={isSurahMatrixOpen}
        activeSurahNumber={
          viewMode === 'tafsir_book' ? standaloneTafsirSurah : activeSurahMeta.number
        }
        onSelectSurah={(surahNo) => {
          if (viewMode === 'tafsir_book') {
            setStandaloneTafsirSurah(surahNo);
          } else {
            mushaf.goToSurah(surahNo);
            setViewMode('mushaf');
          }
        }}
        onClose={() => setIsSurahMatrixOpen(false)}
      />

      {/* Khatmah Progress Drawer */}
      <QuranProgressDrawer
        open={isProgressDrawerOpen}
        onClose={() => setIsProgressDrawerOpen(false)}
        activePage={mushaf.currentPage}
        khatmahState={khatmah.khatmahState}
        completionPct={khatmah.completionPct}
        visitedPct={khatmah.visitedPct}
        juzStatuses={khatmah.juzStatuses}
        hizbStatuses={khatmah.hizbStatuses}
        onPinCurrentPage={() => {
          const surah = getSurahForPage(mushaf.currentPage);
          khatmah.pinReadingSpot(
            mushaf.currentPage,
            mushaf.selectedAyah?.surahNumber ?? surah.number,
            mushaf.selectedAyah?.ayahInSurah ?? 1,
          );
        }}
        onJumpToPage={(pageNo, surahNo, ayahNo) => {
          mushaf.goToPage(
            pageNo,
            surahNo && ayahNo ? { surah: surahNo, ayah: ayahNo } : undefined,
          );
          setViewMode('mushaf');
        }}
        onRemoveBookmark={khatmah.removeBookmark}
      />

      {/* Prayer Times, Hijri & Qibla Compass Drawer */}
      <QuranPrayerTimesDrawer
        open={isPrayerDrawerOpen}
        onClose={() => setIsPrayerDrawerOpen(false)}
      />
    </div>
  );
};

export default QuranPage;

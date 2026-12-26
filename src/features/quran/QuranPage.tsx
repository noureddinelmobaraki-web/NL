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
import { QURAN_SURAH_META, getSurahForPage } from './constants/quranSurahMeta';
import {
  ackPageCommand,
  awaitPageCommandAck,
  createPageCommandId,
  registerPageCommandHandler,
  registerPageStateReader,
  type AgentPageCommandAck,
  type AgentPageCommandDetail,
} from '../agentControl';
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
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import './styles/quran-mushaf.css';

const VALID_TAFSIR_BOOKS = new Set<TafsirBookId>([
  'ibn_kathir',
  'muyassar',
  'sadi',
  'jalalayn',
  'tabari',
]);

function normalizeQuranLookupText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/^سوره\s+/i, '')
    .replace(/^surah\s+/i, '')
    .replace(/^al[-\s]+/i, '')
    .replace(/^ال/i, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function resolveSurahMetaByInput(input: unknown) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    const n = Math.round(input);
    return QURAN_SURAH_META.find((s) => s.number === n) ?? null;
  }
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) return null;
  const asNum = Number(raw);
  if (Number.isInteger(asNum) && asNum >= 1 && asNum <= 114) {
    return QURAN_SURAH_META.find((s) => s.number === asNum) ?? null;
  }
  const norm = normalizeQuranLookupText(raw);
  if (!norm) return null;

  for (const s of QURAN_SURAH_META) {
    const ar = normalizeQuranLookupText(s.arabicName);
    const en = normalizeQuranLookupText(s.englishName);
    if (ar === norm || en === norm) return s;
  }
  for (const s of QURAN_SURAH_META) {
    const ar = normalizeQuranLookupText(s.arabicName);
    const en = normalizeQuranLookupText(s.englishName);
    if (ar.includes(norm) || norm.includes(ar) || en.includes(norm) || norm.includes(en)) {
      return s;
    }
  }
  return null;
}

const PRIMARY_BG_URL = 'https://noureddinelmobaraki-web.github.io/nl-audio-cdn/quran.webp';
const FALLBACK_BG_URL =
  'https://raw.githubusercontent.com/noureddinelmobaraki-web/nl-audio-cdn/main/quran.webp';

export interface QuranPageProps {
  onClose?: () => void;
}

export const QuranPage: React.FC<QuranPageProps> = ({ onClose }) => {
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.arabicClassical.id, GOOGLE_FONT_PRESETS.arabicClassical.href);
  }, []);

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

  // Keyboard navigation for overlays, Mushaf, or Standalone Tafsir Book
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (isSurahMatrixOpen) {
          setIsSurahMatrixOpen(false);
        } else if (isProgressDrawerOpen) {
          setIsProgressDrawerOpen(false);
        } else if (isPrayerDrawerOpen) {
          setIsPrayerDrawerOpen(false);
        } else if (viewMode === 'mushaf' && activeTafsirBook) {
          setActiveTafsirBook(null);
        } else if (viewMode !== 'shelf') {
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
    isPrayerDrawerOpen,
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

  const handleQuranPageCommand = useCallback(
    (detail: AgentPageCommandDetail) => {
      if (!detail || detail.page !== 'quran') return;
      const cmd = (detail.command || '').trim().toLowerCase();
      const params = detail.params || {};

      if (cmd === 'open_surah') {
        const surahInput = params.surah ?? params.query ?? params.text;
        const meta = resolveSurahMetaByInput(surahInput);
        if (!meta) {
          ackPageCommand(detail.id, {
            ok: false,
            message: `Could not identify Surah "${String(surahInput || '')}".`,
          });
          return;
        }
        const targetPage = meta.startPage;
        const requestedAyah =
          typeof params.ayah === 'number' && Number.isFinite(params.ayah)
            ? Math.max(1, Math.min(meta.ayahCount, Math.round(params.ayah)))
            : undefined;
        const autoPlay = params.autoPlay === true || params.autoSubmit === true;

        setViewMode('mushaf');
        setStandaloneTafsirSurah(meta.number);

        const loadedPage =
          mushaf.rightPageData?.pageNumber === targetPage
            ? mushaf.rightPageData
            : mushaf.leftPageData?.pageNumber === targetPage
              ? mushaf.leftPageData
              : null;

        if (autoPlay) {
          if (loadedPage && loadedPage.ayahs.length > 0) {
            pendingAutoPlayPageRef.current = null;
            const targetAyahItem =
              (requestedAyah
                ? loadedPage.ayahs.find(
                    (a) => a.surahNumber === meta.number && a.ayahInSurah === requestedAyah,
                  )
                : loadedPage.ayahs.find((a) => a.surahNumber === meta.number)) ??
              loadedPage.ayahs[0];
            const queue = isMobileViewport ? loadedPage.ayahs : mushaf.spreadAyahsQueue;
            audio.playAyah(targetAyahItem, queue);
          } else {
            pendingAutoPlayPageRef.current = targetPage;
          }
        }

        mushaf.goToPage(
          targetPage,
          requestedAyah ? { surah: meta.number, ayah: requestedAyah } : undefined,
        );

        const currentReciter = mushaf.reciters.find((r) => r.id === mushaf.selectedReciterId);
        ackPageCommand(detail.id, {
          ok: true,
          message: `Opened Surah ${meta.arabicName} (page ${targetPage})${autoPlay ? ' and started recitation' : ''}.`,
          data: {
            surahNumber: meta.number,
            surahName: meta.arabicName,
            englishName: meta.englishName,
            page: targetPage,
            reciterName: currentReciter?.nameAr || currentReciter?.nameEn || '',
          },
        });
        return;
      }

      if (cmd === 'play_recitation') {
        if (viewMode === 'shelf') {
          setViewMode('mushaf');
        }
        if (audio.isPlaying) {
          ackPageCommand(detail.id, {
            ok: true,
            message: 'Quran recitation is already playing.',
          });
          return;
        }
        const targetAyah = mushaf.selectedAyah ?? activeQueue[0];
        if (targetAyah) {
          audio.playAyah(targetAyah, activeQueue);
          const targetSurahName =
            QURAN_SURAH_META.find((s) => s.number === targetAyah.surahNumber)?.arabicName ||
            String(targetAyah.surahNumber);
          ackPageCommand(detail.id, {
            ok: true,
            message: `Started Quran recitation from Surah ${targetSurahName}, Ayah ${targetAyah.ayahInSurah}.`,
          });
        } else {
          pendingAutoPlayPageRef.current = mushaf.currentPage;
          mushaf.goToPage(mushaf.currentPage);
          ackPageCommand(detail.id, {
            ok: true,
            message: `Queued Quran recitation for page ${mushaf.currentPage}.`,
          });
        }
        return;
      }

      if (cmd === 'pause_recitation') {
        if (audio.isPlaying) {
          audio.togglePlayPause();
        }
        ackPageCommand(detail.id, {
          ok: true,
          message: 'Paused Quran recitation.',
        });
        return;
      }

      if (cmd === 'stop_recitation') {
        audio.stopAudio();
        ackPageCommand(detail.id, {
          ok: true,
          message: 'Stopped Quran recitation.',
        });
        return;
      }

      if (cmd === 'select_reciter') {
        const rawReciter =
          typeof params.reciter === 'string'
            ? params.reciter
            : typeof params.query === 'string'
              ? params.query
              : typeof params.text === 'string'
                ? params.text
                : '';
        const normReciter = normalizeQuranLookupText(rawReciter);
        const matched = normReciter
          ? mushaf.reciters.find((r) => {
              const ar = normalizeQuranLookupText(r.nameAr || '');
              const en = normalizeQuranLookupText(r.nameEn || '');
              const idNorm = normalizeQuranLookupText(r.id || '');
              return (
                ar.includes(normReciter) ||
                normReciter.includes(ar) ||
                en.includes(normReciter) ||
                normReciter.includes(en) ||
                idNorm.includes(normReciter)
              );
            })
          : null;

        if (!matched) {
          ackPageCommand(detail.id, {
            ok: false,
            message: `Could not find reciter matching "${rawReciter}".`,
          });
          return;
        }
        mushaf.setSelectedReciterId(matched.id);
        ackPageCommand(detail.id, {
          ok: true,
          message: `Selected reciter ${matched.nameAr}.`,
          data: { reciterId: matched.id, reciterName: matched.nameAr },
        });
        return;
      }

      if (cmd === 'open_tafsir') {
        const rawBook =
          typeof params.book === 'string'
            ? params.book.trim().toLowerCase()
            : typeof params.tab === 'string'
              ? params.tab.trim().toLowerCase()
              : '';
        const chosenBook: TafsirBookId = VALID_TAFSIR_BOOKS.has(rawBook as TafsirBookId)
          ? (rawBook as TafsirBookId)
          : standaloneTafsirBook;

        const surahMeta = resolveSurahMetaByInput(params.surah ?? params.query);
        const targetSurah = surahMeta ? surahMeta.number : getSurahForPage(mushaf.currentPage).number;

        setStandaloneTafsirBook(chosenBook);
        setStandaloneTafsirSurah(targetSurah);
        setViewMode('tafsir_book');
        ackPageCommand(detail.id, {
          ok: true,
          message: `Opened Tafsir (${chosenBook}) for Surah #${targetSurah}.`,
          data: { book: chosenBook, surahNumber: targetSurah },
        });
        return;
      }

      ackPageCommand(detail.id, {
        ok: false,
        message: `Unsupported quran command "${cmd}".`,
      });
    },
    [
      activeQueue,
      audio,
      isMobileViewport,
      mushaf,
      standaloneTafsirBook,
      viewMode,
    ],
  );

  const handleQuranPageCommandRef = useRef(handleQuranPageCommand);
  handleQuranPageCommandRef.current = handleQuranPageCommand;
  const quranStateRef = useRef({
    viewMode,
    currentPage: mushaf.currentPage,
    reciterId: mushaf.selectedReciterId,
    isPlaying: audio.isPlaying,
    standaloneTafsirBook,
  });
  quranStateRef.current = {
    viewMode,
    currentPage: mushaf.currentPage,
    reciterId: mushaf.selectedReciterId,
    isPlaying: audio.isPlaying,
    standaloneTafsirBook,
  };

  useEffect(() => {
    const unregHandler = registerPageCommandHandler(
      'quran',
      (command, params = {}, ctx): Promise<AgentPageCommandAck> => {
        if ((command || '').trim().toLowerCase() === 'read_state') {
          return Promise.resolve({ ok: true, message: 'Read Quran state.', data: quranStateRef.current });
        }
        const id = ctx?.id || createPageCommandId('quran', command);
        const ackPromise = awaitPageCommandAck(id, 4500);
        handleQuranPageCommandRef.current({
          id,
          page: 'quran',
          command,
          params,
          createdAt: Date.now(),
        });
        return ackPromise;
      },
    );
    const unregReader = registerPageStateReader('quran', () => quranStateRef.current);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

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
      <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4.75rem)] left-[max(1rem,env(safe-area-inset-left,0px))] z-30 sm:bottom-4 sm:left-4">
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

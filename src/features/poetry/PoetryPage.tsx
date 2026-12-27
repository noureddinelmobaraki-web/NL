/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * PoetryPage — Arabic Poetry & Poets Sanctuary (الشعر العربي)
 * - Warm obsidian-amber Liquid Glass editorial sanctuary (`dir="rtl"`).
 * - Quiet reading mode: suppresses ambient site/launcher audio on entry and restores on exit.
 * - Starts on the Poets directory tab with Era & Meter filters, live debounced search,
 *   Quotes feed, Saved Poems cloud sync (`useUserLibrary` category: 'poetry'), and clean deep links.
 */

import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Feather,
  Globe,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { isAdmin } from '../../config/admin';
import { useAuthSession } from '../../context/AuthContext';
import { audioManager } from '../../audio/audioManager';
import { introAudioController } from '../../audio/introAudioController';
import {
  consumePendingDeepLink,
  subscribeDeepLink,
} from '../../context/profileDeepLinkBus';
import { useUserLibrary } from '../account/useUserLibrary';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { buildNlUrl, parseNlLocation, syncCleanUrl } from '../../utils/nlRouter';
import { ensureGoogleFonts, GOOGLE_FONT_PRESETS } from '../../utils/ensureGoogleFonts';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import {
  AGENT_SWITCH_TAB_EVENT,
  type DispatchAgentEventDetail,
} from '../agentControl/types';
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from '../agentControl/pageCapabilityRegistry';
import {
  PoetryApiError,
  fetchCatalogFilters,
  fetchEras,
  fetchMeters,
  fetchPoems,
  fetchPoets,
  fetchQuotes,
  searchPoetry,
} from './services/poetryApiClient';
import { loadPoetPortraitOverrides } from './services/poetPortraitOverridesService';
import { prewarmPoetrySearchIndex } from './services/poetrySearchEngine';
import './poetry-wildline-skin.css';
import type {
  PoemItem,
  PoetryQuote,
  PoetItem,
  TaxonomyItem,
  WikiPoetInfo,
} from './types/poetry.types';
import { PoetCard } from './components/PoetCard';
import { PoetDetailPanel } from './components/PoetDetailPanel';
import { PoemReaderModal } from './components/PoemReaderModal';
import { NameInVerseModal } from './components/NameInVerseModal';
import type { NameInVerseResult } from './services/nameInVerseService';
import { AdminArchiveDrawerButton } from '../universalVault/components/AdminArchiveDrawerButton';
import { trackVaultActivity } from '../universalVault/vaultActivityQueue';
import {
  RecentSearchDropdown,
  recordSearchQuerySilently,
} from '../universalVault/components/RecentSearchDropdown';

const PoetryAutomationAdminPanel = lazyWithRetry(
  () =>
    import('./components/PoetryAutomationAdminPanel').then((m) => ({
      default: m.PoetryAutomationAdminPanel,
    })),
  'PoetryAutomationAdminPanel',
);

const ARABIC_SERIF = "'Amiri', 'Scheherazade New', 'Noto Naskh Arabic', Georgia, serif";

const HISTORICAL_ERA_NAME_RE =
  /^(?:العصر|عصر|قبل\s+الإسلام|ما\s+قبل\s+الإسلام|المخضرم|صدر\s+الإسلام)/;

const HISTORICAL_ERA_ORDER: readonly RegExp[] = [
  /جاهل|قبل\s+الإسلام/,
  /مخضرم/,
  /إسلام|اسلام|صدر\s+الإسلام/,
  /أموي|اموي/,
  /عباس/,
  /أندلس|اندلس/,
  /فاطم/,
  /أيوبي|ايوبي/,
  /مملوك/,
  /عثمان/,
  /حديث|معاصر/,
];

function getHistoricalEraRank(name: string): number {
  for (let i = 0; i < HISTORICAL_ERA_ORDER.length; i += 1) {
    if (HISTORICAL_ERA_ORDER[i].test(name)) return i;
  }
  return 99;
}

type PoetryTab = 'poets' | 'poems' | 'quotes' | 'saved';

export interface PoetryPageProps {
  onClose: () => void;
}

export function PoetryPage({ onClose: _onClose }: PoetryPageProps) {
  useEffect(() => {
    ensureGoogleFonts(GOOGLE_FONT_PRESETS.arabicClassical.id, GOOGLE_FONT_PRESETS.arabicClassical.href);
  }, []);

  const { user } = useAuthSession();
  const isAdminUser = isAdmin(user?.email);

  const {
    has: hasInLibrary,
    getByCategory,
    getCount,
    toggle: toggleLibraryItem,
  } = useUserLibrary();

  // Confirmed preference: start on Poets tab
  const [activeTab, setActiveTab] = useState<PoetryTab>('poets');

  useEffect(() => {
    const onAgentTab = (ev: Event) => {
      const detail = (ev as CustomEvent<DispatchAgentEventDetail>).detail;
      if (detail?.page !== 'poetry') return;
      if (
        detail.tab === 'poets' ||
        detail.tab === 'poems' ||
        detail.tab === 'quotes' ||
        detail.tab === 'saved'
      ) {
        setSearchInput('');
        setActiveTab(detail.tab);
      }
    };
    window.addEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
    return () => window.removeEventListener(AGENT_SWITCH_TAB_EVENT, onAgentTab);
  }, []);
  const [searchInput, setSearchInput] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchRefreshKey, setSearchRefreshKey] = useState(0);
  const lastRecordedSearchRef = useRef('');
  const debouncedQuery = useDebouncedValue(searchInput.trim(), 340);

  // Silently record executed poetry searches in the background
  useEffect(() => {
    const clean = debouncedQuery.trim();
    if (clean.length < 2 || clean === lastRecordedSearchRef.current) return;
    const timer = window.setTimeout(() => {
      lastRecordedSearchRef.current = clean;
      recordSearchQuerySilently({ user, tool: 'poetry', query: clean });
      setSearchRefreshKey((k) => k + 1);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [debouncedQuery, user]);

  // Literary taxonomies
  const [eras, setEras] = useState<TaxonomyItem[]>([]);
  const [countries, setCountries] = useState<TaxonomyItem[]>([]);
  const [meters, setMeters] = useState<TaxonomyItem[]>([]);
  const [themes, setThemes] = useState<TaxonomyItem[]>([]);
  const [selectedEraId, setSelectedEraId] = useState<string>('');
  const [selectedMeterId, setSelectedMeterId] = useState<string>('');
  const [selectedThemeId, setSelectedThemeId] = useState<string>('');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);

  // Unified Countries Dropdown state
  const [countriesMenuOpen, setCountriesMenuOpen] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const countriesDropdownRef = useRef<HTMLDivElement | null>(null);

  // Directory & feed state
  const [page, setPage] = useState(1);
  const [poets, setPoets] = useState<PoetItem[]>([]);
  const [poems, setPoems] = useState<PoemItem[]>([]);
  const [quotes, setQuotes] = useState<PoetryQuote[]>([]);
  const [searchPoets, setSearchPoets] = useState<PoetItem[]>([]);
  const [searchPoems, setSearchPoems] = useState<PoemItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Detail & Reader views
  const [selectedPoetId, setSelectedPoetId] = useState<string | null>(null);
  const [selectedPoetPreview, setSelectedPoetPreview] = useState<PoetItem | null>(null);
  const [selectedPoetWiki, setSelectedPoetWiki] = useState<WikiPoetInfo | null>(null);
  const [activePoemId, setActivePoemId] = useState<string | null>(null);
  const [activePoemPreview, setActivePoemPreview] = useState<PoemItem | null>(null);
  const [activePoemHighlight, setActivePoemHighlight] = useState<{
    verseIndex: number;
    term: string;
  } | null>(null);
  const [nameInVerseOpen, setNameInVerseOpen] = useState(false);

  const deepLinkInitializedRef = useRef(false);

  // Idle prewarm for instant <5ms Arabic search index on first keystroke
  useEffect(() => {
    const timer = window.setTimeout(() => {
      prewarmPoetrySearchIndex();
    }, 800);
    return () => window.clearTimeout(timer);
  }, []);

  // Partition eras into Historical Eras vs Countries
  const { historicalEras, countryEras } = useMemo(() => {
    const hist: TaxonomyItem[] = [];
    const fallbackCountries: TaxonomyItem[] = [];
    for (const item of eras) {
      const cleanName = item.name.trim();
      if (!cleanName || cleanName === 'المعلقات' || item.id === 'muallaqat') continue;
      if (item.id.startsWith('era:') || HISTORICAL_ERA_NAME_RE.test(cleanName)) {
        hist.push(item);
      } else {
        fallbackCountries.push(item);
      }
    }
    hist.sort((a, b) => getHistoricalEraRank(a.name) - getHistoricalEraRank(b.name));
    return {
      historicalEras: hist,
      countryEras: countries.length > 0 ? countries : fallbackCountries,
    };
  }, [eras, countries]);

  const selectedCountryItem = useMemo(
    () => countryEras.find((c) => c.id === selectedEraId) ?? null,
    [countryEras, selectedEraId],
  );

  const selectedEraName = useMemo(() => {
    if (!selectedEraId) return undefined;
    if (selectedEraId === 'muallaqat') return 'المعلقات';
    return (
      eras.find((e) => e.id === selectedEraId)?.name ??
      countryEras.find((c) => c.id === selectedEraId)?.name
    );
  }, [eras, countryEras, selectedEraId]);

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim();
    if (!q) return countryEras;
    return countryEras.filter((c) => c.name.includes(q));
  }, [countryEras, countrySearch]);

  // Close Countries popover on outside click or Escape
  useEffect(() => {
    if (!countriesMenuOpen) return undefined;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        countriesDropdownRef.current &&
        !countriesDropdownRef.current.contains(e.target as Node)
      ) {
        setCountriesMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCountriesMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [countriesMenuOpen]);

  // Clean page document title while inside Poetry section
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'الشعر العربي | NL';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  // Quiet reading mode: pause/suppress ambient site & launcher audio on entry
  useEffect(() => {
    introAudioController.fadeOut(350);
    try {
      audioManager.stop('bg');
      audioManager.suppressBg('poetry_reading');
    } catch {
      // ignore audio manager errors
    }
    return () => {
      try {
        audioManager.releaseBg('poetry_reading');
      } catch {
        // ignore
      }
    };
  }, []);

  // Load eras, meters & admin portrait overrides once per session
  useEffect(() => {
    const controller = new AbortController();
    void loadPoetPortraitOverrides();
    Promise.all([
      fetchCatalogFilters(controller.signal).catch(() => null),
      fetchEras(controller.signal).catch(() => []),
      fetchMeters(controller.signal).catch(() => []),
    ]).then(([catalog, eraList, meterList]) => {
      if (controller.signal.aborted) return;
      setEras(catalog && catalog.eras.length > 0 ? catalog.eras : eraList);
      setCountries(catalog?.countries ?? []);
      setMeters(catalog && catalog.meters.length > 0 ? catalog.meters : meterList);
      setThemes(catalog?.themes ?? []);
    });
    return () => controller.abort();
  }, []);

  // Resolve initial deep link from Profile bus or clean URL (/NL/poetry/poet/:id or /NL/poetry/poem/:id)
  useEffect(() => {
    if (deepLinkInitializedRef.current) return;
    deepLinkInitializedRef.current = true;

    const busTarget = consumePendingDeepLink('poetry');
    if (busTarget?.itemId) {
      const meta = busTarget.metadata ?? {};
      setActivePoemPreview({
        id: busTarget.itemId,
        title: busTarget.title || 'قصيدة',
        poetName: typeof meta.poetName === 'string' && meta.poetName ? meta.poetName : 'شاعر عربي',
        poetId: typeof meta.poetId === 'string' ? meta.poetId : undefined,
        eraName: typeof meta.eraName === 'string' ? meta.eraName : typeof meta.era === 'string' ? meta.era : undefined,
        meterName: typeof meta.meterName === 'string' ? meta.meterName : typeof meta.meter === 'string' ? meta.meter : undefined,
        excerpt: typeof meta.excerpt === 'string' ? meta.excerpt : undefined,
      });
      setActivePoemId(busTarget.itemId);
      return;
    }

    const parsed = parseNlLocation();
    if (parsed.page === 'poetry' && parsed.itemId) {
      if (parsed.poetryKind === 'poet') {
        setSelectedPoetId(parsed.itemId);
      } else {
        setActivePoemId(parsed.itemId);
      }
    }
  }, []);

  // Subscribe to subsequent profile deep-links while PoetryPage is already mounted
  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== 'poetry') return;
      consumePendingDeepLink('poetry');
      const meta = target.metadata ?? {};
      setActivePoemPreview({
        id: target.itemId,
        title: target.title || 'قصيدة',
        poetName: typeof meta.poetName === 'string' && meta.poetName ? meta.poetName : 'شاعر عربي',
        poetId: typeof meta.poetId === 'string' ? meta.poetId : undefined,
        eraName: typeof meta.eraName === 'string' ? meta.eraName : typeof meta.era === 'string' ? meta.era : undefined,
        meterName: typeof meta.meterName === 'string' ? meta.meterName : typeof meta.meter === 'string' ? meta.meter : undefined,
        excerpt: typeof meta.excerpt === 'string' ? meta.excerpt : undefined,
      });
      setActivePoemId(target.itemId);
    });
  }, []);

  // Keep browser clean URL synced with active poem / poet / root
  useEffect(() => {
    if (activePoemId) {
      syncCleanUrl({ page: 'poetry', poetryKind: 'poem', itemId: activePoemId }, 'replace');
    } else if (selectedPoetId) {
      syncCleanUrl({ page: 'poetry', poetryKind: 'poet', itemId: selectedPoetId }, 'replace');
    } else {
      syncCleanUrl({ page: 'poetry' }, 'replace');
    }
  }, [activePoemId, selectedPoetId]);

  useEffect(() => {
    if (!activePoemId) return;
    trackVaultActivity({
      domain: 'poetry_art',
      tool: 'poetry',
      action: 'read_poem',
      title: activePoemPreview?.title || `قصيدة #${activePoemId}`,
      itemId: activePoemId,
      meta: { poet: activePoemPreview?.poetName || null },
      user,
    });
  }, [activePoemId, activePoemPreview?.title, activePoemPreview?.poetName, user]);

  useEffect(() => {
    if (!selectedPoetId) return;
    trackVaultActivity({
      domain: 'poetry_art',
      tool: 'poetry',
      action: 'view_poet',
      title: selectedPoetPreview?.name || `شاعر #${selectedPoetId}`,
      itemId: selectedPoetId,
      user,
    });
  }, [selectedPoetId, selectedPoetPreview?.name, user]);

  // Reset pagination when filters/tab/query change
  useEffect(() => {
    setPage(1);
  }, [activeTab, selectedEraId, selectedMeterId, selectedThemeId, debouncedQuery]);

  // Fetch main feed or search results
  useEffect(() => {
    if (selectedPoetId) return undefined;
    if (activeTab === 'saved' && !debouncedQuery) {
      setLoading(false);
      setError(null);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const run = async () => {
      try {
        if (debouncedQuery) {
          const res = await searchPoetry(debouncedQuery, { page, perPage: 20 }, controller.signal);
          if (controller.signal.aborted) return;
          setSearchPoets(res.poets);
          setSearchPoems(res.poems);
          setHasMore(res.hasMore);
          setLastPage(res.hasMore ? page + 1 : page);
          return;
        }

        if (activeTab === 'poets') {
          const res = await fetchPoets(
            {
              page,
              perPage: 24,
              eraId: selectedEraId || undefined,
              eraName: selectedEraName,
            },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setPoets(res.items);
          setHasMore(res.hasMore);
          setLastPage(res.lastPage);
        } else if (activeTab === 'poems') {
          const res = await fetchPoems(
            {
              page,
              perPage: 20,
              eraId: selectedEraId || undefined,
              eraName: selectedEraName,
              meterId: selectedMeterId || undefined,
              themeId: selectedThemeId || undefined,
            },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setPoems(res.items);
          setHasMore(res.hasMore);
          setLastPage(res.lastPage);
        } else if (activeTab === 'quotes') {
          const res = await fetchQuotes({ page, perPage: 18 }, controller.signal);
          if (controller.signal.aborted) return;
          setQuotes(res.items);
          setHasMore(res.hasMore);
          setLastPage(res.lastPage);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          const isRateLimit = err instanceof PoetryApiError && err.status === 429;
          const hasExistingContent =
            (activeTab === 'poets' && poets.length > 0) ||
            (activeTab === 'poems' && poems.length > 0) ||
            (activeTab === 'quotes' && quotes.length > 0);
          if (hasExistingContent && isRateLimit) {
            setError(null);
          } else if (err instanceof PoetryApiError && isRateLimit) {
            setError('تعذر تحميل المحتوى مؤقتاً — يرجى المحاولة بعد لحظات.');
          } else {
            setError('تعذر تحميل المحتوى حالياً، يرجى المحاولة مرة أخرى.');
          }
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void run();
    return () => controller.abort();
  }, [
    activeTab,
    debouncedQuery,
    page,
    selectedEraId,
    selectedEraName,
    selectedMeterId,
    selectedThemeId,
    selectedPoetId,
    reloadNonce,
  ]);

  const savedPoemsCount = getCount('poetry');
  const savedLibraryItems = getByCategory('poetry');

  const savedPoems = useMemo<PoemItem[]>(() => {
    return savedLibraryItems.map((item) => {
      const meta = item.metadata ?? {};
      return {
        id: item.item_id,
        title: item.title,
        poetId: typeof meta.poetId === 'string' ? meta.poetId : undefined,
        poetName:
          typeof meta.poetName === 'string' && meta.poetName
            ? meta.poetName
            : item.subtitle || 'شاعر عربي',
        eraName: typeof meta.eraName === 'string' ? meta.eraName : undefined,
        meterName: typeof meta.meterName === 'string' ? meta.meterName : undefined,
        rhymeName: typeof meta.rhymeName === 'string' ? meta.rhymeName : undefined,
        excerpt: typeof meta.excerpt === 'string' ? meta.excerpt : undefined,
      };
    });
  }, [savedLibraryItems]);

  const poetryRef = useRef({
    activeTab,
    searchInput,
    selectedEraId,
    selectedMeterId,
    selectedPoetId,
    activePoemId,
    poets,
    poems,
    searchPoets,
    searchPoems,
    savedPoems,
    eras,
    meters,
  });
  poetryRef.current = {
    activeTab,
    searchInput,
    selectedEraId,
    selectedMeterId,
    selectedPoetId,
    activePoemId,
    poets,
    poems,
    searchPoets,
    searchPoems,
    savedPoems,
    eras,
    meters,
  };

  useEffect(() => {
    const unregisterReader = registerPageStateReader('poetry', () => {
      const s = poetryRef.current;
      return {
        tab: s.activeTab,
        query: s.searchInput,
        eraId: s.selectedEraId || null,
        meterId: s.selectedMeterId || null,
        selectedPoetId: s.selectedPoetId,
        activePoemId: s.activePoemId,
        poetsCount: s.poets.length,
        poemsCount: s.poems.length,
        savedCount: s.savedPoems.length,
      };
    });

    const unregisterHandler = registerPageCommandHandler('poetry', (command, params = {}) => {
      const s = poetryRef.current;
      switch (command) {
        case 'read_state':
          return {
            ok: true,
            message: 'Poetry state read.',
            data: {
              tab: s.activeTab,
              query: s.searchInput,
              eraId: s.selectedEraId || null,
              meterId: s.selectedMeterId || null,
              selectedPoetId: s.selectedPoetId,
              activePoemId: s.activePoemId,
            },
          };
        case 'switch_tab': {
          const tab = String(params.tab || '');
          if (tab !== 'poets' && tab !== 'poems' && tab !== 'quotes' && tab !== 'saved') {
            return { ok: false, message: `Unsupported poetry tab: ${tab}` };
          }
          setSearchInput('');
          setActiveTab(tab);
          return { ok: true, message: `Switched poetry tab to ${tab}.`, data: { tab } };
        }
        case 'filter': {
          if (params.clear === true) {
            setSelectedEraId('');
            setSelectedMeterId('');
            setSearchInput('');
            return { ok: true, message: 'Cleared poetry filters.' };
          }
          if (typeof params.eraId === 'string') setSelectedEraId(params.eraId);
          if (typeof params.meterId === 'string') setSelectedMeterId(params.meterId);
          if (typeof params.country === 'string' && params.country.trim()) {
            const match = s.eras.find((e) => e.name.includes(String(params.country)));
            if (match) setSelectedEraId(match.id);
          }
          if (typeof params.query === 'string') setSearchInput(params.query);
          return { ok: true, message: 'Updated poetry filters.' };
        }
        case 'open_poet': {
          const id = typeof params.poetId === 'string' ? params.poetId.trim() : '';
          const q = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
          if (id) {
            setSelectedPoetId(id);
            return { ok: true, message: `Opened poet ${id}.` };
          }
          const found = [...s.searchPoets, ...s.poets].find((p) =>
            q && p.name.toLowerCase().includes(q),
          );
          if (!found) {
            if (q) setSearchInput(String(params.query));
            return { ok: Boolean(q), message: q ? `Searching poets for "${params.query}".` : 'Poet not found.' };
          }
          setSelectedPoetPreview(found);
          setSelectedPoetId(found.id);
          return { ok: true, message: `Opened poet: ${found.name}.` };
        }
        case 'open_poem': {
          const id = typeof params.poemId === 'string' ? params.poemId.trim() : '';
          const q = typeof params.query === 'string' ? params.query.trim().toLowerCase() : '';
          if (id) {
            setActivePoemId(id);
            return { ok: true, message: `Opened poem ${id}.` };
          }
          const found = [...s.searchPoems, ...s.poems, ...s.savedPoems].find((p) =>
            q && (p.title.toLowerCase().includes(q) || (p.poetName || '').toLowerCase().includes(q)),
          );
          if (!found) {
            if (q) setSearchInput(String(params.query));
            return { ok: Boolean(q), message: q ? `Searching poems for "${params.query}".` : 'Poem not found.' };
          }
          setActivePoemPreview(found);
          setActivePoemId(found.id);
          return { ok: true, message: `Opened poem: ${found.title}.` };
        }
        case 'close':
          if (s.activePoemId) setActivePoemId(null);
          else if (s.selectedPoetId) setSelectedPoetId(null);
          return { ok: true, message: 'Closed poetry detail/reader.' };
        default:
          return { ok: false, message: `Unknown poetry command: ${command}` };
      }
    });

    return () => {
      unregisterHandler();
      unregisterReader();
    };
  }, []);

  const isPoemSaved = useCallback(
    (poemId: string) => hasInLibrary('poetry', poemId),
    [hasInLibrary],
  );

  const handleToggleSavePoem = useCallback(
    (poem: PoemItem) => {
      void toggleLibraryItem({
        category: 'poetry',
        item_id: poem.id,
        title: poem.title,
        subtitle: poem.poetName,
        route_url: buildNlUrl({ page: 'poetry', poetryKind: 'poem', itemId: poem.id }),
        metadata: {
          poetId: poem.poetId ?? '',
          poetName: poem.poetName,
          eraName: poem.eraName ?? '',
          meterName: poem.meterName ?? '',
          rhymeName: poem.rhymeName ?? '',
          excerpt: (poem.excerpt || '').slice(0, 220),
        },
      });
    },
    [toggleLibraryItem],
  );

  const handleSelectPoet = useCallback((poet: PoetItem, wiki?: WikiPoetInfo | null) => {
    setSelectedPoetPreview(poet);
    setSelectedPoetWiki(wiki ?? null);
    setSelectedPoetId(poet.id);
  }, []);

  const handleSelectPoem = useCallback((poem: PoemItem) => {
    setActivePoemPreview(poem);
    setActivePoemId(poem.id);
  }, []);

  const handleOpenPoetById = useCallback((poetId: string, poetName: string) => {
    setSelectedPoetPreview({ id: poetId, name: poetName });
    setSelectedPoetWiki(null);
    setSelectedPoetId(poetId);
  }, []);

  const handleReturnToPoetryHome = useCallback(() => {
    setSelectedPoetId(null);
    setSelectedPoetPreview(null);
    setSelectedPoetWiki(null);
    setActivePoemId(null);
    setActivePoemPreview(null);
    setActivePoemHighlight(null);
    setNameInVerseOpen(false);
    setSearchInput('');
    setSelectedEraId('');
    setSelectedMeterId('');
    setSelectedThemeId('');
    setActiveTab('poets');
    setPage(1);
  }, []);

  const isSearching = debouncedQuery.length > 0;
  const showTaxonomyBar =
    !selectedPoetId && !isSearching && (activeTab === 'poets' || activeTab === 'poems');

  return (
    <div
      dir="rtl"
      lang="ar"
      data-nl-skin="wildline-parchment-glass"
      className="relative w-full h-full overflow-y-auto bg-[#f2e8d4] text-[#4a3a28]"
    >
      {/* WILDLINE Warm Savanna Parchment + 5 Zero-CPU GPU-Composited Drifting Contour Lines */}
      <div
        className="wl-savanna-lines pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          background:
            'radial-gradient(85% 55% at 50% -10%, rgba(160, 140, 106, 0.24) 0%, rgba(242, 232, 212, 0.1) 52%, transparent 78%), radial-gradient(65% 50% at 12% 92%, rgba(90, 74, 50, 0.10) 0%, transparent 72%), linear-gradient(180deg, #f6efe0 0%, #f2e8d4 52%, #eadcc3 100%)',
        }}
        aria-hidden="true"
      >
        <div className="wl-drift-layer wl-drift-1">
          <svg className="h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
            <path d="M-120 155 C 220 65, 520 265, 860 150 C 1140 60, 1340 205, 1580 120" stroke="#5a4a32" strokeWidth="1.35" opacity="0.24" />
          </svg>
        </div>
        <div className="wl-drift-layer wl-drift-2">
          <svg className="h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
            <path d="M-120 325 C 290 225, 590 420, 950 300 C 1220 215, 1380 355, 1580 280" stroke="#a08c6a" strokeWidth="1.45" opacity="0.28" />
          </svg>
        </div>
        <div className="wl-drift-layer wl-drift-3">
          <svg className="h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
            <path d="M-120 495 C 250 405, 620 595, 980 475 C 1230 395, 1390 520, 1580 455" stroke="#6a5a44" strokeWidth="1.25" opacity="0.22" />
          </svg>
        </div>
        <div className="wl-drift-layer wl-drift-4">
          <svg className="h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
            <path d="M-120 665 C 310 570, 640 755, 1020 640 C 1260 570, 1400 695, 1580 625" stroke="#5a4a32" strokeWidth="1.3" opacity="0.24" />
          </svg>
        </div>
        <div className="wl-drift-layer wl-drift-5">
          <svg className="h-full w-full" viewBox="0 0 1440 900" preserveAspectRatio="none" fill="none">
            <path d="M-120 820 C 270 735, 600 890, 990 790 C 1240 725, 1400 840, 1580 780" stroke="#a08c6a" strokeWidth="1.4" opacity="0.26" />
          </svg>
        </div>
      </div>

      {/* Sticky Top Glass Header — cleared safely below the floating Notch orb */}
      <header className="sticky top-0 z-30 overflow-visible border-b border-amber-200/[0.1] bg-[#0b0910]/85 backdrop-blur-xl pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] sm:pt-20">
        <div className="w-full max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 pb-3.5 pt-1 overflow-visible flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          {/* Brand & Return to Poetry Home (Poets Directory) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleReturnToPoetryHome}
              aria-label="العودة إلى الرئيسية"
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 gap-1.5 px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs font-semibold text-[#4a3a28] cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <ChevronRight size={15} aria-hidden="true" />
              <span className="hidden sm:inline">الرئيسية</span>
            </button>

            <button
              type="button"
              onClick={handleReturnToPoetryHome}
              className="flex items-center gap-2.5 cursor-pointer text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a08c6a] rounded-xl"
            >
              <span className="h-8 w-8 rounded-xl bg-[#a08c6a]/20 border border-[#5a4a32]/25 flex items-center justify-center text-[#5a4a32] shrink-0">
                <Feather size={16} aria-hidden="true" />
              </span>
              <h1
                className="text-lg sm:text-xl font-bold text-[#4a3a28] whitespace-nowrap"
                style={{ fontFamily: ARABIC_SERIF }}
              >
                الشعر العربي
              </h1>
            </button>
          </div>

          {/* Search Input */}
          <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 sm:max-w-xl lg:max-w-2xl">
            <div className="relative flex items-center">
              <Search
                size={15}
                className="absolute right-3.5 text-stone-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const clean = searchInput.trim();
                    if (clean.length >= 2 && clean !== lastRecordedSearchRef.current) {
                      lastRecordedSearchRef.current = clean;
                      recordSearchQuerySilently({ user, tool: 'poetry', query: clean });
                      setSearchRefreshKey((k) => k + 1);
                    }
                    setSearchFocused(false);
                  }
                }}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (selectedPoetId) setSelectedPoetId(null);
                }}
                placeholder="ابحث عن شاعر أو قصيدة..."
                aria-label="البحث في الشعراء والقصائد"
                className="w-full min-h-[44px] sm:min-h-0 rounded-xl bg-white/[0.05] focus:bg-white/[0.08] border border-white/10 focus:border-amber-300/45 pr-10 pl-10 sm:pl-9 py-2 text-base sm:text-sm text-[#f8f4ec] placeholder:text-stone-500 outline-none transition"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="مسح البحث"
                  className="absolute left-1 sm:left-2.5 h-9 w-9 sm:h-6 sm:w-6 rounded-lg hover:bg-white/10 text-stone-400 hover:text-white flex items-center justify-center cursor-pointer transition"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              )}
              <RecentSearchDropdown
                open={searchFocused}
                tool="poetry"
                currentQuery={searchInput}
                refreshKey={searchRefreshKey}
                onSelectQuery={(query) => {
                  setSearchInput(query);
                  if (selectedPoetId) setSelectedPoetId(null);
                  setSearchFocused(false);
                }}
              />
            </div>
          </div>

          {/* Saved Poems Quick Toggle + Admin Archive */}
          <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setNameInVerseOpen(true)}
              className="inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-3 py-2 rounded-xl border border-amber-300/35 bg-amber-400/14 hover:bg-amber-400/24 text-xs font-semibold text-amber-100 cursor-pointer transition whitespace-nowrap shrink-0"
              title="ابحث عن اسمك في أبيات الشعر العربي"
            >
              <Sparkles size={14} className="text-amber-300" aria-hidden="true" />
              <span>اسمك في بيت شعر</span>
            </button>
            <AdminArchiveDrawerButton toolScope="poetry" />
            <button
              type="button"
              onClick={() => {
                setSelectedPoetId(null);
                setSearchInput('');
                setActiveTab((prev) => (prev === 'saved' ? 'poets' : 'saved'));
              }}
              className={`inline-flex items-center min-h-[44px] sm:min-h-0 gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                activeTab === 'saved' && !selectedPoetId && !isSearching
                  ? 'bg-amber-400 text-stone-950 border-amber-300'
                  : 'bg-white/[0.05] hover:bg-white/[0.11] border-amber-200/15 text-amber-100/90'
              }`}
            >
              {activeTab === 'saved' ? (
                <BookmarkCheck size={14} aria-hidden="true" />
              ) : (
                <Bookmark size={14} aria-hidden="true" />
              )}
              <span className="hidden md:inline">قصائدي المحفوظة</span>
              <span className="tabular-nums text-[11px] opacity-85">{savedPoemsCount}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 w-full max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 xl:px-10 2xl:px-12 pt-5 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:pb-20 space-y-6">
        {isAdminUser && (
          <Suspense fallback={null}>
            <PoetryAutomationAdminPanel />
          </Suspense>
        )}
        {selectedPoetId ? (
          <PoetDetailPanel
            poetId={selectedPoetId}
            initialPoet={selectedPoetPreview}
            initialWiki={selectedPoetWiki}
            onBack={() => setSelectedPoetId(null)}
            onSelectPoem={handleSelectPoem}
            isPoemSaved={isPoemSaved}
            onToggleSavePoem={handleToggleSavePoem}
          />
        ) : (
          <>
            {/* Navigation Mode Tabs + Mobile Filter Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/12 pb-3.5 overflow-visible">
              <div
                className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:overflow-x-auto no-scrollbar"
                role="tablist"
                aria-label="أقسام الشعر العربي"
              >
                {(
                  [
                    { id: 'poets', label: 'الشعراء', icon: Feather },
                    { id: 'poems', label: 'القصائد', icon: BookOpen },
                    { id: 'quotes', label: 'اقتباسات', icon: Sparkles },
                    { id: 'saved', label: 'محفوظاتي', icon: Bookmark, count: savedPoemsCount },
                  ] as Array<{
                    id: PoetryTab;
                    label: string;
                    icon: typeof Feather;
                    count?: number;
                  }>
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = !isSearching && activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSearchInput('');
                        setActiveTab(tab.id);
                      }}
                      className={`inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all duration-200 whitespace-nowrap shrink-0 border backdrop-blur-md ${
                        active
                          ? 'bg-amber-400/18 border-amber-300/45 text-amber-100 shadow-[inset_0_1px_0_rgba(251,191,36,0.22),0_4px_16px_rgba(251,191,36,0.1)]'
                          : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                      }`}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{tab.label}</span>
                      {tab.count !== undefined && tab.count > 0 && (
                        <span className="tabular-nums text-[11px] opacity-85">
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {showTaxonomyBar && (
                <button
                  type="button"
                  onClick={() => setShowFiltersMobile((v) => !v)}
                  className="sm:hidden inline-flex items-center min-h-[44px] gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-amber-400/[0.08] border border-amber-200/15 text-xs font-semibold text-stone-200 cursor-pointer transition"
                >
                  <SlidersHorizontal size={13} aria-hidden="true" />
                  <span>تصفية</span>
                </button>
              )}
            </div>

            {/* Clean 2-Part Era + Countries Filter Bar & Meter Bar */}
            {showTaxonomyBar && (
              <div
                className={`space-y-2.5 overflow-visible ${showFiltersMobile ? 'block' : 'hidden sm:block'}`}
              >
                <div className="flex flex-wrap items-center gap-1.5 overflow-visible">
                  <span className="text-[11px] font-semibold text-stone-500 shrink-0 pl-1">
                    العصر:
                  </span>

                  {/* 1. جميع العصور */}
                  <button
                    type="button"
                    onClick={() => setSelectedEraId('')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                      selectedEraId === ''
                        ? 'bg-amber-400/18 border-amber-300/45 text-amber-100 shadow-[inset_0_1px_0_rgba(251,191,36,0.18)]'
                        : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                    }`}
                  >
                    جميع العصور
                  </button>

                  {/* 2. المعلقات */}
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedEraId((prev) => (prev === 'muallaqat' ? '' : 'muallaqat'))
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                      selectedEraId === 'muallaqat'
                        ? 'bg-amber-400/24 border-amber-300/55 text-amber-100 shadow-sm shadow-amber-500/15'
                        : 'bg-amber-400/[0.08] hover:bg-amber-400/[0.15] border-amber-300/25 text-amber-200/95'
                    }`}
                  >
                    المعلقات
                  </button>

                  {/* 3. Historical Eras (Chronological) */}
                  {historicalEras.map((era) => {
                    const active = selectedEraId === era.id;
                    return (
                      <button
                        key={era.id}
                        type="button"
                        onClick={() => setSelectedEraId(active ? '' : era.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                          active
                            ? 'bg-amber-400/18 border-amber-300/45 text-amber-100 shadow-[inset_0_1px_0_rgba(251,191,36,0.18)]'
                            : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                        }`}
                      >
                        {era.name}
                      </button>
                    );
                  })}

                  {/* 4. Unified Collapsible Countries Dropdown (الدول) */}
                  {countryEras.length > 0 && (
                    <div ref={countriesDropdownRef} className="relative inline-block shrink-0">
                      <div className="inline-flex items-center">
                        <button
                          type="button"
                          aria-expanded={countriesMenuOpen}
                          aria-haspopup="listbox"
                          onClick={() => {
                            setCountriesMenuOpen((open) => !open);
                            setCountrySearch('');
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition whitespace-nowrap border backdrop-blur-sm ${
                            selectedCountryItem
                              ? 'bg-amber-400/22 border-amber-300/55 text-amber-100'
                              : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                          }`}
                        >
                          <Globe size={13} aria-hidden="true" />
                          <span>
                            {selectedCountryItem
                              ? `الدول: ${selectedCountryItem.name}`
                              : `الدول (${countryEras.length})`}
                          </span>
                          <ChevronDown
                            size={13}
                            className={`transition-transform duration-150 ${
                              countriesMenuOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {selectedCountryItem && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEraId('');
                              setCountriesMenuOpen(false);
                            }}
                            aria-label="إلغاء تصفية الدولة"
                            title="إلغاء تصفية الدولة"
                            className="mr-1 h-11 w-11 sm:h-7 sm:w-7 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-amber-200 flex items-center justify-center cursor-pointer transition"
                          >
                            <X size={12} aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {countriesMenuOpen && (
                        <div
                          role="listbox"
                          aria-label="قائمة الدول"
                          className="absolute right-0 sm:left-0 sm:right-auto mt-2 w-72 max-w-[calc(100vw-2rem)] sm:w-96 rounded-2xl bg-[#13101a]/95 backdrop-blur-2xl border border-amber-200/20 shadow-2xl shadow-black/80 p-3 z-50 space-y-2.5"
                        >
                          <div className="relative flex items-center">
                            <Search
                              size={13}
                              className="absolute right-3 text-stone-400 pointer-events-none"
                              aria-hidden="true"
                            />
                            <input
                              type="search"
                              value={countrySearch}
                              onChange={(e) => setCountrySearch(e.target.value)}
                              placeholder="ابحث عن دولة..."
                              aria-label="ابحث عن دولة"
                              className="w-full rounded-xl bg-white/[0.05] focus:bg-white/[0.08] border border-white/10 focus:border-amber-300/45 pr-8 pl-3 py-2 sm:py-1.5 text-base sm:text-xs text-[#f8f4ec] placeholder:text-stone-500 outline-none"
                            />
                          </div>

                          {filteredCountries.length === 0 ? (
                            <p className="py-4 text-center text-xs text-stone-400">
                              لا توجد دولة مطابقة
                            </p>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-64 overflow-y-auto pr-0.5">
                              {filteredCountries.map((country) => {
                                const isSelected = selectedEraId === country.id;
                                return (
                                  <button
                                    key={country.id}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      setSelectedEraId(isSelected ? '' : country.id);
                                      setCountriesMenuOpen(false);
                                    }}
                                    className={`px-2.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-medium text-right cursor-pointer transition truncate border ${
                                      isSelected
                                        ? 'bg-amber-400/22 border-amber-300/50 text-amber-200 font-semibold'
                                        : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.06] text-stone-300 hover:text-white'
                                    }`}
                                  >
                                    <span className="flex items-center justify-between gap-1.5">
                                      <span className="truncate">{country.name}</span>
                                      {typeof country.poetsCount === 'number' && country.poetsCount > 0 && (
                                        <span className="text-[10px] text-stone-400 tabular-nums shrink-0">
                                          {country.poetsCount}
                                        </span>
                                      )}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {activeTab === 'poems' && meters.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    <span className="text-[11px] font-semibold text-stone-500 shrink-0 pl-1">
                      البحر:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedMeterId('')}
                      className={`px-3 py-1 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                        selectedMeterId === ''
                          ? 'bg-amber-400/18 border-amber-300/45 text-amber-100'
                          : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                      }`}
                    >
                      جميع البحور
                    </button>
                    {meters.map((meter) => {
                      const active = selectedMeterId === meter.id;
                      return (
                        <button
                          key={meter.id}
                          type="button"
                          onClick={() => {
                            setSelectedMeterId(active ? '' : meter.id);
                            if (!active) setSelectedThemeId('');
                          }}
                          className={`px-3 py-1 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                            active
                              ? 'bg-amber-400/18 border-amber-300/45 text-amber-100'
                              : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                          }`}
                        >
                          {meter.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeTab === 'poems' && themes.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    <span className="text-[11px] font-semibold text-stone-500 shrink-0 pl-1">
                      الغرض:
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedThemeId('')}
                      className={`px-3 py-1 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                        selectedThemeId === ''
                          ? 'bg-amber-400/18 border-amber-300/45 text-amber-100'
                          : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                      }`}
                    >
                      جميع الأغراض
                    </button>
                    {themes.map((theme) => {
                      const active = selectedThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => {
                            setSelectedThemeId(active ? '' : theme.id);
                            if (!active) setSelectedMeterId('');
                          }}
                          className={`px-3 py-1 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-medium cursor-pointer transition whitespace-nowrap shrink-0 border backdrop-blur-sm ${
                            active
                              ? 'bg-amber-400/18 border-amber-300/45 text-amber-100'
                              : 'bg-white/[0.04] hover:bg-amber-400/[0.08] border-amber-200/15 hover:border-amber-300/35 text-stone-300 hover:text-amber-100'
                          }`}
                        >
                          {theme.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Loading State */}
            {loading ? (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-24 rounded-2xl bg-white/[0.03] border border-white/[0.06] animate-pulse"
                  />
                ))}
              </div>
            ) : error ? (
              <div className="py-5 flex flex-col items-center justify-center gap-2 text-center">
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-amber-300/25 bg-amber-500/10 text-amber-200/90 hover:bg-amber-500/20 transition cursor-pointer"
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  <span>أعد المحاولة لاحقاً</span>
                </button>
                {isAdminUser && (
                  <p dir="ltr" className="text-[11px] text-stone-400 tabular-nums">
                    Admin diagnostic: {error}
                  </p>
                )}
              </div>
            ) : isSearching ? (
              /* Unified Search Results (Poets + Poems) */
              <div className="space-y-8">
                {searchPoets.length === 0 && searchPoems.length === 0 ? (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-10 text-center text-sm text-stone-400">
                    لم يتم العثور على نتائج مطابقة لـ «{debouncedQuery}».
                  </div>
                ) : (
                  <>
                    {searchPoets.length > 0 && (
                      <section className="space-y-3">
                        <h2 className="text-xs font-semibold text-amber-200/90">
                          الشعراء ({searchPoets.length})
                        </h2>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
                          {searchPoets.map((poet) => (
                            <PoetCard
                              key={poet.id}
                              poet={poet}
                              onSelect={handleSelectPoet}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {searchPoems.length > 0 && (
                      <section className="space-y-3">
                        <h2 className="text-xs font-semibold text-amber-200/90">
                          القصائد ({searchPoems.length})
                        </h2>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,350px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
                          {searchPoems.map((poem) => {
                            const saved = isPoemSaved(poem.id);
                            return (
                              <PoemGridCard
                                key={poem.id}
                                poem={poem}
                                saved={saved}
                                onOpen={handleSelectPoem}
                                onToggleSave={handleToggleSavePoem}
                              />
                            );
                          })}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            ) : activeTab === 'poets' ? (
              /* Poets Directory */
              poets.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-10 text-center text-sm text-stone-400">
                  لا يوجد شعراء مطابقون للتصفية الحالية.
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
                  {poets.map((poet) => (
                    <PoetCard key={poet.id} poet={poet} onSelect={handleSelectPoet} />
                  ))}
                </div>
              )
            ) : activeTab === 'poems' ? (
              /* Poems Catalog */
              poems.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-10 text-center text-sm text-stone-400">
                  لا توجد قصائد مطابقة للتصفية الحالية.
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,350px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
                  {poems.map((poem) => (
                    <PoemGridCard
                      key={poem.id}
                      poem={poem}
                      saved={isPoemSaved(poem.id)}
                      onOpen={handleSelectPoem}
                      onToggleSave={handleToggleSavePoem}
                    />
                  ))}
                </div>
              )
            ) : activeTab === 'quotes' ? (
              /* Quotes Gallery */
              quotes.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-10 text-center text-sm text-stone-400">
                  لا توجد اقتباسات متاحة حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,340px),1fr))] gap-4 lg:gap-5">
                  {quotes.map((q, idx) => (
                    <article
                      key={q.id || idx}
                      className="rounded-2xl bg-white/[0.04] hover:bg-amber-400/[0.07] border border-amber-200/15 hover:border-amber-300/35 shadow-[inset_0_1px_0_rgba(251,191,36,0.08)] p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors duration-200"
                    >
                      <p
                        className="text-[18px] sm:text-[19px] text-[#faf5eb] whitespace-pre-line leading-[2.05]"
                        style={{ fontFamily: ARABIC_SERIF }}
                      >
                        « {q.text} »
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06] text-xs text-stone-400">
                        {q.poetId ? (
                          <button
                            type="button"
                            onClick={() => handleOpenPoetById(q.poetId!, q.poetName)}
                            className="text-amber-300/90 hover:text-amber-200 font-medium cursor-pointer transition"
                            style={{ fontFamily: ARABIC_SERIF }}
                          >
                            — {q.poetName}
                          </button>
                        ) : (
                          <span
                            className="text-amber-300/90 font-medium"
                            style={{ fontFamily: ARABIC_SERIF }}
                          >
                            — {q.poetName}
                          </span>
                        )}

                        {q.poemId && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSelectPoem({
                                id: q.poemId!,
                                title: q.poemTitle || 'القصيدة كاملة',
                                poetId: q.poetId,
                                poetName: q.poetName,
                                excerpt: q.text.slice(0, 220),
                              })
                            }
                            className="inline-flex items-center gap-1 text-stone-300 hover:text-amber-200 cursor-pointer transition"
                          >
                            <span>قراءة القصيدة</span>
                            <ChevronLeft size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )
            ) : (
              /* Saved Poems Cloud Shelf */
              savedPoems.length === 0 ? (
                <div className="rounded-2xl bg-white/[0.03] border border-dashed border-amber-200/15 p-12 text-center space-y-2">
                  <Bookmark size={24} className="mx-auto text-amber-300/50" aria-hidden="true" />
                  <p className="text-sm text-stone-300 font-medium">
                    لم تحفظ أي قصيدة بعد
                  </p>
                  <p className="text-xs text-stone-500">
                    اضغط على أيقونة الحفظ داخل أي قصيدة لتظهر هنا وفي ملفك الشخصي.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,350px),1fr))] gap-3.5 sm:gap-4 lg:gap-5">
                  {savedPoems.map((poem) => (
                    <PoemGridCard
                      key={poem.id}
                      poem={poem}
                      saved
                      onOpen={handleSelectPoem}
                      onToggleSave={handleToggleSavePoem}
                    />
                  ))}
                </div>
              )
            )}

            {/* Pagination Controls */}
            {!loading && !error && activeTab !== 'saved' && (page > 1 || hasMore) && (
              <div className="flex items-center justify-center gap-3 pt-5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-amber-400/[0.08] disabled:opacity-35 disabled:cursor-not-allowed border border-amber-200/15 hover:border-amber-300/35 text-xs font-semibold text-stone-200 hover:text-amber-100 cursor-pointer transition"
                >
                  <ChevronRight size={14} aria-hidden="true" />
                  <span>السابق</span>
                </button>
                <span className="text-xs text-amber-100/75 tabular-nums px-3 py-1.5 rounded-xl bg-white/[0.03] border border-amber-200/12">
                  {page} / {Math.max(page, lastPage)}
                </span>
                <button
                  type="button"
                  disabled={!hasMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-amber-400/[0.08] disabled:opacity-35 disabled:cursor-not-allowed border border-amber-200/15 hover:border-amber-300/35 text-xs font-semibold text-stone-200 hover:text-amber-100 cursor-pointer transition"
                >
                  <span>التالي</span>
                  <ChevronLeft size={14} aria-hidden="true" />
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Instant Name-in-Verse Modal */}
      <NameInVerseModal
        open={nameInVerseOpen}
        onClose={() => setNameInVerseOpen(false)}
        onOpenPoem={(hit: NameInVerseResult, searchedName: string) => {
          setNameInVerseOpen(false);
          setActivePoemHighlight({ verseIndex: hit.verseIndex, term: searchedName });
          setActivePoemId(hit.poemId);
          setActivePoemPreview({
            id: hit.poemId,
            title: hit.title || 'قصيدة',
            poetName: hit.poetName,
            eraName: hit.eraName,
            excerpt: `${hit.sadr} · ${hit.ajuz}`,
          });
        }}
      />

      {/* Editorial Poem Reader Modal */}
      {activePoemId && (
        <PoemReaderModal
          poemId={activePoemId}
          initialPoem={activePoemPreview}
          isSaved={isPoemSaved(activePoemId)}
          onToggleSave={handleToggleSavePoem}
          onOpenPoet={handleOpenPoetById}
          highlightVerseIndex={activePoemHighlight?.verseIndex ?? null}
          highlightTerm={activePoemHighlight?.term ?? null}
          onClose={() => {
            setActivePoemId(null);
            setActivePoemPreview(null);
            setActivePoemHighlight(null);
          }}
        />
      )}
    </div>
  );
}

interface PoemGridCardProps {
  poem: PoemItem;
  saved: boolean;
  onOpen: (poem: PoemItem) => void;
  onToggleSave: (poem: PoemItem) => void;
}

const PoemGridCard = memo(function PoemGridCard({ poem, saved, onOpen, onToggleSave }: PoemGridCardProps) {
  const excerpt = poem.excerpt ? poem.excerpt.slice(0, 240) : '';
  return (
    <article
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 180px' }}
      className="group rounded-2xl bg-white/[0.04] hover:bg-amber-400/[0.08] border border-amber-200/15 hover:border-amber-300/40 shadow-[inset_0_1px_0_rgba(251,191,36,0.08),0_10px_28px_rgba(0,0,0,0.24)] p-4 sm:p-5 transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-3"
    >
      <button
        type="button"
        onClick={() => onOpen(poem)}
        className="text-right w-full space-y-2.5 cursor-pointer focus-visible:outline-none"
      >
        <h3
          className="text-[18px] font-semibold text-[#faf5eb] group-hover:text-amber-200 transition-colors leading-relaxed"
          style={{ fontFamily: ARABIC_SERIF }}
        >
          {poem.title}
        </h3>
        {excerpt && (
          <p
            className="text-[14px] text-stone-300/85 line-clamp-2 leading-[1.95]"
            style={{ fontFamily: ARABIC_SERIF }}
          >
            « {excerpt} »
          </p>
        )}
      </button>

      <div className="flex items-center justify-between gap-2 pt-3 border-t border-amber-200/10 text-xs text-stone-400">
        <div className="flex items-center gap-2 min-w-0 truncate">
          <span
            className="text-amber-200/90 font-medium truncate"
            style={{ fontFamily: ARABIC_SERIF }}
          >
            {poem.poetName}
          </span>
          {poem.eraName && (
            <>
              <span aria-hidden="true" className="text-stone-600">
                ·
              </span>
              <span className="truncate">{poem.eraName}</span>
            </>
          )}
          {poem.meterName && (
            <>
              <span aria-hidden="true" className="text-stone-600">
                ·
              </span>
              <span className="truncate">{poem.meterName}</span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(poem);
          }}
          aria-label={saved ? 'إزالة من محفوظاتي' : 'حفظ القصيدة'}
          title={saved ? 'محفوظة في مكتبتك' : 'حفظ القصيدة'}
          className={`h-8 w-8 rounded-lg border flex items-center justify-center cursor-pointer transition shrink-0 ${
            saved
              ? 'bg-amber-400/20 border-amber-300/45 text-amber-300'
              : 'bg-white/[0.04] hover:bg-white/[0.1] border-white/10 text-stone-400 hover:text-amber-200'
          }`}
        >
          {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
        </button>
      </div>
    </article>
  );
});

export default PoetryPage;

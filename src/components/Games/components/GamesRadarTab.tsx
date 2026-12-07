/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * GamesRadarTab — 100% Free Radar & Deals Hub inside /games
 * Sections:
 *  1. Live 100% Free Giveaways (GamerPower)
 *  2. Best PC Store Deals (CheapShark: Steam, Epic, GOG)
 *  3. Forever Free-to-Play Games (FreeToGame: Browser & PC)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  Flame,
  Gamepad2,
  Gift,
  RefreshCw,
} from 'lucide-react';
import { useUserLibrary } from '../../../features/account/useUserLibrary';
import {
  fetchFreeGiveaways,
  fetchFreeToPlayGames,
  fetchGameDeals,
  formatGiveawayExpiryAr,
  type FreeGiveawayItem,
  type FreeToPlayGameItem,
  type GameDealItem,
} from '../services/gamesRadarService';

type DealFilterId = 'all' | 'under5' | 'under15' | 'off75';
type FreePlatformTab = 'all' | 'browser' | 'pc';

export function GamesRadarTab() {
  const { has, toggle } = useUserLibrary();

  const [giveaways, setGiveaways] = useState<FreeGiveawayItem[]>([]);
  const [deals, setDeals] = useState<GameDealItem[]>([]);
  const [freeGames, setFreeGames] = useState<FreeToPlayGameItem[]>([]);

  const [loadingGiveaways, setLoadingGiveaways] = useState(true);
  const [loadingDeals, setLoadingDeals] = useState(true);
  const [loadingFree, setLoadingFree] = useState(true);

  const [errorGiveaways, setErrorGiveaways] = useState<string | null>(null);
  const [errorDeals, setErrorDeals] = useState<string | null>(null);
  const [errorFree, setErrorFree] = useState<string | null>(null);

  const [dealFilter, setDealFilter] = useState<DealFilterId>('all');
  const [freePlatform, setFreePlatform] = useState<FreePlatformTab>('all');
  const [freeGenre, setFreeGenre] = useState<string>('all');
  const [refreshNonce, setRefreshNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingGiveaways(true);
    setErrorGiveaways(null);
    fetchFreeGiveaways('all', controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setGiveaways(items.slice(0, 18));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorGiveaways('تعذر تحميل عروض الألعاب المجانية حالياً.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingGiveaways(false);
        }
      });
    return () => controller.abort();
  }, [refreshNonce]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingDeals(true);
    setErrorDeals(null);
    const maxPrice = dealFilter === 'under5' ? 5 : dealFilter === 'under15' ? 15 : 35;
    fetchGameDeals(maxPrice, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setDeals(items);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorDeals('تعذر تحميل تخفيضات المتاجر حالياً.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingDeals(false);
        }
      });
    return () => controller.abort();
  }, [dealFilter, refreshNonce]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingFree(true);
    setErrorFree(null);
    fetchFreeToPlayGames(freePlatform, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setFreeGames(items.slice(0, 60));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErrorFree('تعذر تحميل قائمة الألعاب المجانية حالياً.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingFree(false);
        }
      });
    return () => controller.abort();
  }, [freePlatform, refreshNonce]);

  const filteredDeals = useMemo(() => {
    let list = deals;
    if (dealFilter === 'under5') {
      list = list.filter((d) => d.salePrice <= 5);
    } else if (dealFilter === 'under15') {
      list = list.filter((d) => d.salePrice <= 15);
    } else if (dealFilter === 'off75') {
      list = list.filter((d) => d.savingsPercent >= 75);
    }
    return list.slice(0, 24);
  }, [deals, dealFilter]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    for (const g of freeGames) {
      if (g.genre) set.add(g.genre);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [freeGames]);

  const filteredFreeGames = useMemo(() => {
    const list =
      freeGenre === 'all'
        ? freeGames
        : freeGames.filter((g) => g.genre.toLowerCase() === freeGenre.toLowerCase());
    return list.slice(0, 24);
  }, [freeGames, freeGenre]);

  const handleSaveRadarItem = useCallback(
    (payload: {
      itemId: string;
      title: string;
      subtitle: string;
      coverUrl: string;
      routeUrl: string;
      source: string;
    }) => {
      void toggle({
        category: 'games',
        item_id: payload.itemId,
        title: payload.title,
        subtitle: payload.subtitle,
        cover_url: payload.coverUrl || undefined,
        route_url: payload.routeUrl,
        metadata: {
          id: payload.itemId,
          title: payload.title,
          subtitle: payload.subtitle,
          coverUrl: payload.coverUrl,
          url: payload.routeUrl,
          radarSource: payload.source,
        },
      });
    },
    [toggle],
  );

  return (
    <div className="nl-radar-scroll" dir="rtl">
      <div className="nl-radar-hero">
        <div>
          <h2 className="nl-radar-heading">رادار المجانيات والتخفيضات المباشر</h2>
          <p className="nl-radar-sub">
            متابعة حية للألعاب المجانية لفترة محدودة وتخفيضات Steam وEpic وGOG والألعاب المجانية دائماً بدون أي مفاتيح API.
          </p>
        </div>
        <button
          type="button"
          className="nl-radar-refresh-btn"
          onClick={() => setRefreshNonce((n) => n + 1)}
          aria-label="تحديث الرادار"
        >
          <RefreshCw size={15} aria-hidden="true" />
          <span>تحديث القوائم</span>
        </button>
      </div>

      {/* Section 1: GamerPower Live Giveaways */}
      <section className="nl-radar-section" aria-labelledby="nl-radar-giveaways-title">
        <div className="nl-radar-section-head">
          <div className="nl-radar-section-title-wrap">
            <Gift size={18} className="text-amber-300" aria-hidden="true" />
            <h3 id="nl-radar-giveaways-title" className="nl-radar-section-title">
              مجانية الآن 100% (عروض مؤقتة)
            </h3>
          </div>
          <span className="nl-radar-section-meta tabular-nums">
            {giveaways.length > 0 ? `${giveaways.length} عرض متاح` : 'GamerPower'}
          </span>
        </div>

        {loadingGiveaways ? (
          <div className="nl-radar-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="nl-radar-skeleton" aria-hidden="true" />
            ))}
          </div>
        ) : errorGiveaways ? (
          <p className="nl-radar-empty">{errorGiveaways}</p>
        ) : giveaways.length === 0 ? (
          <p className="nl-radar-empty">لا توجد عروض ألعاب مجانية نشطة في هذه اللحظة.</p>
        ) : (
          <div className="nl-radar-grid">
            {giveaways.map((g) => {
              const itemId = `radar-giveaway-${g.id}`;
              const saved = has('games', itemId);
              const worthLabel =
                g.worth && g.worth !== 'N/A' ? `كان ${g.worth} ← مجاني` : 'مجاني 100%';
              return (
                <article key={g.id} className="nl-radar-card">
                  <div className="nl-radar-card-media">
                    {g.thumbnail ? (
                      <img
                        src={g.thumbnail}
                        alt={g.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="nl-radar-card-fallback">
                        <Gift size={24} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="nl-radar-card-body">
                    <h4 className="nl-radar-card-title">{g.title}</h4>
                    <div className="nl-radar-price-line tabular-nums">
                      <span className="text-emerald-300 font-bold">{worthLabel}</span>
                    </div>
                    <p className="nl-radar-card-meta">
                      {g.platforms} · {formatGiveawayExpiryAr(g.endDate)}
                    </p>
                    <div className="nl-radar-card-actions">
                      <a
                        href={g.openGiveawayUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nl-radar-cta-btn"
                      >
                        <span>احصل عليها الآن</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveRadarItem({
                            itemId,
                            title: g.title,
                            subtitle: `${g.platforms} · ${worthLabel}`,
                            coverUrl: g.thumbnail,
                            routeUrl: g.openGiveawayUrl,
                            source: 'gamerpower',
                          })
                        }
                        className={`nl-radar-fav-btn ${saved ? 'is-saved' : ''}`}
                        aria-label={saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                        title={saved ? 'محفوظة في المفضلة' : 'حفظ في المفضلة'}
                      >
                        {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 2: CheapShark Deals */}
      <section className="nl-radar-section" aria-labelledby="nl-radar-deals-title">
        <div className="nl-radar-section-head">
          <div className="nl-radar-section-title-wrap">
            <Flame size={18} className="text-cyan-300" aria-hidden="true" />
            <h3 id="nl-radar-deals-title" className="nl-radar-section-title">
              أقوى التخفيضات (Steam / Epic / GOG)
            </h3>
          </div>
          <div className="nl-radar-filter-group" role="tablist" aria-label="تصفية التخفيضات">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'under5', label: 'أقل من $5' },
                { id: 'under15', label: 'أقل من $15' },
                { id: 'off75', label: 'خصم +75%' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={dealFilter === tab.id}
                onClick={() => setDealFilter(tab.id)}
                className={`nl-radar-filter-btn ${dealFilter === tab.id ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loadingDeals ? (
          <div className="nl-radar-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="nl-radar-skeleton" aria-hidden="true" />
            ))}
          </div>
        ) : errorDeals ? (
          <p className="nl-radar-empty">{errorDeals}</p>
        ) : filteredDeals.length === 0 ? (
          <p className="nl-radar-empty">لا توجد تخفيضات مطابقة لهذا الفلتر حالياً.</p>
        ) : (
          <div className="nl-radar-grid">
            {filteredDeals.map((d) => {
              const itemId = `radar-deal-${d.dealID}`;
              const saved = has('games', itemId);
              return (
                <article key={d.dealID} className="nl-radar-card">
                  <div className="nl-radar-card-media">
                    {d.thumb ? (
                      <img
                        src={d.thumb}
                        alt={d.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="nl-radar-card-fallback">
                        <Flame size={24} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="nl-radar-card-body">
                    <h4 className="nl-radar-card-title">{d.title}</h4>
                    <div className="nl-radar-price-line tabular-nums">
                      <span className="text-emerald-300 font-bold">-{d.savingsPercent}%</span>
                      <span className="text-cyan-200 font-extrabold">
                        ${d.salePrice.toFixed(2)}
                      </span>
                      {d.normalPrice > d.salePrice && (
                        <span className="text-slate-400 line-through text-xs">
                          ${d.normalPrice.toFixed(2)}
                        </span>
                      )}
                    </div>
                    <p className="nl-radar-card-meta tabular-nums">
                      {d.storeName}
                      {d.metacriticScore > 0 ? ` · Metacritic ${d.metacriticScore}` : ''}
                    </p>
                    <div className="nl-radar-card-actions">
                      <a
                        href={d.dealUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nl-radar-cta-btn"
                      >
                        <span>فتح العرض</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveRadarItem({
                            itemId,
                            title: d.title,
                            subtitle: `${d.storeName} · $${d.salePrice.toFixed(2)} (-${d.savingsPercent}%)`,
                            coverUrl: d.thumb,
                            routeUrl: d.dealUrl,
                            source: 'cheapshark',
                          })
                        }
                        className={`nl-radar-fav-btn ${saved ? 'is-saved' : ''}`}
                        aria-label={saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                        title={saved ? 'محفوظة في المفضلة' : 'حفظ في المفضلة'}
                      >
                        {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: FreeToGame Forever Free */}
      <section className="nl-radar-section" aria-labelledby="nl-radar-freetogame-title">
        <div className="nl-radar-section-head">
          <div className="nl-radar-section-title-wrap">
            <Gamepad2 size={18} className="text-violet-300" aria-hidden="true" />
            <h3 id="nl-radar-freetogame-title" className="nl-radar-section-title">
              ألعاب مجانية دائماً (FreeToGame)
            </h3>
          </div>
          <div className="nl-radar-filter-group">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'browser', label: 'ألعاب المتصفح (Browser)' },
                { id: 'pc', label: 'PC' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFreePlatform(tab.id);
                  setFreeGenre('all');
                }}
                className={`nl-radar-filter-btn ${freePlatform === tab.id ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}

            <select
              value={freeGenre}
              onChange={(e) => setFreeGenre(e.target.value)}
              className="nl-radar-genre-select"
              aria-label="تصفية حسب التصنيف"
            >
              <option value="all">كل التصنيفات</option>
              {availableGenres.map((genre) => (
                <option key={genre} value={genre}>
                  {genre}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingFree ? (
          <div className="nl-radar-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="nl-radar-skeleton" aria-hidden="true" />
            ))}
          </div>
        ) : errorFree ? (
          <p className="nl-radar-empty">{errorFree}</p>
        ) : filteredFreeGames.length === 0 ? (
          <p className="nl-radar-empty">لا توجد ألعاب مجانية في هذا التصنيف حالياً.</p>
        ) : (
          <div className="nl-radar-grid">
            {filteredFreeGames.map((g) => {
              const itemId = `radar-f2p-${g.id}`;
              const saved = has('games', itemId);
              return (
                <article key={g.id} className="nl-radar-card">
                  <div className="nl-radar-card-media">
                    {g.thumbnail ? (
                      <img
                        src={g.thumbnail}
                        alt={g.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="nl-radar-card-fallback">
                        <Gamepad2 size={24} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="nl-radar-card-body">
                    <h4 className="nl-radar-card-title">{g.title}</h4>
                    <p className="nl-radar-card-meta">
                      {g.genre} · {g.platform}
                    </p>
                    <p className="nl-radar-card-desc">{g.shortDescription}</p>
                    <div className="nl-radar-card-actions">
                      <a
                        href={g.gameUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nl-radar-cta-btn"
                      >
                        <span>العب / افتح</span>
                        <ExternalLink size={13} aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleSaveRadarItem({
                            itemId,
                            title: g.title,
                            subtitle: `${g.genre} · ${g.platform}`,
                            coverUrl: g.thumbnail,
                            routeUrl: g.gameUrl,
                            source: 'freetogame',
                          })
                        }
                        className={`nl-radar-fav-btn ${saved ? 'is-saved' : ''}`}
                        aria-label={saved ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                        title={saved ? 'محفوظة في المفضلة' : 'حفظ في المفضلة'}
                      >
                        {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

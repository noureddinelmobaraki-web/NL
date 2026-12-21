/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { X, Tv, HelpCircle } from "lucide-react";
import { AnimatePresence, m } from "framer-motion";

import { useIdle } from "../../hooks/useIdle";
import { useDocumentMeta } from "../../hooks/useDocumentMeta";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useBackToClose } from "../../hooks/useBackToClose";
import {
  consumePendingDeepLink,
  subscribeDeepLink,
  type PendingDeepLinkTarget,
} from "../../context/profileDeepLinkBus";
import { useUserLibrary } from "../../features/account/useUserLibrary";
import { buildNlUrl, parseNlLocation, syncCleanUrl } from "../../utils/nlRouter";
import { trackVaultActivity } from "../../features/universalVault/vaultActivityQueue";
import {
  registerPageCommandHandler,
  registerPageStateReader,
} from "../../features/agentControl";

import { TvStatic } from "./TvStatic";
import { TvPlayer } from "./TvPlayer";
import { TvControls } from "./TvControls";
import { CountryGrid } from "./CountryGrid";
import { ChannelGrid } from "./ChannelGrid";
import { NlTvModeSwitcher } from "./components/NlTvModeSwitcher";
import { RadioLiveStage } from "./components/RadioLiveStage";
import { EpgProgramRibbon } from "./components/EpgProgramRibbon";
import {
  useLiveTvCatalog,
  useRadioCatalog,
  useStremioLiveResolver,
  useTvSearchIndex,
  useTvMusic,
  useTvNavigation,
  useTvPlaybackState,
  useTvFullscreen,
  useTvChannelZapping,
  useTvKeyboardShortcuts,
} from "./hooks";

interface NlTvPageProps {
  onClose: () => void;
}

export default function NlTvPage({ onClose }: NlTvPageProps) {
  const { t, i18n } = useTranslation();

  // Custom document headers for title & description
  useDocumentMeta("nav.nltv", "nltv.description");

  const {
    isPlaying,
    setIsPlaying,
    isMuted,
    setIsMuted,
    volume,
    setVolume,
    isVideoError,
    setIsVideoError,
    isRecording,
    recordErr,
    handleToggleRecording,
    handleVideoRefReady,
    handleVideoErrorState,
  } = useTvPlaybackState();

  const {
    broadcastMode,
    setBroadcastMode,
    countries,
    loadingCountries,
    channels,
    setChannels,
    loadingChannels,
    selectedCountry,
    setSelectedCountry,
    selectedChannel,
    setSelectedChannel,
    handlePickChannel,
    handleSelectCountry,
    handleSelectChannel,
  } = useTvNavigation({
    setIsPlaying,
    setIsVideoError,
  });

  const {
    isIndexing,
    isLoaded: isSearchIndexLoaded,
    initIndex,
    searchGlobal,
  } = useTvSearchIndex(countries);

  const {
    categories,
    activeCategory,
    setActiveCategory,
    categoryChannels,
    isLoadingCategory,
    currentEpg,
  } = useLiveTvCatalog(selectedChannel);
  const {
    stations: radioStations,
    activeStation,
    isLoadingRadio,
    isRadioPlaying,
    audioRef: radioAudioRef,
    playStation,
    toggleRadioPlay,
    setIsRadioPlaying,
  } = useRadioCatalog(selectedCountry?.code || "MA", broadcastMode === "radio");
  const { stremioChannels, isLoadingStremio } = useStremioLiveResolver(
    broadcastMode === "stremio"
  );

  const { isFullscreen, isPseudoFullscreen, containerRef, handleToggleFullscreen } =
    useTvFullscreen();

  const { handlePrevChannel, handleNextChannel } = useTvChannelZapping({
    selectedChannel,
    channels:
      broadcastMode === "stremio"
        ? stremioChannels
        : activeCategory !== "all"
          ? categoryChannels
          : channels,
    setSelectedChannel,
    setIsPlaying,
    setIsVideoError,
  });

  const tvRef = useRef({
    broadcastMode,
    setBroadcastMode,
    selectedCountry,
    selectedChannel,
    setSelectedChannel,
    activeCategory,
    setActiveCategory,
    categories,
    channels,
    categoryChannels,
    stremioChannels,
    countries,
    isPlaying,
    isMuted,
    volume,
    setIsPlaying,
    setIsMuted,
    setVolume,
    handleSelectCountry,
    handleSelectChannel,
    handlePrevChannel,
    handleNextChannel,
    searchGlobal,
    radioStations,
    activeStation,
    playStation,
    toggleRadioPlay,
  });
  tvRef.current = {
    broadcastMode,
    setBroadcastMode,
    selectedCountry,
    selectedChannel,
    setSelectedChannel,
    activeCategory,
    setActiveCategory,
    categories,
    channels,
    categoryChannels,
    stremioChannels,
    countries,
    isPlaying,
    isMuted,
    volume,
    setIsPlaying,
    setIsMuted,
    setVolume,
    handleSelectCountry,
    handleSelectChannel,
    handlePrevChannel,
    handleNextChannel,
    searchGlobal,
    radioStations,
    activeStation,
    playStation,
    toggleRadioPlay,
  };

  useEffect(() => {
    const readTvState = () => {
      const s = tvRef.current;
      return {
        broadcastMode: s.broadcastMode,
        country: s.selectedCountry?.code ?? null,
        channel: s.selectedChannel?.name ?? null,
        activeCategory: s.activeCategory,
        isPlaying: s.isPlaying,
        isMuted: s.isMuted,
        volume: s.volume,
        channelsCount:
          s.broadcastMode === "stremio"
            ? s.stremioChannels.length
            : s.activeCategory !== "all"
              ? s.categoryChannels.length
              : s.channels.length,
      };
    };

    const unregHandler = registerPageCommandHandler("tv", (command, params = {}) => {
      const cmd = (command || "").trim().toLowerCase();
      const s = tvRef.current;

      if (cmd === "read_state") return { ok: true, message: "Read NL TV state.", data: readTvState() };
      if (cmd === "set_mode") {
        const mode = String(params.mode || params.query || "").toLowerCase();
        if (mode === "iptv" || mode === "radio" || mode === "stremio") {
          s.setBroadcastMode(mode as typeof s.broadcastMode);
          return { ok: true, message: `Switched TV mode to ${mode}.`, data: { mode } };
        }
        return { ok: false, message: `Unknown broadcast mode "${mode}".` };
      }
      if (cmd === "select_country") {
        const q = String(params.country || params.code || params.query || "").trim().toLowerCase();
        const found = s.countries.find((c) => c.code.toLowerCase() === q || c.name.toLowerCase().includes(q));
        if (!found) return { ok: false, message: `No country matching "${q}".` };
        s.handleSelectCountry(found);
        return { ok: true, message: `Opened ${found.name} TV channels.`, data: { code: found.code, name: found.name } };
      }
      if (cmd === "select_channel") {
        const q = String(params.channel || params.query || "").trim().toLowerCase();
        const pool =
          s.broadcastMode === "stremio"
            ? s.stremioChannels
            : s.activeCategory !== "all"
              ? s.categoryChannels
              : s.channels;
        const found = pool.find((ch) => ch.name.toLowerCase().includes(q));
        if (!found) return { ok: false, message: `No channel matching "${q}" in current list.` };
        s.handleSelectChannel(found);
        return { ok: true, message: `Tuning to ${found.name}.`, data: { name: found.name } };
      }
      if (cmd === "next_channel") { s.handleNextChannel(); return { ok: true, message: "Next channel." }; }
      if (cmd === "prev_channel") { s.handlePrevChannel(); return { ok: true, message: "Previous channel." }; }
      if (cmd === "toggle_play") {
        if (s.broadcastMode === "radio") s.toggleRadioPlay();
        else s.setIsPlaying(!s.isPlaying);
        return { ok: true, message: "Toggled playback." };
      }
      if (cmd === "toggle_mute") { s.setIsMuted(!s.isMuted); return { ok: true, message: "Toggled mute." }; }
      if (cmd === "set_volume") {
        const v = Number(params.value ?? params.volume);
        if (Number.isFinite(v)) {
          s.setVolume(Math.max(0, Math.min(1, v)));
          return { ok: true, message: `Set TV volume to ${Math.round(Math.max(0, Math.min(1, v)) * 100)}%.` };
        }
      }
      if (cmd === "close_channel") { s.setSelectedChannel(null); s.setIsPlaying(false); return { ok: true, message: "Closed live channel." }; }
      return { ok: false, message: `Unsupported tv command "${cmd}".` };
    });

    const unregReader = registerPageStateReader("tv", readTvState);
    return () => {
      unregHandler();
      unregReader();
    };
  }, []);

  useTvKeyboardShortcuts({
    selectedChannel,
    selectedCountry,
    setSelectedChannel,
    setIsPlaying,
    setSelectedCountry,
    setChannels,
    onClose,
  });

  const handleCloseChannel = useCallback(() => {
    setSelectedChannel(null);
    setIsPlaying(false);
  }, [setSelectedChannel, setIsPlaying]);

  useEffect(() => {
    if (!selectedChannel) return;
    trackVaultActivity({
      domain: "cinema",
      tool: "tv",
      action: "watch_tv_channel",
      title: selectedChannel.name,
      itemId: selectedChannel.id,
      meta: {
        country: selectedChannel.country || selectedCountry?.code || null,
      },
    });
  }, [
    selectedChannel?.id,
    selectedChannel?.name,
    selectedChannel?.country,
    selectedCountry?.code,
  ]);

  useEffect(() => {
    if (!activeStation || !isRadioPlaying) return;
    trackVaultActivity({
      domain: "cinema",
      tool: "tv",
      action: "listen_tv_radio",
      title: activeStation.name,
      itemId: activeStation.stationuuid || activeStation.name,
      meta: {
        country: activeStation.countrycode || selectedCountry?.code || null,
      },
    });
  }, [
    activeStation?.stationuuid,
    activeStation?.name,
    activeStation?.countrycode,
    isRadioPlaying,
    selectedCountry?.code,
  ]);

  const handleCloseCountry = useCallback(() => {
    setSelectedCountry(null);
    setChannels([]);
  }, [setSelectedCountry, setChannels]);

  useBackToClose(Boolean(selectedChannel), handleCloseChannel, {
    priority: 25,
    layerId: "nl-tv-channel",
  });

  useBackToClose(Boolean(selectedCountry) && !selectedChannel, handleCloseCountry, {
    priority: 20,
    layerId: "nl-tv-country",
  });

  const { has: hasLibraryItem, toggle: toggleLibraryItem } = useUserLibrary();

  const pendingChannelIdRef = useRef<string | null>(null);

  const tryOpenTvDeepLinkTarget = useCallback(
    (target: PendingDeepLinkTarget) => {
      const pool = [...channels, ...categoryChannels, ...stremioChannels];
      const matched = pool.find((c) => c.id === target.itemId);
      if (matched) {
        pendingChannelIdRef.current = null;
        setBroadcastMode("tv");
        handleSelectChannel(matched);
        return;
      }
      const meta = target.metadata;
      const streamUrl = typeof meta?.url === "string" ? meta.url : "";
      if (streamUrl) {
        pendingChannelIdRef.current = null;
        setBroadcastMode("tv");
        handleSelectChannel({
          id: target.itemId,
          name:
            (typeof meta?.name === "string" && meta.name) ||
            target.title ||
            target.itemId,
          url: streamUrl,
          logo:
            (typeof meta?.logo === "string" && meta.logo) ||
            target.coverUrl ||
            undefined,
          country:
            typeof meta?.country === "string" ? meta.country : undefined,
        });
        return;
      }
      pendingChannelIdRef.current = target.itemId;
    },
    [channels, categoryChannels, stremioChannels, setBroadcastMode, handleSelectChannel],
  );

  useEffect(() => {
    const busTarget = consumePendingDeepLink("tv");
    if (busTarget?.itemId) {
      tryOpenTvDeepLinkTarget(busTarget);
      return;
    }
    const parsed = parseNlLocation();
    if (parsed.page === "tv" && parsed.itemId) {
      pendingChannelIdRef.current = parsed.itemId;
    }
  }, [tryOpenTvDeepLinkTarget]);

  useEffect(() => {
    return subscribeDeepLink((target) => {
      if (target.category !== "tv") return;
      consumePendingDeepLink("tv");
      tryOpenTvDeepLinkTarget(target);
    });
  }, [tryOpenTvDeepLinkTarget]);

  useEffect(() => {
    const targetId = pendingChannelIdRef.current;
    if (!targetId) return;
    const pool = [...channels, ...categoryChannels, ...stremioChannels];
    const matched = pool.find((c) => c.id === targetId);
    if (matched) {
      pendingChannelIdRef.current = null;
      handleSelectChannel(matched);
    }
  }, [channels, categoryChannels, stremioChannels, handleSelectChannel]);

  useEffect(() => {
    if (pendingChannelIdRef.current) return;
    syncCleanUrl({ page: "tv", itemId: selectedChannel?.id }, "replace");
  }, [selectedChannel]);

  const isPhoneViewport = useMediaQuery("(max-width: 639px)");

  // Idle timeout detector (Auto-hide overlay in 3 seconds of inactivty)
  const isIdle = useIdle(3000);
  const hideOverlays =
    isIdle &&
    selectedChannel &&
    isPlaying &&
    !isVideoError &&
    (!isPhoneViewport || isFullscreen);

  useTvMusic(Boolean(selectedChannel && isPlaying && !isVideoError));

  const isRtl = i18n.dir() === "rtl";
  const activeCategoryMeta = categories.find((c) => c.id === activeCategory);

  return (
    <div
      ref={containerRef}
      className={`nl-tv-root fixed inset-0 bg-black overflow-hidden flex flex-col font-sans transition-all duration-300 ${
        isPseudoFullscreen
          ? "w-screen h-[100dvh] z-[10500]"
          : "w-full h-[100dvh] sm:h-full z-[9999]"
      } ${hideOverlays ? "cursor-none" : "cursor-default"}`}
    >
      {/* 1. Canvas Static noise background */}
      <TvStatic active={!!selectedChannel} />

      {/* 3. Top navigation header dock (auto hides on idle) */}
      <AnimatePresence>
        {!hideOverlays && (
          <m.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.3 }}
            className="max-sm:relative max-sm:top-auto max-sm:inset-x-auto max-sm:shrink-0 max-sm:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-sm:pb-2 sm:absolute sm:top-0 sm:inset-x-0 p-3 sm:p-5 flex items-center justify-between gap-2 z-[40] pointer-events-none"
          >
            {/* Branding title & indicator */}
            <div className="nl-tv-badge shrink-0 flex items-center gap-2 sm:gap-3 bg-neutral-950/45 backdrop-blur-md border border-white/10 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-2xl pointer-events-auto">
              <Tv className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 shrink-0" />
              <div className="text-left">
                <h1 className="text-xs sm:text-sm font-black text-zinc-100 tracking-wide font-sans whitespace-nowrap">
                  NL TV
                </h1>
                {selectedChannel && (
                  <div className="hidden sm:flex items-center gap-1.5 mt-0.5">
                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping" />
                    <span className="text-[9px] font-bold text-red-500 tracking-wider uppercase font-mono">
                      Live Playback
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Broadcast Mode Switcher: Live TV | Live Radio | Stremio HD */}
            <div className="min-w-0 flex-1 flex justify-center overflow-x-auto no-scrollbar pointer-events-auto">
              <NlTvModeSwitcher
                mode={broadcastMode}
                onChangeMode={(nextMode) => {
                  setBroadcastMode(nextMode);
                  if (nextMode === "radio") {
                    setIsPlaying(false);
                  }
                }}
              />
            </div>

            {/* Close button with focus guidelines */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={onClose}
                role="button"
                aria-label={t("movies.close") || "Close"}
                tabIndex={0}
                className="nl-tv-close shrink-0 p-2.5 sm:p-3 bg-neutral-950/45 hover:bg-red-600/20 hover:border-red-600/40 border border-white/10 rounded-full text-zinc-400 hover:text-white transition duration-300 pointer-events-auto active:scale-95 cursor-pointer backdrop-blur-md"
              >
                <X size={18} />
              </button>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* 2. Live HLS Video Stream Player (desktop: fixed full-bleed; mobile: pinned 16:9 top stage) */}
      {selectedChannel && broadcastMode !== "radio" && (
        <TvPlayer
          url={selectedChannel.url}
          isPlaying={isPlaying}
          muted={isMuted}
          volume={volume}
          isFullscreen={isFullscreen}
          onVideoRefReady={handleVideoRefReady}
          onErrorState={handleVideoErrorState}
        />
      )}

      {/* Radio Broadcast Stage */}
      {broadcastMode === "radio" && (
        <div className="absolute inset-0 top-20 max-sm:top-[calc(env(safe-area-inset-top,0px)+120px)] bottom-10 z-30 flex items-center justify-center overflow-y-auto">
          <RadioLiveStage
            stations={radioStations}
            activeStation={activeStation}
            isPlaying={isRadioPlaying}
            isLoading={isLoadingRadio}
            onSelectStation={playStation}
            onTogglePlay={toggleRadioPlay}
            audioRef={radioAudioRef}
            onPlayingStateChange={setIsRadioPlaying}
          />
        </div>
      )}

      {/* 4. Left/Right Navigation Sidebar Column (Countries or Channels) */}
      <AnimatePresence>
        {!hideOverlays && broadcastMode !== "radio" && (
          <m.div
            initial={{ opacity: 0, x: isRtl ? 40 : -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: isRtl ? 40 : -40 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className={`absolute top-24 bottom-24 ${
              isRtl ? "right-5" : "left-5"
            } w-full max-w-[340px] z-30 flex flex-col p-2 pointer-events-none hidden sm:flex`}
          >
            {broadcastMode === "tv" && (
              <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-1 px-1 pointer-events-auto no-scrollbar">
                {categories.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer border ${
                        isActive
                          ? "bg-red-600/85 border-red-400/60 text-white shadow-md"
                          : "bg-neutral-950/65 border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {isRtl ? cat.labelAr : cat.label}
                    </button>
                  );
                })}
              </div>
            )}
            {broadcastMode === "stremio" ? (
              <ChannelGrid
                countryName="Stremio Live Addons"
                countryFlag="US"
                channels={stremioChannels}
                selectedChannelId={selectedChannel ? selectedChannel.id : null}
                onSelectChannel={handleSelectChannel}
                onBack={() => setBroadcastMode("tv")}
                isLoading={isLoadingStremio}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
                countries={countries}
                onPickCountry={handleSelectCountry}
              />
            ) : activeCategory !== "all" ? (
              <ChannelGrid
                countryName={
                  activeCategoryMeta
                    ? isRtl
                      ? activeCategoryMeta.labelAr
                      : activeCategoryMeta.label
                    : activeCategory
                }
                countryFlag="UN"
                channels={categoryChannels}
                selectedChannelId={selectedChannel ? selectedChannel.id : null}
                onSelectChannel={handleSelectChannel}
                onBack={() => setActiveCategory("all")}
                isLoading={isLoadingCategory}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
                countries={countries}
                onPickCountry={handleSelectCountry}
              />
            ) : !selectedCountry ? (
              <CountryGrid
                countries={countries}
                selectedCountryCode={null}
                onSelectCountry={handleSelectCountry}
                isLoading={loadingCountries}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
              />
            ) : (
              <ChannelGrid
                countryName={selectedCountry.name}
                countryFlag={selectedCountry.flag}
                channels={channels}
                selectedChannelId={selectedChannel ? selectedChannel.id : null}
                onSelectChannel={handleSelectChannel}
                onBack={() => {
                  setSelectedCountry(null);
                  setChannels([]);
                }}
                isLoading={loadingChannels}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
                countries={countries}
                onPickCountry={handleSelectCountry}
              />
            )}
          </m.div>
        )}
      </AnimatePresence>

      {/* Mobile-only responsive guide drawer below pinned 16:9 live feed */}
      <AnimatePresence>
        {!hideOverlays && broadcastMode !== "radio" && (
          <div className="max-sm:relative max-sm:flex-1 max-sm:min-h-0 max-sm:px-3 max-sm:pt-2 max-sm:pb-2 z-30 flex flex-col sm:hidden overflow-hidden pointer-events-none">
            {broadcastMode === "tv" && (
              <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1.5 pt-1 px-1 pointer-events-auto no-scrollbar">
                {categories.map((cat) => {
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategory(cat.id)}
                      className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer border ${
                        isActive
                          ? "bg-red-600/85 border-red-400/60 text-white shadow-md"
                          : "bg-neutral-950/65 border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {isRtl ? cat.labelAr : cat.label}
                    </button>
                  );
                })}
              </div>
            )}
            {broadcastMode === "stremio" ? (
              <ChannelGrid
                countryName="Stremio Live Addons"
                countryFlag="US"
                channels={stremioChannels}
                selectedChannelId={selectedChannel ? selectedChannel.id : null}
                onSelectChannel={handleSelectChannel}
                onBack={() => setBroadcastMode("tv")}
                isLoading={isLoadingStremio}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
                countries={countries}
                onPickCountry={handleSelectCountry}
              />
            ) : activeCategory !== "all" ? (
              <ChannelGrid
                countryName={
                  activeCategoryMeta
                    ? isRtl
                      ? activeCategoryMeta.labelAr
                      : activeCategoryMeta.label
                    : activeCategory
                }
                countryFlag="UN"
                channels={categoryChannels}
                selectedChannelId={selectedChannel ? selectedChannel.id : null}
                onSelectChannel={handleSelectChannel}
                onBack={() => setActiveCategory("all")}
                isLoading={isLoadingCategory}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
                countries={countries}
                onPickCountry={handleSelectCountry}
              />
            ) : !selectedCountry ? (
              <CountryGrid
                countries={countries}
                selectedCountryCode={null}
                onSelectCountry={handleSelectCountry}
                isLoading={loadingCountries}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
              />
            ) : (
              <ChannelGrid
                countryName={selectedCountry.name}
                countryFlag={selectedCountry.flag}
                channels={channels}
                selectedChannelId={selectedChannel ? selectedChannel.id : null}
                onSelectChannel={handleSelectChannel}
                onBack={() => {
                  setSelectedCountry(null);
                  setChannels([]);
                }}
                isLoading={loadingChannels}
                isSearchIndexLoaded={isSearchIndexLoaded}
                isIndexing={isIndexing}
                onInitSearchIndex={initIndex}
                onSearchGlobal={searchGlobal}
                onPickChannel={handlePickChannel}
                countries={countries}
                onPickCountry={handleSelectCountry}
              />
            )}
          </div>
        )}
      </AnimatePresence>

      {/* 5. Center display notice if no channel is active (desktop only on initial browse so mobile guide is unobstructed) */}
      {!selectedChannel && broadcastMode !== "radio" && (
        <div className="hidden sm:flex absolute inset-0 flex-col items-center justify-center pointer-events-none z-10 px-6">
          <div className="nl-tv-empty-card bg-neutral-950/65 backdrop-blur-md border border-white/5 p-8 rounded-3xl max-w-sm text-center shadow-2xl">
            <Tv className="w-16 h-16 text-zinc-650 mx-auto mb-4 animate-pulse" />
            <h2 className="text-xl font-bold text-zinc-100 mb-2">
              {t("nltv.title") || "NL TV"}
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed mb-4">
              {t("nltv.description") ||
                "Choose a country and channel to begin live international television playback."}
            </p>
            <div className="flex items-center gap-2 justify-center text-[10px] text-zinc-500 font-mono">
              <HelpCircle size={12} />
              <span>
                {t("nltv.publicNotice") ||
                  "Streams are from public sources via iptv-org."}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 6. Live floating Recorder error log toasts */}
      <AnimatePresence>
        {!hideOverlays && recordErr && (
          <m.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 15 }}
            className="absolute bottom-28 left-1/2 -translate-x-1/2 bg-red-600/90 text-white rounded-xl px-5 py-3 shadow-xl z-50 text-xs text-center border border-red-500/35 backdrop-blur-md max-w-sm pointer-events-auto"
          >
            <p className="font-semibold">{recordErr}</p>
          </m.div>
        )}
      </AnimatePresence>

      {/* 7. Bottom glass controls bar + EPG Ribbon (auto hides on idle) */}
      <AnimatePresence>
        {!hideOverlays && selectedChannel && broadcastMode !== "radio" && (
          <m.div
            data-mobile-bottom-bar="true"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ duration: 0.3 }}
            className="max-sm:relative max-sm:bottom-auto max-sm:inset-x-auto max-sm:shrink-0 max-sm:pt-1 max-sm:pb-[calc(env(safe-area-inset-bottom,0px)+8px)] sm:absolute sm:bottom-5 sm:inset-x-0 z-40 pointer-events-none"
          >
            <EpgProgramRibbon epg={currentEpg} program={currentEpg} />
            <TvControls
              channelName={selectedChannel.name}
              countryFlag={selectedCountry ? selectedCountry.flag : "US"}
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying(!isPlaying)}
              isMuted={isMuted}
              onToggleMute={() => setIsMuted(!isMuted)}
              volume={volume}
              onVolumeChange={(v) => {
                setVolume(v);
                setIsMuted(v === 0);
              }}
              onNextChannel={handleNextChannel}
              onPrevChannel={handlePrevChannel}
              isFullscreen={isFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
              isRecording={isRecording}
              onToggleRecording={handleToggleRecording}
              recordingSupported={true}
              isFavorite={hasLibraryItem("tv", selectedChannel.id)}
              onToggleFavorite={() => {
                void toggleLibraryItem({
                  category: "tv",
                  item_id: selectedChannel.id,
                  title: selectedChannel.name,
                  subtitle: selectedCountry?.name || selectedChannel.country || "Live TV",
                  cover_url: selectedChannel.logo,
                  route_url: buildNlUrl({ page: "tv", itemId: selectedChannel.id }),
                  metadata: {
                    id: selectedChannel.id,
                    name: selectedChannel.name,
                    url: selectedChannel.url,
                    logo: selectedChannel.logo || "",
                    country: selectedCountry?.code || selectedChannel.country || "",
                  },
                });
              }}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

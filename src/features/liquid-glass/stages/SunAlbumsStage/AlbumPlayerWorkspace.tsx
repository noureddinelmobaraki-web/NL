/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * src/features/liquid-glass/stages/SunAlbumsStage/AlbumPlayerWorkspace.tsx
 *
 * Selected Album detail workspace: wobbling droplet cover, HLS audio streaming,
 * verified YouTube background video, track tubes, expanded player card, and synced lyrics.
 */

import React, { useRef } from 'react';
import { Bookmark, BookmarkCheck, Pause, Play } from 'lucide-react';
import { useIsPhone, useIsTouch } from '../../../../hooks/useMediaQuery';
import { isLowEndDevice, prefersReducedMotion } from '../../../../utils/perf';
import { buildNlUrl } from '../../../../utils/nlRouter';
import { useUserLibrary } from '../../../account/useUserLibrary';
import type { LiquidGlassAlbum } from '../../albumsData';
import { ExpandedTrackPlayerCard } from './ExpandedTrackPlayerCard';
import { formatTrackTime } from './fisheyeMeshMath';
import { LyricsCapsuleStage, LyricsExpressiveIcon } from './LyricsCapsuleStage';
import { useAlbumAudioPlayer } from './useAlbumAudioPlayer';
import { usePlayerWorkspaceControls } from './usePlayerWorkspaceControls';

export interface AlbumPlayerWorkspaceProps {
  album: LiquidGlassAlbum;
  viewportWidth: number;
  viewportHeight: number;
  externalMuted: boolean;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  onToggleMute: () => void;
  onAudioActiveChange?: (active: boolean) => void;
  onBack: () => void;
}

export const AlbumPlayerWorkspace: React.FC<AlbumPlayerWorkspaceProps> = ({
  album,
  viewportWidth,
  viewportHeight,
  externalMuted,
  audioRef,
  onToggleMute,
  onAudioActiveChange,
  onBack,
}) => {
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const lowPower = isLowEndDevice() || prefersReducedMotion() || isPhone;
  const { has: hasLibraryItem, toggle: toggleLibraryItem } = useUserLibrary();
  const isAlbumSaved = hasLibraryItem('albums', album.id);

  const seekBarRef = useRef<HTMLDivElement | null>(null);
  const ascendedCoverRef = useRef<HTMLDivElement | null>(null);

  const {
    activeTrack,
    setActiveTrack,
    isPlayerExpanded,
    setIsPlayerExpanded,
    isPlaying,
    isBuffering,
    currentTime,
    setCurrentTime,
    duration,
    ytBgEnabled,
    setYtBgEnabled,
    ytVideoVerifiedPlaying,
    ytVideoFailed,
    ytIframeRef,
    activeYoutubeVideoId,
    handleYtIframeLoad,
    lyricsData,
    lyricsLoading,
    lyricsWindowOpen,
    setLyricsWindowOpen,
    lyricLines,
    activeLyricIndex,
    lineKaraokeRatio,
    isScrubbingRef,
  } = useAlbumAudioPlayer({
    album,
    externalMuted,
    lowPower,
    audioRef,
    ascendedCoverRef,
    onAudioActiveChange,
  });

  const {
    playerDragOffset,
    setPlayerDragOffset,
    isDraggingPlayer,
    toggleAudioPlayPause,
    handleRestartTrack,
    handleStepTrack,
    handlePlayerCardPointerDown,
    handlePlayerCardPointerMove,
    handlePlayerCardPointerUp,
    seekAudioClientX,
  } = usePlayerWorkspaceControls({
    album,
    activeTrack,
    setActiveTrack,
    audioRef,
    seekBarRef,
    duration,
    setCurrentTime,
    isPhone,
    viewportWidth,
    viewportHeight,
  });

  const progressPercent =
    duration > 0 ? Math.min(Math.max((currentTime / duration) * 100, 0), 100) : 0;
  const originParam =
    typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';

  return (
    <>
      {activeTrack && (
        <div className="lg-yt-bg-stage" aria-hidden="true">
          <div
            className={`lg-yt-bg-stage__album-fallback${
              !lowPower && ytBgEnabled && ytVideoVerifiedPlaying && !ytVideoFailed
                ? ' lg-yt-bg-stage__album-fallback--dimmed'
                : ''
            }`}
            style={{ backgroundImage: `url("${album.coverUrl}")` }}
          />
          {!lowPower && ytBgEnabled && activeYoutubeVideoId && !ytVideoFailed && (
            <div
              className={`lg-yt-bg-stage__frame-wrap${
                ytVideoVerifiedPlaying ? ' lg-yt-bg-stage__frame-wrap--playing' : ''
              }`}
            >
              <iframe
                ref={ytIframeRef}
                key={`${album.id}_${activeTrack.num}_${activeYoutubeVideoId}`}
                className="lg-yt-bg-stage__iframe"
                src={`https://www.youtube-nocookie.com/embed/${activeYoutubeVideoId}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&playsinline=1&rel=0&loop=1&playlist=${activeYoutubeVideoId}&enablejsapi=1&origin=${originParam}`}
                title=""
                allow="autoplay; encrypted-media"
                referrerPolicy="strict-origin-when-cross-origin"
                tabIndex={-1}
                onLoad={handleYtIframeLoad}
              />
            </div>
          )}
          <div className="lg-yt-bg-stage__vignette" />
        </div>
      )}

      <div
        className={`lg-album-detail-workspace${
          lyricsWindowOpen && activeTrack ? ' lg-album-detail-workspace--with-lyrics' : ''
        }`}
        onClick={(e) => {
          if (isTouch) return;
          const target = e.target as HTMLElement;
          if (target.closest('.lg-album-player-column,.lg-ios26-lyrics-stage,button')) return;
          onBack();
        }}
      >
        <div className="lg-album-player-column" onClick={(e) => e.stopPropagation()}>
          <header className="lg-ascended-album-hero">
            <div
              ref={ascendedCoverRef}
              className="lg-ascended-album-cover lg-ascended-album-cover--sun-bubble"
            >
              <img
                src={album.coverUrl}
                alt={album.title}
                className="lg-ascended-album-cover__img"
                decoding="async"
                draggable={false}
              />
              <span className="lg-main-glass__caustic lg-main-glass__caustic--sun" aria-hidden="true" />
              <span className="lg-main-glass__rim lg-main-glass__rim--sun" aria-hidden="true" />
              <span className="lg-main-glass__sheen" aria-hidden="true" />
            </div>

            <div className="lg-ascended-album-meta">
              <h1 className="lg-ascended-album-title">{album.title}</h1>
              <p className="lg-ascended-album-artist">
                {album.artist} • {album.tracks.length} Songs
              </p>
              <button
                type="button"
                data-compact-touch="true"
                onClick={() => {
                  void toggleLibraryItem({
                    category: 'albums',
                    item_id: album.id,
                    title: album.title,
                    subtitle: album.artist,
                    cover_url: album.coverUrl,
                    route_url: buildNlUrl({
                      page: 'liquidGlass',
                      liquidGlassMode: 'sun',
                      itemId: album.id,
                    }),
                    metadata: {
                      id: album.id,
                      title: album.title,
                      artist: album.artist,
                      coverUrl: album.coverUrl,
                    },
                  });
                }}
                aria-pressed={isAlbumSaved}
                aria-label={isAlbumSaved ? 'Saved to Library' : 'Save Album'}
                className={`mt-2.5 inline-flex items-center min-h-[44px] sm:min-h-0 gap-1.5 px-3 py-1 rounded-full text-xs font-bold border backdrop-blur-md transition cursor-pointer ${
                  isAlbumSaved
                    ? 'bg-amber-400/25 border-amber-300/60 text-amber-200'
                    : 'bg-white/10 hover:bg-white/20 border-white/20 text-white/85'
                }`}
              >
                {isAlbumSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                <span>{isAlbumSaved ? 'Saved' : 'Save Album'}</span>
              </button>
            </div>
          </header>

          <div className="lg-track-tubes-list" role="list" aria-label={`أغاني ألبوم ${album.title}`}>
            {album.tracks.map((track, idx) => {
              const isSelectedTrack = activeTrack?.num === track.num;
              const isExpandedCard = isSelectedTrack && isPlayerExpanded;
              const trackNumFormatted = String(track.num).padStart(2, '0');
              const hasLyricsReady =
                isSelectedTrack && Boolean(lyricsData && lyricsData.lines.length > 0);

              return (
                <div
                  key={track.num}
                  role="listitem"
                  className={`lg-track-tube${isSelectedTrack ? ' lg-track-tube--current' : ''}${
                    isExpandedCard ? ' lg-track-tube--expanded-player' : ''
                  }${isExpandedCard && isDraggingPlayer ? ' lg-track-tube--dragging-player' : ''}`}
                  style={
                    {
                      '--tube-delay': `${Math.min(idx * 20, 300)}ms`,
                      transform: isExpandedCard
                        ? `translate3d(${playerDragOffset.x.toFixed(1)}px, ${playerDragOffset.y.toFixed(1)}px, 0)`
                        : undefined,
                      zIndex: isExpandedCard ? 60 : undefined,
                    } as React.CSSProperties
                  }
                  onPointerDown={isExpandedCard ? handlePlayerCardPointerDown : undefined}
                  onPointerMove={isExpandedCard ? handlePlayerCardPointerMove : undefined}
                  onPointerUp={isExpandedCard ? handlePlayerCardPointerUp : undefined}
                  onPointerCancel={isExpandedCard ? handlePlayerCardPointerUp : undefined}
                  onClick={() => {
                    if (isExpandedCard) return;
                    if (activeTrack?.num === track.num) {
                      setIsPlayerExpanded(true);
                      const a = audioRef.current;
                      if (a) {
                        if (a.paused || a.ended) void a.play().catch(() => {});
                        else a.pause();
                      }
                    } else {
                      setActiveTrack(track);
                      setIsPlayerExpanded(true);
                      setPlayerDragOffset({ x: 0, y: 0 });
                    }
                  }}
                >
                  <span className="lg-orb-capsule-caustic" aria-hidden="true" />
                  <span className="lg-orb-capsule-sheen" aria-hidden="true" />

                  {!isExpandedCard && (
                    <div className="lg-track-tube__header">
                      {isSelectedTrack ? (
                        <button
                          type="button"
                          className="lg-tube-play-btn"
                          onClick={toggleAudioPlayPause}
                          aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                        >
                          {isBuffering ? (
                            <span className="lg-tube-mini-spinner" aria-hidden="true" />
                          ) : isPlaying ? (
                            <Pause size={15} fill="currentColor" />
                          ) : (
                            <Play size={15} fill="currentColor" />
                          )}
                        </button>
                      ) : (
                        <span className="lg-track-tube__num">
                          <span className="lg-track-tube__num-glyph">{trackNumFormatted}</span>
                        </span>
                      )}

                      <div className="lg-track-tube__title-wrap">
                        {isSelectedTrack && (
                          <span className="lg-track-tube__num lg-track-tube__num--inline">
                            <span className="lg-track-tube__num-glyph">{trackNumFormatted}</span>
                          </span>
                        )}
                        <span className="lg-track-tube__title">{track.title}</span>
                      </div>

                      {isSelectedTrack && (
                        <div className="lg-track-tube__actions" onClick={(e) => e.stopPropagation()}>
                          <span className="lg-tube-time-readout">
                            {formatTrackTime(currentTime)} / {formatTrackTime(duration)}
                          </span>

                          <button
                            type="button"
                            className={`lg-tube-lyrics-btn${
                              lyricsWindowOpen ? ' lg-tube-lyrics-btn--active' : ''
                            }${hasLyricsReady ? ' lg-tube-lyrics-btn--ready' : ''}`}
                            onClick={() => setLyricsWindowOpen((open) => !open)}
                            title="عرض الكلمات المتزامنة"
                            aria-label="نافذة الكلمات المتزامنة"
                            aria-pressed={lyricsWindowOpen}
                          >
                            <LyricsExpressiveIcon />
                            {lyricsLoading && (
                              <span className="lg-tube-lyrics-dot" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {isExpandedCard && (
                    <ExpandedTrackPlayerCard
                      album={album}
                      track={track}
                      isPlaying={isPlaying}
                      isBuffering={isBuffering}
                      currentTime={currentTime}
                      duration={duration}
                      progressPercent={progressPercent}
                      externalMuted={externalMuted}
                      lowPower={lowPower}
                      ytBgEnabled={ytBgEnabled}
                      lyricsWindowOpen={lyricsWindowOpen}
                      hasLyricsReady={hasLyricsReady}
                      lyricsLoading={lyricsLoading}
                      playerDragOffset={playerDragOffset}
                      seekBarRef={seekBarRef}
                      isScrubbingRef={isScrubbingRef}
                      onResetDragOffset={() => setPlayerDragOffset({ x: 0, y: 0 })}
                      onToggleYtBg={() => setYtBgEnabled((v) => !v)}
                      onToggleLyricsWindow={() => setLyricsWindowOpen((open) => !open)}
                      onCollapsePlayer={(e) => {
                        e.stopPropagation();
                        setIsPlayerExpanded(false);
                        setPlayerDragOffset({ x: 0, y: 0 });
                      }}
                      onSeekAudioClientX={seekAudioClientX}
                      onRestartTrack={handleRestartTrack}
                      onPrevTrack={(e) => handleStepTrack(-1, e)}
                      onTogglePlayPause={toggleAudioPlayPause}
                      onNextTrack={(e) => handleStepTrack(1, e)}
                      onToggleMute={onToggleMute}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {lyricsWindowOpen && activeTrack && (
          <LyricsCapsuleStage
            album={album}
            track={activeTrack}
            lyricsLoading={lyricsLoading}
            hasLines={lyricLines.length > 0}
            activeLyricIndex={activeLyricIndex}
            currentPrimaryLyric={lyricLines[activeLyricIndex]?.text ?? ''}
            currentSecondaryLyric={lyricLines[activeLyricIndex + 1]?.text ?? ''}
            lineKaraokeRatio={lineKaraokeRatio}
            onClose={() => setLyricsWindowOpen(false)}
          />
        )}
      </div>
    </>
  );
};

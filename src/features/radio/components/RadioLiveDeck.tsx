/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import React, { useEffect, useState } from 'react';
import {
  Loader2,
  Music2,
  Pause,
  Pin,
  PinOff,
  Play,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Square,
  Star,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getCountryFlagUrl,
  searchRadioLyrics,
} from '../services/radioBrowserService';
import type { RadioLyricsMatch, RadioStation } from '../types/radio.types';

export interface RadioLiveDeckProps {
  station: RadioStation | null;
  isPlaying: boolean;
  isBuffering: boolean;
  error: string | null;
  volume: number;
  isMuted: boolean;
  sleepRemainingSec: number;
  isFavorited: boolean;
  isPinnedToProfile: boolean;
  canSwitchStation: boolean;
  onTogglePlay: () => void;
  onStop: () => void;
  onNext: () => void;
  onPrev: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleFavorite: (station: RadioStation) => void;
  onTogglePinToProfile: (station: RadioStation) => void;
  onLyricsModalOpenChange?: (open: boolean) => void;
}

function formatCountdown(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const RadioLiveDeck: React.FC<RadioLiveDeckProps> = ({
  station,
  isPlaying,
  isBuffering,
  error,
  volume,
  isMuted,
  sleepRemainingSec,
  isFavorited,
  isPinnedToProfile,
  canSwitchStation,
  onTogglePlay,
  onStop,
  onNext,
  onPrev,
  onVolumeChange,
  onToggleMute,
  onToggleFavorite,
  onTogglePinToProfile,
  onLyricsModalOpenChange,
}) => {
  const [faviconFailed, setFaviconFailed] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsQuery, setLyricsQuery] = useState('');
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsResults, setLyricsResults] = useState<RadioLyricsMatch[]>([]);
  const [selectedLyrics, setSelectedLyrics] = useState<RadioLyricsMatch | null>(null);
  const [lyricsSearched, setLyricsSearched] = useState(false);

  useEffect(() => {
    setFaviconFailed(false);
  }, [station?.stationuuid, station?.favicon]);

  useEffect(() => {
    onLyricsModalOpenChange?.(lyricsOpen);
  }, [lyricsOpen, onLyricsModalOpenChange]);

  useEffect(() => {
    if (!lyricsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setLyricsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lyricsOpen]);

  const handleLyricsSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = lyricsQuery.trim();
    if (!q) return;
    setLyricsLoading(true);
    setLyricsSearched(true);
    setSelectedLyrics(null);
    const hits = await searchRadioLyrics(q);
    setLyricsResults(hits);
    if (hits[0]) setSelectedLyrics(hits[0]);
    setLyricsLoading(false);
  };

  if (!station) {
    return (
      <section className="rounded-3xl bg-slate-900/55 border border-white/14 p-6 sm:p-8 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mb-3">
          <Radio className="w-7 h-7 text-sky-300" />
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-white">
          اختر محطة إذاعية لبدء البث المباشر
        </h2>
        <p className="text-sm text-slate-300/80 mt-1">
          يستمر التشغيل في الخلفية والجزيرة الديناميكية حتى بعد إغلاق صفحة الراديو.
        </p>
      </section>
    );
  }

  const flagUrl = getCountryFlagUrl(station.countryCode);
  const showFavicon = Boolean(station.favicon) && !faviconFailed;
  const metaLine = [
    station.country || station.countryCode || 'Global',
    `${station.codec || 'MP3'} · ${station.bitrate || 128} kbps`,
    station.language ? station.language.split(',')[0] : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <section
        className="relative overflow-hidden rounded-3xl bg-slate-950/60 border border-white/16 p-5 sm:p-7 shadow-[0_24px_60px_rgba(2,6,23,0.55)]"
        aria-label="مشغّل البث المباشر"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Station Identity */}
          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-sky-500/25 via-slate-800/90 to-indigo-950/90 border border-white/16 flex items-center justify-center overflow-hidden shrink-0">
              {showFavicon ? (
                <img
                  src={station.favicon}
                  alt={station.name}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() => setFaviconFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Radio className="w-9 h-9 text-sky-300" aria-hidden="true" />
              )}
              {flagUrl && (
                <img
                  src={flagUrl}
                  alt={station.countryCode}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="absolute bottom-1.5 left-1.5 w-6 h-4 rounded object-cover border border-white/30 shadow"
                />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-3 flex-wrap">
                {isPlaying && !isBuffering ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    بث مباشر الآن
                  </span>
                ) : isBuffering ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    جاري الاتصال بالبث...
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-slate-300/75">
                    متوقف مؤقتاً
                  </span>
                )}

                <div
                  className={`nl-radio-bars ${isPlaying && !isBuffering ? 'is-live' : ''}`}
                  aria-hidden="true"
                >
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>

                {sleepRemainingSec > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 tabular-nums">
                    <Timer className="w-3.5 h-3.5" />
                    {formatCountdown(sleepRemainingSec)}
                  </span>
                )}
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold text-white truncate leading-tight">
                {station.name}
              </h2>

              <p className="text-xs sm:text-sm text-slate-300/85 truncate tabular-nums">
                {metaLine}
              </p>

              {error && (
                <p className="text-xs font-medium text-rose-300 mt-1">{error}</p>
              )}
            </div>
          </div>

          {/* Transport, Volume & Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
            {/* Transport Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrev}
                disabled={!canSwitchStation}
                aria-label="المحطة السابقة"
                className="w-10 h-10 max-sm:w-11 max-sm:h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/16 flex items-center justify-center transition cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل المحطة'}
                className="w-12 h-12 rounded-full bg-sky-400 hover:bg-sky-300 text-slate-950 flex items-center justify-center shadow-[0_0_24px_rgba(56,189,248,0.4)] transition cursor-pointer"
              >
                {isBuffering ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={!canSwitchStation}
                aria-label="المحطة التالية"
                className="w-10 h-10 max-sm:w-11 max-sm:h-11 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 border border-white/16 flex items-center justify-center transition cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onStop}
                aria-label="إيقاف البث"
                className="w-10 h-10 max-sm:w-11 max-sm:h-11 rounded-full bg-white/8 hover:bg-rose-500/25 border border-white/14 flex items-center justify-center transition cursor-pointer text-slate-200 hover:text-rose-200"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            </div>

            {/* Volume */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/8 border border-white/12">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                className="text-slate-200 hover:text-white cursor-pointer max-sm:w-11 max-sm:h-11 max-sm:flex max-sm:items-center max-sm:justify-center max-sm:-ms-2"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-300" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-300" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="مستوى صوت الراديو"
                className="w-24 max-sm:flex-1 max-sm:min-h-[44px] accent-sky-400 cursor-pointer"
              />
            </div>

            {/* Favorite, Showcase Pin & LRCLIB Lyrics */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onToggleFavorite(station)}
                aria-label={isFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                className={`h-10 max-sm:h-11 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isFavorited
                    ? 'bg-amber-400/20 border-amber-300/50 text-amber-200'
                    : 'bg-white/10 hover:bg-white/18 border-white/16 text-white'
                }`}
              >
                <Star className={`w-4 h-4 ${isFavorited ? 'fill-current' : ''}`} />
                {isFavorited ? 'في المفضلة' : 'مفضلة'}
              </button>

              {isFavorited && (
                <button
                  type="button"
                  onClick={() => onTogglePinToProfile(station)}
                  aria-label={isPinnedToProfile ? 'إزالة التثبيت من البروفايل' : 'تثبيت في البروفايل'}
                  className={`h-10 max-sm:h-11 max-sm:min-w-[44px] max-sm:justify-center px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    isPinnedToProfile
                      ? 'bg-sky-400/20 border-sky-300/50 text-sky-200'
                      : 'bg-white/10 hover:bg-white/18 border-white/16 text-white/90'
                  }`}
                >
                  {isPinnedToProfile ? (
                    <PinOff className="w-4 h-4" />
                  ) : (
                    <Pin className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {isPinnedToProfile ? 'مثبّت' : 'تثبيت'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setLyricsOpen(true);
                  if (!lyricsQuery && station.name) {
                    setLyricsQuery('');
                  }
                }}
                className="h-10 max-sm:h-11 px-3.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/16 text-xs font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Music2 className="w-4 h-4 text-sky-300" />
                ابحث عن الكلمات (LRCLIB)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick LRCLIB Lyrics Modal */}
      {lyricsOpen && (
        <div
          className="fixed inset-0 z-[10090] bg-slate-950/75 nl-radio-lyrics-backdrop flex items-center justify-center p-4 max-sm:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-sm:pb-[max(16px,env(safe-area-inset-bottom,0px))]"
          dir="rtl"
          onClick={() => setLyricsOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] max-sm:max-h-[82dvh] rounded-3xl bg-slate-900/95 border border-white/18 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/12 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Music2 className="w-5 h-5 text-sky-300" />
                <h3 className="text-base font-bold text-white">
                  البحث السريع عن كلمات الأغنية (LRCLIB)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setLyricsOpen(false)}
                aria-label="إغلاق نافذة الكلمات"
                className="w-8 h-8 max-sm:w-11 max-sm:h-11 shrink-0 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleLyricsSearch(e)}
              className="p-4 border-b border-white/10 flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lyricsQuery}
                  onChange={(e) => setLyricsQuery(e.target.value)}
                  placeholder="اكتب اسم الأغنية أو الفنان الذي تسمعه الآن..."
                  autoFocus
                  className="w-full h-11 pr-10 pl-3 rounded-xl bg-white/8 border border-white/16 text-base sm:text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
              </div>
              <button
                type="submit"
                disabled={lyricsLoading || !lyricsQuery.trim()}
                className="px-5 h-11 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-bold text-sm transition cursor-pointer"
              >
                {lyricsLoading ? 'جاري البحث...' : 'بحث'}
              </button>
            </form>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {lyricsResults.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {lyricsResults.map((match) => {
                    const active = selectedLyrics?.id === match.id;
                    return (
                      <button
                        key={match.id}
                        type="button"
                        onClick={() => setSelectedLyrics(match)}
                        className={`shrink-0 px-3 py-1.5 max-sm:min-h-[44px] max-sm:inline-flex max-sm:items-center rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-sky-400/20 border-sky-300/60 text-sky-200'
                            : 'bg-white/8 border-white/14 text-slate-200 hover:bg-white/14'
                        }`}
                      >
                        {match.trackName} — {match.artistName}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedLyrics ? (
                <div className="space-y-3">
                  <div>
                    <h4 className="text-lg font-bold text-white">
                      {selectedLyrics.trackName}
                    </h4>
                    <p className="text-xs text-slate-300/80">
                      {selectedLyrics.artistName}
                      {selectedLyrics.albumName ? ` · ${selectedLyrics.albumName}` : ''}
                    </p>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-100/90 bg-white/5 border border-white/10 rounded-2xl p-4">
                    {(
                      selectedLyrics.plainLyrics ||
                      selectedLyrics.syncedLyrics?.replace(/\[\d{2,}:\d{2}(?:\.\d{2,3})?\]/g, '') ||
                      ''
                    ).trim()}
                  </pre>
                </div>
              ) : lyricsSearched && !lyricsLoading ? (
                <p className="text-center text-sm text-slate-300/75 py-8">
                  لم يتم العثور على كلمات مطابقة في LRCLIB. جرّب كتابة الاسم بالإنجليزية أو مع اسم المغني.
                </p>
              ) : (
                <p className="text-center text-sm text-slate-300/70 py-8">
                  أدخل اسم الأغنية أو الفنان أعلاه للبحث الفوري في أرشيف LRCLIB المجاني.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

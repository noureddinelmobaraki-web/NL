/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { Play, Pause, Volume2, VolumeX, SkipBack, SkipForward, Maximize2, Minimize2, Circle, Square, Bookmark, BookmarkCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CountryFlagGlassIcon } from "../shared/icons";

interface TvControlsProps {
  channelName: string;
  countryFlag: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  volume: number;
  onVolumeChange: (val: number) => void;
  onNextChannel: () => void;
  onPrevChannel: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  isRecording: boolean;
  onToggleRecording: () => void;
  recordingSupported: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

export function TvControls({
  channelName,
  countryFlag,
  isPlaying,
  onTogglePlay,
  isMuted,
  onToggleMute,
  volume,
  onVolumeChange,
  onNextChannel,
  onPrevChannel,
  isFullscreen,
  onToggleFullscreen,
  isRecording,
  onToggleRecording,
  recordingSupported,
  isFavorite = false,
  onToggleFavorite,
}: TvControlsProps) {
  const { t } = useTranslation();

  return (
    <div className="w-full max-w-xl mx-auto px-3 sm:px-4 pointer-events-auto">
      <div className="nl-tv-controls-bar bg-neutral-950/75 backdrop-blur-md border border-white/10 rounded-2xl px-3.5 py-2.5 sm:px-5 sm:py-4 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-4 transition-all duration-300">
        
        {/* Flag and Channel Name */}
        <div className="flex items-center gap-3 w-full sm:w-auto overflow-hidden">
          <CountryFlagGlassIcon code={countryFlag} size={22} />
          <div className="flex-1 overflow-hidden">
            <h4 className="text-sm font-semibold text-zinc-100 truncate tracking-wide max-w-[180px] sm:max-w-[130px] md:max-w-[170px]">
              {channelName}
            </h4>
            <p className="text-[10px] text-zinc-400 font-medium tracking-wider uppercase font-mono">
              Live Stream
            </p>
          </div>
        </div>

        {/* Media Buttons: SkipBack, Play/Pause, SkipForward */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={onPrevChannel}
            aria-label={t("nltv.prevChannel") || "Previous Channel"}
            title={t("nltv.prevChannel") || "Previous Channel"}
            className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg active:scale-90 transition cursor-pointer"
          >
            <SkipBack size={18} />
          </button>

          <button
            onClick={onTogglePlay}
            aria-label={isPlaying ? t("nav.pause") || "Pause" : t("movies.play") || "Play"}
            className="p-3 bg-red-600 text-white hover:bg-red-500 rounded-full shadow-lg active:scale-95 hover:shadow-red-900/40 hover:shadow-xl transition cursor-pointer flex items-center justify-center min-w-[44px] min-h-[44px] w-11 h-11"
            title={isPlaying ? t("nav.pause") : t("movies.play")}
          >
            {isPlaying ? <Pause size={18} className="fill-white" /> : <Play size={18} className="fill-white translate-x-[1px]" />}
          </button>

          <button
            onClick={onNextChannel}
            aria-label={t("nltv.nextChannel") || "Next Channel"}
            title={t("nltv.nextChannel") || "Next Channel"}
            className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg active:scale-90 transition cursor-pointer"
          >
            <SkipForward size={18} />
          </button>
        </div>

        {/* Control Features: Volume, Record, Fullscreen */}
        <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto justify-center sm:justify-end">
          
          {/* Volume Group */}
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleMute}
              aria-label={isMuted || volume === 0 ? "Unmute" : "Mute"}
              className="p-1.5 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white rounded-lg active:scale-95 transition cursor-pointer"
            >
              {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <div className="hidden sm:flex relative items-center w-16 min-h-[44px]">
              <div className="pointer-events-none w-full h-1 bg-zinc-800 rounded-lg" />
              <input
                type="range"
                aria-label="Volume"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="absolute inset-0 w-full min-h-[44px] bg-transparent appearance-none cursor-pointer accent-red-500"
              />
            </div>
          </div>

          {/* Record Control */}
          {recordingSupported && (
            <button
              type="button"
              onClick={onToggleRecording}
              aria-pressed={isRecording}
              aria-label={isRecording ? t("nltv.recording") || "Recording..." : t("nltv.record") || "Record"}
              className={`p-2 min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition ${
                isRecording
                  ? "bg-red-500/20 text-red-500 border border-red-500/30 animate-pulse"
                  : "text-zinc-300 hover:text-white hover:bg-white/10 border border-transparent"
              }`}
              title={isRecording ? t("nltv.recording") || "Recording..." : t("nltv.record") || "Record"}
            >
              {isRecording ? <Square size={14} className="fill-current" /> : <Circle size={14} className="fill-red-500 text-red-500" />}
              <span className="hidden sm:inline">
                {isRecording ? t("nltv.recording") : t("nltv.record")}
              </span>
            </button>
          )}

          {/* Favorite Channel Toggle */}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? "Remove from Saved Channels" : "Save Channel"}
              title={isFavorite ? "Saved in Library" : "Save Channel"}
              className={`p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg active:scale-95 transition cursor-pointer border ${
                isFavorite
                  ? "bg-amber-400/20 text-amber-300 border-amber-400/40"
                  : "text-zinc-400 hover:text-white hover:bg-white/10 border-transparent"
              }`}
            >
              {isFavorite ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
            </button>
          )}

          {/* Fullscreen Button */}
          <button
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 rounded-lg active:scale-95 transition cursor-pointer"
            title="Fullscreen"
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>

      </div>
    </div>
  );
}

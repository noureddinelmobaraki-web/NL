/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Output Studio Audio Player for `Txt to Audio` Studio:
 * - Seekable timeline + playback speed (`0.75x`, `1x`, `1.25x`, `1.5x`)
 * - Direct `.wav` download + fast in-browser `.mp3` encoding (`@breezystack/lamejs`)
 * - One-click handoff to `/NL/sub` with generated audio File + clean lyrics (stripped of `<...>` tags)
 */

import { useEffect, useRef, useState } from 'react';
import {
  Captions,
  CheckCircle2,
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { encodeWavBlobToMp3Blob } from '../ttsAudioUtils';

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

export interface TtsOutputStudioPlayerProps {
  wavBlob: Blob;
  audioUrl: string;
  chunksCount: number;
  stem: string;
  onSendToSub: () => void;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export function TtsOutputStudioPlayer({
  wavBlob,
  audioUrl,
  chunksCount,
  stem,
  onSendToSub,
}: TtsOutputStudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [encodingMp3, setEncodingMp3] = useState(false);
  const [mp3Error, setMp3Error] = useState<string | null>(null);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setMp3Error(null);
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = speed;
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleReplay = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
    void el.play().catch(() => {});
  };

  const handleDownloadWav = () => {
    triggerDownload(wavBlob, `${stem}.wav`);
  };

  const handleDownloadMp3 = async () => {
    if (encodingMp3) return;
    setEncodingMp3(true);
    setMp3Error(null);
    try {
      const mp3Blob = await encodeWavBlobToMp3Blob(wavBlob, 128);
      triggerDownload(mp3Blob, `${stem}.mp3`);
    } catch {
      setMp3Error('تعذّر ضغط MP3 في المتصفح — يمكنك تحميل WAV مباشرة.');
    } finally {
      setEncodingMp3(false);
    }
  };

  const wavSizeMb = (wavBlob.size / (1024 * 1024)).toFixed(2);

  return (
    <section
      className="rounded-2xl border border-violet-400/30 bg-gradient-to-l from-violet-500/15 via-slate-900/85 to-slate-900/95 backdrop-blur-xl p-5 flex flex-col gap-4"
      aria-label="مشغل الصوت الناتج والتحميل"
    >
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>الصوت جاهز للاستماع والتحميل</span>
          <span className="text-xs font-mono text-slate-400 tabular-nums" dir="ltr">
            · {wavSizeMb} MB WAV{chunksCount > 1 ? ` · ${chunksCount} مقاطع مدمجة` : ''}
          </span>
        </div>

        <div
          className="inline-flex items-center rounded-lg border border-white/10 bg-slate-950/80 p-0.5"
          role="group"
          aria-label="سرعة التشغيل"
          dir="ltr"
        >
          {SPEED_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setSpeed(rate)}
              className={`px-2 py-1 rounded-md text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                speed === rate
                  ? 'bg-violet-400 text-slate-950 font-bold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      {/* Transport + Scrubber */}
      <div className="rounded-xl border border-white/10 bg-slate-950/80 px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل الصوت'}
          className="w-10 h-10 rounded-xl bg-violet-400 hover:bg-violet-300 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={handleReplay}
          aria-label="إعادة من البداية"
          title="إعادة من البداية"
          className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <div className="flex-1 flex items-center gap-2.5 min-w-0" dir="ltr">
          <span className="text-xs font-mono tabular-nums text-violet-200 shrink-0">
            {fmtTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.5, duration)}
            step={0.05}
            value={Math.min(currentTime, Math.max(0.5, duration))}
            onChange={(e) => {
              const next = Number(e.target.value);
              setCurrentTime(next);
              if (audioRef.current) audioRef.current.currentTime = next;
            }}
            aria-label="شريط تقديم الصوت"
            className="flex-1 accent-violet-400 cursor-pointer"
          />
          <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
            {fmtTime(duration)}
          </span>
        </div>

        <Volume2 className="w-4 h-4 text-slate-400 hidden sm:block shrink-0" />
      </div>

      {mp3Error && (
        <p className="text-xs text-amber-300">{mp3Error}</p>
      )}

      {/* Action Buttons: WAV, MP3, and One-Click Sub Handoff */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleDownloadWav}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer transition-colors"
        >
          <Download className="w-4 h-4 text-violet-300" />
          <span>تحميل WAV عالي الجودة</span>
        </button>

        <button
          type="button"
          disabled={encodingMp3}
          onClick={() => void handleDownloadMp3()}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 border border-white/15 text-xs sm:text-sm font-semibold text-white cursor-pointer transition-colors"
        >
          {encodingMp3 ? (
            <Loader2 className="w-4 h-4 animate-spin text-violet-300" />
          ) : (
            <Download className="w-4 h-4 text-violet-300" />
          )}
          <span>{encodingMp3 ? 'جاري تحويل MP3...' : 'تحميل MP3 مضغوط'}</span>
        </button>

        <button
          type="button"
          onClick={onSendToSub}
          className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs sm:text-sm font-bold cursor-pointer transition-colors mr-auto"
        >
          <Captions className="w-4 h-4" />
          <span>إرسال الصوت والنص إلى Sub للمحاذاة</span>
        </button>
      </div>
    </section>
  );
}

/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Fullscreen Slideshow Presenter Mode ("Present") with keyboard ArrowLeft / ArrowRight /
 * Space / Escape navigation and responsive viewport scaling.
 */

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { DesignProject } from '../design.types';
import { DesignElementVisual, PageBackgroundLayer } from './DesignElementRenderer';

export function DesignPresenterModal({
  project,
  initialPageIndex,
  onClose,
}: {
  project: DesignProject;
  initialPageIndex: number;
  onClose: () => void;
}) {
  const [slideIdx, setSlideIdx] = useState(
    Math.max(0, Math.min(project.pages.length - 1, initialPageIndex)),
  );
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setSlideIdx((i) => Math.min(project.pages.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setSlideIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [project.pages.length, onClose]);

  const page = project.pages[slideIdx] ?? project.pages[0];
  const padW = 48;
  const padH = 96;
  const scale = Math.min(
    (viewport.w - padW) / Math.max(1, project.width),
    (viewport.h - padH) / Math.max(1, project.height),
  );

  return (
    <div className="fixed inset-0 z-[9900] bg-black flex flex-col items-center justify-center select-none">
      {/* Top minimal overlay bar */}
      <div className="absolute top-3 right-4 left-4 flex items-center justify-between z-10 pointer-events-none">
        <span className="px-3 py-1 rounded-full bg-black/70 border border-white/15 text-xs text-zinc-200 pointer-events-auto">
          {project.title} · {page.name}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-black/75 border border-white/20 text-white hover:bg-white hover:text-black flex items-center justify-center pointer-events-auto transition-colors"
          title="Exit Presenter (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scaled Slide Stage */}
      <div
        className="relative overflow-hidden shadow-[0_30px_100px_rgba(0,0,0,0.9)] ring-1 ring-white/15"
        style={{
          width: `${project.width * scale}px`,
          height: `${project.height * scale}px`,
        }}
      >
        <div
          className="origin-top-left relative"
          style={{
            width: `${project.width}px`,
            height: `${project.height}px`,
            transform: `scale(${scale})`,
          }}
        >
          <PageBackgroundLayer background={page.background} interactive />
          {page.elements.map((el) => (
            <div
              key={el.id}
              style={{
                position: 'absolute',
                left: `${el.x}px`,
                top: `${el.y}px`,
                width: `${el.width}px`,
                height: `${el.height}px`,
                opacity: el.opacity,
                transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
              }}
            >
              <DesignElementVisual element={el} />
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="absolute bottom-4 flex items-center gap-3 px-3 py-1.5 rounded-full bg-zinc-950/90 border border-white/15 text-white shadow-xl">
        <button
          type="button"
          disabled={slideIdx <= 0}
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          className="w-8 h-8 rounded-full hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-mono tabular-nums px-2">
          {slideIdx + 1} / {project.pages.length}
        </span>
        <button
          type="button"
          disabled={slideIdx >= project.pages.length - 1}
          onClick={() => setSlideIdx((i) => Math.min(project.pages.length - 1, i + 1))}
          className="w-8 h-8 rounded-full hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

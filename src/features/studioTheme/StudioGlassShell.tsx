import React, { useEffect, useRef } from 'react';
import { LiquidGlassBooksBackdrop } from '../liquid-glass/shared/LiquidGlassBooksBackdrop';
import '../liquid-glass/shared/glass.css';
import './studio-glass-skin.css';

export type StudioOpticalTone =
  | 'aiImages'
  | 'txtToAudio'
  | 'chat'
  | 'bgRe'
  | 'sub'
  | 'converter'
  | 'vidEdit'
  | 'audioEdit'
  | 'design'
  | 'aiVideo'
  | 'voiceCloning'
  | 'aiMusic'
  | 'aiStyleLab'
  | 'photoLab'
  | 'admin'
  | 'musicBattle';

export interface StudioGlassShellProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  dir?: 'rtl' | 'ltr';
  style?: React.CSSProperties;
  onDragOver?: React.DragEventHandler<HTMLDivElement>;
  onDrop?: React.DragEventHandler<HTMLDivElement>;
  /** Controls backdrop tint darkness so tool workspaces remain effortless to read. Default 0.62 */
  dimmerOpacity?: number;
  /** Allows conditionally unmounting the backdrop when a sibling fullscreen view is active. Default true */
  showBackdrop?: boolean;
  /**
   * 'scroll' = full-viewport fixed scroll container (AiImages, TxtToAudio, BgRe, Sub align view)
   * 'app'    = full-viewport fixed non-scrolling app shell with internal scroll panes (VidEdit, Converter, Design, Chat)
   * 'embedded' = flows inside an existing fixed scroll parent (e.g. SubPage align workspace inside its fixed scroll root)
   */
  layoutMode?: 'scroll' | 'app' | 'embedded';
  /** Unique optical refracted glass light signature per studio */
  studioTone?: StudioOpticalTone;
}

export const StudioGlassShell: React.FC<StudioGlassShellProps> = ({
  children,
  className = '',
  contentClassName = '',
  dir,
  style,
  onDragOver,
  onDrop,
  dimmerOpacity = 0.62,
  showBackdrop = true,
  layoutMode = 'scroll',
  studioTone = 'chat',
}) => {
  const shellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (layoutMode !== 'app') return;
    const el = shellRef.current;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!el || !vv) return;

    let rafId = 0;
    const syncViewportVars = () => {
      rafId = 0;
      const h = Math.round(vv.height);
      const top = Math.max(0, Math.round(vv.offsetTop));
      if (h > 0) {
        el.style.setProperty('--nl-vvh', `${h}px`);
        el.style.setProperty('--nl-vv-top', `${top}px`);
      }
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(syncViewportVars);
    };

    syncViewportVars();
    vv.addEventListener('resize', scheduleSync);
    vv.addEventListener('scroll', scheduleSync);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      vv.removeEventListener('resize', scheduleSync);
      vv.removeEventListener('scroll', scheduleSync);
      el.style.removeProperty('--nl-vvh');
      el.style.removeProperty('--nl-vv-top');
    };
  }, [layoutMode]);

  const modeClass =
    layoutMode === 'scroll'
      ? 'nl-studio-mode-scroll'
      : layoutMode === 'app'
        ? 'nl-studio-mode-app'
        : 'nl-studio-mode-embedded';

  return (
    <div
      ref={shellRef}
      dir={dir}
      style={style}
      data-studio-tone={studioTone}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`nl-studio-dna-root ${modeClass} ${className}`.trim()}
    >
      {showBackdrop && (
        <div className="nl-studio-backdrop-fixed" aria-hidden="true">
          <LiquidGlassBooksBackdrop dimmerOpacity={dimmerOpacity} />
          {/* Vivid optical light beams passing behind & refracting through the glass panels */}
          <div className="nl-studio-optical-beams" />
        </div>
      )}
      <div className={`nl-studio-dna-content ${contentClassName}`.trim()}>
        {children}
      </div>
    </div>
  );
};

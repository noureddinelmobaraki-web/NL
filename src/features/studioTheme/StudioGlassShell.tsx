import React from 'react';
import { LiquidGlassBooksBackdrop } from '../liquid-glass/shared/LiquidGlassBooksBackdrop';
import '../liquid-glass/shared/glass.css';
import './studio-glass-skin.css';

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
}) => {
  return (
    <div
      dir={dir}
      style={style}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`nl-studio-dna-root ${className}`.trim()}
    >
      {showBackdrop && <LiquidGlassBooksBackdrop dimmerOpacity={dimmerOpacity} />}
      <div className={`nl-studio-dna-content ${contentClassName}`.trim()}>
        {children}
      </div>
    </div>
  );
};

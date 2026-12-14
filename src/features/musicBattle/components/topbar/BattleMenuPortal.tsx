import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface BattleMenuPortalProps {
  open: boolean;
  triggerRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  width?: number;
  align?: 'left' | 'right';
  maxHeightPx?: number;
  children: React.ReactNode;
}

interface PortalPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

const VIEWPORT_PAD = 12;
const TRIGGER_GAP = 8;

function computePortalPosition(
  triggerEl: HTMLElement,
  requestedWidth: number,
  align: 'left' | 'right',
  maxHeightPx: number,
): PortalPosition {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rect = triggerEl.getBoundingClientRect();

  const panelWidth = Math.min(requestedWidth, Math.max(200, vw - VIEWPORT_PAD * 2));
  const rawLeft = align === 'right' ? rect.right - panelWidth : rect.left;
  const left = Math.max(
    VIEWPORT_PAD,
    Math.min(rawLeft, vw - panelWidth - VIEWPORT_PAD),
  );

  const spaceBelow = vh - rect.bottom - TRIGGER_GAP - VIEWPORT_PAD;
  const spaceAbove = rect.top - TRIGGER_GAP - VIEWPORT_PAD;
  const openUpward =
    spaceBelow < Math.min(maxHeightPx, 280) && spaceAbove > spaceBelow;

  const availableVertical = Math.max(160, openUpward ? spaceAbove : spaceBelow);
  const maxHeight = Math.min(maxHeightPx, availableVertical, vh - VIEWPORT_PAD * 2);

  const top = openUpward
    ? Math.max(VIEWPORT_PAD, rect.top - TRIGGER_GAP - maxHeight)
    : Math.min(vh - VIEWPORT_PAD - maxHeight, rect.bottom + TRIGGER_GAP);

  return {
    top,
    left,
    width: panelWidth,
    maxHeight,
    openUpward,
  };
}

export const BattleMenuPortal: React.FC<BattleMenuPortalProps> = ({
  open,
  triggerRef,
  onClose,
  width = 300,
  align = 'left',
  maxHeightPx = 380,
  children,
}) => {
  const portalRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<PortalPosition | null>(null);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl || typeof window === 'undefined') return;
    setPos(computePortalPosition(triggerEl, width, align, maxHeightPx));
  }, [triggerRef, width, align, maxHeightPx]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    let rafId = 0;
    const scheduleReposition = (): void => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updatePosition();
      });
    };

    const handlePointerDown = (event: MouseEvent): void => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (portalRef.current?.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleReposition);
      window.removeEventListener('scroll', scheduleReposition, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, triggerRef, updatePosition]);

  if (!open || typeof document === 'undefined' || !pos) return null;

  return createPortal(
    <div
      ref={portalRef}
      data-nl-skin="y2k-chrome-signal-mesh"
      data-portal-direction={pos.openUpward ? 'up' : 'down'}
      style={{
        position: 'fixed',
        zIndex: 99999,
        top: pos.top,
        left: pos.left,
        width: pos.width,
        maxHeight: pos.maxHeight,
      }}
      className="flex flex-col"
    >
      {children}
    </div>,
    document.body,
  );
};

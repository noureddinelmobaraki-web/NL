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
  isMobileSheet: boolean;
}

const VIEWPORT_PAD = 12;
const TRIGGER_GAP = 8;
const MOBILE_BREAKPOINT = 768;

let nextPortalId = 0;
const openPortalStack: number[] = [];

function computePortalPosition(
  triggerEl: HTMLElement,
  requestedWidth: number,
  align: 'left' | 'right',
  maxHeightPx: number,
): PortalPosition {
  const vv = window.visualViewport;
  const vw = vv ? Math.round(vv.width) : window.innerWidth;
  const vh = vv ? Math.round(vv.height) : window.innerHeight;
  const offsetTop = vv ? Math.round(vv.offsetTop) : 0;

  // Mobile (< 768px): Top-anchored visualViewport-aware sheet (never hidden behind virtual keyboard)
  if (window.innerWidth < MOBILE_BREAKPOINT) {
    const padX = 12;
    const top = offsetTop + 12;
    const maxHeight = Math.max(200, vh - 24);
    return {
      top,
      left: padX,
      width: Math.max(260, vw - padX * 2),
      maxHeight,
      openUpward: false,
      isMobileSheet: true,
    };
  }

  // Desktop (>= 768px): Anchored trigger popover (unchanged)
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
    isMobileSheet: false,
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
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [pos, setPos] = useState<PortalPosition | null>(null);
  const [portalId, setPortalId] = useState<number>(0);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl || typeof window === 'undefined') return;
    setPos(computePortalPosition(triggerEl, width, align, maxHeightPx));
  }, [triggerRef, width, align, maxHeightPx]);

  useLayoutEffect(() => {
    if (!open) {
      setPortalId(0);
      return;
    }
    const id = ++nextPortalId;
    setPortalId(id);
    openPortalStack.push(id);
    return () => {
      const idx = openPortalStack.lastIndexOf(id);
      if (idx !== -1) {
        openPortalStack.splice(idx, 1);
      }
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open || !portalId || typeof window === 'undefined') return;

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
      if (target instanceof Element) {
        const clickedPortal = target.closest<HTMLElement>('[data-battle-menu-portal="true"]');
        if (clickedPortal) {
          const clickedId = Number(clickedPortal.dataset.portalId ?? '0');
          if (clickedId > portalId) return;
        }
      }
      onCloseRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (openPortalStack[openPortalStack.length - 1] !== portalId) return;
        event.stopPropagation();
        onCloseRef.current();
      }
    };

    const vv = window.visualViewport;
    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, true);
    vv?.addEventListener('resize', scheduleReposition);
    vv?.addEventListener('scroll', scheduleReposition);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleReposition);
      window.removeEventListener('scroll', scheduleReposition, true);
      vv?.removeEventListener('resize', scheduleReposition);
      vv?.removeEventListener('scroll', scheduleReposition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, portalId, triggerRef, updatePosition]);

  if (!open || !portalId || typeof document === 'undefined' || !pos) return null;

  return createPortal(
    <>
      {pos.isMobileSheet ? (
        <div
          aria-hidden="true"
          onClick={() => onCloseRef.current()}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99998 + (portalId % 1000),
            backgroundColor: 'rgba(6, 5, 8, 0.72)',
            backdropFilter: 'blur(4px)',
          }}
        />
      ) : null}
      <div
        ref={portalRef}
        data-nl-skin="gotico-moderno-arena"
        data-battle-menu-portal="true"
        data-portal-id={portalId}
        data-portal-direction={pos.openUpward ? 'up' : 'down'}
        data-mobile-sheet={pos.isMobileSheet ? 'true' : 'false'}
        style={{
          position: 'fixed',
          zIndex: 99999 + (portalId % 1000),
          top: pos.top,
          left: pos.left,
          width: pos.width,
          maxHeight: pos.maxHeight,
        }}
        className="flex flex-col"
      >
        {children}
      </div>
    </>,
    document.body,
  );
};

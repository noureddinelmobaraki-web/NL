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

let nextPortalId = 0;
const openPortalStack: number[] = [];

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
      // Never close a parent portal when clicking inside a child portal opened on top of it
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
  }, [open, portalId, triggerRef, updatePosition]);

  if (!open || !portalId || typeof document === 'undefined' || !pos) return null;

  return createPortal(
    <div
      ref={portalRef}
      data-nl-skin="gotico-moderno-arena"
      data-battle-menu-portal="true"
      data-portal-id={portalId}
      data-portal-direction={pos.openUpward ? 'up' : 'down'}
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
    </div>,
    document.body,
  );
};

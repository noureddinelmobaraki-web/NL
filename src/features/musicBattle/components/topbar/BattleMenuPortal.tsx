import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialogA11y } from '../../../../hooks/useDialogA11y';

export interface BattleMenuPortalProps {
  open: boolean;
  triggerRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  width?: number;
  align?: 'left' | 'right';
  maxHeightPx?: number;
  presentation?: 'popover' | 'sheet';
  ariaLabel?: string;
  children: React.ReactNode;
}

interface PortalPosition {
  top?: number;
  bottom?: number;
  left: number;
  right?: number;
  width: number | '100%';
  maxWidth?: string;
  maxHeight: number;
  openUpward: boolean;
  isMobileSheet: boolean;
  skin: string;
}

const VIEWPORT_PAD = 12;
const TRIGGER_GAP = 8;
const MOBILE_BREAKPOINT = 768;
const DEFAULT_SKIN = 'gotico-moderno-arena';

let nextPortalId = 0;
const openPortalStack: number[] = [];

export function hasOpenBattleMenuPortal(): boolean {
  return openPortalStack.length > 0;
}

function resolveSkin(triggerEl: HTMLElement | null): string {
  return (
    triggerEl?.closest('[data-nl-skin]')?.getAttribute('data-nl-skin') ??
    DEFAULT_SKIN
  );
}

function computePortalPosition(
  triggerEl: HTMLElement,
  requestedWidth: number,
  align: 'left' | 'right',
  maxHeightPx: number,
  presentation: 'popover' | 'sheet',
): PortalPosition {
  const vv = window.visualViewport;
  const vw = vv ? Math.round(vv.width) : window.innerWidth;
  const vh = vv ? Math.round(vv.height) : window.innerHeight;
  const offsetTop = vv ? vv.offsetTop : 0;
  const skin = resolveSkin(triggerEl);

  const useBottomSheet = presentation === 'sheet' || window.innerWidth < MOBILE_BREAKPOINT;

  // Mobile (< 768px) or explicit sheet: visualViewport-aware bottom sheet
  if (useBottomSheet) {
    const vvHeight = vv ? vv.height : window.innerHeight;
    const bottom = Math.max(0, Math.round(window.innerHeight - (offsetTop + vvHeight)));
    const maxHeight = Math.max(
      160,
      Math.min(Math.round(vvHeight * 0.86), Math.round(vvHeight - 16)),
    );
    return {
      bottom,
      left: 0,
      right: 0,
      width: '100%',
      maxWidth: '100vw',
      maxHeight,
      openUpward: true,
      isMobileSheet: true,
      skin,
    };
  }

  // Desktop (>= 768px): Anchored morphing popover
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
    skin,
  };
}

export const BattleMenuPortal: React.FC<BattleMenuPortalProps> = ({
  open,
  triggerRef,
  onClose,
  width = 300,
  align = 'left',
  maxHeightPx = 380,
  presentation = 'popover',
  ariaLabel,
  children,
}) => {
  const portalRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [pos, setPos] = useState<PortalPosition | null>(null);
  const [portalId, setPortalId] = useState<number>(0);

  const isMobileSheet = Boolean(pos?.isMobileSheet);
  const isMobileSheetOpen = open && portalId > 0 && isMobileSheet;

  useDialogA11y({
    active: isMobileSheetOpen,
    onClose: () => onCloseRef.current(),
    containerRef: portalRef,
    priority: 40,
    layerId: portalId ? `battle-menu-sheet-${portalId}` : undefined,
    closeOnEscape: false,
  });

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl || typeof window === 'undefined') return;
    setPos(computePortalPosition(triggerEl, width, align, maxHeightPx, presentation));
  }, [triggerRef, width, align, maxHeightPx, presentation]);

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

    const handlePointerDown = (event: PointerEvent): void => {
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
        if (event.defaultPrevented) return;
        if (openPortalStack[openPortalStack.length - 1] !== portalId) return;
        event.stopPropagation();
        onCloseRef.current();
      }
    };

    const vv = window.visualViewport;
    window.addEventListener('resize', scheduleReposition);
    if (!isMobileSheet) {
      window.addEventListener('scroll', scheduleReposition, { capture: true, passive: true });
      vv?.addEventListener('scroll', scheduleReposition, { passive: true });
    }
    vv?.addEventListener('resize', scheduleReposition);
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleReposition);
      if (!isMobileSheet) {
        window.removeEventListener('scroll', scheduleReposition, true);
        vv?.removeEventListener('scroll', scheduleReposition);
      }
      vv?.removeEventListener('resize', scheduleReposition);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, portalId, isMobileSheet, triggerRef, updatePosition]);

  if (!open || !portalId || typeof document === 'undefined' || !pos) return null;

  const panelStyle: React.CSSProperties = pos.isMobileSheet
    ? {
        position: 'fixed',
        zIndex: 99999 + (portalId % 1000),
        bottom: pos.bottom ?? 0,
        left: 0,
        right: 0,
        width: '100%',
        maxWidth: '100vw',
        maxHeight: pos.maxHeight,
        borderRadius: '20px 20px 0 0',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
        overscrollBehavior: 'contain',
        backgroundColor: '#0B0A0F',
        borderTop: '1px solid rgba(192, 192, 192, 0.22)',
        overflow: 'hidden',
      }
    : {
        position: 'fixed',
        zIndex: 99999 + (portalId % 1000),
        top: pos.top,
        left: pos.left,
        width: pos.width,
        maxHeight: pos.maxHeight,
        transformOrigin: pos.openUpward ? 'bottom center' : 'top center',
      };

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
            backgroundColor: 'rgba(6, 5, 8, 0.78)',
            transition: 'opacity 180ms ease-out',
          }}
        />
      ) : null}
      <div
        ref={portalRef}
        tabIndex={pos.isMobileSheet ? -1 : undefined}
        role={pos.isMobileSheet ? 'dialog' : undefined}
        aria-modal={pos.isMobileSheet ? true : undefined}
        aria-label={pos.isMobileSheet ? ariaLabel : undefined}
        data-nl-skin={pos.skin}
        data-battle-menu-portal="true"
        data-portal-id={portalId}
        data-portal-direction={pos.openUpward ? 'up' : 'down'}
        data-mobile-sheet={pos.isMobileSheet ? 'true' : 'false'}
        style={panelStyle}
        className="flex flex-col gm-portal-enter"
      >
        {pos.isMobileSheet ? (
          <div aria-hidden="true" className="flex justify-center pt-2.5 pb-1 shrink-0">
            <span className="w-10 h-1 rounded-full bg-[#C0C0C0]/35" />
          </div>
        ) : null}
        {children}
      </div>
    </>,
    document.body,
  );
};

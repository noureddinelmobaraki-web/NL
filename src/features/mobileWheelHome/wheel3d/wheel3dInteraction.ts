/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Pointer, touch, middle-click, Shift/Ctrl/Cmd-click, wheel-zoom, and 3D picking
 * controller for the NL 3D Spatial Radial Wheel.
 */

import { playMagneticBrake, unlockWheelAudio } from '../wheelAudioEngine';
import { M4 } from './wheel3dMath';
import { openRouteInNewTab, type Wheel3DEngineState, type WorldSlot3D } from './wheel3dTypes';

type PickResult =
  | { kind: 'none' }
  | { kind: 'hub' }
  | { kind: 'wedge'; idx: number }
  | { kind: 'key'; slot: number };

export function attachWheel3DInteractions(
  canvas: HTMLCanvasElement,
  stage: HTMLDivElement,
  getEngine: () => Wheel3DEngineState,
  getWorldLayouts: () => WorldSlot3D[][],
): () => void {
  const activePointers = new Map<number, { x: number; y: number }>();
  let pinchStartDist = 0;
  let lastX = 0;
  let lastY = 0;
  let lastMoveT = 0;
  let movedDist = 0;
  let flickVel = 0;
  let consumedBrake = false;
  let suppressNextAux = false;

  const pick3D = (clientX: number, clientY: number): PickResult => {
    const e = getEngine();
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = 1 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2;
    const hitPt = M4.rayPlaneY(nx, ny, e.lastInvWheelVP, 0.04);
    if (!hitPt) return { kind: 'none' };
    const lx = hitPt[0];
    const lz = hitPt[2];
    const r = Math.hypot(lx, lz);

    if (e.dive > 0.35) {
      const slots = getWorldLayouts()[e.activeIdx] ?? [];
      for (const s of slots) {
        if (Math.hypot(lx - s.barPos[0], lz - s.barPos[2]) < 0.36) {
          return { kind: 'key', slot: s.k };
        }
      }
    }
    if (r < 0.96) return { kind: 'hub' };
    if (r >= 0.96 && r <= 2.95) {
      const count = Math.max(1, e.slices.length);
      const step = (Math.PI * 2) / count;
      let a = (Math.atan2(lx, lz) - e.wheelAngle) % (Math.PI * 2);
      if (a < 0) a += Math.PI * 2;
      const idx = Math.floor((a + step * 0.5) / step) % count;
      return { kind: 'wedge', idx };
    }
    return { kind: 'none' };
  };

  const engageProgressiveBrake = () => {
    const e = getEngine();
    const brakeIntensity = Math.min(1.0, Math.max(0.35, Math.abs(e.wheelVel) / 42.0));
    e.spinState = 'braking';
    e.snapTarget = null;
    playMagneticBrake(brakeIntensity, true);
    e.showToast('Magnetic Brake Engaged');
  };

  const onContextMenu = (ev: MouseEvent) => ev.preventDefault();

  const onAuxClick = (ev: MouseEvent) => {
    if (ev.button !== 1) return;
    const e = getEngine();
    if (!e.isInteractive || e.hallucinationActive) return;
    if (suppressNextAux) {
      suppressNextAux = false;
      ev.preventDefault();
      return;
    }
    const hit = pick3D(ev.clientX, ev.clientY);
    if (hit.kind === 'key') {
      const item = e.slices[e.activeIdx]?.items[hit.slot];
      if (item) {
        ev.preventDefault();
        openRouteInNewTab(item.route);
        e.showToast(`Opened ${item.label} in new tab`);
      }
    } else if (hit.kind === 'wedge') {
      const firstItem = e.slices[hit.idx]?.items[0];
      if (firstItem) {
        ev.preventDefault();
        openRouteInNewTab(firstItem.route);
        e.showToast(`Opened ${firstItem.label} in new tab`);
      }
    }
  };

  const onPointerDown = (ev: PointerEvent) => {
    const e = getEngine();
    if (!e.isInteractive) return;
    unlockWheelAudio();
    if (e.hallucinationActive) return;
    if (e.introActive) e.introActive = false;
    if (e.spinState === 'spooling') {
      if (ev.button === 1) {
        ev.preventDefault();
        suppressNextAux = true;
      }
      engageProgressiveBrake();
      consumedBrake = true;
      return;
    }
    consumedBrake = false;
    suppressNextAux = false;

    const hit = pick3D(ev.clientX, ev.clientY);
    if (ev.button === 1 && (hit.kind === 'key' || hit.kind === 'wedge')) {
      ev.preventDefault();
      return;
    }

    activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      e.dragMode = 'pinch';
      return;
    }

    lastX = ev.clientX;
    lastY = ev.clientY;
    lastMoveT = performance.now();
    movedDist = 0;
    flickVel = 0;
    e.orbitYawVel = 0;
    e.orbitPitchVel = 0;

    if (ev.button === 1 || (ev.shiftKey && hit.kind === 'none')) {
      e.dragMode = 'pan';
    } else if (ev.button === 2 || hit.kind === 'none') {
      e.dragMode = 'orbit';
    } else {
      e.dragMode = 'spin';
      e.spinState = 'idle';
      e.snapTarget = null;
      e.wheelVel = 0;
    }
    try {
      canvas.setPointerCapture(ev.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (ev: PointerEvent) => {
    const e = getEngine();
    if (!e.isInteractive) return;
    if (e.hallucinationActive) {
      canvas.style.cursor = 'default';
      return;
    }
    if (activePointers.has(ev.pointerId)) {
      activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    }
    if (e.dragMode === 'pinch' && activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const delta = pinchStartDist - d;
      e.targetUserDistOff = Math.max(-4.5, Math.min(10.0, e.targetUserDistOff + delta * 0.022));
      pinchStartDist = d;
      return;
    }

    const now = performance.now();
    const dx = ev.clientX - lastX;
    const dy = ev.clientY - lastY;
    const dt = Math.max(0.004, (now - lastMoveT) * 0.001);
    movedDist += Math.hypot(dx, dy);

    if (e.dragMode === 'orbit') {
      const dyaw = -dx * 0.0082;
      const dpitch = dy * 0.0072;
      e.targetUserYaw += dyaw;
      const basePitchNow = (1 - e.dive) * (e.isMobile ? 0.56 : 0.58) + e.dive * 0.04;
      e.targetUserPitchOff = Math.max(
        -1.46 - basePitchNow,
        Math.min(1.48 - basePitchNow, e.targetUserPitchOff + dpitch),
      );
      e.orbitYawVel = e.orbitYawVel * 0.55 + (dyaw / dt) * 0.45;
      e.orbitPitchVel = e.orbitPitchVel * 0.55 + (dpitch / dt) * 0.45;
    } else if (e.dragMode === 'pan') {
      e.targetPanX = Math.max(-4.5, Math.min(4.5, e.targetPanX - dx * 0.009));
      e.targetPanY = Math.max(-3.5, Math.min(3.5, e.targetPanY + dy * 0.009));
    } else if (e.dragMode === 'spin' && movedDist > 4) {
      const dAng = dx * 0.0085;
      e.wheelAngle += dAng;
      flickVel = flickVel * 0.55 + (dAng / dt) * 0.45;
    } else if (!e.dragMode) {
      const hit = pick3D(ev.clientX, ev.clientY);
      e.hoverWedge = hit.kind === 'wedge' ? hit.idx : -1;
      if (hit.kind === 'key') {
        if (e.hoverSlot !== hit.slot) {
          e.hoverSlot = hit.slot;
          e.setHoverSlot(hit.slot);
          const item = e.slices[e.activeIdx]?.items[hit.slot];
          if (item) e.onWarmItem(item);
        }
      } else if (e.hoverSlot !== -1 && !stage.querySelector('.mwh3d-spirit-card:hover')) {
        e.hoverSlot = -1;
        e.setHoverSlot(-1);
      }
      canvas.style.cursor = hit.kind !== 'none' ? 'pointer' : 'grab';
    }
    lastX = ev.clientX;
    lastY = ev.clientY;
    lastMoveT = now;
  };

  const onPointerUp = (ev: PointerEvent) => {
    const e = getEngine();
    activePointers.delete(ev.pointerId);
    if (e.hallucinationActive) {
      e.dragMode = null;
      return;
    }
    if (consumedBrake) {
      consumedBrake = false;
      e.dragMode = null;
      return;
    }
    const wasClick = movedDist < 7;
    const isNewTabMod = ev.ctrlKey || ev.metaKey || ev.shiftKey;

    if (e.dragMode === 'spin') {
      if (wasClick) {
        const hit = pick3D(ev.clientX, ev.clientY);
        if (hit.kind === 'hub') {
          if (e.isOpen) {
            e.isOpen = false;
            e.setIsWorldOpen(false);
          }
          e.spinState = 'spooling';
          e.snapTarget = null;
          if (e.wheelVel < 1.5) e.wheelVel = Math.max(e.wheelVel, 1.5);
          e.showToast('Turbine Spool-Up - Click anywhere to brake');
        } else if (hit.kind === 'wedge') {
          if (isNewTabMod) {
            const firstItem = e.slices[hit.idx]?.items[0];
            if (firstItem) openRouteInNewTab(firstItem.route);
          } else if (hit.idx === e.activeIdx) {
            const next = !e.isOpen;
            e.switchDir = next ? 1.0 : -1.0;
            e.isOpen = next;
            e.setIsWorldOpen(next);
          } else {
            const count = Math.max(1, e.slices.length);
            const sStep = (Math.PI * 2) / count;
            const base = Math.PI - hit.idx * sStep;
            let diff = (base - e.wheelAngle) % (Math.PI * 2);
            if (diff > Math.PI) diff -= Math.PI * 2;
            if (diff < -Math.PI) diff += Math.PI * 2;
            e.activeIdx = hit.idx;
            e.spinState = 'idle';
            e.wheelVel = 0;
            e.switchDir = diff >= 0 ? 1.0 : -1.0;
            e.snapTarget = e.wheelAngle + diff;
            e.isOpen = true;
            e.setIsWorldOpen(true);
            e.onActiveIdxChange(hit.idx);
          }
        } else if (hit.kind === 'key') {
          const item = e.slices[e.activeIdx]?.items[hit.slot];
          if (item) {
            if (isNewTabMod) {
              openRouteInNewTab(item.route);
            } else {
              e.onLaunchItem(item, { clientX: ev.clientX, clientY: ev.clientY });
            }
          }
        }
      } else {
        e.spinState = 'idle';
        e.wheelVel = Math.max(-28, Math.min(28, flickVel * 1.15));
        e.snapTarget = null;
      }
    } else if (e.dragMode === 'orbit') {
      if (wasClick) {
        const hit = pick3D(ev.clientX, ev.clientY);
        if (hit.kind === 'none') {
          if (e.isOpen) {
            e.isOpen = false;
            e.setIsWorldOpen(false);
          } else if (e.isOverlay) {
            e.onCloseOverlay?.();
          }
        }
      }
    }

    e.dragMode = null;
    try {
      canvas.releasePointerCapture(ev.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerCancel = (ev: PointerEvent) => {
    activePointers.delete(ev.pointerId);
    getEngine().dragMode = null;
  };

  const onDblClick = () => {
    const e = getEngine();
    if (!e.isInteractive || e.hallucinationActive) return;
    e.targetUserYaw = 0.0;
    e.targetUserPitchOff = 0.0;
    e.targetUserDistOff = 0.0;
    e.targetPanX = 0.0;
    e.targetPanY = 0.0;
    e.orbitYawVel = 0.0;
    e.orbitPitchVel = 0.0;
  };

  const onWheel = (ev: WheelEvent) => {
    const e = getEngine();
    if (!e.isInteractive || e.hallucinationActive) return;
    unlockWheelAudio();
    ev.preventDefault();
    if (e.introActive) e.introActive = false;
    if (e.spinState === 'spooling') {
      engageProgressiveBrake();
      return;
    }
    if (ev.ctrlKey) {
      e.targetUserDistOff = Math.max(-4.5, Math.min(10.0, e.targetUserDistOff + ev.deltaY * 0.012));
    } else {
      e.spinState = 'idle';
      e.snapTarget = null;
      e.wheelVel += (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY) * 0.018;
      e.wheelVel = Math.max(-34, Math.min(34, e.wheelVel));
    }
  };

  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('auxclick', onAuxClick);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('auxclick', onAuxClick);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('dblclick', onDblClick);
    canvas.removeEventListener('wheel', onWheel);
  };
}

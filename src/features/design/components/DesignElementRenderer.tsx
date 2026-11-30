/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Shared declarative renderer for DesignPage & DesignElement used across
 * interactive canvas, slide thumbnail previews, and fullscreen Presenter mode.
 */

import type React from 'react';
import type {
  DesignBackground,
  DesignElement,
  DesignIconElement,
  DesignImageElement,
  DesignShapeElement,
  DesignTextElement,
} from '../design.types';
import { DESIGN_ICON_MAP } from '../designIcons';

export function buildCheckerboardStyle(): React.CSSProperties {
  return {
    backgroundColor: '#18181b',
    backgroundImage:
      'linear-gradient(45deg, #27272a 25%, transparent 25%), linear-gradient(-45deg, #27272a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #27272a 75%), linear-gradient(-45deg, transparent 75%, #27272a 75%)',
    backgroundSize: '24px 24px',
    backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0px',
  };
}

export function PageBackgroundLayer({
  background,
  interactive = true,
}: {
  background: DesignBackground;
  interactive?: boolean;
}) {
  if (background.type === 'transparent') {
    return interactive ? (
      <div className="absolute inset-0 pointer-events-none" style={buildCheckerboardStyle()} />
    ) : null;
  }
  if (background.type === 'gradient' && background.gradient) {
    return (
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: background.gradient }}
      />
    );
  }
  if (background.type === 'image' && background.imageUrl) {
    return (
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={{ backgroundColor: background.color || '#09090b' }}
      >
        <img
          src={background.imageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          style={{
            opacity: background.opacity ?? 1,
            filter: background.blur ? `blur(${background.blur}px)` : undefined,
            transform: background.blur ? 'scale(1.06)' : undefined,
          }}
        />
      </div>
    );
  }
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{ backgroundColor: background.color || '#ffffff' }}
    />
  );
}

function renderShapeNode(el: DesignShapeElement): React.ReactNode {
  const { width: w, height: h, shapeType } = el;
  const stroke = el.strokeColor && (el.strokeWidth ?? 0) > 0 ? el.strokeColor : 'none';
  const strokeWidth = el.strokeColor && (el.strokeWidth ?? 0) > 0 ? el.strokeWidth ?? 0 : 0;
  const shadowFilter = el.shadow?.enabled
    ? `drop-shadow(${el.shadow.offsetX}px ${el.shadow.offsetY}px ${el.shadow.blur}px ${el.shadow.color})`
    : undefined;

  if (shapeType === 'triangle' || shapeType === 'star' || shapeType === 'arrow') {
    const gradId = `sg_${el.id}`;
    let points = '';
    if (shapeType === 'triangle') {
      points = `${w / 2},0 ${w},${h} 0,${h}`;
    } else if (shapeType === 'star') {
      const cx = w / 2;
      const cy = h / 2;
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.44;
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        pts.push(`${(cx + Math.cos(angle) * rad).toFixed(1)},${(cy + Math.sin(angle) * rad).toFixed(1)}`);
      }
      points = pts.join(' ');
    } else {
      const shaftH = h * 0.36;
      const shaftTop = (h - shaftH) / 2;
      const headX = w * 0.62;
      points = `0,${shaftTop} ${headX},${shaftTop} ${headX},0 ${w},${h / 2} ${headX},${h} ${headX},${shaftTop + shaftH} 0,${shaftTop + shaftH}`;
    }
    return (
      <svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${Math.max(1, w)} ${Math.max(1, h)}`}
        preserveAspectRatio="none"
        className="overflow-visible block pointer-events-none"
        style={{ filter: shadowFilter }}
      >
        <defs>
          {el.gradient ? (
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#71717a" />
            </linearGradient>
          ) : null}
        </defs>
        <polygon
          points={points}
          fill={el.gradient ? `url(#${gradId})` : el.fill || 'transparent'}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const radius =
    shapeType === 'circle' || shapeType === 'ellipse'
      ? '9999px'
      : shapeType === 'pill' || shapeType === 'line'
        ? '9999px'
        : shapeType === 'badge'
          ? '12px'
          : shapeType === 'rounded_rect'
            ? `${el.borderRadius ?? 20}px`
            : `${el.borderRadius ?? 0}px`;

  return (
    <div
      className="w-full h-full pointer-events-none"
      style={{
        backgroundColor: el.gradient ? undefined : el.fill || 'transparent',
        backgroundImage: el.gradient || undefined,
        borderRadius: radius,
        border:
          stroke !== 'none' && strokeWidth > 0 ? `${strokeWidth}px solid ${stroke}` : undefined,
        boxShadow: el.shadow?.enabled
          ? `${el.shadow.offsetX}px ${el.shadow.offsetY}px ${el.shadow.blur}px ${el.shadow.color}`
          : undefined,
      }}
    />
  );
}

function renderIconNode(el: DesignIconElement): React.ReactNode {
  const def = DESIGN_ICON_MAP[el.iconName] ?? DESIGN_ICON_MAP.spark;
  const shadowFilter = el.shadow?.enabled
    ? `drop-shadow(${el.shadow.offsetX}px ${el.shadow.offsetY}px ${el.shadow.blur}px ${el.shadow.color})`
    : undefined;
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 24 24"
      fill="none"
      stroke={el.color}
      strokeWidth={el.strokeWidth ?? 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="block pointer-events-none"
      style={{ filter: shadowFilter }}
    >
      {def.primitives.map((prim, idx) => {
        if (prim.tag === 'path') return <path key={idx} {...prim.attrs} />;
        if (prim.tag === 'circle') return <circle key={idx} {...prim.attrs} />;
        if (prim.tag === 'rect') return <rect key={idx} {...prim.attrs} />;
        if (prim.tag === 'line') return <line key={idx} {...prim.attrs} />;
        if (prim.tag === 'polygon') return <polygon key={idx} {...prim.attrs} />;
        return <polyline key={idx} {...prim.attrs} />;
      })}
    </svg>
  );
}

function renderImageNode(el: DesignImageElement): React.ReactNode {
  const f = el.filters;
  const filterParts: string[] = [];
  if (f) {
    if (f.brightness !== 100) filterParts.push(`brightness(${f.brightness}%)`);
    if (f.contrast !== 100) filterParts.push(`contrast(${f.contrast}%)`);
    if (f.saturation !== 100) filterParts.push(`saturate(${f.saturation}%)`);
    if (f.blur > 0) filterParts.push(`blur(${f.blur}px)`);
    if (f.grayscale > 0) filterParts.push(`grayscale(${f.grayscale}%)`);
  }

  if (el.stickerStroke?.enabled && el.stickerStroke.width > 0) {
    const sw = Math.max(1, Math.min(24, Math.round(el.stickerStroke.width)));
    const sc = el.stickerStroke.color || '#ffffff';
    filterParts.push(
      `drop-shadow(${sw}px 0 0 ${sc})`,
      `drop-shadow(-${sw}px 0 0 ${sc})`,
      `drop-shadow(0 ${sw}px 0 ${sc})`,
      `drop-shadow(0 -${sw}px 0 ${sc})`,
      `drop-shadow(${Math.round(sw * 0.7)}px ${Math.round(sw * 0.7)}px 0 ${sc})`,
      `drop-shadow(-${Math.round(sw * 0.7)}px -${Math.round(sw * 0.7)}px 0 ${sc})`,
    );
  }

  if (el.shadow?.enabled) {
    filterParts.push(
      `drop-shadow(${el.shadow.offsetX}px ${el.shadow.offsetY}px ${el.shadow.blur}px ${el.shadow.color})`,
    );
  }

  const transform =
    el.flipX || el.flipY
      ? `scale(${el.flipX ? -1 : 1}, ${el.flipY ? -1 : 1})`
      : undefined;

  return (
    <div
      className="w-full h-full overflow-hidden pointer-events-none"
      style={{
        borderRadius: el.borderRadius ? `${el.borderRadius}px` : undefined,
        filter: filterParts.length > 0 ? filterParts.join(' ') : undefined,
      }}
    >
      <img
        src={el.src}
        alt={el.name || 'Design image'}
        referrerPolicy="no-referrer"
        draggable={false}
        className={`w-full h-full select-none ${
          el.fit === 'contain' ? 'object-contain' : 'object-cover'
        }`}
        style={{ transform }}
      />
    </div>
  );
}

function renderTextNode(el: DesignTextElement, isEditing: boolean): React.ReactNode {
  if (isEditing) return null;
  const resolvedDir =
    el.dir === 'auto'
      ? /[\u0600-\u06FF]/.test(el.text)
        ? 'rtl'
        : 'ltr'
      : el.dir;

  return (
    <div
      dir={resolvedDir}
      className="w-full h-full whitespace-pre-wrap break-words pointer-events-none select-none"
      style={{
        fontFamily: el.fontFamily,
        fontSize: `${el.fontSize}px`,
        fontWeight: el.fontWeight,
        fontStyle: el.italic ? 'italic' : 'normal',
        textDecoration: el.underline ? 'underline' : 'none',
        color: el.color,
        textAlign: el.align,
        lineHeight: el.lineHeight || 1.25,
        letterSpacing: el.letterSpacing ? `${el.letterSpacing}px` : undefined,
        WebkitTextStroke:
          el.strokeColor && (el.strokeWidth ?? 0) > 0
            ? `${el.strokeWidth}px ${el.strokeColor}`
            : undefined,
        textShadow: el.shadow?.enabled
          ? `${el.shadow.offsetX}px ${el.shadow.offsetY}px ${el.shadow.blur}px ${el.shadow.color}`
          : undefined,
        backgroundColor: el.bgFill && el.bgFill !== 'transparent' ? el.bgFill : undefined,
        borderRadius: el.bgRadius ? `${el.bgRadius}px` : undefined,
        padding: el.bgPadding ? `${el.bgPadding}px` : undefined,
      }}
    >
      {el.text}
    </div>
  );
}

export function DesignElementVisual({
  element,
  isEditing = false,
}: {
  element: DesignElement;
  isEditing?: boolean;
}) {
  if (element.hidden) return null;
  if (element.kind === 'shape') return <>{renderShapeNode(element)}</>;
  if (element.kind === 'icon') return <>{renderIconNode(element)}</>;
  if (element.kind === 'image') return <>{renderImageNode(element)}</>;
  return <>{renderTextNode(element, isEditing)}</>;
}

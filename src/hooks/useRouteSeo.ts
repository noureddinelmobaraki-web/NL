/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Keeps document.title, <meta name="description">, <link rel="canonical">,
 * Open Graph, and Twitter tags synchronized on every SPA route transition.
 */

import { useEffect } from 'react';
import { ROUTE_SEO_META, resolveActiveSeoKey } from '../config/routeSeoMeta';

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function useRouteSeo(
  activeOverlayId: string | null,
  isSeriesOpen: boolean,
  liquidGlassMode: 'orbs' | 'video' | 'sun' | 'books' | 'audiobooks',
): void {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    // Preserve pre-rendered per-song SEO metadata when landed on /NL/song/<slug>/
    if (activeOverlayId === 'music' && /\/song\/[^/]+/i.test(window.location.pathname)) {
      return;
    }

    const key = resolveActiveSeoKey({
      activeOverlayId,
      isSeriesOpen,
      liquidGlassMode,
      pathname: window.location.pathname,
    });
    const meta = ROUTE_SEO_META[key];
    if (!meta) return;

    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertCanonical(meta.canonical);
    upsertMeta('property', 'og:type', meta.ogType ?? 'website');
    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', meta.canonical);
    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
  }, [activeOverlayId, isSeriesOpen, liquidGlassMode]);
}

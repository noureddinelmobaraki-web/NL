/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AdminPageBackgroundsTab — Universal Per-Page Background Manager in `/admin`.
 * Supports uploading WebP/PNG/JPG/AVIF/WebM/MP4 directly to Hugging Face Dataset
 * or pasting direct URLs, adjusting the Prism Glass veil opacity, live previewing,
 * saving, and resetting back to the default optical skin.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Upload,
} from 'lucide-react';
import {
  SITE_BACKGROUND_PAGES,
  clampVeilOpacity,
  clearSiteBackground,
  detectMediaTypeFromUrl,
  fetchSiteBackgrounds,
  loadCachedSiteBackgrounds,
  sanitizePageBackgroundUrl,
  saveSiteBackground,
  uploadSiteBackgroundMedia,
  type PageBackgroundEntry,
  type PageBackgroundMediaType,
  type PageBackgroundsRegistry,
} from '../../../shared/pageBackgroundsClient';
import { PageSkinBackdrop } from '../../../shared/PageSkinBackdrop';
import {
  CRAFT_APP_BY_SLUG,
  type CraftSuiteSlug,
} from '../../../craftSuite/craftSuiteRegistry';
import { ElohimBackdropAdminCard } from '../ElohimBackdropAdminCard';
import { isR2MediaUrl } from '../../../../services/r2DirectUploadService';

export interface AdminPageBackgroundsTabProps {
  adminEmail: string;
}

type SourceMode = 'upload' | 'url';

export const AdminPageBackgroundsTab: React.FC<AdminPageBackgroundsTabProps> = ({
  adminEmail,
}) => {
  const [registry, setRegistry] = useState<PageBackgroundsRegistry>(() =>
    loadCachedSiteBackgrounds(),
  );
  const [loading, setLoading] = useState(false);
  const [selectedPageId, setSelectedPageId] = useState<string>('ai-images');
  const [sourceMode, setSourceMode] = useState<SourceMode>('upload');
  const [draftUrl, setDraftUrl] = useState<string>('');
  const [draftMediaType, setDraftMediaType] = useState<PageBackgroundMediaType>('image');
  const [draftVeilOpacity, setDraftVeilOpacity] = useState<number>(0.42);
  const [draftThumbhash, setDraftThumbhash] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncDraftForPage = (pageId: string, source: PageBackgroundsRegistry) => {
    const existing = source[pageId];
    if (existing) {
      setDraftUrl(existing.url);
      setDraftMediaType(existing.mediaType);
      setDraftVeilOpacity(clampVeilOpacity(existing.veilOpacity));
      setDraftThumbhash(existing.thumbhash ?? null);
    } else {
      setDraftUrl('');
      setDraftMediaType('image');
      setDraftThumbhash(null);
      setDraftVeilOpacity(
        pageId === 'converter'
          ? 0.84
          : pageId === 'magazines'
            ? 0.78
            : pageId === 'music-battle'
              ? 0.74
              : pageId in CRAFT_APP_BY_SLUG
                ? 0.68
                : pageId === 'anime'
                  ? 0.62
                  : pageId === 'welcome-wheel'
                    ? 0.58
                    : pageId === 'vocal-remover'
                      ? 0.45
                      : 0.42,
      );
    }
  };

  const refreshRegistry = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const next = await fetchSiteBackgrounds({ fresh: true });
      setRegistry(next);
      syncDraftForPage(selectedPageId, next);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to fetch site backgrounds registry.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshRegistry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPage = (nextPageId: string) => {
    setSelectedPageId(nextPageId);
    setStatusMessage(null);
    setErrorMessage(null);
    syncDraftForPage(nextPageId, registry);
  };

  const handleUploadFile = async (file: File | null | undefined) => {
    if (!file) return;
    setUploading(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const uploaded = await uploadSiteBackgroundMedia({
        pageId: selectedPageId,
        file,
        adminEmail,
      });
      setDraftUrl(uploaded.url);
      setDraftMediaType(uploaded.mediaType);
      setDraftThumbhash(uploaded.thumbhash ?? null);
      const storageLabel = isR2MediaUrl(uploaded.url) ? 'Cloudflare R2 CDN' : 'Hugging Face';
      setStatusMessage(
        `Uploaded ${uploaded.filename} (${Math.max(1, Math.round(uploaded.size / 1024))} KB) to ${storageLabel}. Click Save to publish.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    const cleanUrl = sanitizePageBackgroundUrl(draftUrl);
    if (!cleanUrl) {
      setErrorMessage('Provide a valid image or video URL (or upload a file first).');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await saveSiteBackground({
        pageId: selectedPageId,
        url: cleanUrl,
        mediaType: draftMediaType,
        veilOpacity: draftVeilOpacity,
        adminEmail,
        previousUrl: registry[selectedPageId]?.url ?? null,
        thumbhash: draftThumbhash,
      });
      setRegistry(res.pages);
      syncDraftForPage(selectedPageId, res.pages);
      setStatusMessage(`Saved background for "${selectedPageId}". Changes are live.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save background.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const prevUrl = registry[selectedPageId]?.url ?? null;
      const next = await clearSiteBackground(selectedPageId, adminEmail, prevUrl);
      setRegistry(next);
      syncDraftForPage(selectedPageId, next);
      setStatusMessage(`Reset "${selectedPageId}" back to the default optical backdrop.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to reset background.');
    } finally {
      setResetting(false);
    }
  };

  const selectedPageMeta = useMemo(
    () =>
      SITE_BACKGROUND_PAGES.find((p) => p.id === selectedPageId) ??
      SITE_BACKGROUND_PAGES[0],
    [selectedPageId],
  );

  const previewEntry = useMemo<PageBackgroundEntry | null>(() => {
    const cleanUrl = sanitizePageBackgroundUrl(draftUrl);
    if (!cleanUrl) return null;
    return {
      url: cleanUrl,
      mediaType: draftMediaType,
      veilOpacity: clampVeilOpacity(draftVeilOpacity),
      updatedAt: new Date().toISOString(),
      ...(draftThumbhash ? { thumbhash: draftThumbhash } : {}),
    };
  }, [draftUrl, draftMediaType, draftVeilOpacity, draftThumbhash]);

  const savedEntry = registry[selectedPageId] ?? null;
  const veilPercent = Math.round(clampVeilOpacity(draftVeilOpacity) * 100);
  const activeCraftApp =
    selectedPageId in CRAFT_APP_BY_SLUG
      ? CRAFT_APP_BY_SLUG[selectedPageId as CraftSuiteSlug]
      : null;

  return (
    <div dir="ltr" className="space-y-5 text-left">
      {/* Header */}
      <div className="nl-studio-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-200">
            <ImageIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-white m-0">Page Backgrounds</h2>
            <p className="text-xs text-zinc-400 m-0 mt-0.5">
              Upload WebP/WebM media to Hugging Face or attach direct URLs behind any redesigned page skin.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void refreshRegistry()}
          className="nl-studio-glass-btn inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <ElohimBackdropAdminCard adminEmail={adminEmail} />

      {/* Status / Error Alerts */}
      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-400/40 bg-rose-500/15 p-3.5 text-xs text-rose-100">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusMessage && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-3.5 text-xs text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Controls Column */}
        <div className="nl-studio-glass-panel space-y-5 rounded-3xl p-5 xl:col-span-7">
          {/* Page Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="nl-admin-bg-page-select"
                className="text-xs font-bold text-zinc-200"
              >
                Target Page
              </label>
              <span className="font-mono text-[11px] text-zinc-400">
                {selectedPageMeta.route} · {selectedPageMeta.skinLabel}
              </span>
            </div>

            <select
              id="nl-admin-bg-page-select"
              value={selectedPageId}
              onChange={(e) => handleSelectPage(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-xs font-semibold text-white focus:border-sky-400 focus:outline-none"
            >
              {SITE_BACKGROUND_PAGES.map((page) => {
                const hasCustom = Boolean(registry[page.id]);
                return (
                  <option key={page.id} value={page.id} className="bg-zinc-950 text-white">
                    {page.label} ({page.id}){hasCustom ? ' — Custom Active' : ''}
                  </option>
                );
              })}
            </select>

            {selectedPageId === 'welcome-wheel' && (
              <p className="m-0 rounded-xl border border-indigo-400/25 bg-indigo-500/10 px-3 py-2 text-[11px] leading-relaxed text-indigo-100/90">
                Applies exclusively to the standalone <span className="font-mono font-bold">/</span> Welcome World Wheel landing page. The Dynamic Island World Switcher overlay stays transparent over your active page.
              </p>
            )}
          </div>

          {/* Source Mode Tabs */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setSourceMode('upload')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  sourceMode === 'upload'
                    ? 'bg-sky-500/25 text-white border border-sky-400/50'
                    : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload to Hugging Face</span>
              </button>

              <button
                type="button"
                onClick={() => setSourceMode('url')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  sourceMode === 'url'
                    ? 'bg-sky-500/25 text-white border border-sky-400/50'
                    : 'text-zinc-400 hover:text-white border border-transparent'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Direct URL</span>
              </button>
            </div>

            {sourceMode === 'upload' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const dropped = e.dataTransfer.files?.[0];
                  void handleUploadFile(dropped);
                }}
                className={`flex flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center transition ${
                  dragOver
                    ? 'border-sky-400 bg-sky-500/15'
                    : 'border-white/20 bg-black/35 hover:border-white/35'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/webp,image/png,image/jpeg,image/avif,video/webm,video/mp4,.webp,.png,.jpg,.jpeg,.avif,.webm,.mp4"
                  className="hidden"
                  onChange={(e) => {
                    const chosen = e.target.files?.[0];
                    e.target.value = '';
                    void handleUploadFile(chosen);
                  }}
                />
                {uploading ? (
                  <div className="flex flex-col items-center gap-2 text-sky-200">
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <span className="text-xs font-bold">Uploading media to Hugging Face...</span>
                  </div>
                ) : (
                  <>
                    <Upload className="mb-2 h-6 w-6 text-sky-300" />
                    <p className="text-xs font-bold text-white m-0">
                      Drop WebP, PNG, JPG, WebM, or MP4 here
                    </p>
                    <p className="mt-1 text-[11px] text-zinc-400 m-0">
                      Max 15 MB · Served via Worker proxy with immutable edge caching
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="nl-studio-glass-btn mt-3.5 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Choose File</span>
                    </button>
                  </>
                )}
              </div>
            ) : null}

            {/* URL Field (visible in both modes so uploaded URL is immediately inspectable/editable) */}
            <div className="space-y-2">
              <label
                htmlFor="nl-admin-bg-url-input"
                className="block text-xs font-bold text-zinc-200"
              >
                Background Media URL
              </label>
              <input
                id="nl-admin-bg-url-input"
                type="url"
                value={draftUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftUrl(val);
                  setDraftThumbhash(null);
                  if (val.trim()) {
                    setDraftMediaType(detectMediaTypeFromUrl(val));
                  }
                }}
                placeholder="https://... (WebP, PNG, JPG, WebM, MP4, or Vault/HF URL)"
                className="w-full rounded-xl border border-white/15 bg-black/60 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {/* Manual Media Type Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5">
              <span className="text-xs font-semibold text-zinc-300">Media Type</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDraftMediaType('image')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    draftMediaType === 'image'
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-white/[0.04] text-zinc-300 hover:text-white'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraftMediaType('video')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    draftMediaType === 'video'
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-white/[0.04] text-zinc-300 hover:text-white'
                  }`}
                >
                  <Film className="h-3.5 w-3.5" />
                  <span>Video</span>
                </button>
              </div>
            </div>
          </div>

          {/* Prism Veil Intensity Slider */}
          <div className="space-y-2 rounded-2xl border border-white/10 bg-black/35 p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="nl-admin-bg-veil-slider"
                className="inline-flex items-center gap-2 text-xs font-bold text-zinc-200"
              >
                <Sliders className="h-3.5 w-3.5 text-sky-300" />
                <span>Prism Veil Intensity</span>
              </label>
              <span className="font-mono text-xs font-bold tabular-nums text-sky-200">
                {veilPercent}%
              </span>
            </div>
            <input
              id="nl-admin-bg-veil-slider"
              type="range"
              min={0.15}
              max={0.85}
              step={0.01}
              value={draftVeilOpacity}
              onChange={(e) => setDraftVeilOpacity(clampVeilOpacity(parseFloat(e.target.value)))}
              className="w-full accent-sky-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-zinc-400">
              <span>15% (More Vivid Media)</span>
              <span>85% (Brighter Crystal Frost)</span>
            </div>
          </div>

          {/* Save & Reset Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={resetting || saving || (!savedEntry && !draftUrl)}
              onClick={() => void handleReset()}
              className="nl-studio-glass-btn inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              {resetting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              <span>Reset to Default</span>
            </button>

            <button
              type="button"
              disabled={saving || uploading || !sanitizePageBackgroundUrl(draftUrl)}
              onClick={() => void handleSave()}
              className="nl-studio-glass-btn-primary inline-flex min-h-[40px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save Background</span>
            </button>
          </div>
        </div>

        {/* Live Mini Preview Column */}
        <div className="nl-studio-glass-panel flex flex-col gap-3 rounded-3xl p-5 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-white m-0">
              {activeCraftApp
                ? `Live Obsidian Studio Preview (${activeCraftApp.label})`
                : selectedPageId === 'welcome-wheel'
                  ? 'Live Welcome World Wheel Preview'
                  : selectedPageId === 'vocal-remover'
                    ? 'Live Retro Windows 95 Audio Studio Preview'
                    : selectedPageId === 'photo-lab'
                    ? 'Live Minimalism & Swiss Style Preview'
                    : selectedPageId === 'music-battle'
                      ? 'Live Y2K Chrome Signal Mesh Preview'
                      : selectedPageId === 'anime'
                        ? 'Live Bossa Nova Lounge Preview'
                        : selectedPageId === 'converter'
                          ? 'Live Cassette Futurism Preview'
                          : selectedPageId === 'magazines'
                            ? 'Live Minimal-Retro Preview'
                            : selectedPageId === 'art'
                              ? 'Live Gallery Zine Preview'
                              : selectedPageId === 'chat'
                                ? 'Live Neo-Brutalist Preview'
                                : 'Live Prism Glass Preview'}
            </h3>
            <span className="font-mono text-[11px] text-zinc-400">
              {previewEntry
                ? `${previewEntry.mediaType.toUpperCase()} · Veil ${veilPercent}%`
                : activeCraftApp
                  ? 'Default Obsidian Studio & 28px Grid'
                  : selectedPageId === 'welcome-wheel'
                    ? 'Default Obsidian Studio Stage'
                    : selectedPageId === 'vocal-remover'
                      ? 'Default Win95 Teal (#008080) & Pixel Dither'
                      : selectedPageId === 'photo-lab'
                      ? 'Default Swiss Paper & 24px Hairline Grid'
                      : selectedPageId === 'music-battle'
                        ? 'Default Brushed Aluminum & Signal Mesh'
                        : selectedPageId === 'anime'
                          ? 'Default Copacabana Azul Noturno'
                          : selectedPageId === 'converter'
                            ? 'Default Warm Putty Hardware'
                            : selectedPageId === 'magazines'
                              ? 'Default Archival Newsprint'
                              : selectedPageId === 'art'
                                ? 'Default Archival Grid'
                                : selectedPageId === 'chat'
                                  ? 'Default Paper & Micro-Dot'
                                  : 'Default Optical Backdrop'}
            </span>
          </div>

          <div className="relative h-[300px] w-full overflow-hidden rounded-2xl border border-white/15 bg-slate-100">
            <PageSkinBackdrop
              pageId={selectedPageId}
              variant={
                activeCraftApp
                  ? 'obsidian-studio'
                  : selectedPageId === 'welcome-wheel'
                    ? 'welcome-wheel-obsidian'
                    : selectedPageId === 'vocal-remover'
                      ? 'retro-win95-desktop'
                      : selectedPageId === 'photo-lab'
                      ? 'swiss-grid-paper'
                      : selectedPageId === 'music-battle'
                        ? 'y2k-chrome'
                        : selectedPageId === 'anime'
                          ? 'bossa-nova-lounge'
                          : selectedPageId === 'converter'
                            ? 'cassette-putty'
                            : selectedPageId === 'magazines'
                              ? 'minimal-retro-paper'
                              : selectedPageId === 'chat' || selectedPageId === 'art'
                                ? 'neobrutal-paper'
                                : 'prism-crystal-light'
              }
              overrideEntry={previewEntry}
              previewMode
            />

            {/* Sample Skin Workstation Card inside Preview */}
            {activeCraftApp ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4 text-zinc-100">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#141417]/90 px-3 py-2 backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: activeCraftApp.accentHex }}
                    />
                    <span className="text-xs font-extrabold tracking-tight">
                      NL {activeCraftApp.label}
                    </span>
                  </div>
                  <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[9px] font-bold text-zinc-300">
                    {activeCraftApp.craftSlug.toUpperCase()} · WASM
                  </span>
                </div>

                <div className="space-y-2 rounded-2xl border border-white/10 bg-[#121216]/90 p-3.5 backdrop-blur-md">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{activeCraftApp.subtitle}</span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      ~{activeCraftApp.approxSizeMb} MB
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full w-4/5 rounded-full"
                      style={{ backgroundColor: activeCraftApp.accentHex }}
                    />
                  </div>
                  <p className="m-0 text-[11px] text-zinc-400">
                    Full-screen WebAssembly studio backdrop preview for {activeCraftApp.route}.
                  </p>
                </div>
              </div>
            ) : selectedPageId === 'welcome-wheel' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4 text-slate-100">
                <div className="flex items-center justify-between rounded-full border border-white/12 bg-[#0b0d15]/85 px-3 py-1.5">
                  <span className="text-[11px] font-extrabold tracking-wide text-white">
                    NL WORLD WHEEL
                  </span>
                  <span className="font-mono text-[9px] font-bold text-indigo-300">
                    / · STANDALONE STAGE
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
                  <div className="sm:col-span-6 flex items-center justify-center">
                    <div className="relative flex h-32 w-32 items-center justify-center rounded-full border border-indigo-400/35 bg-[#090b13]/85 shadow-[0_0_28px_rgba(79,70,229,0.22)]">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-white/5 font-mono text-[10px] font-extrabold tracking-widest text-white">
                        NL
                      </div>
                      <span className="absolute top-2 h-1.5 w-1.5 rounded-full bg-indigo-400" />
                      <span className="absolute right-2 h-1.5 w-1.5 rounded-full bg-amber-400" />
                      <span className="absolute bottom-2 h-1.5 w-1.5 rounded-full bg-sky-400" />
                      <span className="absolute left-2 h-1.5 w-1.5 rounded-full bg-rose-400" />
                    </div>
                  </div>
                  <div className="sm:col-span-6 space-y-2">
                    <div className="rounded-xl border border-white/12 bg-[#0d101b]/88 p-2.5">
                      <div className="font-mono text-[8px] uppercase tracking-wider text-amber-300">
                        SPIRIT CARD · 01
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-bold text-white">
                        AI Images Studio
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/12 bg-[#0d101b]/88 p-2.5">
                      <div className="font-mono text-[8px] uppercase tracking-wider text-indigo-300">
                        SPIRIT CARD · 02
                      </div>
                      <div className="mt-0.5 truncate text-[11px] font-bold text-white">
                        NL Music Battle
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between font-mono text-[9px] text-slate-400">
                  <span>OBSIDIAN STAGE VEIL</span>
                  <span>OVERLAY STAYS TRANSPARENT</span>
                </div>
              </div>
            ) : selectedPageId === 'music-battle' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4 text-[#162736]">
                <div className="flex items-center justify-between rounded-[6px_16px_6px_6px] border border-[#9cb0c5] bg-gradient-to-b from-[#edf2f7] to-[#d6e0ea] px-3 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_3px_10px_rgba(33,57,78,0.12)]">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#20627a]" />
                    <span className="text-xs font-bold italic tracking-tight">MUSIC BATTLE DECK</span>
                  </div>
                  <span className="rounded bg-[#21394e] px-2 py-0.5 font-mono text-[9px] font-bold text-[#e5f4fa]">
                    MATCH 04 / 16
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[12px_22px_12px_12px] border border-[#9cb0c5] bg-[#f4f7fa]/90 p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <div className="mb-1.5 h-12 rounded-[6px] bg-gradient-to-br from-[#21394e] to-[#20627a] p-1.5 font-mono text-[8px] text-[#e5f4fa]">
                      TRACK A · PLAYING
                    </div>
                    <div className="truncate text-[11px] font-bold">Signal Mesh Anthem</div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[#cfd7e1] overflow-hidden">
                      <div className="h-full w-3/4 bg-[#66c5e0]" />
                    </div>
                  </div>
                  <div className="rounded-[12px_22px_12px_12px] border border-[#9cb0c5] bg-[#f4f7fa]/90 p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                    <div className="mb-1.5 h-12 rounded-[6px] bg-gradient-to-br from-[#35536d] to-[#1a344c] p-1.5 font-mono text-[8px] text-[#7cd3e8]">
                      TRACK B · READY
                    </div>
                    <div className="truncate text-[11px] font-bold">Chrome Horizon</div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[#cfd7e1] overflow-hidden">
                      <div className="h-full w-1/3 bg-[#20627a]" />
                    </div>
                  </div>
                </div>
              </div>
            ) : selectedPageId === 'anime' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4 text-[#FFF8E7]">
                <div className="flex items-center justify-between rounded-full border border-[#D4A574]/30 bg-[#1B2838]/90 px-3.5 py-2">
                  <span className="font-serif text-xs font-semibold tracking-wide text-[#FFF8E7]">
                    Bossa Nova Lounge
                  </span>
                  <span className="rounded-full border border-[#D4A574]/40 bg-[#2E6B8A]/35 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#D4A574]">
                    SIDE A · SUB
                  </span>
                </div>

                <div className="space-y-2 rounded-xl border border-[#D4A574]/28 bg-[#223246]/90 p-3.5">
                  <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#D4A574]">
                    FEATURED PRESSING · 1958 COPACABANA
                  </div>
                  <div className="font-serif text-sm font-semibold text-[#FFF8E7]">
                    Midnight Jazz in Rio
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="rounded-full bg-[#D4A574] px-2.5 py-1 text-[10px] font-bold text-[#3C2415]">
                      Watch Now
                    </span>
                    <span className="font-mono text-[10px] text-[#E8735A]">9.1 / 10</span>
                  </div>
                </div>
              </div>
            ) : selectedPageId === 'converter' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4 text-[#1C1B18]">
                <div className="flex items-center justify-between rounded-[4px] border border-[#6E685C] bg-[#F2EFE9] px-3 py-2 shadow-[inset_0_1px_0_#FAF8F4,0_2px_0_#B9B2A3]">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#17663D]" />
                    <span className="text-xs font-bold tracking-tight">NL CONVERTER DECK</span>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-[#4B473F]">
                    READY · 6 TOOLS
                  </span>
                </div>

                <div className="rounded-[4px] border border-[#1C1B18] bg-[#19201B] px-3 py-2 font-mono text-[10px] text-[#5CE6A0] shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]">
                  <div className="flex items-center justify-between text-[9px] text-[#F5A623]">
                    <span>NEMOTRON 3 ULTRA 550B</span>
                    <span>VFD READY</span>
                  </div>
                  <div className="mt-1 truncate">&gt; Convert clip.mov to 720p MP4</div>
                </div>

                <div className="flex items-center justify-between rounded-[4px] border border-[#B9B2A3] bg-[#D8D3C6] p-3 shadow-[inset_0_2px_5px_rgba(28,27,24,0.16)]">
                  <div>
                    <div className="text-[11px] font-bold">INSERT MEDIA OR DROP FILE</div>
                    <div className="font-mono text-[9px] text-[#59544B]">
                      LOCAL ENGINE · ZERO UPLOAD
                    </div>
                  </div>
                  <span className="rounded-[4px] border border-[#7E2304] bg-[#B53508] px-2.5 py-1.5 font-mono text-[9px] font-bold text-[#FAF8F4] shadow-[0_2px_0_#6B1D03]">
                    UPLOAD
                  </span>
                </div>
              </div>
            ) : selectedPageId === 'magazines' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between rounded-[3px] border border-[#1D232A] bg-[#FBF9F4] px-3 py-2 text-[#1D232A] shadow-[2px_2px_0_rgba(29,35,42,0.85)]">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-[#D94B2B]" />
                    <span className="text-xs font-bold tracking-tight">MAGAZINES ARCHIVE</span>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-[#1F6B5C]">
                    128 TITLES
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-[3px] border border-[#1D232A]/30 bg-[#FBF9F4] p-1.5 text-[#1D232A] shadow-sm">
                    <div className="mb-1.5 h-16 rounded-[2px] border border-[#1D232A]/20 bg-[#EAE4D7] flex items-end p-1.5">
                      <span className="rounded-[2px] border border-[#1D232A] bg-[#B9381C] px-1 py-0.5 font-mono text-[8px] font-bold text-[#FBF9F4]">
                        BYTE · 1984
                      </span>
                    </div>
                    <div className="truncate text-[11px] font-bold">Small Systems Journal</div>
                    <div className="truncate font-mono text-[9px] text-[#4C5560]">PDF · 2-PAGE SPREAD</div>
                  </div>
                  <div className="rounded-[3px] border border-[#1D232A]/30 bg-[#FBF9F4] p-1.5 text-[#1D232A] shadow-sm">
                    <div className="mb-1.5 h-16 rounded-[2px] border border-[#1D232A]/20 bg-[#EAE4D7] flex items-end p-1.5">
                      <span className="rounded-[2px] border border-[#1D232A] bg-[#1F6B5C] px-1 py-0.5 font-mono text-[8px] font-bold text-[#FBF9F4]">
                        MAJID · 1989
                      </span>
                    </div>
                    <div className="truncate text-[11px] font-bold">Arabic Retro Press</div>
                    <div className="truncate font-mono text-[9px] text-[#4C5560]">ARCHIVE EDITION</div>
                  </div>
                </div>
              </div>
            ) : selectedPageId === 'art' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between rounded-md border-2 border-[#111111] bg-white px-3 py-2 text-[#111111] shadow-[3px_3px_0_0_#111111]">
                  <span className="text-xs font-extrabold tracking-tight">NL ART HUB</span>
                  <span className="rounded border-2 border-[#111111] bg-[#A3E635] px-1.5 py-0.5 font-mono text-[10px] font-bold">
                    240 WORKS
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-md border-[3px] border-[#111111] bg-white p-2 text-[#111111] shadow-[4px_4px_0_0_#111111]">
                    <div className="mb-2 h-16 rounded-sm border-2 border-[#111111] bg-[#FF5A36]" />
                    <div className="truncate text-[11px] font-extrabold">The Night Watch</div>
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <span className="truncate font-mono text-[9px] text-[#44403C]">1642</span>
                      <span className="rounded border border-[#111111] bg-[#FFD23F] px-1 py-0.5 font-mono text-[8px] font-bold">
                        RIJKS
                      </span>
                    </div>
                  </div>
                  <div className="rounded-md border-[3px] border-[#111111] bg-white p-2 text-[#111111] shadow-[4px_4px_0_0_#111111]">
                    <div className="mb-2 h-16 rounded-sm border-2 border-[#111111] bg-[#2563EB]" />
                    <div className="truncate text-[11px] font-extrabold">Water Lilies</div>
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <span className="truncate font-mono text-[9px] text-[#44403C]">1906</span>
                      <span className="rounded border border-[#111111] bg-[#ECE6D6] px-1 py-0.5 font-mono text-[8px] font-bold">
                        AIC
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : selectedPageId === 'chat' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between rounded-lg border-2 border-[#111111] bg-white px-3 py-2 text-[#111111] shadow-[3px_3px_0_0_#111111]">
                  <span className="text-xs font-extrabold">AI Chat</span>
                  <span className="rounded border-2 border-[#111111] bg-[#B8F2E6] px-1.5 py-0.5 font-mono text-[10px] font-bold">
                    Auto Router
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="ml-auto max-w-[78%] rounded-lg border-2 border-[#111111] bg-[#FFE566] px-3 py-2 text-[11px] font-semibold text-[#111111] shadow-[3px_3px_0_0_#111111]">
                    Summarize the release checklist.
                  </div>
                  <div className="max-w-[88%] rounded-lg border-2 border-[#111111] bg-white p-3 text-[#111111] shadow-[4px_4px_0_0_#111111]">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="rounded border border-[#111111] bg-[#B8F2E6] px-1.5 py-0.5 font-mono text-[9px] font-bold">
                        GPT-OSS 120B
                      </span>
                      <span className="font-mono text-[9px] text-[#4A4A46]">WCAG AA</span>
                    </div>
                    <p className="m-0 text-[11px] leading-relaxed text-[#111111]">
                      Sharp ink legibility check over the warm paper micro-dot veil.
                    </p>
                  </div>
                </div>
              </div>
            ) : selectedPageId === 'vocal-remover' ? (
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div
                  className="bg-[#C0C0C0] p-1 text-[#1A1A1A]"
                  style={{
                    borderTop: '2px solid #FFFFFF',
                    borderLeft: '2px solid #FFFFFF',
                    borderRight: '2px solid #404040',
                    borderBottom: '2px solid #404040',
                  }}
                >
                  <div
                    className="flex items-center justify-between px-2 py-1 text-[10px] font-bold text-white"
                    style={{ background: 'linear-gradient(90deg, #000080, #1084D0)' }}
                  >
                    <span>NL_VOCAL_REMOVER.EXE</span>
                    <span className="font-mono">WAV 16-BIT</span>
                  </div>
                  <div className="mt-2 bg-white p-2 text-[11px] text-[#1A1A1A] border border-[#808080]">
                    BS-RoFormer 124-Band · Cleanvoice v2 · Auphonic
                  </div>
                </div>
                <div
                  className="bg-[#C0C0C0] p-2 text-[#1A1A1A]"
                  style={{
                    borderTop: '2px solid #FFFFFF',
                    borderLeft: '2px solid #FFFFFF',
                    borderRight: '2px solid #404040',
                    borderBottom: '2px solid #404040',
                  }}
                >
                  <div className="flex gap-1 bg-white p-1 border border-[#808080]">
                    {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                      <span key={idx} className="h-3 flex-1 bg-[#000080]" />
                    ))}
                    <span className="h-3 flex-1 bg-[#DFDFDF]" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative z-10 flex h-full flex-col justify-between p-4">
                <div className="flex items-center justify-between rounded-xl border border-slate-900/10 bg-white/80 px-3 py-2 text-slate-900 shadow-sm backdrop-blur-md">
                  <span className="text-xs font-extrabold">{selectedPageMeta.label}</span>
                  <span className="font-mono text-[10px] text-slate-600">{selectedPageMeta.route}</span>
                </div>

                <div className="space-y-2 rounded-2xl border border-slate-900/10 bg-white/75 p-3.5 text-slate-900 shadow-md backdrop-blur-md">
                  <div className="text-xs font-bold text-slate-900">FLUX.2 Dev</div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-slate-900/10">
                    <div className="h-full w-[95%] rounded-full bg-gradient-to-r from-sky-500 to-violet-600" />
                  </div>
                  <p className="text-[11px] text-slate-700 m-0">
                    Sample frosted surface legibility check over the active veil.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-3 text-[11px] text-zinc-400">
            {savedEntry ? (
              <div className="space-y-1">
                <div className="font-semibold text-zinc-200">Currently Published</div>
                <div className="truncate font-mono text-[10px] text-sky-300">{savedEntry.url}</div>
                <div className="font-mono text-[10px] text-zinc-400">
                  Type: {savedEntry.mediaType} · Veil: {Math.round(savedEntry.veilOpacity * 100)}%
                </div>
              </div>
            ) : (
              <span>
                No custom background published for {selectedPageId}. Using{' '}
                {activeCraftApp
                  ? 'default Obsidian Studio & 28px hairline grid'
                  : selectedPageId === 'welcome-wheel'
                    ? 'default Obsidian Studio Stage (applies only to / Welcome Wheel; Dynamic Island overlay stays transparent)'
                    : selectedPageId === 'vocal-remover'
                      ? 'default Retro Windows 95 Teal (#008080) desktop with subtle pixel dither'
                      : selectedPageId === 'music-battle'
                    ? 'default brushed aluminum & Y2K signal mesh'
                    : selectedPageId === 'anime'
                      ? 'default Copacabana Azul Noturno & warm vinyl groove canvas'
                      : selectedPageId === 'converter'
                        ? 'default warm ABS putty & machined calibration grid'
                        : selectedPageId === 'magazines'
                          ? 'default archival newsprint & editorial grid'
                          : selectedPageId === 'art'
                            ? 'default archival paper & gallery grid'
                            : selectedPageId === 'chat'
                              ? 'default warm paper & micro-dot canvas'
                              : 'default daylight caustics'}
                .
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminPageBackgroundsTab;

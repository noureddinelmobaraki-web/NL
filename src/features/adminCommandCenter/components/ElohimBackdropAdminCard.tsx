/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Compact Admin card for Elohim's Sanctum (`/`) optional backdrop media (image or video).
 */

import React, { useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle2, Film, Image as ImageIcon, Loader2, RotateCcw, Save, Upload,
} from 'lucide-react';
import {
  clearElohimBackdrop, detectElohimBackdropType, sanitizeElohimBackdropUrl,
  saveElohimBackdrop, uploadElohimBackdropFile, useElohimBackdropConfig,
  type ElohimBackdropConfig,
} from '../../elohimConcierge/elohimBackdropConfig';
import { ElohimBackdropMedia } from '../../elohimConcierge/ElohimBackdropMedia';
import type { PageBackgroundMediaType } from '../../shared/pageBackgroundsClient';

export interface ElohimBackdropAdminCardProps {
  adminEmail: string;
}

interface DraftBackdrop {
  url: string;
  mediaType: PageBackgroundMediaType;
}

export const ElohimBackdropAdminCard: React.FC<ElohimBackdropAdminCardProps> = ({ adminEmail }) => {
  const { backdrop: activeBackdrop } = useElohimBackdropConfig();
  const [localDraft, setLocalDraft] = useState<DraftBackdrop | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const draftUrl = localDraft ? localDraft.url : (activeBackdrop?.url ?? '');
  const draftType: PageBackgroundMediaType = localDraft
    ? localDraft.mediaType
    : (activeBackdrop?.mediaType ?? 'image');

  const cleanDraftUrl = sanitizeElohimBackdropUrl(draftUrl);
  const previewConfig: ElohimBackdropConfig | null = cleanDraftUrl
    ? { url: cleanDraftUrl, mediaType: draftType, updatedAt: activeBackdrop?.updatedAt ?? '' }
    : null;

  const handleUrlChange = (value: string) => {
    setError(null);
    setStatus(null);
    setLocalDraft({
      url: value,
      mediaType: value.trim() ? detectElohimBackdropType(value) : draftType,
    });
  };

  const handleUpload = async (file: File | null | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setStatus(null);
    try {
      const uploaded = await uploadElohimBackdropFile(file, adminEmail);
      setLocalDraft({ url: uploaded.url, mediaType: uploaded.mediaType });
      setStatus(`Uploaded ${uploaded.filename} (${Math.max(1, Math.round(uploaded.size / 1024))} KB). Click Save to publish.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async () => {
    if (!cleanDraftUrl) {
      setError('Enter a valid https:// image or video URL (or upload a file first).');
      return;
    }
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const res = await saveElohimBackdrop(cleanDraftUrl, adminEmail, draftType);
      setLocalDraft(null);
      setStatus(res.persistedRemote
        ? 'Saved Elohim backdrop globally for all visitors.'
        : 'Saved locally in browser fallback (remote sync unavailable).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save backdrop.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setClearing(true);
    setError(null);
    setStatus(null);
    try {
      const res = await clearElohimBackdrop(adminEmail);
      setLocalDraft(null);
      setStatus(res.persistedRemote
        ? 'Cleared Elohim backdrop. Default obsidian+emerald fog restored.'
        : 'Cleared local fallback. Default obsidian+emerald fog restored.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear backdrop.');
    } finally {
      setClearing(false);
    }
  };

  const busy = uploading || saving || clearing;

  return (
    <section dir="ltr" className="nl-studio-glass-panel rounded-3xl p-5 space-y-4 text-left" aria-label="Elohim Sanctum Backdrop Media">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/15 text-emerald-200">
            {draftType === 'video' ? <Film className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-white m-0">Elohim Sanctum Backdrop (/)</h3>
            <p className="text-xs text-zinc-400 m-0 mt-0.5">
              Optional image (.jpg/.png/.webp/.avif) or video (.mp4/.webm) placed underneath the fog layers.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || (!activeBackdrop && !draftUrl.trim())}
          onClick={() => void handleClear()}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-200 cursor-pointer disabled:opacity-45"
        >
          {clearing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
          <span>Reset to Fog</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="url"
          value={draftUrl}
          onChange={(e) => handleUrlChange(e.target.value)}
          placeholder="https://example.com/sanctum-backdrop.webp or .mp4"
          className="flex-1 min-w-0 min-h-[44px] lg:min-h-0 rounded-xl border border-white/15 bg-black/35 px-3.5 py-2 text-base lg:text-xs text-white placeholder:text-zinc-500 focus:border-emerald-400/60 focus:outline-none"
          aria-label="Elohim backdrop media URL"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/webp,image/png,image/jpeg,image/avif,video/webm,video/mp4"
          className="hidden"
          onChange={(e) => void handleUpload(e.target.files?.[0])}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="nl-studio-glass-btn inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          <span>Upload</span>
        </button>
        <button
          type="button"
          disabled={busy || !cleanDraftUrl}
          onClick={() => void handleSave()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-4 py-2 text-xs font-extrabold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer disabled:opacity-45"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>Save</span>
        </button>
      </div>

      {previewConfig && (
        <div className="relative h-28 w-full overflow-hidden rounded-2xl border border-white/10 bg-[#050508]">
          <ElohimBackdropMedia overrideConfig={previewConfig} />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'radial-gradient(60% 60% at 50% 45%, rgba(16,185,129,0.14), rgba(5,5,8,0.68))' }}
          />
          <span className="relative z-10 m-2 inline-block rounded-lg bg-black/60 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-200">
            Preview ({previewConfig.mediaType})
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/15 p-2.5 text-xs text-rose-100">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-300" />
          <span>{error}</span>
        </div>
      )}
      {status && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-2.5 text-xs text-emerald-100">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <span>{status}</span>
        </div>
      )}
    </section>
  );
};

export default ElohimBackdropAdminCard;

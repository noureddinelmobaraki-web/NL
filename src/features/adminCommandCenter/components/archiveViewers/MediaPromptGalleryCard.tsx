/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Liquid Glass Media & Prompt Gallery Card for HF Archive items (Images, Video, Audio,
 * Profile Avatars, Prompts). Supports authenticated Blob preview, prompt copy,
 * 1-click "تعيين كصورة بروفايل" for profile avatars, soft-delete restore, and permanent purge.
 */

import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  RotateCcw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { fetchAdminVaultFileBlob } from '../../../universalVault/universalVaultClient';
import {
  UNIVERSAL_CATEGORY_LABELS_AR,
  UNIVERSAL_TOOL_LABELS_AR,
  type UniversalVaultRecord,
} from '../../../universalVault/universalVaultTypes';
import { sanitizeSafeHref } from '../../types/adminCommandCenter.types';

export interface MediaPromptGalleryCardProps {
  item: UniversalVaultRecord;
  adminEmail: string;
  busy?: boolean;
  onRestore?: (item: UniversalVaultRecord) => void;
  onPurge?: (item: UniversalVaultRecord) => void;
  onInspectChat?: (item: UniversalVaultRecord) => void;
  onSetAsProfileAvatar?: (item: UniversalVaultRecord) => void;
}

export const MediaPromptGalleryCard: React.FC<MediaPromptGalleryCardProps> = ({
  item,
  adminEmail,
  busy = false,
  onRestore,
  onPurge,
  onInspectChat,
  onSetAsProfileAvatar,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const mime = (item.mimeType || '').toLowerCase();
  const isImage =
    item.category === 'images' ||
    item.category === 'profiles' ||
    mime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|avif)$/i.test(item.filePath || '');
  const isVideo =
    mime.startsWith('video/') ||
    item.tool === 'aiVideo' ||
    /\.(mp4|webm|mov)$/i.test(item.filePath || '');
  const isAudio =
    item.category === 'tts' ||
    item.tool === 'voiceCloning' ||
    item.tool === 'aiMusic' ||
    mime.startsWith('audio/') ||
    /\.(mp3|wav|ogg|m4a|flac)$/i.test(item.filePath || '');
  const isChat = item.category === 'chat' || item.category === 'calls';

  const promptText =
    (typeof item.payload?.prompt === 'string' && item.payload.prompt) ||
    (typeof item.payload?.text === 'string' && item.payload.text) ||
    item.summary ||
    '';

  const modelLabel =
    typeof item.payload?.model === 'string'
      ? item.payload.model
      : typeof item.payload?.modelId === 'string'
        ? item.payload.modelId
        : null;

  useEffect(() => {
    if (!item.fileUrl || (!isImage && !isVideo && !isAudio) || !adminEmail) return;
    let active = true;
    let createdUrl: string | null = null;
    const controller = new AbortController();
    setMediaLoading(true);

    void fetchAdminVaultFileBlob(item.fileUrl, adminEmail, controller.signal)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        /* fallback gracefully to direct URL if public */
      })
      .finally(() => {
        if (active) setMediaLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [adminEmail, isAudio, isImage, isVideo, item.fileUrl]);

  useEffect(() => {
    if (!item.audioFileUrl || !adminEmail) return;
    let active = true;
    let createdUrl: string | null = null;
    const controller = new AbortController();

    void fetchAdminVaultFileBlob(item.audioFileUrl, adminEmail, controller.signal)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setAudioBlobUrl(createdUrl);
      })
      .catch(() => {
        /* ignore */
      });

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [adminEmail, item.audioFileUrl]);

  const safeDirectUrl = sanitizeSafeHref(item.fileUrl);
  const resolvedMediaSrc = blobUrl || safeDirectUrl || undefined;

  const handleCopyPrompt = async () => {
    if (!promptText) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1600);
    } catch {
      /* ignore */
    }
  };

  return (
    <article
      dir="rtl"
      className={`nl-studio-glass-surface rounded-2xl overflow-hidden flex flex-col border transition ${
        item.deletedByUser ? 'border-amber-400/40' : 'border-white/12 hover:border-sky-400/40'
      }`}
    >
      {/* Preview Area */}
      <div className="relative bg-black/50 min-h-[156px] flex items-center justify-center overflow-hidden">
        {mediaLoading && (
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
            <span>جاري التحميل...</span>
          </div>
        )}

        {!mediaLoading && isImage && resolvedMediaSrc && (
          <img
            src={resolvedMediaSrc}
            alt={item.title || 'صورة مؤرشفة'}
            loading="lazy"
            className="w-full h-48 object-cover"
          />
        )}

        {!mediaLoading && isVideo && resolvedMediaSrc && (
          <video
            src={resolvedMediaSrc}
            controls
            preload="metadata"
            className="w-full h-48 object-cover bg-black"
          />
        )}

        {!mediaLoading && isAudio && (resolvedMediaSrc || audioBlobUrl) && (
          <div className="w-full p-4 space-y-2 text-center">
            <Music className="h-8 w-8 mx-auto text-sky-300" />
            <audio
              controls
              preload="none"
              src={audioBlobUrl || resolvedMediaSrc}
              className="w-full h-9"
            />
          </div>
        )}

        {!mediaLoading && !resolvedMediaSrc && !isAudio && (
          <div className="flex flex-col items-center gap-1.5 py-6 text-zinc-400">
            {isImage ? (
              <ImageIcon className="h-7 w-7" />
            ) : isVideo ? (
              <Film className="h-7 w-7" />
            ) : (
              <FileText className="h-7 w-7" />
            )}
            <span className="text-[11px]">
              {UNIVERSAL_CATEGORY_LABELS_AR[item.category] ?? item.category}
            </span>
          </div>
        )}

        {/* Top Badges */}
        <div className="absolute top-2 right-2 flex flex-wrap items-center gap-1">
          <span className="rounded-lg border border-white/20 bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
            {UNIVERSAL_TOOL_LABELS_AR[item.tool] ?? item.tool}
          </span>
          {item.deletedByUser && (
            <span className="rounded-lg border border-amber-400/45 bg-amber-500/25 px-2 py-0.5 text-[10px] font-bold text-amber-100 backdrop-blur-md">
              محذوف عند المستخدم
            </span>
          )}
        </div>
      </div>

      {/* Metadata & Prompt Body */}
      <div className="p-3.5 flex-1 flex flex-col gap-2.5">
        <div className="space-y-1">
          <h4 className="text-xs font-extrabold text-white m-0 line-clamp-1">
            {item.title || 'عنصر مؤرشف'}
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-400">
            <span>{item.authorName || item.userKey}</span>
            {modelLabel && (
              <span className="rounded border border-sky-400/30 bg-sky-500/15 px-1.5 py-0.5 font-mono text-sky-200">
                {modelLabel}
              </span>
            )}
            <span className="mr-auto font-mono">
              {new Date(item.createdAt).toLocaleDateString('ar-MA')}
            </span>
          </div>
        </div>

        {promptText && (
          <div className="rounded-xl border border-white/10 bg-black/35 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-zinc-400">الوصف / البرومبت</span>
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="inline-flex items-center gap-1 text-[10px] text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                {copiedPrompt ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-300" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-zinc-200 leading-relaxed line-clamp-3 m-0">
              {promptText}
            </p>
          </div>
        )}

        {/* Action Row */}
        <div className="mt-auto pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5">
          {isChat && onInspectChat && (
            <button
              type="button"
              onClick={() => onInspectChat(item)}
              className="nl-studio-glass-btn inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-sky-300" />
              <span>قراءة المحادثة</span>
            </button>
          )}

          {item.category === 'profiles' && onSetAsProfileAvatar && !item.isGuest && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onSetAsProfileAvatar(item)}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/35 disabled:opacity-50 cursor-pointer transition"
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>تعيين كصورة بروفايل</span>
            </button>
          )}

          {resolvedMediaSrc && (
            <a
              href={resolvedMediaSrc}
              download={item.filePath?.split('/').pop() || `${item.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:bg-white/15 transition"
            >
              {blobUrl ? <Download className="h-3.5 w-3.5" /> : <ExternalLink className="h-3.5 w-3.5" />}
              <span>تحميل</span>
            </a>
          )}

          {item.deletedByUser && onRestore && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRestore(item)}
              className="inline-flex items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 cursor-pointer transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>استعادة</span>
            </button>
          )}

          {onPurge && (
            <div className="mr-auto">
              {!confirmPurge ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmPurge(true)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 disabled:opacity-50 cursor-pointer transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف نهائي</span>
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setConfirmPurge(false);
                      onPurge(item);
                    }}
                    className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-rose-500 cursor-pointer"
                  >
                    تأكيد
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPurge(false)}
                    className="rounded-lg bg-white/10 px-2 py-1 text-[10px] font-semibold text-zinc-200 hover:bg-white/20 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
};

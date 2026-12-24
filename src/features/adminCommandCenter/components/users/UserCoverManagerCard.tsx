/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Admin-Only Profile Cover & Playlist Manager Card rendered inside
 * the Identity & Media tab of the 360-Degree User Inspector.
 */

import React, { useRef, useState } from 'react';
import { Camera, Film, Image as ImageIcon, Layers, Loader2, Trash2 } from 'lucide-react';
import {
  clearProfileCover,
  saveProfileCoverPlaylist,
  uploadProfileCoverFile,
} from '../../../account/utils/avatarStorage';
import type { ProfileCoverPlaylist } from '../../../account/utils/coverPlaylistTypes';
import { useCoverPlaylistRotator } from '../../../account/hooks/useCoverPlaylistRotator';
import { AdminCoverPlaylistModal } from '../../../account/components/AdminCoverPlaylistModal';
import {
  ProfileCoverMedia,
  isVideoCoverUrl,
} from '../../../account/components/ProfileCoverMedia';
import { isR2MediaUrl, releaseR2Media } from '../../../../services/r2DirectUploadService';
import { evictMediaUrlsFromSw } from '../../../../utils/nlBroadcastSync';

export interface UserCoverManagerCardProps {
  targetUserId: string;
  targetLabel: string;
  adminEmail: string;
  coverUrl: string | null;
  coverPlaylist: ProfileCoverPlaylist | null;
  onCoverChange: (url: string | null, playlist: ProfileCoverPlaylist | null) => void;
  onFeedback: (notice: string | null, error: string | null) => void;
  onRefresh: () => void | Promise<void>;
  createTrackedPreviewUrl: (blob: Blob) => string | null;
  revokeTrackedPreviewUrl: (url: string | null) => void;
}

export const UserCoverManagerCard: React.FC<UserCoverManagerCardProps> = ({
  targetUserId,
  targetLabel,
  adminEmail,
  coverUrl,
  coverPlaylist,
  onCoverChange,
  onFeedback,
  onRefresh,
  createTrackedPreviewUrl,
  revokeTrackedPreviewUrl,
}) => {
  const [uploadingCover, setUploadingCover] = useState(false);
  const [playlistModalOpen, setPlaylistModalOpen] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const coverRotator = useCoverPlaylistRotator(coverUrl, coverPlaylist);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !adminEmail) return;
    const prevCover = coverUrl;
    const prevPlaylist = coverPlaylist;
    const optimisticUrl = createTrackedPreviewUrl(file);
    if (optimisticUrl) {
      onCoverChange(optimisticUrl, null);
    }
    setUploadingCover(true);
    onFeedback(null, null);
    try {
      const { publicUrl } = await uploadProfileCoverFile(
        targetUserId,
        file,
        adminEmail,
        prevCover,
      );
      onCoverChange(publicUrl, null);
      revokeTrackedPreviewUrl(optimisticUrl);
      onFeedback(
        isR2MediaUrl(publicUrl)
          ? 'تم رفع وتحديث غلاف البروفايل بنجاح (Cloudflare R2 CDN).'
          : 'تم رفع وتحديث غلاف البروفايل بنجاح (Hugging Face).',
        null,
      );
      await onRefresh();
    } catch (err) {
      onCoverChange(prevCover, prevPlaylist);
      revokeTrackedPreviewUrl(optimisticUrl);
      onFeedback(null, err instanceof Error ? err.message : 'تعذر رفع غلاف البروفايل.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRemoveCover = async () => {
    if (uploadingCover) return;
    setUploadingCover(true);
    onFeedback(null, null);
    try {
      const prevCover = coverUrl;
      const playlistUrls = (coverPlaylist?.items ?? []).map((item) => item.url);
      if (coverPlaylist) {
        await saveProfileCoverPlaylist(targetUserId, null);
        const r2Urls = Array.from(
          new Set(
            [prevCover, ...playlistUrls].filter((u): u is string => Boolean(u && isR2MediaUrl(u))),
          ),
        );
        if (r2Urls.length > 0) {
          evictMediaUrlsFromSw(r2Urls);
          void Promise.allSettled(
            r2Urls.map((url) => releaseR2Media({ url, isAdminPurge: true })),
          );
        }
      } else {
        await clearProfileCover(targetUserId, prevCover);
      }
      onCoverChange(null, null);
      onFeedback('تمت إزالة غلاف البروفايل.', null);
      await onRefresh();
    } catch (err) {
      onFeedback(null, err instanceof Error ? err.message : 'تعذر إزالة غلاف البروفايل.');
    } finally {
      setUploadingCover(false);
    }
  };

  const isVideoActive = Boolean(
    coverRotator.activeUrl &&
      (coverRotator.activeItem?.mediaType === 'video' || isVideoCoverUrl(coverRotator.activeUrl)),
  );

  return (
    <div className="rounded-xl border border-white/10 bg-black/35 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-200">
          {isVideoActive ? (
            <Film className="h-3.5 w-3.5 text-[#85ced1]" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5 text-[#85ced1]" />
          )}
          <span>غلاف البروفايل (للأدمن فقط — Hugging Face)</span>
        </div>
        <div className="flex items-center gap-1.5">
          {coverPlaylist && coverPlaylist.items.length > 0 && (
            <span className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-zinc-200 tabular-nums">
              مجموعة: {coverPlaylist.items.length}
            </span>
          )}
          {coverRotator.activeUrl && (
            <span className="rounded-md border border-[#85ced1]/40 bg-[#85ced1]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#d4f6f7]">
              {isVideoActive ? 'فيديو' : 'صورة'}
            </span>
          )}
        </div>
      </div>

      <div className="h-28 w-full rounded-2xl relative overflow-hidden border border-white/15 bg-slate-950/70">
        {coverRotator.activeUrl ? (
          <>
            <ProfileCoverMedia
              url={coverRotator.activeUrl}
              mediaType={coverRotator.activeItem?.mediaType}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15"
            />
          </>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-center px-3">
            <ImageIcon className="h-5 w-5 text-zinc-500" />
            <span className="text-[11px] text-zinc-400">
              لا يوجد غلاف مخصص لهذا المستخدم حالياً
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={uploadingCover || !adminEmail}
          onClick={() => coverInputRef.current?.click()}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
        >
          {uploadingCover ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Camera className="h-3.5 w-3.5 text-[#85ced1]" />
          )}
          <span>رفع / تغيير الغلاف</span>
        </button>
        <button
          type="button"
          disabled={uploadingCover || !adminEmail}
          onClick={() => setPlaylistModalOpen(true)}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl border border-[#85ced1]/40 bg-[#85ced1]/12 px-3 py-1.5 text-xs font-bold text-[#d4f6f7] hover:bg-[#85ced1]/22 cursor-pointer disabled:opacity-50"
        >
          <Layers className="h-3.5 w-3.5 text-[#85ced1]" />
          <span>إدارة مجموعة الأغلفة</span>
        </button>
        {coverRotator.activeUrl && (
          <button
            type="button"
            disabled={uploadingCover}
            onClick={() => void handleRemoveCover()}
            className="inline-flex items-center gap-1 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>إزالة الغلاف</span>
          </button>
        )}
        <input
          ref={coverInputRef}
          type="file"
          accept="image/webp,image/png,image/jpeg,image/avif,image/gif,video/mp4,video/webm,video/quicktime"
          hidden
          onChange={(e) => void handleCoverUpload(e)}
        />
      </div>

      {playlistModalOpen && adminEmail && (
        <AdminCoverPlaylistModal
          open={playlistModalOpen}
          targetUserId={targetUserId}
          targetLabel={targetLabel}
          adminEmail={adminEmail}
          initialPlaylist={coverPlaylist}
          initialCoverUrl={coverUrl}
          onClose={() => setPlaylistModalOpen(false)}
          onSaved={(savedPlaylist, activeUrl) => {
            onCoverChange(activeUrl, savedPlaylist);
            onFeedback('تم حفظ وتطبيق مجموعة أغلفة البروفايل بنجاح.', null);
            void onRefresh();
          }}
        />
      )}
    </div>
  );
};

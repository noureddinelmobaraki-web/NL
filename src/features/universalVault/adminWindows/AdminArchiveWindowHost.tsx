/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Top-Level Admin Archive Window Host mounted once inside `App.tsx`.
 * - Strictly gated on `isAdmin(auth?.user?.email)` -> ZERO DOM for non-admins/guests.
 * - Listens to both programmatic `openAdminArchiveWindow()` events and direct browser URL
 *   navigation (`/admin/archive/:scope` & `popstate`).
 */

import React, { useEffect, useState } from 'react';
import { FileAudio, FileText, Loader2 } from 'lucide-react';
import { isAdmin } from '../../../config/admin';
import { useAuthOptional } from '../../../context/AuthContext';
import { UNIVERSAL_CATEGORY_LABELS_AR, UNIVERSAL_TOOL_LABELS_AR } from '../universalVaultTypes';
import { AiImagesArchiveWindow } from './AiImagesArchiveWindow';
import {
  closeAdminArchiveWindow,
  getActiveAdminArchiveSlug,
  subscribeAdminArchiveWindow,
  syncAdminArchiveFromLocation,
  type AdminArchiveSlug,
} from './adminArchiveBus';
import {
  AdminArchiveItemFooter,
  AdminArchiveWindowShell,
} from './AdminArchiveWindowShell';
import { ActivityArchiveWindow } from './ActivityArchiveWindow';
import { BgReArchiveWindow } from './BgReArchiveWindow';
import { CallsArchiveWindow } from './CallsArchiveWindow';
import { ChatArchiveWindow } from './ChatArchiveWindow';
import { ConverterArchiveWindow } from './ConverterArchiveWindow';
import { DesignArchiveWindow } from './DesignArchiveWindow';
import { SearchArchiveWindow } from './SearchArchiveWindow';
import { SubArchiveWindow } from './SubArchiveWindow';
import { TxtToAudioArchiveWindow } from './TxtToAudioArchiveWindow';
import { VidEditArchiveWindow } from './VidEditArchiveWindow';
import { AudioEditArchiveWindow } from './AudioEditArchiveWindow';
import { AiVideoArchiveWindow } from './AiVideoArchiveWindow';
import { VoiceCloningArchiveWindow } from './VoiceCloningArchiveWindow';
import { AiMusicArchiveWindow } from './AiMusicArchiveWindow';
import { AiStyleLabArchiveWindow } from './AiStyleLabArchiveWindow';

const GenericScopedArchiveWindow: React.FC<{ slug: AdminArchiveSlug; onClose: () => void }> = ({
  slug,
  onClose,
}) => (
  <AdminArchiveWindowShell slug={slug} onClose={onClose}>
    {({ items, loading, busyId, onRestore, onRequestPurge }) => {
      if (loading && items.length === 0) {
        return (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-white/60">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>جاري تحميل الأرشيف...</span>
          </div>
        );
      }
      if (items.length === 0) {
        return (
          <div className="rounded-2xl border border-white/8 bg-white/[0.02] py-16 text-center text-sm text-white/50">
            لا توجد سجلات مطابقة للفلاتر الحالية.
          </div>
        );
      }
      return (
        <div className="space-y-3">
          {items.map((item) => {
            const isImg =
              Boolean(item.fileUrl) &&
              ((item.mimeType || '').startsWith('image/') ||
                item.category === 'images' ||
                item.category === 'profiles');
            const isAud =
              Boolean(item.fileUrl) &&
              ((item.mimeType || '').startsWith('audio/') || item.category === 'tts');

            return (
              <article
                key={`${item.userKey}:${item.category}:${item.id}`}
                className={`rounded-xl border p-4 space-y-3 ${
                  item.deletedByUser
                    ? 'border-red-500/35 bg-red-950/15'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {isImg && item.fileUrl ? (
                    <img
                      src={item.fileUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-16 w-16 shrink-0 rounded-lg border border-white/12 bg-black object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/6 text-white/70">
                      {isAud ? <FileAudio className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        {item.title || 'بدون عنوان'}
                      </h3>
                      <span className="text-[11px] text-white/50">
                        {UNIVERSAL_TOOL_LABELS_AR[item.tool] || item.tool} ·{' '}
                        {UNIVERSAL_CATEGORY_LABELS_AR[item.category] || item.category}
                      </span>
                    </div>
                    {item.summary && (
                      <p className="mt-1 text-xs leading-relaxed text-white/65">{item.summary}</p>
                    )}
                    {isAud && item.fileUrl && (
                      <audio
                        controls
                        preload="none"
                        src={item.fileUrl}
                        className="mt-2 h-9 w-full max-w-md rounded-lg"
                      />
                    )}
                  </div>
                </div>
                <AdminArchiveItemFooter
                  item={item}
                  busyId={busyId}
                  onRestore={onRestore}
                  onRequestPurge={onRequestPurge}
                  compact
                />
              </article>
            );
          })}
        </div>
      );
    }}
  </AdminArchiveWindowShell>
);

export const AdminArchiveWindowHost: React.FC = () => {
  const auth = useAuthOptional();
  const canAccess = isAdmin(auth?.user?.email);
  const [slug, setSlug] = useState<AdminArchiveSlug | null>(() => getActiveAdminArchiveSlug());

  useEffect(() => {
    const unsub = subscribeAdminArchiveWindow(setSlug);
    const onPopState = () => {
      syncAdminArchiveFromLocation();
    };
    window.addEventListener('popstate', onPopState);
    // Sync immediately on mount so direct URL visits `/admin/archive/:scope` open right away
    syncAdminArchiveFromLocation();
    return () => {
      unsub();
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  if (!canAccess || !slug) return null;

  const handleClose = () => {
    closeAdminArchiveWindow();
  };

  switch (slug) {
    case 'ai-images':
      return <AiImagesArchiveWindow onClose={handleClose} />;
    case 'txt-to-audio':
      return <TxtToAudioArchiveWindow onClose={handleClose} />;
    case 'chat':
      return <ChatArchiveWindow onClose={handleClose} />;
    case 'calls':
      return <CallsArchiveWindow onClose={handleClose} />;
    case 'activity':
      return <ActivityArchiveWindow onClose={handleClose} />;
    case 'bg-re':
      return <BgReArchiveWindow onClose={handleClose} />;
    case 'sub':
      return <SubArchiveWindow onClose={handleClose} />;
    case 'converter':
      return <ConverterArchiveWindow onClose={handleClose} />;
    case 'vid-edit':
      return <VidEditArchiveWindow onClose={handleClose} />;
    case 'audio-edit':
      return <AudioEditArchiveWindow onClose={handleClose} />;
    case 'design':
      return <DesignArchiveWindow onClose={handleClose} />;
    case 'search':
      return <SearchArchiveWindow onClose={handleClose} />;
    case 'ai-video':
      return <AiVideoArchiveWindow onClose={handleClose} />;
    case 'voice-cloning':
      return <VoiceCloningArchiveWindow onClose={handleClose} />;
    case 'ai-music':
      return <AiMusicArchiveWindow onClose={handleClose} />;
    case 'ai-style-lab':
      return <AiStyleLabArchiveWindow onClose={handleClose} />;
    default:
      return <GenericScopedArchiveWindow slug={slug} onClose={handleClose} />;
  }
};

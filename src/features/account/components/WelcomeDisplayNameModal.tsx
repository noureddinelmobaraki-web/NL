/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Check, Loader2, X } from 'lucide-react';
import { supabase } from '../../../config/supabase';
import { invalidateProfile } from '../../accounts/profileCache';

export function getWelcomeNameDismissKey(userId: string): string {
  return `nl_name_prompt_dismissed_${userId}`;
}

export function shouldPromptWelcomeDisplayName(opts: {
  userId: string | null | undefined;
  userEmail: string | null | undefined;
  isAdminUser: boolean;
  displayName: string | null | undefined;
  displayNameChangedAt: string | null | undefined;
}): boolean {
  if (!opts.userId || opts.isAdminUser) return false;
  if (opts.displayNameChangedAt !== null && opts.displayNameChangedAt !== undefined) {
    return false;
  }
  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(getWelcomeNameDismissKey(opts.userId)) === '1'
    ) {
      return false;
    }
  } catch {
    // ignore storage read errors
  }

  const trimmedName = (opts.displayName ?? '').trim().toLowerCase();
  if (!trimmedName) return true;

  const emailPrefix = (opts.userEmail ?? '').split('@')[0]?.trim().toLowerCase() ?? '';
  if (emailPrefix && trimmedName === emailPrefix) {
    return true;
  }
  return false;
}

export function WelcomeDisplayNameModal({
  userId,
  initialSuggestion = '',
  onSaved,
  onDismiss,
}: {
  userId: string;
  initialSuggestion?: string;
  onSaved: (savedName: string) => void;
  onDismiss: () => void;
}) {
  const [name, setName] = useState(initialSuggestion);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const markDismissed = () => {
    try {
      window.localStorage.setItem(getWelcomeNameDismissKey(userId), '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleLater = () => {
    markDismissed();
    onDismiss();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 48) {
      setError('يرجى إدخال اسم يتراوح بين حرفين و 48 حرفاً.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data: res, error: rpcErr } = await supabase.rpc('set_display_name', {
        p_name: trimmed,
      });
      if (rpcErr) {
        throw new Error(rpcErr.message);
      }
      const r = res as { ok?: boolean; error?: string; next_allowed_at?: string } | null;
      if (r && r.ok === false) {
        if (r.error === 'rate_limited' && r.next_allowed_at) {
          const mins = Math.max(
            1,
            Math.ceil((new Date(r.next_allowed_at).getTime() - Date.now()) / 60_000),
          );
          setError(`يمكنك تغيير الاسم مجدداً بعد ${mins} دقيقة.`);
        } else if (r.error === 'invalid_name') {
          setError('الاسم قصير جداً (الحد الأدنى حرفان).');
        } else {
          setError('تعذر حفظ الاسم، يرجى المحاولة مرة أخرى.');
        }
        return;
      }

      markDismissed();
      invalidateProfile(userId);
      onSaved(trimmed);
    } catch (err) {
      setError(String((err as Error).message || 'تعذر حفظ الاسم'));
    } finally {
      setSaving(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-center justify-center p-4 max-lg:pt-[max(60px,calc(env(safe-area-inset-top,0px)+52px))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom,0px))] overflow-y-auto overscroll-contain bg-black/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="اختر اسمك الظاهر"
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
    >
      <div
        dir="rtl"
        className="nl-glass-pane relative w-full max-w-md rounded-3xl border border-white/20 bg-zinc-950/85 p-6 text-white shadow-2xl space-y-4"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleLater}
          aria-label="إغلاق"
          className="absolute top-4 left-4 h-11 w-11 lg:h-8 lg:w-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/80 hover:text-white transition cursor-pointer"
        >
          <X size={16} />
        </button>

        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-2xl bg-[#85ced1]/15 border border-[#85ced1]/35 flex items-center justify-center text-[#85ced1] shrink-0">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white m-0">
              مرحباً بك في NL — اختر اسمك الظاهر
            </h2>
            <p className="text-xs text-zinc-300/80 m-0 mt-0.5">
              هذا الاسم سيظهر للزوار في ملفك الشخصي ومشاركاتك.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label
              htmlFor="nl-welcome-display-name"
              className="block text-xs font-bold text-zinc-200 mb-1.5"
            >
              الاسم الظاهر (Display Name)
            </label>
            <input
              id="nl-welcome-display-name"
              type="text"
              autoFocus
              minLength={2}
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={saving}
              placeholder="مثال: أحمد، Noureddin..."
              className="w-full rounded-2xl bg-black/50 border border-white/20 focus:border-[#85ced1] px-4 py-2.5 text-base lg:text-sm min-h-[44px] lg:min-h-0 text-white placeholder:text-zinc-500 outline-none transition"
            />
          </div>

          {error && (
            <p className="text-xs font-semibold text-rose-300 bg-rose-950/50 border border-rose-400/30 rounded-xl px-3 py-2 m-0">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving || name.trim().length < 2}
              className="btn-accent flex-1 justify-center py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
              <span>حفظ الاسم</span>
            </button>
            <button
              type="button"
              onClick={handleLater}
              disabled={saving}
              className="btn-ghost px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold cursor-pointer"
            >
              لاحقاً
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AI Studios Control Plane Tab:
 * - Master Enable/Disable toggles for all 5 AI Studios persisted to `nl_site_control_settings`
 * - Model ordering, hide/restore Trash Bin via `useStudioModelManager`
 * - Direct launch of `StudioAdminRouteDrawer` for 1-click "فحص كل المسارات" (Probe All) & Route Pinning
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pin,
  Power,
  Radar,
  RefreshCw,
  Route,
  Save,
} from 'lucide-react';
import { useAuthSessionOptional } from '../../../../context/AuthContext';
import { CREATIVE_LAB_MODELS } from '../../../aiImages/constants/creativeLabsModels';
import { AI_VIDEO_MODELS } from '../../../aiVideo/constants/aiVideoModels';
import { VOICE_CLONING_MODELS } from '../../../voiceCloning/constants/voiceCloningModels';
import { AI_MUSIC_MODELS } from '../../../aiMusic/constants/aiMusicModels';
import { STYLE_LAB_MODELS } from '../../../aiStyleLab/constants/styleLabModels';
import { useStudioModelManager } from '../../../studioAdmin/useStudioModelManager';
import { StudioAdminRouteDrawer } from '../../../studioAdmin/StudioAdminRouteDrawer';
import {
  fetchAdminBatch2Health,
  type Batch2HealthKeys,
} from '../../../studioAdmin/studioAdminRoutesService';
import type {
  BaseStudioModelLike,
  StudioConfigId,
} from '../../../studioAdmin/studioAdminTypes';
import {
  AI_STUDIO_CATALOG_META,
  type SiteControlSettings,
} from '../../types/adminCommandCenter.types';

const BATCH2_HEALTH_ITEMS: ReadonlyArray<{
  key: keyof Batch2HealthKeys;
  label: string;
  scope: string;
}> = [
  { key: 'SPEECHIFY_API_KEY', label: 'SPEECHIFY_API_KEY', scope: 'TTS 500K HD' },
  { key: 'UNSPLASH_ACCESS_KEY', label: 'UNSPLASH_ACCESS_KEY', scope: 'Stock Photos' },
  { key: 'PEXELS_API_KEY', label: 'PEXELS_API_KEY', scope: 'Stock + B-Roll' },
  { key: 'PIXABAY_API_KEY', label: 'PIXABAY_API_KEY', scope: 'Photos / Vectors / Video' },
  { key: 'FANART_API_KEY', label: 'FANART_API_KEY', scope: 'HD ClearLogos' },
  { key: 'GITHUB_TOKEN', label: 'GITHUB_TOKEN (Editorial Cloud)', scope: 'Editorial Cloud Render' },
  { key: 'WORKERS_AI', label: 'env.AI (Workers AI)', scope: 'Edge AI Binding' },
  { key: 'MVSEP_API_KEY', label: 'MVSEP_API_KEY', scope: 'Vocal Remover / Stems' },
  { key: 'CLEANVOICE_API_KEY', label: 'CLEANVOICE_API_KEY', scope: 'Podcast Speech Clean' },
  { key: 'AUPHONIC_API_KEY', label: 'AUPHONIC_API_KEY', scope: 'Broadcast Mastering' },
];

function getBaseModelsForStudio(studioId: StudioConfigId): readonly BaseStudioModelLike[] {
  switch (studioId) {
    case 'aiImages':
      return CREATIVE_LAB_MODELS.map((m) => ({
        id: m.id,
        name: m.name,
        descAr: m.descAr,
      }));
    case 'aiVideo':
      return AI_VIDEO_MODELS.map((m) => ({
        id: m.id,
        name: m.titleAr || m.titleEn || m.name || m.id,
        descAr: m.descriptionAr,
        rank: m.rank,
      }));
    case 'voiceCloning':
      return VOICE_CLONING_MODELS.map((m) => ({
        id: m.id,
        name: m.titleAr || m.titleEn || m.id,
        descAr: m.descriptionAr,
        rank: m.rank,
      }));
    case 'vocalRemover':
      return [
        {
          id: 'mvsep_bs_roformer',
          name: 'MVSEP BS-RoFormer (Vocals / Stems / Karaoke)',
          descAr: 'فصل الغناء عن اللحن و4/6 مسارات وإزالة الصدى وترميم MP3 عبر Apollo.',
          rank: 1,
        },
        {
          id: 'cleanvoice_v2',
          name: 'Cleanvoice v2 (Podcast & Speech Cleaner)',
          descAr: 'إزالة التلعثم والكلمات الحشوية والصمت الطويل والضوضاء مع تطبيع LUFS.',
          rank: 2,
        },
        {
          id: 'auphonic_master',
          name: 'Auphonic (Broadcast Leveler & Mastering)',
          descAr: 'معادلة الجهَارة التلقائية AutoEQ وفلترة الضوضاء وإزالة الصدى deverbamount.',
          rank: 3,
        },
        {
          id: 'local_browser_denoise',
          name: 'Local Browser Denoiser (Offline Web Audio)',
          descAr: 'تنقية صوت مجانية 100% داخل المتصفح عبر OfflineAudioContext وتصدير WAV.',
          rank: 4,
        },
      ];
    case 'aiMusic':
      return AI_MUSIC_MODELS.map((m) => ({
        id: m.id,
        name: m.titleAr || m.titleEn || m.id,
        descAr: m.descriptionAr,
        rank: m.rank,
      }));
    case 'aiStyleLab':
      return STYLE_LAB_MODELS.map((m) => ({
        id: m.id,
        name: m.titleAr || m.id,
        descAr: m.shortDescAr,
        rank: m.rank,
      }));
    default:
      return [];
  }
}

export interface AdminAiStudiosTabProps {
  siteControl: SiteControlSettings;
  savingSiteControl: boolean;
  onSaveSiteControl: (next: SiteControlSettings) => Promise<boolean>;
}

export const AdminAiStudiosTab: React.FC<AdminAiStudiosTabProps> = ({
  siteControl,
  savingSiteControl,
  onSaveSiteControl,
}) => {
  const auth = useAuthSessionOptional();
  const adminEmail = auth?.user?.email || '';
  const [activeStudioId, setActiveStudioId] = useState<StudioConfigId>('aiImages');
  const [routeDrawerModel, setRouteDrawerModel] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [batch2Keys, setBatch2Keys] = useState<Batch2HealthKeys | null>(null);
  const [batch2Loading, setBatch2Loading] = useState(false);
  const [batch2Error, setBatch2Error] = useState<string | null>(null);

  const refreshBatch2Health = useCallback(async () => {
    if (!adminEmail) return;
    setBatch2Loading(true);
    setBatch2Error(null);
    const res = await fetchAdminBatch2Health(adminEmail);
    if (res.ok && res.keys) {
      setBatch2Keys(res.keys);
    } else {
      setBatch2Error('تعذّر قراءة حالة مفاتيح التوسعة من Worker حالياً.');
    }
    setBatch2Loading(false);
  }, [adminEmail]);

  useEffect(() => {
    void refreshBatch2Health();
  }, [refreshBatch2Health]);

  const manager = useStudioModelManager(activeStudioId);
  const baseModels = useMemo(() => getBaseModelsForStudio(activeStudioId), [activeStudioId]);
  const resolved = useMemo(
    () => manager.resolveModelsForWindow('primary', baseModels),
    [baseModels, manager],
  );

  const visibleIds = useMemo(
    () => resolved.visibleModels.map((m) => m.id),
    [resolved.visibleModels],
  );

  const toggleStudioEnabled = async (studioId: StudioConfigId) => {
    const isCurrentlyDisabled = siteControl.disabled_studios.includes(studioId);
    const nextDisabled = isCurrentlyDisabled
      ? siteControl.disabled_studios.filter((id) => id !== studioId)
      : [...siteControl.disabled_studios, studioId];
    await onSaveSiteControl({
      ...siteControl,
      disabled_studios: nextDisabled,
    });
  };

  return (
    <div className="space-y-4">
      {/* Batch 2 Expansion Secrets & Workers AI Health Strip (Admin-Only Booleans) */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-emerald-300" />
            <div>
              <h2 className="text-sm font-extrabold text-white m-0">
                فحص مفاتيح التوسعة (Batch 2)
              </h2>
              <p className="text-[11px] text-zinc-400 m-0">
                فحص لحظي لوجود المفاتيح السرية وربط Workers AI داخل Cloudflare Worker دون كشف أي قيمة.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={batch2Loading || !adminEmail}
            onClick={() => void refreshBatch2Health()}
            className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${batch2Loading ? 'animate-spin' : ''}`} />
            <span>إعادة الفحص</span>
          </button>
        </div>

        {batch2Error && (
          <p className="text-[11px] text-amber-300 m-0">{batch2Error}</p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {BATCH2_HEALTH_ITEMS.map((item) => {
            const enabled = batch2Keys ? batch2Keys[item.key] : null;
            return (
              <div
                key={item.key}
                className="rounded-xl border border-white/10 bg-black/50 px-3 py-2.5 flex flex-col justify-between gap-1.5"
              >
                <div className="space-y-0.5">
                  <div
                    className="text-[11px] font-mono font-bold text-white truncate"
                    title={item.label}
                    dir="ltr"
                  >
                    {item.label}
                  </div>
                  <div className="text-[10px] text-zinc-400 truncate">{item.scope}</div>
                </div>
                <div
                  className={`text-[11px] font-bold ${
                    enabled === true
                      ? 'text-emerald-300'
                      : enabled === false
                        ? 'text-zinc-400'
                        : 'text-zinc-500'
                  }`}
                >
                  {enabled === true
                    ? 'مفعّل'
                    : enabled === false
                      ? 'غير مضبوط'
                      : batch2Loading
                        ? 'جاري الفحص...'
                        : '—'}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {/* Studios Master Toggle Grid */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-sky-300" />
            <div>
              <h2 className="text-base font-extrabold text-white m-0">
                لوحة التحكم باستوديوهات الذكاء الاصطناعي ({AI_STUDIO_CATALOG_META.length} استوديوهات)
              </h2>
              <p className="text-[11px] text-zinc-400 m-0">
                تفعيل أو إيقاف أي استوديو عالمياً، ترتيب وإخفاء الموديلات، وفحص وتثبيت مسارات ZeroGPU.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {AI_STUDIO_CATALOG_META.map((studio) => {
            const isDisabled = siteControl.disabled_studios.includes(studio.id);
            const isSelected = activeStudioId === studio.id;
            return (
              <div
                key={studio.id}
                onClick={() => setActiveStudioId(studio.id)}
                className={`rounded-2xl border p-3.5 transition cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-sky-400/60 bg-sky-500/20 shadow-[0_0_24px_rgba(56,189,248,0.16)]'
                    : 'border-white/12 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">{studio.titleAr}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isDisabled ? 'bg-rose-400' : 'bg-emerald-400'
                      }`}
                    />
                  </div>
                  <p className="text-[10px] text-zinc-400 mt-1 mb-0">{studio.subtitleAr}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span
                    className={`text-[10px] font-bold ${
                      isDisabled ? 'text-rose-200' : 'text-emerald-200'
                    }`}
                  >
                    {isDisabled ? 'متوقف للعامة' : 'نشط'}
                  </span>
                  <button
                    type="button"
                    disabled={savingSiteControl}
                    onClick={(e) => {
                      e.stopPropagation();
                      void toggleStudioEnabled(studio.id);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer transition ${
                      isDisabled
                        ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35'
                        : 'border-rose-400/45 bg-rose-500/15 text-rose-100 hover:bg-rose-500/30'
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    <span>{isDisabled ? 'تفعيل' : 'إيقاف'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Studio Model Manager */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div>
            <h3 className="text-sm font-extrabold text-white m-0">
              موديلات{' '}
              {AI_STUDIO_CATALOG_META.find((s) => s.id === activeStudioId)?.titleAr}
            </h3>
            <p className="text-[11px] text-zinc-400 m-0 mt-0.5">
              ظاهر: {resolved.visibleModels.length} · مخفي في السلة:{' '}
              {resolved.hiddenModels.length}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void manager.refreshAdminRoutes()}
              disabled={manager.isLoadingAdminRoutes}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${manager.isLoadingAdminRoutes ? 'animate-spin' : ''}`}
              />
              <span>تحديث المسارات</span>
            </button>

            {resolved.hiddenModels.length > 0 && (
              <button
                type="button"
                onClick={() => manager.restoreAllFromTrash()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-100 hover:bg-amber-500/30 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>استعادة كل المخفي ({resolved.hiddenModels.length})</span>
              </button>
            )}

            <button
              type="button"
              disabled={!manager.hasUnsavedChanges || manager.isSaving}
              onClick={() => void manager.saveChanges()}
              className="nl-studio-glass-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-extrabold cursor-pointer disabled:opacity-45"
            >
              {manager.isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>حفظ التغييرات عالمياً</span>
            </button>
          </div>
        </div>

        {manager.saveErrorMessage && (
          <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200 m-0">
            {manager.saveErrorMessage}
          </p>
        )}
        {manager.lastSuccessToast && (
          <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-100 m-0">
            {manager.lastSuccessToast}
          </p>
        )}

        {/* Visible Models List */}
        <div className="space-y-2">
          {resolved.visibleModels.map((model, idx) => {
            const routes = manager.adminRoutesByModel[model.id] ?? [];
            const pinnedKey = manager.getPinnedRouteKey(model.id);

            return (
              <div
                key={model.id}
                className="nl-studio-glass-surface rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-zinc-400">
                      #{idx + 1}
                    </span>
                    <span className="text-xs font-extrabold text-white">
                      {model.displayName}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">({model.id})</span>
                    {pinnedKey && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-100">
                        <Pin className="h-2.5 w-2.5" />
                        <span>{pinnedKey}</span>
                      </span>
                    )}
                    {routes.length > 0 && (
                      <span className="rounded-md border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-200">
                        {routes.length} مسار
                      </span>
                    )}
                  </div>
                  {model.displayDescAr && (
                    <p className="text-[11px] text-zinc-400 truncate m-0 mt-0.5">
                      {model.displayDescAr}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => manager.moveModel('primary', model.id, 'up', visibleIds)}
                    aria-label="تحريك للأعلى"
                    className="nl-studio-glass-btn h-11 w-11 lg:h-8 lg:w-8 inline-flex items-center justify-center rounded-xl disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === resolved.visibleModels.length - 1}
                    onClick={() => manager.moveModel('primary', model.id, 'down', visibleIds)}
                    aria-label="تحريك للأسفل"
                    className="nl-studio-glass-btn h-11 w-11 lg:h-8 lg:w-8 inline-flex items-center justify-center rounded-xl disabled:opacity-35 cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRouteDrawerModel({ id: model.id, title: model.displayName })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/20 px-3 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/35 cursor-pointer transition"
                  >
                    <Radar className="h-3.5 w-3.5" />
                    <span>فحص وتثبيت المسار</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => manager.hideModelToTrash(model.id)}
                    title="إخفاء الموديل"
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer transition"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>إخفاء</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Hidden Trash Bin Models */}
        {resolved.hiddenModels.length > 0 && (
          <div className="pt-3 border-t border-white/10 space-y-2">
            <h4 className="text-xs font-extrabold text-amber-200 m-0 flex items-center gap-1.5">
              <Route className="h-3.5 w-3.5" />
              <span>الموديلات المخفية ({resolved.hiddenModels.length})</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {resolved.hiddenModels.map((model) => (
                <div
                  key={model.id}
                  className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-bold text-amber-100">
                    {model.displayName}{' '}
                    <span className="font-mono text-[10px] opacity-75">({model.id})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => manager.restoreModelFromTrash(model.id)}
                    className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-100 hover:bg-emerald-500/35 cursor-pointer"
                  >
                    استعادة
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <StudioAdminRouteDrawer
        isOpen={Boolean(routeDrawerModel)}
        onClose={() => setRouteDrawerModel(null)}
        manager={manager}
        modelId={routeDrawerModel?.id ?? null}
        modelTitleAr={routeDrawerModel?.title}
      />
    </div>
  );
};

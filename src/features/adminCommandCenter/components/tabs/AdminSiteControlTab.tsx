/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Site Control & Interface Tab:
 * - Global Maintenance Mode + custom Arabic maintenance message
 * - Per-Section Maintenance toggles
 * - Solar Launcher Orbs visibility toggles (hides orbs for regular users; Admin sees "مخفي" tag)
 * - Featured items manager
 */

import React, { useEffect, useState } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  Sliders,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { SOLAR_ORBS } from '../../../../components/launcher/solarCatalog';
import {
  MAINTENANCE_SECTION_OPTIONS,
  sanitizeSafeHref,
  type FeaturedSiteItem,
  type SiteControlSettings,
  type WheelHudStyle,
} from '../../types/adminCommandCenter.types';

export interface AdminSiteControlTabProps {
  siteControl: SiteControlSettings;
  saving: boolean;
  error: string | null;
  onSave: (next: SiteControlSettings) => Promise<boolean>;
}

export const AdminSiteControlTab: React.FC<AdminSiteControlTabProps> = ({
  siteControl,
  saving,
  error,
  onSave,
}) => {
  const [draft, setDraft] = useState<SiteControlSettings>(siteControl);
  const [notice, setNotice] = useState<string | null>(null);
  const [newFeatTitle, setNewFeatTitle] = useState('');
  const [newFeatRoute, setNewFeatRoute] = useState('/');
  const [newFeatBadge, setNewFeatBadge] = useState('');

  useEffect(() => {
    setDraft(siteControl);
  }, [siteControl]);

  const toggleSectionMaintenance = (sectionId: string) => {
    setDraft((prev) => {
      const exists = prev.maintenance_sections.includes(sectionId);
      return {
        ...prev,
        maintenance_sections: exists
          ? prev.maintenance_sections.filter((s) => s !== sectionId)
          : [...prev.maintenance_sections, sectionId],
      };
    });
  };

  const toggleHiddenOrb = (orbId: string) => {
    setDraft((prev) => {
      const exists = prev.hidden_solar_orbs.includes(orbId);
      return {
        ...prev,
        hidden_solar_orbs: exists
          ? prev.hidden_solar_orbs.filter((id) => id !== orbId)
          : [...prev.hidden_solar_orbs, orbId],
      };
    });
  };

  const addFeaturedItem = () => {
    if (!newFeatTitle.trim()) return;
    const safeUrl = sanitizeSafeHref(newFeatRoute) ?? '/';
    const item: FeaturedSiteItem = {
      id: `feat-${Date.now()}`,
      title_ar: newFeatTitle.trim(),
      section: 'home',
      route_url: safeUrl,
      badge_ar: newFeatBadge.trim(),
      priority: draft.featured_items.length + 1,
      active: true,
    };
    setDraft((prev) => ({
      ...prev,
      featured_items: [...prev.featured_items, item],
    }));
    setNewFeatTitle('');
    setNewFeatRoute('/');
    setNewFeatBadge('');
  };

  const removeFeaturedItem = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      featured_items: prev.featured_items.filter((i) => i.id !== id),
    }));
  };

  const handleSave = async () => {
    setNotice(null);
    const ok = await onSave(draft);
    if (ok) {
      setNotice('تم حفظ وتطبيق إعدادات التحكم بالموقع فوراً على جميع الواجهات.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="nl-studio-glass-panel rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sliders className="h-5 w-5 text-sky-300" />
          <div>
            <h2 className="text-base font-extrabold text-white m-0">
              التحكم بالموقع، الصيانة والواجهة المدارية
            </h2>
            <p className="text-[11px] text-zinc-400 m-0">
              الأدمن يتجاوز وضع الصيانة تلقائياً ويرى الكواكب المخفية مع علامة "مخفي".
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="nl-studio-glass-btn-primary inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          <span>حفظ وتطبيق التغييرات</span>
        </button>
      </div>

      {error && (
        <p className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200 m-0">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-100 m-0">
          {notice}
        </p>
      )}

      {/* Global & Section Maintenance */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-extrabold text-white m-0">وضع الصيانة</h3>
          </div>

          <label className="inline-flex items-center gap-2.5 rounded-2xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-100 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.maintenance_global}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  maintenance_global: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-amber-400"
            />
            <span>تفعيل وضع الصيانة الشامل لكل الموقع</span>
          </label>
        </div>

        <label className="space-y-1 block">
          <span className="text-[11px] font-bold text-zinc-300">
            رسالة الصيانة الظاهرة للمستخدمين
          </span>
          <textarea
            rows={2}
            value={draft.maintenance_message_ar}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                maintenance_message_ar: e.target.value,
              }))
            }
            className="w-full rounded-xl border border-white/15 bg-black/50 p-3 text-base lg:text-xs text-white focus:border-sky-400 focus:outline-none"
          />
        </label>

        <div className="space-y-2">
          <span className="text-[11px] font-bold text-zinc-300 block">
            صيانة لأقسام محددة فقط ({draft.maintenance_sections.length} مفعّل)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {MAINTENANCE_SECTION_OPTIONS.map((sec) => {
              const active = draft.maintenance_sections.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => toggleSectionMaintenance(sec.id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition ${
                    active
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <span className="truncate">{sec.labelAr}</span>
                  <span className="text-[10px]">{active ? 'صيانة' : 'متاح'}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* World Wheel HUD Button Optical Mode */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-sky-300" />
            <div>
              <h3 className="text-sm font-extrabold text-white m-0">
                نمط أزرار عجلة العوالم (World Wheel HUD)
              </h3>
              <p className="text-[11px] text-zinc-400 m-0">
                اختر النمط البصري لأزرار الشريط العلوي. في الوضع الشفاف لا يُشغَّل أي مرشّح GPU نهائياً.
              </p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(
            [
              {
                id: 'transparent' as WheelHudStyle,
                title: 'شفاف فائق الخفة (افتراضي — 0% حمل GPU)',
                desc: 'بدون backdrop-filter نهائياً — أداء 60fps مثالي لجميع الأجهزة.',
              },
              {
                id: 'invert' as WheelHudStyle,
                title: 'عكس لوني بصري فوري (سطح المكتب فقط)',
                desc: 'عكس ثنائي الطبقات على الشاشات الكبيرة (>=768px) مع إبقاء الهاتف شفافاً.',
              },
            ] as const
          ).map((opt) => {
            const selected = (draft.wheel_hud_style ?? 'transparent') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setDraft((prev) => ({ ...prev, wheel_hud_style: opt.id }))}
                className={`text-right rounded-2xl border p-3.5 cursor-pointer transition space-y-1 ${
                  selected
                    ? 'border-sky-400/60 bg-sky-500/20 text-white'
                    : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/10'
                }`}
              >
                <div className="text-xs font-extrabold">{opt.title}</div>
                <div className="text-[11px] text-zinc-300/80">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Solar Launcher Orbs Visibility */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-purple-300" />
            <div>
              <h3 className="text-sm font-extrabold text-white m-0">
                إظهار / إخفاء كواكب النظام الشمسي (Solar Launcher Orbs)
              </h3>
              <p className="text-[11px] text-zinc-400 m-0">
                الكواكب المخفية تختفي نهائياً للزوار بينما تبقى ظاهرة للأدمن بشارة "مخفي".
              </p>
            </div>
          </div>
          <span className="rounded-xl border border-white/15 bg-black/40 px-3 py-1 font-mono text-xs text-zinc-200">
            مخفي: {draft.hidden_solar_orbs.length} / {SOLAR_ORBS.length}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
          {SOLAR_ORBS.map((orb) => {
            const hidden = draft.hidden_solar_orbs.includes(orb.id);
            return (
              <button
                key={orb.id}
                type="button"
                onClick={() => toggleHiddenOrb(orb.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition ${
                  hidden
                    ? 'border-rose-400/50 bg-rose-500/18 text-rose-100'
                    : 'border-white/12 bg-white/[0.04] text-zinc-100 hover:border-sky-400/40'
                }`}
              >
                <span className="truncate">{orb.label}</span>
                {hidden ? (
                  <EyeOff className="h-3.5 w-3.5 text-rose-300 shrink-0" />
                ) : (
                  <Eye className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Items Manager */}
      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-sky-300" />
          <h3 className="text-sm font-extrabold text-white m-0">
            العناصر المميزة (Featured Items)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input
            type="text"
            value={newFeatTitle}
            onChange={(e) => setNewFeatTitle(e.target.value)}
            placeholder="عنوان العنصر المميز"
            className="h-9 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none md:col-span-2"
          />
          <input
            type="text"
            dir="ltr"
            value={newFeatRoute}
            onChange={(e) => setNewFeatRoute(e.target.value)}
            placeholder="/ai-images"
            className="h-9 rounded-xl border border-white/15 bg-black/50 px-3 font-mono text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newFeatBadge}
              onChange={(e) => setNewFeatBadge(e.target.value)}
              placeholder="شارة (جديد)"
              className="h-9 flex-1 min-w-0 rounded-xl border border-white/15 bg-black/50 px-3 text-xs text-white placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={addFeaturedItem}
              className="nl-studio-glass-btn inline-flex items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold cursor-pointer shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إضافة</span>
            </button>
          </div>
        </div>

        {draft.featured_items.length === 0 ? (
          <p className="text-xs text-zinc-400 m-0 py-3">
            لا توجد عناصر مميزة مضافة حالياً.
          </p>
        ) : (
          <div className="space-y-2">
            {draft.featured_items.map((item) => (
              <div
                key={item.id}
                className="nl-studio-glass-surface rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-white truncate">{item.title_ar}</span>
                  {item.badge_ar && (
                    <span className="rounded-md border border-sky-400/35 bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-100">
                      {item.badge_ar}
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-zinc-400" dir="ltr">
                    {item.route_url}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removeFeaturedItem(item.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>إزالة</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

import React from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  Plus,
  RefreshCw,
  Star,
  Users,
} from 'lucide-react';
import {
  DURATION_OPTIONS,
  FORMAT_OPTIONS,
  REGION_OPTIONS,
  type AdminBattleCompetitorRow,
  type AdminBattleLeagueRow,
  type CreateLeagueFormState,
} from './adminBattleTypes';
import type {
  BattleDurationTierSec,
  BattleFormat,
  BattleRegion,
} from '../types/battleTypes';

export const AdminCreateLeaguePanel: React.FC<{
  form: CreateLeagueFormState;
  submitting: boolean;
  onChange: (next: CreateLeagueFormState) => void;
  onSubmit: (event: React.FormEvent) => void;
  onCancel: () => void;
}> = ({ form, submitting, onChange, onSubmit, onCancel }) => (
  <form
    onSubmit={onSubmit}
    className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.06] p-4 space-y-3"
  >
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-sm font-bold text-amber-200 flex items-center gap-2 m-0">
        <Plus className="w-4 h-4" aria-hidden="true" />
        <span>إنشاء دوري جديد</span>
      </h3>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
      <label className="space-y-1">
        <span className="block text-slate-300">المعرّف (Slug)</span>
        <input
          type="text"
          value={form.slug}
          onChange={(e) => onChange({ ...form, slug: e.target.value.toLowerCase().trim() })}
          placeholder="maghreb-rap-cup"
          dir="ltr"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white font-mono"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">العنوان بالعربية</span>
        <input
          type="text"
          value={form.title_ar}
          onChange={(e) => onChange({ ...form, title_ar: e.target.value })}
          placeholder="كأس الراب المغاربي"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">العنوان بالإنجليزية</span>
        <input
          type="text"
          value={form.title_en}
          onChange={(e) => onChange({ ...form, title_en: e.target.value })}
          placeholder="Maghreb Rap Cup"
          dir="ltr"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">رمز الدولة (ALL أو ISO)</span>
        <input
          type="text"
          maxLength={3}
          value={form.country_code}
          onChange={(e) => onChange({ ...form, country_code: e.target.value.toUpperCase() })}
          placeholder="MA"
          dir="ltr"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white font-mono"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">الإقليم</span>
        <select
          value={form.region}
          onChange={(e) => onChange({ ...form, region: e.target.value as BattleRegion })}
          className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
        >
          {REGION_OPTIONS.map((reg) => (
            <option key={reg} value={reg}>{reg}</option>
          ))}
        </select>
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">النوع الموسيقي (Super Genre)</span>
        <input
          type="text"
          value={form.super_genre}
          onChange={(e) => onChange({ ...form, super_genre: e.target.value.trim() })}
          placeholder="hiphop_rap"
          dir="ltr"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white font-mono"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">نظام البطولة</span>
        <select
          value={form.default_format}
          onChange={(e) =>
            onChange({ ...form, default_format: e.target.value as BattleFormat })
          }
          className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white"
        >
          {FORMAT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">مدة الاستماع الافتراضية</span>
        <select
          value={form.default_duration_sec}
          onChange={(e) =>
            onChange({
              ...form,
              default_duration_sec: Number(e.target.value) as BattleDurationTierSec,
            })
          }
          className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-white font-mono"
        >
          {DURATION_OPTIONS.map((sec) => (
            <option key={sec} value={sec}>{sec}s</option>
          ))}
        </select>
      </label>
    </div>

    <div className="flex items-center justify-end gap-2 pt-1">
      <button
        type="button"
        onClick={onCancel}
        className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-bold text-slate-200 cursor-pointer"
      >
        إلغاء
      </button>
      <button
        type="submit"
        disabled={submitting}
        className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 cursor-pointer disabled:opacity-60"
      >
        {submitting ? 'جاري الحفظ...' : 'حفظ الدوري'}
      </button>
    </div>
  </form>
);

export const AdminRosterInspectorSection: React.FC<{
  leagues: readonly AdminBattleLeagueRow[];
  selectedLeagueId: string;
  competitors: readonly AdminBattleCompetitorRow[];
  loading: boolean;
  busyCompetitorId: string | null;
  onSelectLeague: (leagueId: string) => void;
  onRefresh: () => void;
  onToggleField: (
    competitor: AdminBattleCompetitorRow,
    field: 'is_active' | 'is_pinned',
  ) => void;
}> = ({
  leagues,
  selectedLeagueId,
  competitors,
  loading,
  busyCompetitorId,
  onSelectLeague,
  onRefresh,
  onToggleField,
}) => (
  <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <Users className="w-5 h-5 text-cyan-300" aria-hidden="true" />
        <div>
          <h2 className="text-base font-extrabold text-white m-0">
            فاحص قائمة المنافسين (أعلى 25 حسب ELO)
          </h2>
          <p className="text-xs text-slate-400 m-0">
            تفعيل/إيقاف المتنافسين أو تثبيتهم في صدارة الدوري المحدد
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selectedLeagueId}
          onChange={(e) => onSelectLeague(e.target.value)}
          aria-label="اختيار الدوري"
          className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white"
        >
          {leagues.map((lg) => (
            <option key={lg.id} value={lg.id}>
              {lg.title_ar} ({lg.country_code})
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || !selectedLeagueId}
          className="nl-studio-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>تحديث</span>
        </button>
      </div>
    </div>

    {competitors.length === 0 ? (
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 text-center text-xs text-slate-400">
        {loading ? 'جاري تحميل المنافسين...' : 'لا يوجد منافسون مسجلون في قاعدة البيانات لهذا الدوري بعد.'}
      </div>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-right text-xs border-collapse">
          <thead>
            <tr className="border-b border-white/10 text-slate-400">
              <th className="py-2 px-2">المقطع / الفنان</th>
              <th className="py-2 px-2 font-mono">الدولة</th>
              <th className="py-2 px-2 font-mono">ELO</th>
              <th className="py-2 px-2 font-mono">السجل</th>
              <th className="py-2 px-2">نشط</th>
              <th className="py-2 px-2">مثبت</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {competitors.map((comp) => {
              const disabled = busyCompetitorId === comp.id;
              return (
                <tr key={comp.id} className="hover:bg-white/[0.03]">
                  <td className="py-2.5 px-2">
                    <div className="font-bold text-white">{comp.artist_name}</div>
                    <div className="text-[11px] text-slate-400">{comp.title}</div>
                  </td>
                  <td className="py-2.5 px-2 font-mono text-amber-300">{comp.country_code}</td>
                  <td className="py-2.5 px-2 font-mono tabular-nums text-cyan-300">
                    {Math.round(comp.elo_rating)}
                  </td>
                  <td className="py-2.5 px-2 font-mono tabular-nums text-slate-200">
                    {comp.wins}-{comp.losses}
                  </td>
                  <td className="py-2.5 px-2">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onToggleField(comp, 'is_active')}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        comp.is_active
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                          : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      {comp.is_active ? 'نشط' : 'موقوف'}
                    </button>
                  </td>
                  <td className="py-2.5 px-2">
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onToggleField(comp, 'is_pinned')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        comp.is_pinned
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                          : 'border-white/15 bg-white/[0.04] text-slate-300'
                      }`}
                    >
                      <Star className="w-3 h-3" aria-hidden="true" />
                      <span>{comp.is_pinned ? 'مثبت' : 'تثبيت'}</span>
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

export const AdminXpAdjustmentSection: React.FC<{
  targetUserId: string;
  deltaXp: string;
  reason: string;
  submitting: boolean;
  feedback: { type: 'ok' | 'err'; message: string } | null;
  onChangeTargetUserId: (v: string) => void;
  onChangeDeltaXp: (v: string) => void;
  onChangeReason: (v: string) => void;
  onSubmit: (event: React.FormEvent) => void;
}> = ({
  targetUserId,
  deltaXp,
  reason,
  submitting,
  feedback,
  onChangeTargetUserId,
  onChangeDeltaXp,
  onChangeReason,
  onSubmit,
}) => (
  <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-4">
    <div className="flex items-center gap-2.5">
      <Award className="w-5 h-5 text-amber-300" aria-hidden="true" />
      <div>
        <h2 className="text-base font-extrabold text-white m-0">تعديل نقاط XP للاعب</h2>
        <p className="text-xs text-slate-400 m-0">
          استدعاء مباشر لدالة admin_adjust_user_battle_xp المحمية بصلاحية الإدارة
        </p>
      </div>
    </div>

    <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
      <label className="space-y-1 md:col-span-2">
        <span className="block text-slate-300">معرّف المستخدم (Target User UUID)</span>
        <input
          type="text"
          value={targetUserId}
          onChange={(e) => onChangeTargetUserId(e.target.value)}
          placeholder="00000000-0000-4000-8000-000000000000"
          dir="ltr"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white font-mono"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">فارق النقاط (XP Delta)</span>
        <input
          type="number"
          value={deltaXp}
          onChange={(e) => onChangeDeltaXp(e.target.value)}
          placeholder="100"
          dir="ltr"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white font-mono"
        />
      </label>

      <label className="space-y-1">
        <span className="block text-slate-300">السبب</span>
        <input
          type="text"
          value={reason}
          onChange={(e) => onChangeReason(e.target.value)}
          placeholder="مكافأة بطولة خاصة"
          className="w-full rounded-xl bg-white/[0.06] border border-white/15 px-3 py-2 text-white"
        />
      </label>

      <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-3 pt-1">
        {feedback ? (
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              feedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {feedback.type === 'ok' ? (
              <Check className="w-4 h-4" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </div>
        ) : (
          <span className="text-[11px] text-slate-500">يتم تسجيل العملية في سجل التدقيق</span>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 rounded-xl bg-sky-400 text-slate-950 text-xs font-extrabold hover:bg-sky-300 cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'جاري التنفيذ...' : 'تطبيق تعديل XP'}
        </button>
      </div>
    </form>
  </section>
);

export const AdminArtHealthPlaceholderSection: React.FC = () => (
  <section className="nl-studio-glass-panel rounded-3xl p-5 border border-dashed border-white/15">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-slate-300 shrink-0">
        <RefreshCw className="w-5 h-5" aria-hidden="true" />
      </div>
      <div>
        <h2 className="text-sm font-bold text-white m-0">
          فاحص صحة الروابط والأغلفة — يُفعّل في المرحلة 11
        </h2>
        <p className="text-xs text-slate-400 m-0 mt-0.5">
          منطقة محجوزة لمراقبة مقاطع المعاينة وجودة أغلفة البطولات وإصلاح الروابط تلقائياً.
        </p>
      </div>
    </div>
  </section>
);

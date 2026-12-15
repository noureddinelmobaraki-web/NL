import React from 'react';
import {
  AlertTriangle,
  Archive,
  Lock,
  Plus,
  RefreshCw,
  Star,
  Swords,
  Trophy,
  Unlock,
} from 'lucide-react';
import type {
  BattleDurationTierSec,
  BattleLeagueStatus,
} from '../types/battleTypes';
import { useAdminMusicBattleController } from './adminBattleHooks';
import { DURATION_OPTIONS } from './adminBattleTypes';
import {
  AdminCreateLeaguePanel,
  AdminRosterInspectorSection,
  AdminXpAdjustmentSection,
} from './AdminBattleSections';
import { AdminLiveSeasonModerationSection } from './AdminLiveSeasonModerationSection';
import { BattleHealthCheckerPanel } from './BattleHealthCheckerPanel';

const STATUS_ACTIONS: readonly {
  status: BattleLeagueStatus;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { status: 'live', label: 'نشط', Icon: Unlock },
  { status: 'locked', label: 'مقفل', Icon: Lock },
  { status: 'archived', label: 'مؤرشف', Icon: Archive },
];

export const AdminMusicBattleTab: React.FC = () => {
  const ctrl = useAdminMusicBattleController();

  return (
    <div className="space-y-5" dir="rtl">
      {ctrl.errorBanner ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{ctrl.errorBanner}</span>
        </div>
      ) : null}

      <AdminLiveSeasonModerationSection />

      <section className="nl-studio-glass-panel rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Swords className="w-5 h-5 text-amber-300" aria-hidden="true" />
            <div>
              <h2 className="text-base font-extrabold text-white m-0">
                إدارة الدوريات والبطولات (battle_leagues)
              </h2>
              <p className="text-xs text-slate-400 m-0">
                التحكم بحالة الدوريات، مدة الاستماع الافتراضية، والدوري الرئيسي
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => ctrl.setCreateOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>دوري جديد</span>
            </button>
            <button
              type="button"
              onClick={() => void ctrl.fetchLeagues()}
              disabled={ctrl.leaguesLoading}
              className="nl-studio-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ctrl.leaguesLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {ctrl.createOpen ? (
          <AdminCreateLeaguePanel
            form={ctrl.createForm}
            submitting={ctrl.creatingLeague}
            onChange={ctrl.setCreateForm}
            onSubmit={(e) => void ctrl.createLeague(e)}
            onCancel={() => ctrl.setCreateOpen(false)}
          />
        ) : null}

        <div className="grid grid-cols-1 gap-3">
          {ctrl.leagues.map((league) => {
            const busy = ctrl.busyLeagueId === league.id;
            return (
              <div
                key={league.id}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-extrabold text-white">{league.title_ar}</span>
                    <span className="text-xs text-slate-400">({league.title_en})</span>
                    {league.is_default ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/45 text-[10px] font-bold text-amber-200">
                        الافتراضي
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                    <span>{league.slug}</span>
                    <span>·</span>
                    <span className="text-amber-300">{league.country_code}</span>
                    <span>·</span>
                    <span>{league.region}</span>
                    <span>·</span>
                    <span>{league.super_genre}</span>
                    <span>·</span>
                    <span>{league.default_format}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-0.5">
                    {STATUS_ACTIONS.map(({ status, label, Icon }) => (
                      <button
                        key={status}
                        type="button"
                        disabled={busy}
                        onClick={() => void ctrl.updateLeague(league.id, { status })}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          league.status === status
                            ? 'bg-sky-500/25 text-sky-200 border border-sky-400/45'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3" aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-0.5 font-mono">
                    {DURATION_OPTIONS.map((sec: BattleDurationTierSec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void ctrl.updateLeague(league.id, { default_duration_sec: sec })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          league.default_duration_sec === sec
                            ? 'bg-amber-400/25 text-amber-200 border border-amber-400/45'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>

                  {!league.is_default ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void ctrl.promoteDefault(league.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 text-amber-200 text-[11px] font-bold hover:bg-amber-400/20 cursor-pointer"
                    >
                      <Star className="w-3 h-3" aria-hidden="true" />
                      <span>تعيين كافتراضي</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AdminRosterInspectorSection
        leagues={ctrl.leagues}
        selectedLeagueId={ctrl.selectedLeagueId}
        competitors={ctrl.competitors}
        loading={ctrl.rosterLoading}
        busyCompetitorId={ctrl.busyCompetitorId}
        onSelectLeague={ctrl.setSelectedLeagueId}
        onRefresh={() => void ctrl.fetchRoster(ctrl.selectedLeagueId)}
        onToggleField={(comp, field) => void ctrl.toggleCompetitor(comp, field)}
      />

      <AdminXpAdjustmentSection
        targetUserId={ctrl.xpUserId}
        deltaXp={ctrl.xpDelta}
        reason={ctrl.xpReason}
        submitting={ctrl.xpSubmitting}
        feedback={ctrl.xpFeedback}
        onChangeTargetUserId={ctrl.setXpUserId}
        onChangeDeltaXp={ctrl.setXpDelta}
        onChangeReason={ctrl.setXpReason}
        onSubmit={(e) => void ctrl.adjustXp(e)}
      />

      <BattleHealthCheckerPanel
        competitors={ctrl.competitors}
        onRefreshLeague={() => void ctrl.fetchRoster(ctrl.selectedLeagueId)}
      />
    </div>
  );
};

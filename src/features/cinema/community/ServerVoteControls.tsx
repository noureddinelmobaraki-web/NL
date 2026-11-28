import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogIn,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { ServerVoteSummary } from './serverVotesService';

export interface ServerReliabilityBadgeProps {
  stats?: ServerVoteSummary;
  isTopPick: boolean;
  currentLang: string;
}

export const ServerReliabilityBadge: React.FC<ServerReliabilityBadgeProps> = ({
  stats,
  isTopPick,
  currentLang,
}) => {
  if (!stats || stats.total_votes < 1) return null;
  const isAr = currentLang === 'ar';

  if (stats.approval_pct >= 70) {
    return (
      <span className="inline-flex items-center gap-1 flex-wrap">
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 tabular-nums whitespace-nowrap">
          <CheckCircle2 size={10} className="shrink-0" />
          <span>{`${stats.approval_pct}% · ${stats.total_votes}`}</span>
        </span>
        {isTopPick && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/45 text-[9.5px] font-extrabold text-emerald-200 whitespace-nowrap">
            {isAr ? 'الأفضل' : 'Top Pick'}
          </span>
        )}
      </span>
    );
  }

  if (stats.approval_pct >= 40) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold text-white/75 tabular-nums whitespace-nowrap">
        {`${stats.approval_pct}%`}
      </span>
    );
  }

  if (stats.total_votes >= 3) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-[10px] font-bold text-amber-200 whitespace-nowrap">
        <AlertTriangle size={10} className="shrink-0" />
        <span>{isAr ? 'غير مستقر' : 'Unstable'}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-white/8 border border-white/15 text-[10px] font-bold text-white/65 tabular-nums whitespace-nowrap">
      {`${stats.approval_pct}%`}
    </span>
  );
};

export interface ServerVoteButtonsProps {
  serverId: string;
  myVote: 1 | -1 | null;
  onVote: (serverId: string, vote: 1 | -1) => void;
  compact?: boolean;
  currentLang: string;
}

export const ServerVoteButtons: React.FC<ServerVoteButtonsProps> = ({
  serverId,
  myVote,
  onVote,
  compact = true,
  currentLang,
}) => {
  const isAr = currentLang === 'ar';
  const sizeClass = compact ? 'w-7 h-7' : 'w-8 h-8';
  const iconSize = compact ? 12 : 13;

  return (
    <div
      className="inline-flex items-center gap-1 shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        data-compact-touch="true"
        data-no-min="true"
        onClick={(e) => {
          e.stopPropagation();
          onVote(serverId, 1);
        }}
        aria-pressed={myVote === 1}
        aria-label={isAr ? 'السيرفر يعمل بشكل جيد' : 'Vote server working fast'}
        title={isAr ? 'يعمل بشكل جيد' : 'Working / Fast'}
        className={`${sizeClass} rounded-full border flex items-center justify-center transition cursor-pointer ${
          myVote === 1
            ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
            : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/12'
        }`}
      >
        <ThumbsUp size={iconSize} />
      </button>
      <button
        type="button"
        data-compact-touch="true"
        data-no-min="true"
        onClick={(e) => {
          e.stopPropagation();
          onVote(serverId, -1);
        }}
        aria-pressed={myVote === -1}
        aria-label={isAr ? 'السيرفر بطيء أو لا يعمل' : 'Vote server broken or slow'}
        title={isAr ? 'لا يعمل / بطيء' : 'Broken / Slow'}
        className={`${sizeClass} rounded-full border flex items-center justify-center transition cursor-pointer ${
          myVote === -1
            ? 'bg-rose-500/25 border-rose-400/50 text-rose-300'
            : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/12'
        }`}
      >
        <ThumbsDown size={iconSize} />
      </button>
    </div>
  );
};

export interface ServerVoteGuestNoticeProps {
  visible: boolean;
  onSignIn: () => void;
  currentLang: string;
}

export const ServerVoteGuestNotice: React.FC<ServerVoteGuestNoticeProps> = ({
  visible,
  onSignIn,
  currentLang,
}) => {
  if (!visible) return null;
  const isAr = currentLang === 'ar';
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/35 text-[11px] font-semibold text-amber-100"
    >
      <span className="truncate">
        {isAr ? 'سجل الدخول للتصويت على جودة السيرفر' : 'Sign in to vote on server quality'}
      </span>
      <button
        type="button"
        data-compact-touch="true"
        data-no-min="true"
        onClick={(e) => {
          e.stopPropagation();
          onSignIn();
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/25 hover:bg-amber-400/35 border border-amber-300/50 text-[10.5px] font-extrabold text-white shrink-0 cursor-pointer"
      >
        <LogIn size={11} />
        <span>{isAr ? 'دخول' : 'Sign In'}</span>
      </button>
    </div>
  );
};

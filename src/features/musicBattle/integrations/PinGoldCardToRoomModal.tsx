import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  ExternalLink,
  Pin,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../../context/AuthContext';
import { buildNlUrl } from '../../../utils/nlRouter';
import type { RoomDraftPayload } from '../../room/components/RoomDirectEditor';
import type { RoomItem } from '../../room/types/roomTypes';
import type {
  BattleChampionshipSession,
  BattleCompetitor,
} from '../types/battleTypes';
import {
  buildBattleGoldCardDraft,
  pinBattleGoldCardToRoom,
  type BattleGoldCardMode,
} from './battleRoomPinning';

export interface PinGoldCardToRoomModalProps {
  isOpen: boolean;
  competitor: BattleCompetitor | null;
  session: BattleChampionshipSession | null;
  genreLabel: string;
  mode?: BattleGoldCardMode;
  onClose: () => void;
  onPinned?: (item: RoomItem) => void;
}

const CollectorCardGoldPreview: React.FC<{ draft: RoomDraftPayload }> = ({ draft }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [draft.posterUrl]);

  return (
    <div
      className="relative w-full max-w-[320px] mx-auto rounded-lg p-[18px] text-[#1f1404] border-2 border-[#4c2d03] shadow-2xl"
      style={{
        background:
          'linear-gradient(135deg, #6f4205 0%, #a86d12 12%, #e2b84a 24%, #fff7bd 34%, #d49e2a 46%, #8b5608 56%, #cfa032 68%, #fff7bd 78%, #c69224 88%, #8b5608 100%)',
      }}
      dir="auto"
    >
      <span className="absolute top-1.5 left-1.5 w-2.5 h-2.5 rounded-full bg-amber-100 border border-[#2b1a02]" aria-hidden="true" />
      <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-amber-100 border border-[#2b1a02]" aria-hidden="true" />
      <span className="absolute bottom-1.5 left-1.5 w-2.5 h-2.5 rounded-full bg-amber-100 border border-[#2b1a02]" aria-hidden="true" />
      <span className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-amber-100 border border-[#2b1a02]" aria-hidden="true" />

      <div className="rounded border-[1.5px] border-[#1f1f1f] p-2.5 space-y-2.5 bg-black/5">
        <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-sm border border-[#1f1f1f] bg-gradient-to-b from-[#fff9db] to-[#e2c676]">
          <span className="text-xs font-extrabold text-[#1a1103] truncate">
            {draft.title || 'Battle Champion'}
          </span>
          <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#3a2304] shrink-0">
            {draft.badge || 'NL · BATTLE'}
          </span>
        </div>

        <div className="w-full aspect-square rounded-sm overflow-hidden border-2 border-[#1f1f1f] bg-[#1f1404]/25">
          {draft.posterUrl && !imgFailed ? (
            <img
              src={draft.posterUrl}
              alt={draft.title || 'Collector artwork'}
              loading="eager"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[#4f3105]">
              <Award className="w-9 h-9" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="rounded-sm border border-[#1f1f1f] bg-gradient-to-b from-[#f1f0df] to-[#d6d2bd] px-2.5 py-2 space-y-1">
          {draft.subtitle ? (
            <div className="text-[11px] font-bold text-[#3e2807] truncate">
              {draft.subtitle}
            </div>
          ) : null}
          {draft.body ? (
            <p className="text-xs leading-snug text-[#211605]">{draft.body}</p>
          ) : null}
          {draft.signature ? (
            <div className="pt-1 mt-1 border-t border-[#1f1f1f]/20 text-[11px] font-mono text-[#3a2304] text-right truncate">
              {draft.signature}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export const PinGoldCardToRoomModal: React.FC<PinGoldCardToRoomModalProps> = ({
  isOpen,
  competitor,
  session,
  genreLabel,
  mode = 'champion',
  onClose,
  onPinned,
}) => {
  const authSession = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const userId = authSession?.user?.id ?? null;

  const [signature, setSignature] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pinnedItem, setPinnedItem] = useState<RoomItem | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSignature('');
    setSubmitting(false);
    setErrorMessage(null);
    setPinnedItem(null);
  }, [isOpen, competitor?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const draftPreview = useMemo(() => {
    if (!competitor || !session) return null;
    return buildBattleGoldCardDraft(competitor, session, {
      genreLabel,
      mode,
      signature,
    });
  }, [competitor, session, genreLabel, mode, signature]);

  if (!isOpen || !competitor || !session || !draftPreview) return null;

  const roomHref = buildNlUrl({ page: 'room' });

  const handlePin = async (): Promise<void> => {
    if (!userId) {
      authActions?.openAuthModal();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const created = await pinBattleGoldCardToRoom(
        competitor,
        session,
        { genreLabel, mode, signature },
        userId,
      );
      setPinnedItem(created);
      onPinned?.(created);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to pin collector card right now.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nl-mb-pin-room-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] pt-[max(1rem,env(safe-area-inset-top,0px))] bg-black/75 md:backdrop-blur-md"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="nl-mb-popover w-full max-w-lg rounded-2xl p-5 sm:p-6 space-y-5 max-h-[92dvh] md:max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-300">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ROOM GOLD EDITION</span>
            </div>
            <h2 id="nl-mb-pin-room-title" className="text-lg font-bold text-white">
              Pin Gold Collector Card
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-11 h-11 md:w-9 md:h-9 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <CollectorCardGoldPreview draft={draftPreview} />

        {pinnedItem ? (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-200">
              <Check className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <span>Pinned to your Room</span>
            </div>
            <a
              href={roomHref}
              className="inline-flex items-center gap-1.5 max-md:min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-400 text-slate-950 font-semibold text-xs hover:bg-emerald-300 transition-colors"
            >
              <span>Open Room</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="nl-mb-gold-signature"
                className="block text-xs font-medium text-slate-300"
              >
                Signature (Optional)
              </label>
              <input
                id="nl-mb-gold-signature"
                type="text"
                maxLength={40}
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                placeholder="Leave blank for no signature"
                disabled={submitting}
                className="w-full max-md:min-h-[44px] rounded-xl bg-white/[0.06] border border-white/15 px-3.5 py-2.5 text-base md:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/70"
              />
            </div>

            {errorMessage ? (
              <p className="text-xs text-rose-300 font-medium">{errorMessage}</p>
            ) : null}

            {!userId ? (
              <div className="rounded-xl bg-amber-400/10 border border-amber-400/30 p-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-amber-100">
                  Sign in to pin this Gold Collector Card onto your Room wall.
                </p>
                <button
                  type="button"
                  onClick={() => authActions?.openAuthModal()}
                  className="max-md:min-h-[44px] px-3.5 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] md:min-h-[42px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handlePin()}
                disabled={submitting}
                className="nl-mb-vote-btn nl-mb-vote-btn--unlocked-a inline-flex items-center justify-center gap-2 max-md:min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold cursor-pointer"
              >
                <Pin className="w-4 h-4" aria-hidden="true" />
                <span>
                  {!userId
                    ? 'Sign in to Pin'
                    : submitting
                      ? 'Pinning...'
                      : 'Pin Gold Card to Room'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PinGoldCardToRoomModal;

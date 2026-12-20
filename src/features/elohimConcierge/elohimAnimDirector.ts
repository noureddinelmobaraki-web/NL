/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * AI Animation Director for Elohim text chat:
 * - Compact system prompt block teaching rare post-speech `[[ANIM:<id>]]` usage
 * - Leak-proof tag parser & streaming prefix guard (never flashes tags in typewriter)
 * - Tier 1-only deterministic micro-patch mood fallback (zero Tier 2 video clips)
 */

import { isElohimAnimId, type ElohimAnimId } from './elohimAnimations';
import type { ElohimFaceOverride, ElohimPoseLayer } from './elohimTypes';

export const ELOHIM_CHAT_ANIM_DIRECTOR_PROMPT = [
  '[ELOHIM_ANIMATION_DIRECTOR]',
  'Optionally prepend ONE tag at index 0: [[ANIM:<id>]]. It plays AFTER your reply finishes.',
  'RARE (~1 in 5-6 replies max): use ONLY for genuine comedic or emotional punctuation. OMIT on routine answers, greetings, or factual replies.',
  'IDs: laugh_natural (joke), nod_agree (agree), head_shake_no (refusal), wink_playful (tease), surprised_huh (unexpected), eyebrow_judge (skeptical), shush_secret (secret), sigh_shrug (sigh/empathy), curious_lean (intrigued), look_voice_btn (invite Voice), soft_welcome_smile (warm smile).',
  'RARE chaotic only: crazy_cat_ears, crazy_disgust_wave, crazy_dramatic_gasp, crazy_tongue_blep, crazy_glitch_stare.',
  'Never mention tags in prose. Max ONE tag at index 0.',
].join('\n');

const LEADING_ANIM_TAG_RE = /^\s*\[\[ANIM:([a-z0-9_]+)\]\]\s*/i;
const ANY_ANIM_TAG_RE = /\[\[ANIM:[^\]]*\]\]\s*/gi;
const PARTIAL_ANIM_PREFIX = '[[ANIM:';
const TRAILING_PARTIAL_TAG_RE = /\[\[ANIM:[a-z0-9_]*$/i;

const VOICE_HINT_RE = /(?:\bvoice\b|المكالمة|تتكلم معايا بالصوت)/i;
const LAUGH_HINT_RE = /(?:ههه|ضحكتيني)/;
const SHORT_GREETING_RE =
  /^(?:أهلا|أهلاً|اهلا|اهلاً|سلام|السلام عليكم|مرحبا|مرحباً|صباح الخير|مساء الخير|hi|hello|hey|yo|salam)[!.,؟?\s]*$/i;

export function parseElohimAnimTag(raw: string): {
  cleanText: string;
  animId: ElohimAnimId | null;
} {
  if (!raw) return { cleanText: '', animId: null };

  let animId: ElohimAnimId | null = null;
  let working = raw;

  const leadingMatch = LEADING_ANIM_TAG_RE.exec(working);
  if (leadingMatch) {
    const candidate = leadingMatch[1].toLowerCase();
    if (isElohimAnimId(candidate)) {
      animId = candidate;
    }
    working = working.slice(leadingMatch[0].length);
  }

  const cleanText = working.replace(ANY_ANIM_TAG_RE, '').trimStart();
  return { cleanText, animId };
}

export function sanitizeStreamingAnimText(raw: string): {
  cleanText: string;
  animId: ElohimAnimId | null;
  holdForTag: boolean;
} {
  const trimmedStart = raw.trimStart();
  if (trimmedStart.startsWith('[')) {
    const closeIdx = trimmedStart.indexOf(']]');
    if (closeIdx === -1 && trimmedStart.length < 44) {
      const upper = trimmedStart.toUpperCase();
      const matchesPrefix =
        upper.length <= PARTIAL_ANIM_PREFIX.length
          ? PARTIAL_ANIM_PREFIX.startsWith(upper)
          : upper.startsWith(PARTIAL_ANIM_PREFIX);
      if (matchesPrefix) {
        return { cleanText: '', animId: null, holdForTag: true };
      }
    }
  }

  const parsed = parseElohimAnimTag(raw);
  const cleanText = parsed.cleanText.replace(TRAILING_PARTIAL_TAG_RE, '');
  return { cleanText, animId: parsed.animId, holdForTag: false };
}

export function inferDeterministicTier1Mood(
  userText: string,
  replyText: string,
): { face?: ElohimFaceOverride; pose?: ElohimPoseLayer } | null {
  if (LAUGH_HINT_RE.test(replyText)) return { face: 'happy_eyes_smile' };
  if (VOICE_HINT_RE.test(replyText)) return { pose: 'pose_head_turn_voice' };

  const trimmedUser = userText.trim();
  if (trimmedUser.length > 0 && trimmedUser.length < 22 && SHORT_GREETING_RE.test(trimmedUser)) {
    return { face: 'face_smirk' };
  }
  return null;
}

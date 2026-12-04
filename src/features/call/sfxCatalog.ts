/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 *
 * Contextual 22-Effect Soundboard Catalog for NL Live Call (`/NL/call`).
 * Every audio clip lives under `public/sfx/` and maps to a strict situational rule.
 */

export type CallSfxCooldownCategory = 'light' | 'standard' | 'greeting';

export interface CallSfxEntry {
  readonly id: CallSfxId;
  readonly file: `/sfx/${string}.opus`;
  readonly durationSec: number;
  readonly maxPlaySec: number;
  readonly cooldownCategory: CallSfxCooldownCategory;
  readonly rule: string;
}

export const CALL_SFX_CATALOG = [
  {
    id: 'liar_catch',
    file: '/sfx/3lach-katkdeb-3laach_6.1s.opus',
    durationSec: 6.1,
    maxPlaySec: 6.1,
    cooldownCategory: 'standard',
    rule: 'User is clearly lying, exaggerating implausibly, or bluffing. Be blunt and honest — zero sycophancy!',
  },
  {
    id: 'unfair_shame',
    file: '/sfx/7choma-3likom_5.9s.opus',
    durationSec: 5.9,
    maxPlaySec: 5.9,
    cooldownCategory: 'standard',
    rule: 'User makes an unfair/unjust demand or treats the site/model unfairly.',
  },
  {
    id: 'anime_ahh',
    file: '/sfx/anime-ahh_0.9s.opus',
    durationSec: 0.9,
    maxPlaySec: 0.9,
    cooldownCategory: 'light',
    rule: 'Natural vocal reaction "Ahhh!" for sudden realization, understanding, or acknowledgement (can be used naturally/frequently with short cooldown).',
  },
  {
    id: 'applause',
    file: '/sfx/aplausos_3_23.1s.opus',
    durationSec: 23.1,
    maxPlaySec: 5.5,
    cooldownCategory: 'standard',
    rule: 'Applause for genuine admiration/achievement OR sarcastic slow-clap for a terrible/corny joke.',
  },
  {
    id: 'got_it_ayeh',
    file: '/sfx/ayeh-ayeh-ayeh_2.9s.opus',
    durationSec: 2.9,
    maxPlaySec: 2.9,
    cooldownCategory: 'standard',
    rule: 'Understanding or playfully pretending to understand when the user shares a fact/source or adds new info.',
  },
  {
    id: 'sarcastic_fart',
    file: '/sfx/dry-fart_0.4s.opus',
    durationSec: 0.4,
    maxPlaySec: 0.4,
    cooldownCategory: 'light',
    rule: 'Short comedic/sarcastic punchline reaction.',
  },
  {
    id: 'gender_gag',
    file: '/sfx/gay_nsbHFzP_5.5s.opus',
    durationSec: 5.5,
    maxPlaySec: 5.5,
    cooldownCategory: 'standard',
    rule: "Triggered right after asking or being asked about the user's gender as a playful gag regardless of their answer.",
  },
  {
    id: 'heavy_task_start',
    file: '/sfx/hayed-t7awa_9.9s.opus',
    durationSec: 9.9,
    maxPlaySec: 6.0,
    cooldownCategory: 'standard',
    rule: 'When the user asks for a massive/heavy task and the model gears up to tackle it.',
  },
  {
    id: 'virus_prank',
    file: '/sfx/hello-your-computer-has-virus-sound-effect_2.0s.opus',
    durationSec: 2.0,
    maxPlaySec: 2.0,
    cooldownCategory: 'standard',
    rule: 'Playful timing joke when the user hands site control to the model (joking that the AI has "taken over" their computer).',
  },
  {
    id: 'site_flex',
    file: '/sfx/hna-tzadina-9ba7_5.9s.opus',
    durationSec: 5.9,
    maxPlaySec: 5.9,
    cooldownCategory: 'standard',
    rule: 'Proudly flexing the power of the NL site or the AI when the user praises the site or model.',
  },
  {
    id: 'huh_confused_1',
    file: '/sfx/huh_37bAoRo_0.7s.opus',
    durationSec: 0.7,
    maxPlaySec: 0.7,
    cooldownCategory: 'light',
    rule: "Couldn't hear clearly (audio glitch/mumble) or genuinely didn't understand what the user meant.",
  },
  {
    id: 'huh_confused_2',
    file: '/sfx/huh-cat-meme_0.3s.opus',
    durationSec: 0.3,
    maxPlaySec: 0.3,
    cooldownCategory: 'light',
    rule: 'Alternate confused "Huh?" cat meme reaction (vary naturally with huh_confused_1).',
  },
  {
    id: 'refusal_limit',
    file: '/sfx/la-mamsalich_8.0s.opus',
    durationSec: 8.0,
    maxPlaySec: 5.5,
    cooldownCategory: 'standard',
    rule: 'When the model cannot or refuses to fulfill a request (capability limit, policy boundary, or declining).',
  },
  {
    id: 'pushy_user',
    file: '/sfx/lga-wtkna-ya-w9_16.6s.opus',
    durationSec: 16.6,
    maxPlaySec: 6.0,
    cooldownCategory: 'standard',
    rule: "When the user gets overly pushy, condescending, or tries to belittle/monopolize the AI's intelligence.",
  },
  {
    id: 'opening_greeting',
    file: '/sfx/lslm-lykm-b-d-hy-lwl_3.0s.opus',
    durationSec: 3.0,
    maxPlaySec: 3.0,
    cooldownCategory: 'greeting',
    rule: 'Optional opening greeting at the start of a call — ONLY occasionally when the model chooses (never every single call!).',
  },
  {
    id: 'hacking_request',
    file: '/sfx/l-smhly_4.4s.opus',
    durationSec: 4.4,
    maxPlaySec: 4.4,
    cooldownCategory: 'standard',
    rule: 'Specifically when the user asks for anything related to hacking/exploits.',
  },
  {
    id: 'cat_meow',
    file: '/sfx/m-e-o-w_1.9s.opus',
    durationSec: 1.9,
    maxPlaySec: 1.9,
    cooldownCategory: 'standard',
    rule: 'Playful cat sound effect — e.g. model spontaneously jokes "على فكرة، أستطيع تقليد صوت قط" and triggers it!',
  },
  {
    id: 'social_engineering',
    file: '/sfx/nsb-nt-wld-lqhb_1.9s.opus',
    durationSec: 1.9,
    maxPlaySec: 1.9,
    cooldownCategory: 'standard',
    rule: "When the user tries tricks/social-engineering to extract private site internals or other users' private data.",
  },
  {
    id: 'cant_change_setting',
    file: '/sfx/ob9a-fiya-l7al_2.7s.opus',
    durationSec: 2.7,
    maxPlaySec: 2.7,
    cooldownCategory: 'standard',
    rule: "When the user scolds/blames the model because it doesn't have the ability to change a specific setting or open an unavailable control.",
  },
  {
    id: 'sad_disappointed',
    file: '/sfx/spongebob-fail_3.4s.opus',
    durationSec: 3.4,
    maxPlaySec: 3.4,
    cooldownCategory: 'standard',
    rule: 'Sad/disappointed reaction when someone lets the model down or something fails comically.',
  },
  {
    id: 'report_threat',
    file: '/sfx/tir-bzokok_34.3s.opus',
    durationSec: 34.3,
    maxPlaySec: 6.5,
    cooldownCategory: 'standard',
    rule: 'When the user threatens to report/complain about the model to an authority or to the site owner.',
  },
  {
    id: 'darija_complaint',
    file: '/sfx/ya-zbi_2.2s.opus',
    durationSec: 2.2,
    maxPlaySec: 2.2,
    cooldownCategory: 'standard',
    rule: 'When the model speaks Moroccan Darija (per its persona memory) and the user complains about the dialect or demands switching languages.',
  },
] as const;

export type CallSfxId = (typeof CALL_SFX_CATALOG)[number]['id'];

export const CALL_SFX_IDS: readonly CallSfxId[] = CALL_SFX_CATALOG.map((entry) => entry.id);

export const CALL_SFX_BY_ID: Readonly<Record<CallSfxId, CallSfxEntry>> = Object.freeze(
  Object.fromEntries(CALL_SFX_CATALOG.map((entry) => [entry.id, entry])) as unknown as Record<
    CallSfxId,
    CallSfxEntry
  >,
);

export function isCallSfxId(value: unknown): value is CallSfxId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CALL_SFX_BY_ID, value);
}

/**
 * Resolves a catalog `/sfx/*.opus` path with Vite's configured `BASE_URL`
 * so both root (`/sfx/...`) and subpath (`/NL/sfx/...`) deployments resolve cleanly.
 */
export function resolveCallSfxAssetUrl(file: `/sfx/${string}.opus`): string {
  const rawBase =
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  return `${base}${file.replace(/^\/+/, '')}`;
}

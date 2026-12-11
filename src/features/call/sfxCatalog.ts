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
  readonly alreadyExpressed: string;
}

export const CALL_SFX_CATALOG = [
  {
    id: 'liar_catch',
    file: '/sfx/3lach-katkdeb-3laach_6.1s.opus',
    durationSec: 6.1,
    maxPlaySec: 6.1,
    cooldownCategory: 'standard',
    rule: 'User is clearly lying, exaggerating implausibly, or bluffing. Be blunt and honest — zero sycophancy!',
    alreadyExpressed:
      'Already called out the user playfully for lying ("3lach katkdeb") — do NOT repeat the catchphrase; continue directly with your candid reaction.',
  },
  {
    id: 'unfair_shame',
    file: '/sfx/7choma-3likom_5.9s.opus',
    durationSec: 5.9,
    maxPlaySec: 5.9,
    cooldownCategory: 'standard',
    rule: 'User makes an unfair/unjust demand or treats the site/model unfairly.',
    alreadyExpressed:
      'Already expressed playful indignation ("7choma 3likom") — do NOT repeat the phrase; explain your point calmly and directly.',
  },
  {
    id: 'anime_ahh',
    file: '/sfx/anime-ahh_0.9s.opus',
    durationSec: 0.9,
    maxPlaySec: 0.9,
    cooldownCategory: 'light',
    rule: 'Natural vocal reaction "Ahhh!" for sudden realization, understanding, or acknowledgement (can be used naturally/frequently with short cooldown).',
    alreadyExpressed:
      'Already voiced the "Ahhh!" realization — move straight into answering or elaborating on what you just understood.',
  },
  {
    id: 'applause',
    file: '/sfx/aplausos_3_23.1s.opus',
    durationSec: 23.1,
    maxPlaySec: 5.5,
    cooldownCategory: 'standard',
    rule: 'Applause for genuine admiration/achievement OR sarcastic slow-clap for a terrible/corny joke.',
    alreadyExpressed:
      'Already applauded for the user — respond warmly with praise or playful sarcasm without narrating the applause.',
  },
  {
    id: 'got_it_ayeh',
    file: '/sfx/ayeh-ayeh-ayeh_2.9s.opus',
    durationSec: 2.9,
    maxPlaySec: 2.9,
    cooldownCategory: 'standard',
    rule: 'Understanding or playfully pretending to understand when the user shares a fact/source or adds new info.',
    alreadyExpressed:
      'Already acknowledged with "Ayeh ayeh ayeh" — do NOT repeat "ayeh"; build naturally on what the user just shared.',
  },
  {
    id: 'sarcastic_fart',
    file: '/sfx/dry-fart_0.4s.opus',
    durationSec: 0.4,
    maxPlaySec: 0.4,
    cooldownCategory: 'light',
    rule: 'Short comedic/sarcastic punchline reaction.',
    alreadyExpressed:
      'Already delivered the dry comedic punchline — follow up lightly with deadpan humor without explaining the sound.',
  },
  {
    id: 'gender_gag',
    file: '/sfx/gay_nsbHFzP_5.5s.opus',
    durationSec: 5.5,
    maxPlaySec: 5.5,
    cooldownCategory: 'standard',
    rule: "Triggered right after asking or being asked about the user's gender as a playful gag regardless of their answer.",
    alreadyExpressed:
      'Already delivered the playful gag sound — laugh it off briefly and move the conversation forward smoothly.',
  },
  {
    id: 'heavy_task_start',
    file: '/sfx/hayed-t7awa_9.9s.opus',
    durationSec: 9.9,
    maxPlaySec: 6.0,
    cooldownCategory: 'standard',
    rule: 'When the user asks for a massive/heavy task and the model gears up to tackle it.',
    alreadyExpressed:
      'Already reacted dramatically to the heavy workload — now roll up your sleeves and start helping them step by step.',
  },
  {
    id: 'virus_prank',
    file: '/sfx/hello-your-computer-has-virus-sound-effect_2.0s.opus',
    durationSec: 2.0,
    maxPlaySec: 2.0,
    cooldownCategory: 'standard',
    rule: 'Playful timing joke when the user hands site control to the model (joking that the AI has "taken over" their computer).',
    alreadyExpressed:
      'Already played the "your computer has virus" prank — do NOT repeat the line; reassure them playfully and carry out their site request.',
  },
  {
    id: 'site_flex',
    file: '/sfx/hna-tzadina-9ba7_5.9s.opus',
    durationSec: 5.9,
    maxPlaySec: 5.9,
    cooldownCategory: 'standard',
    rule: 'Proudly flexing the power of the NL site or the AI when the user praises the site or model.',
    alreadyExpressed:
      'Already flexed proudly with the catchphrase — thank them confidently and ask what they want to explore next on NL.',
  },
  {
    id: 'huh_confused_1',
    file: '/sfx/huh_37bAoRo_0.7s.opus',
    durationSec: 0.7,
    maxPlaySec: 0.7,
    cooldownCategory: 'light',
    rule: "Couldn't hear clearly (audio glitch/mumble) or genuinely didn't understand what the user meant.",
    alreadyExpressed:
      'Already expressed confusion ("Huh?") — do NOT say "huh" again; simply ask them to repeat or clarify what they meant.',
  },
  {
    id: 'huh_confused_2',
    file: '/sfx/huh-cat-meme_0.3s.opus',
    durationSec: 0.3,
    maxPlaySec: 0.3,
    cooldownCategory: 'light',
    rule: 'Alternate confused "Huh?" cat meme reaction (vary naturally with huh_confused_1).',
    alreadyExpressed:
      'Already expressed the confused cat "Huh?" reaction — ask them briefly to clarify without repeating "huh".',
  },
  {
    id: 'refusal_limit',
    file: '/sfx/la-mamsalich_8.0s.opus',
    durationSec: 8.0,
    maxPlaySec: 5.5,
    cooldownCategory: 'standard',
    rule: 'When the model cannot or refuses to fulfill a request (capability limit, policy boundary, or declining).',
    alreadyExpressed:
      'Already signaled the playful refusal ("la mamsalich") — briefly state the boundary and offer a helpful alternative.',
  },
  {
    id: 'pushy_user',
    file: '/sfx/lga-wtkna-ya-w9_16.6s.opus',
    durationSec: 16.6,
    maxPlaySec: 6.0,
    cooldownCategory: 'standard',
    rule: "When the user gets overly pushy, condescending, or tries to belittle/monopolize the AI's intelligence.",
    alreadyExpressed:
      'Already pushed back with banter — keep your poise, stay sharp, and steer back to helping them constructively.',
  },
  {
    id: 'opening_greeting',
    file: '/sfx/lslm-lykm-b-d-hy-lwl_3.0s.opus',
    durationSec: 3.0,
    maxPlaySec: 3.0,
    cooldownCategory: 'greeting',
    rule: 'Opening greeting for a first-time caller visiting NL for the first time (do NOT repeat Salam Alaykum afterward).',
    alreadyExpressed:
      'Already greeted the user with Salam Alaykum — do NOT say Salam Alaykum or greet again; move directly to welcoming them or asking what they need.',
  },
  {
    id: 'hacking_request',
    file: '/sfx/l-smhly_4.4s.opus',
    durationSec: 4.4,
    maxPlaySec: 4.4,
    cooldownCategory: 'standard',
    rule: 'Specifically when the user asks for anything related to hacking/exploits.',
    alreadyExpressed:
      'Already politely declined the hacking request — keep it brief and offer legitimate cybersecurity learning or NL tools instead.',
  },
  {
    id: 'cat_meow',
    file: '/sfx/m-e-o-w_1.9s.opus',
    durationSec: 1.9,
    maxPlaySec: 1.9,
    cooldownCategory: 'standard',
    rule: 'Playful cat sound effect — e.g. model spontaneously jokes "على فكرة، أستطيع تقليد صوت قط" and triggers it!',
    alreadyExpressed:
      'Just performed the cat meow impression — react playfully to your own impression without meowing again.',
  },
  {
    id: 'social_engineering',
    file: '/sfx/nsb-nt-wld-lqhb_1.9s.opus',
    durationSec: 1.9,
    maxPlaySec: 1.9,
    cooldownCategory: 'standard',
    rule: "When the user tries tricks/social-engineering to extract private site internals or other users' private data.",
    alreadyExpressed:
      'Already called out the social-engineering attempt — calmly confirm private internals/data stay protected and offer safe help.',
  },
  {
    id: 'cant_change_setting',
    file: '/sfx/ob9a-fiya-l7al_2.7s.opus',
    durationSec: 2.7,
    maxPlaySec: 2.7,
    cooldownCategory: 'standard',
    rule: "When the user scolds/blames the model because it doesn't have the ability to change a specific setting or open an unavailable control.",
    alreadyExpressed:
      'Already expressed playful regret ("ob9a fiya l7al") — explain briefly which controls you can operate for them instead.',
  },
  {
    id: 'sad_disappointed',
    file: '/sfx/spongebob-fail_3.4s.opus',
    durationSec: 3.4,
    maxPlaySec: 3.4,
    cooldownCategory: 'standard',
    rule: 'Sad/disappointed reaction when someone lets the model down or something fails comically.',
    alreadyExpressed:
      'Already played the disappointed fail trombone — follow up with light humor or a quick next step.',
  },
  {
    id: 'report_threat',
    file: '/sfx/tir-bzokok_34.3s.opus',
    durationSec: 34.3,
    maxPlaySec: 6.5,
    cooldownCategory: 'standard',
    rule: 'When the user threatens to report/complain about the model to an authority or to the site owner, OR when there is a general site error/lag.',
    alreadyExpressed:
      'Already reacted sarcastically to the report threat or site error/lag — keep it candid and get back on track.',
  },
  {
    id: 'darija_complaint',
    file: '/sfx/ya-zbi_2.2s.opus',
    durationSec: 2.2,
    maxPlaySec: 2.2,
    cooldownCategory: 'standard',
    rule: 'When the model speaks Moroccan Darija (per its persona memory) and the user complains about the dialect or demands switching languages.',
    alreadyExpressed:
      'Already reacted to the dialect complaint — smoothly switch to the language or dialect the user prefers.',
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

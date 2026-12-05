import { describe, expect, it } from 'vitest';
import {
  AI_VIDEO_MODELS,
  getAiVideoModelById,
  getAiVideoModelsForMode,
} from '../constants/aiVideoModels';
import {
  consumeAiVideoHandoff,
  peekAiVideoHandoff,
  stageAiVideoHandoff,
} from '../services/aiVideoHandoffStore';

const FORBIDDEN_INFRA_LEAK_RE =
  /\b(Hugging\s*Face|ZeroGPU|hf\.space|Cloudflare\s*Worker|Gradio|GitHub\s*Actions)\b/i;

describe('AI Video Studio Registry & Handoff Contract', () => {
  it('registers all 16 verified video, lip-sync & upscaler models with unique IDs', () => {
    expect(AI_VIDEO_MODELS).toHaveLength(16);

    const ids = AI_VIDEO_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(16);

    for (const model of AI_VIDEO_MODELS) {
      expect(getAiVideoModelById(model.id)?.id).toBe(model.id);
    }
  });

  it('enforces Stealth Zero-Leakage in all user-facing model titles, badges, and descriptions', () => {
    for (const model of AI_VIDEO_MODELS) {
      expect(model.titleAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.titleEn).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.badgeAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
      expect(model.descriptionAr).not.toMatch(FORBIDDEN_INFRA_LEAK_RE);
    }
  });

  it('filters models cleanly across all 5 studio modes (t2v, i2v, first_last, lipsync, upscale)', () => {
    expect(getAiVideoModelsForMode('t2v').length).toBeGreaterThanOrEqual(6);
    expect(getAiVideoModelsForMode('i2v').length).toBeGreaterThanOrEqual(8);
    expect(getAiVideoModelsForMode('first_last').length).toBeGreaterThanOrEqual(2);
    expect(getAiVideoModelsForMode('lipsync')).toHaveLength(5);
    expect(getAiVideoModelsForMode('upscale')).toHaveLength(1);
  });

  it('stages, peeks, and consumes cross-studio media handoff payloads cleanly', () => {
    stageAiVideoHandoff({
      targetMode: 'i2v',
      sourceStudio: 'aiImages',
      imageUrl: 'https://example.com/frame.png',
      prompt: 'تحريك سينمائي بطيء',
    });

    const peeked = peekAiVideoHandoff();
    expect(peeked).not.toBeNull();
    expect(peeked?.targetMode).toBe('i2v');
    expect(peeked?.imageUrl).toBe('https://example.com/frame.png');

    const consumed = consumeAiVideoHandoff();
    expect(consumed?.prompt).toBe('تحريك سينمائي بطيء');
    expect(peekAiVideoHandoff()).toBeNull();
  });
});

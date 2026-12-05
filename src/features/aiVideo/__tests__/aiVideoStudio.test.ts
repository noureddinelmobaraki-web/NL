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
  /\b(Hugging\s*Face|huggingface|ZeroGPU|hf\.space|Cloudflare|pollinations|wavespeed|zhipu|Gradio|GitHub\s*Actions)\b/i;

describe('AI Video Studio Registry & Handoff Contract (Part 1 + Part 2)', () => {
  it('registers all 41 verified video, editing, camera control, lip-sync & upscaler models with unique IDs', () => {
    expect(AI_VIDEO_MODELS).toHaveLength(41);

    const ids = AI_VIDEO_MODELS.map((m) => m.id);
    expect(new Set(ids).size).toBe(41);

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

  it('filters models cleanly across all 7 studio modes (t2v, i2v, first_last, lipsync, video_edit, camera_control, upscale) with LongCat-Video-Avatar 1.6 at top of lipsync', () => {
    expect(getAiVideoModelsForMode('t2v').length).toBeGreaterThanOrEqual(20);
    expect(getAiVideoModelsForMode('i2v').length).toBeGreaterThanOrEqual(24);
    expect(getAiVideoModelsForMode('first_last').length).toBeGreaterThanOrEqual(3);
    expect(getAiVideoModelsForMode('video_edit').length).toBeGreaterThanOrEqual(7);
    expect(getAiVideoModelsForMode('camera_control').map((m) => m.id)).toContain(
      'ltx_2_camera_dolly',
    );

    const lipsyncModels = getAiVideoModelsForMode('lipsync');
    expect(lipsyncModels).toHaveLength(6);
    expect(lipsyncModels[0].id).toBe('longcat_avatar_1_6');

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

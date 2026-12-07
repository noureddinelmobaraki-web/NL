import { useCallback, useState } from 'react';
import { runStudioTextAssist } from '../../studioAssist/textAssistClient';
import {
  VOICE_SCRIPT_DIALECT_OPTIONS,
  getModelSupportedTagValues,
  type VoiceScriptDialectOption,
} from '../constants/voiceFxTags';
import type { VoiceCloningModelId } from '../types/voiceCloning.types';

export type VoiceAssistOperation =
  | 'diacritize'
  | 'match_dialect'
  | 'generate_sample'
  | 'generate_dialogue'
  | 'add_fx_tags';

export function useVoiceScriptAssist(
  script: string,
  onChangeScript: (next: string) => void,
  selectedModelId?: VoiceCloningModelId,
  onChangeLanguage?: (lang: string) => void,
) {
  const [selectedDialect, setSelectedDialect] =
    useState<VoiceScriptDialectOption['id']>('ar_msa');
  const [sampleTopic, setSampleTopic] = useState<string>('');
  const [activeOp, setActiveOp] = useState<VoiceAssistOperation | null>(null);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [lastScriptSnapshot, setLastScriptSnapshot] = useState<string | null>(
    null,
  );

  const handleSelectDialect = useCallback(
    (dialectId: VoiceScriptDialectOption['id']) => {
      setSelectedDialect(dialectId);
      const found = VOICE_SCRIPT_DIALECT_OPTIONS.find((d) => d.id === dialectId);
      if (found && onChangeLanguage) {
        onChangeLanguage(found.langCode);
      }
    },
    [onChangeLanguage],
  );

  const runDiacritizeAndFix = useCallback(async () => {
    const clean = script.trim();
    if (!clean) {
      setAssistError('يرجى كتابة نص أولاً لتشكيله وتصحيحه.');
      return;
    }
    setAssistError(null);
    setActiveOp('diacritize');
    try {
      const res = await runStudioTextAssist({
        action: 'diacritize',
        text: clean,
        modelId: selectedModelId,
      });
      if (res.result) {
        setLastScriptSnapshot(script);
        onChangeScript(res.result);
      }
    } catch (err: any) {
      setAssistError(err?.message || 'تعذر تشكيل النص حالياً.');
    } finally {
      setActiveOp(null);
    }
  }, [script, selectedModelId, onChangeScript]);

  const runMatchDialect = useCallback(async () => {
    const clean = script.trim();
    if (!clean) {
      setAssistError('يرجى كتابة نص أولاً لتحويله إلى اللهجة المختارة.');
      return;
    }
    setAssistError(null);
    setActiveOp('match_dialect');
    try {
      const res = await runStudioTextAssist({
        action: 'voice_clone_match_dialect',
        text: clean,
        dialect: selectedDialect,
        targetLang: selectedDialect,
        modelId: selectedModelId,
      });
      if (res.result) {
        setLastScriptSnapshot(script);
        onChangeScript(res.result);
      }
    } catch (err: any) {
      setAssistError(err?.message || 'تعذر مطابقة اللهجة حالياً.');
    } finally {
      setActiveOp(null);
    }
  }, [script, selectedDialect, selectedModelId, onChangeScript]);

  const runGenerateSample = useCallback(async () => {
    setAssistError(null);
    setActiveOp('generate_sample');
    try {
      const cleanTopic = sampleTopic.trim();
      const res = await runStudioTextAssist({
        action: 'voice_clone_generate_sample',
        text: cleanTopic || script.trim() || 'نص تجريبي معبر لاختبار استنساخ الصوت',
        topic: cleanTopic || undefined,
        modelId: selectedModelId,
        dialect: selectedDialect,
        targetLang: selectedDialect,
      });
      if (res.result) {
        setLastScriptSnapshot(script);
        onChangeScript(res.result);
      }
    } catch (err: any) {
      setAssistError(err?.message || 'تعذر توليد النص التجريبي حالياً.');
    } finally {
      setActiveOp(null);
    }
  }, [sampleTopic, script, selectedDialect, selectedModelId, onChangeScript]);

  const runGenerateDialogue = useCallback(async () => {
    setAssistError(null);
    setActiveOp('generate_dialogue');
    try {
      const cleanTopic = sampleTopic.trim();
      const res = await runStudioTextAssist({
        action: 'voice_clone_generate_dialogue',
        text: cleanTopic || script.trim() || 'حوار شيق وطبيعي بين شخصين',
        topic: cleanTopic || undefined,
        modelId: selectedModelId,
        dialect: selectedDialect,
        targetLang: selectedDialect,
        speakersCount: 2,
      });
      if (res.result) {
        setLastScriptSnapshot(script);
        onChangeScript(res.result);
      }
    } catch (err: any) {
      setAssistError(err?.message || 'تعذر توليد المحادثة الثنائية حالياً.');
    } finally {
      setActiveOp(null);
    }
  }, [sampleTopic, script, selectedDialect, selectedModelId, onChangeScript]);

  const runAddSmartFxTags = useCallback(async () => {
    const clean = script.trim();
    if (!clean) {
      setAssistError('يرجى كتابة نص أولاً لإدراج التأثيرات الصوتية الذكية فيه.');
      return;
    }
    setAssistError(null);
    setActiveOp('add_fx_tags');
    try {
      const supportedTags = getModelSupportedTagValues(selectedModelId);
      const res = await runStudioTextAssist({
        action: 'voice_clone_add_fx_tags',
        text: clean,
        dialect: selectedDialect,
        supportedTags,
        modelId: selectedModelId,
      });
      if (res.result) {
        setLastScriptSnapshot(script);
        onChangeScript(res.result);
      }
    } catch (err: any) {
      setAssistError(err?.message || 'تعذر إضافة التأثيرات الذكية حالياً.');
    } finally {
      setActiveOp(null);
    }
  }, [script, selectedDialect, selectedModelId, onChangeScript]);

  const undoLastAiEdit = useCallback(() => {
    if (lastScriptSnapshot !== null) {
      onChangeScript(lastScriptSnapshot);
      setLastScriptSnapshot(null);
    }
  }, [lastScriptSnapshot, onChangeScript]);

  return {
    selectedDialect,
    handleSelectDialect,
    sampleTopic,
    setSampleTopic,
    activeOp,
    isBusy: activeOp !== null,
    assistError,
    setAssistError,
    canUndo: lastScriptSnapshot !== null,
    runDiacritizeAndFix,
    runMatchDialect,
    runGenerateSample,
    runGenerateDialogue,
    runAddSmartFxTags,
    undoLastAiEdit,
  };
}

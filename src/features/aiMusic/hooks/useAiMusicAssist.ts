import { useCallback, useState } from 'react';
import { requestStudioTextAssist } from '../../studioAssist/textAssistClient';

export type MusicAssistOperation =
  | 'generate_lyrics'
  | 'generate_style_prompt'
  | 'diacritize_lyrics'
  | 'match_dialect';

export function useAiMusicAssist(
  lyrics: string,
  onChangeLyrics: (next: string) => void,
  stylePrompt: string,
  onChangeStylePrompt: (next: string) => void,
) {
  const [activeOperation, setActiveOperation] =
    useState<MusicAssistOperation | null>(null);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [previousLyrics, setPreviousLyrics] = useState<string | null>(null);
  const [previousStylePrompt, setPreviousStylePrompt] = useState<string | null>(
    null,
  );

  const generateSongLyrics = useCallback(
    async (opts: { dialect: string; topicOrSeed?: string; genre?: string; mood?: string }) => {
      setAssistError(null);
      setActiveOperation('generate_lyrics');
      try {
        const seedText =
          (opts.topicOrSeed && opts.topicOrSeed.trim()) ||
          lyrics.trim() ||
          'أغنية ملهمة وعاطفية بإيقاع غنائي جذاب';
        const res = await requestStudioTextAssist({
          action: 'music_generate_lyrics',
          text: seedText,
          targetLang: opts.dialect.startsWith('ar')
            ? 'ar'
            : (opts.dialect as 'en' | 'fr'),
          dialect: opts.dialect,
          genre: opts.genre || stylePrompt.slice(0, 80),
          mood: opts.mood,
        });
        if (res.result) {
          setPreviousLyrics(lyrics);
          onChangeLyrics(res.result);
        }
      } catch (err: any) {
        setAssistError(
          err?.message || 'تعذر تأليف كلمات الأغنية بالذكاء الاصطناعي حالياً.',
        );
      } finally {
        setActiveOperation(null);
      }
    },
    [lyrics, onChangeLyrics, stylePrompt],
  );

  const generateStylePrompt = useCallback(
    async (opts?: { ideaOrMood?: string; genre?: string }) => {
      setAssistError(null);
      setActiveOperation('generate_style_prompt');
      try {
        const seed =
          (opts?.ideaOrMood && opts.ideaOrMood.trim()) ||
          stylePrompt.trim() ||
          lyrics.slice(0, 140) ||
          'Cinematic Arabic orchestral pop with oud and warm vocal harmonies';
        const res = await requestStudioTextAssist({
          action: 'music_generate_style_prompt',
          text: seed,
          genre: opts?.genre,
        });
        if (res.result) {
          setPreviousStylePrompt(stylePrompt);
          onChangeStylePrompt(res.result);
        }
      } catch (err: any) {
        setAssistError(
          err?.message || 'تعذر توليد وصف الأسلوب الموسيقي الذكي حالياً.',
        );
      } finally {
        setActiveOperation(null);
      }
    },
    [lyrics, onChangeStylePrompt, stylePrompt],
  );

  const diacritizeLyrics = useCallback(async () => {
    const clean = lyrics.trim();
    if (!clean) {
      setAssistError('يرجى كتابة كلمات الأغنية أولاً لتشكيلها وتصحيحها.');
      return;
    }
    setAssistError(null);
    setActiveOperation('diacritize_lyrics');
    try {
      const res = await requestStudioTextAssist({
        action: 'diacritize',
        text: clean,
      });
      if (res.result) {
        setPreviousLyrics(lyrics);
        onChangeLyrics(res.result);
      }
    } catch (err: any) {
      setAssistError(err?.message || 'تعذر تشكيل الكلمات حالياً.');
    } finally {
      setActiveOperation(null);
    }
  }, [lyrics, onChangeLyrics]);

  const adaptLyricsDialect = useCallback(
    async (dialect: string) => {
      const clean = lyrics.trim();
      if (!clean) {
        setAssistError('يرجى كتابة كلمات الأغنية أولاً لتحويلها إلى اللهجة المختارة.');
        return;
      }
      setAssistError(null);
      setActiveOperation('match_dialect');
      try {
        const res = await requestStudioTextAssist({
          action: 'voice_clone_match_dialect',
          text: clean,
          dialect,
        });
        if (res.result) {
          setPreviousLyrics(lyrics);
          onChangeLyrics(res.result);
        }
      } catch (err: any) {
        setAssistError(err?.message || 'تعذر مطابقة لهجة الكلمات حالياً.');
      } finally {
        setActiveOperation(null);
      }
    },
    [lyrics, onChangeLyrics],
  );

  const undoLastLyricsEdit = useCallback(() => {
    if (previousLyrics !== null) {
      onChangeLyrics(previousLyrics);
      setPreviousLyrics(null);
    }
  }, [onChangeLyrics, previousLyrics]);

  const undoLastStyleEdit = useCallback(() => {
    if (previousStylePrompt !== null) {
      onChangeStylePrompt(previousStylePrompt);
      setPreviousStylePrompt(null);
    }
  }, [onChangeStylePrompt, previousStylePrompt]);

  return {
    activeOperation,
    isBusy: activeOperation !== null,
    assistError,
    setAssistError,
    canUndoLyrics: previousLyrics !== null,
    canUndoStyle: previousStylePrompt !== null,
    generateSongLyrics,
    generateStylePrompt,
    diacritizeLyrics,
    adaptLyricsDialect,
    undoLastLyricsEdit,
    undoLastStyleEdit,
  };
}

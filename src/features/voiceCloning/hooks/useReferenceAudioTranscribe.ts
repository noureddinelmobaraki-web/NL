import { useCallback, useState } from 'react';
import { WORKER_STUDIO_BASE } from '../../../config/studioWorker';
import { transcribeAudioFileInChunks } from '../../sub/audioChunker';

export function useReferenceAudioTranscribe(
  onTranscriptReady: (transcript: string) => void,
) {
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  const transcribeReferenceAudio = useCallback(
    async (audioBlob: Blob | File | null) => {
      if (!audioBlob) {
        setTranscribeError('يرجى رفع أو تسجيل عينة صوتية مرجعية أولاً.');
        return;
      }

      setIsTranscribing(true);
      setTranscribeError(null);

      try {
        const fileObj =
          audioBlob instanceof File
            ? audioBlob
            : new File([audioBlob], 'reference_sample.wav', {
                type: audioBlob.type || 'audio/wav',
              });

        // For clips larger than 24MB, use chunked transcription pipeline from /sub
        if (fileObj.size > 24 * 1024 * 1024) {
          const chunked = await transcribeAudioFileInChunks({
            file: fileObj,
            language: 'auto',
            lyricsHint: '',
            tier: 'fast',
          });
          const clean = chunked.words
            .map((w) => w.word)
            .join(' ')
            .trim();
          if (!clean) {
            throw new Error('لم يتم اكتشاف كلام واضح في العينة الصوتية.');
          }
          onTranscriptReady(clean);
          return;
        }

        const fd = new FormData();
        fd.append('file', fileObj, fileObj.name || 'reference_sample.wav');
        fd.append('quality', 'fast');

        const res = await fetch(`${WORKER_STUDIO_BASE}/studio/whisper`, {
          method: 'POST',
          body: fd,
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data) {
          throw new Error(
            data?.message || 'تعذر تفريغ العينة الصوتية المرجعية حالياً.',
          );
        }

        const transcript = String(
          data.text ||
            data.transcript ||
            (Array.isArray(data.segments)
              ? data.segments.map((s: any) => s?.text || '').join(' ')
              : ''),
        ).trim();

        if (!transcript) {
          throw new Error('لم يتم التعرف على نص منطوق داخل هذه العينة.');
        }

        onTranscriptReady(transcript);
      } catch (err: any) {
        setTranscribeError(
          err?.message || 'حدث خطأ أثناء التفريغ الصوتي التلقائي للعينة.',
        );
      } finally {
        setIsTranscribing(false);
      }
    },
    [onTranscriptReady],
  );

  return {
    isTranscribing,
    transcribeError,
    setTranscribeError,
    transcribeReferenceAudio,
  };
}

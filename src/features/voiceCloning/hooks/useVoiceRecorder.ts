import { useCallback, useEffect, useRef, useState } from 'react';

export function useVoiceRecorder(
  onRecordedBlob: (blob: Blob, durationSec: number) => void,
  maxDurationSec = 25,
) {
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const stopCleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopCleanup();
  }, [stopCleanup]);

  const startRecording = useCallback(async () => {
    setMicError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('المتصفح الحالي لا يدعم التسجيل المباشر من الميكروفون.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const dur = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        stopCleanup();
        setIsRecording(false);
        if (blob.size > 100) {
          onRecordedBlob(blob, dur);
        }
      };

      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSec(sec);
        if (sec >= maxDurationSec && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 400);
    } catch {
      stopCleanup();
      setIsRecording(false);
      setMicError('تعذر الوصول إلى الميكروفون، يرجى السماح بصلاحية الميكروفون أو رفع ملف صوتي جاهز.');
    }
  }, [maxDurationSec, onRecordedBlob, stopCleanup]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopCleanup();
      setIsRecording(false);
    }
  }, [stopCleanup]);

  return {
    isRecording,
    elapsedSec,
    micError,
    startRecording,
    stopRecording,
  };
}

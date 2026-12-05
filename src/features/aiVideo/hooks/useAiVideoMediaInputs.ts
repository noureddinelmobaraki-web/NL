import { useCallback, useEffect, useRef, useState } from 'react';

export function useAiVideoMediaInputs() {
  const [firstFrameFile, setFirstFrameFile] = useState<File | null>(null);
  const [firstFramePreviewUrl, setFirstFramePreviewUrl] = useState<string | null>(null);

  const [lastFrameFile, setLastFrameFile] = useState<File | null>(null);
  const [lastFramePreviewUrl, setLastFramePreviewUrl] = useState<string | null>(null);

  const [drivingVideoFile, setDrivingVideoFile] = useState<File | null>(null);
  const [drivingVideoPreviewUrl, setDrivingVideoPreviewUrl] = useState<string | null>(null);

  const [sourceVideoFile, setSourceVideoFile] = useState<File | null>(null);
  const [sourceVideoPreviewUrl, setSourceVideoPreviewUrl] = useState<string | null>(null);

  const [sourceAudioFile, setSourceAudioFile] = useState<File | null>(null);
  const [sourceAudioPreviewUrl, setSourceAudioPreviewUrl] = useState<string | null>(null);

  const urlsRef = useRef<string[]>([]);

  const trackUrl = useCallback((url: string) => {
    urlsRef.current.push(url);
    return url;
  }, []);

  useEffect(() => {
    return () => {
      for (const u of urlsRef.current) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
      urlsRef.current = [];
    };
  }, []);

  const updateFirstFrame = useCallback(
    (file: File | null) => {
      if (firstFramePreviewUrl) URL.revokeObjectURL(firstFramePreviewUrl);
      setFirstFrameFile(file);
      setFirstFramePreviewUrl(file ? trackUrl(URL.createObjectURL(file)) : null);
    },
    [firstFramePreviewUrl, trackUrl],
  );

  const updateLastFrame = useCallback(
    (file: File | null) => {
      if (lastFramePreviewUrl) URL.revokeObjectURL(lastFramePreviewUrl);
      setLastFrameFile(file);
      setLastFramePreviewUrl(file ? trackUrl(URL.createObjectURL(file)) : null);
    },
    [lastFramePreviewUrl, trackUrl],
  );

  const updateDrivingVideo = useCallback(
    (file: File | null) => {
      if (drivingVideoPreviewUrl) URL.revokeObjectURL(drivingVideoPreviewUrl);
      setDrivingVideoFile(file);
      setDrivingVideoPreviewUrl(file ? trackUrl(URL.createObjectURL(file)) : null);
    },
    [drivingVideoPreviewUrl, trackUrl],
  );

  const updateSourceVideo = useCallback(
    (file: File | null) => {
      if (sourceVideoPreviewUrl) URL.revokeObjectURL(sourceVideoPreviewUrl);
      setSourceVideoFile(file);
      setSourceVideoPreviewUrl(file ? trackUrl(URL.createObjectURL(file)) : null);
    },
    [sourceVideoPreviewUrl, trackUrl],
  );

  const updateSourceAudio = useCallback(
    (file: File | null) => {
      if (sourceAudioPreviewUrl) URL.revokeObjectURL(sourceAudioPreviewUrl);
      setSourceAudioFile(file);
      setSourceAudioPreviewUrl(file ? trackUrl(URL.createObjectURL(file)) : null);
    },
    [sourceAudioPreviewUrl, trackUrl],
  );

  const clearAllMediaInputs = useCallback(() => {
    updateFirstFrame(null);
    updateLastFrame(null);
    updateDrivingVideo(null);
    updateSourceVideo(null);
    updateSourceAudio(null);
  }, [
    updateDrivingVideo,
    updateFirstFrame,
    updateLastFrame,
    updateSourceAudio,
    updateSourceVideo,
  ]);

  return {
    firstFrameFile,
    firstFramePreviewUrl,
    updateFirstFrame,
    lastFrameFile,
    lastFramePreviewUrl,
    updateLastFrame,
    drivingVideoFile,
    drivingVideoPreviewUrl,
    updateDrivingVideo,
    sourceVideoFile,
    sourceVideoPreviewUrl,
    updateSourceVideo,
    sourceAudioFile,
    sourceAudioPreviewUrl,
    updateSourceAudio,
    clearAllMediaInputs,
  };
}

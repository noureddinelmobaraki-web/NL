import { useCallback, useEffect, useState } from 'react';

export function useStyleLabMediaInputs() {
  const [primaryImageFile, setPrimaryImageFile] = useState<File | null>(null);
  const [primaryPreviewUrl, setPrimaryPreviewUrl] = useState<string | null>(null);

  const [secondaryImageFile, setSecondaryImageFile] = useState<File | null>(null);
  const [secondaryPreviewUrl, setSecondaryPreviewUrl] = useState<string | null>(null);

  const [drivingVideoFile, setDrivingVideoFile] = useState<File | null>(null);
  const [drivingVideoPreviewUrl, setDrivingVideoPreviewUrl] = useState<string | null>(null);

  const updatePrimaryImage = useCallback((file: File | null) => {
    setPrimaryImageFile(file);
    setPrimaryPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  }, []);

  const updateSecondaryImage = useCallback((file: File | null) => {
    setSecondaryImageFile(file);
    setSecondaryPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  }, []);

  const updateDrivingVideo = useCallback((file: File | null) => {
    setDrivingVideoFile(file);
    setDrivingVideoPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (primaryPreviewUrl) URL.revokeObjectURL(primaryPreviewUrl);
      if (secondaryPreviewUrl) URL.revokeObjectURL(secondaryPreviewUrl);
      if (drivingVideoPreviewUrl) URL.revokeObjectURL(drivingVideoPreviewUrl);
    };
  }, [primaryPreviewUrl, secondaryPreviewUrl, drivingVideoPreviewUrl]);

  return {
    primaryImageFile,
    primaryPreviewUrl,
    updatePrimaryImage,
    secondaryImageFile,
    secondaryPreviewUrl,
    updateSecondaryImage,
    drivingVideoFile,
    drivingVideoPreviewUrl,
    updateDrivingVideo,
  };
}

/**
 * @license
 * Copyright (c) 2026 Noureddin El Mobaraki (NL). All Rights Reserved.
 */

import { useCallback, useEffect, useRef, useState } from "react";

type WebkitVideoEl = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
};

type WebkitHtmlEl = HTMLDivElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

export function useTvFullscreen() {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const activeVideoRef = useRef<WebkitVideoEl | null>(null);

  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;

  const getNativeFsElement = () => {
    const doc = document as WebkitDocument;
    return doc.fullscreenElement || doc.webkitFullscreenElement || null;
  };

  const handleToggleFullscreen = useCallback(() => {
    const el = containerRef.current as WebkitHtmlEl | null;
    if (!el) return;

    const doc = document as WebkitDocument;

    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      return;
    }

    if (getNativeFsElement()) {
      if (typeof doc.exitFullscreen === "function") {
        doc
          .exitFullscreen()
          .then(() => setIsNativeFullscreen(false))
          .catch(() => setIsNativeFullscreen(false));
      } else if (typeof doc.webkitExitFullscreen === "function") {
        try {
          doc.webkitExitFullscreen();
        } catch {
          // ignore
        }
        setIsNativeFullscreen(false);
      }
      return;
    }

    // Tier 1: Standard or prefixed Element Fullscreen API
    if (typeof el.requestFullscreen === "function") {
      el.requestFullscreen()
        .then(() => setIsNativeFullscreen(true))
        .catch(() => {
          // Fallback to Tier 2 / Tier 3
          const video = el.querySelector("video") as WebkitVideoEl | null;
          if (video && typeof video.webkitEnterFullscreen === "function") {
            try {
              activeVideoRef.current = video;
              video.webkitEnterFullscreen();
              return;
            } catch {
              // fall through to pseudo-fullscreen
            }
          }
          setIsPseudoFullscreen(true);
        });
      return;
    }

    if (typeof el.webkitRequestFullscreen === "function") {
      try {
        const res = el.webkitRequestFullscreen();
        if (res && typeof (res as Promise<void>).then === "function") {
          (res as Promise<void>)
            .then(() => setIsNativeFullscreen(true))
            .catch(() => setIsPseudoFullscreen(true));
        } else {
          setIsNativeFullscreen(true);
        }
        return;
      } catch {
        // fall through
      }
    }

    // Tier 2: iOS Safari native <video> fullscreen
    const video = el.querySelector("video") as WebkitVideoEl | null;
    if (video && typeof video.webkitEnterFullscreen === "function") {
      try {
        activeVideoRef.current = video;
        video.webkitEnterFullscreen();
        return;
      } catch {
        // fall through to Tier 3
      }
    }

    // Tier 3: CSS pseudo-fullscreen
    setIsPseudoFullscreen(true);
  }, [isPseudoFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(getNativeFsElement()));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, []);

  useEffect(() => {
    const onBegin = () => setIsNativeFullscreen(true);
    const onEnd = () => setIsNativeFullscreen(false);
    const el = containerRef.current;
    if (!el) return;
    const handleCapture = (ev: Event) => {
      if (ev.type === "webkitbeginfullscreen") onBegin();
      else if (ev.type === "webkitendfullscreen") onEnd();
    };
    el.addEventListener("webkitbeginfullscreen", handleCapture, true);
    el.addEventListener("webkitendfullscreen", handleCapture, true);
    return () => {
      el.removeEventListener("webkitbeginfullscreen", handleCapture, true);
      el.removeEventListener("webkitendfullscreen", handleCapture, true);
      activeVideoRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isPseudoFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsPseudoFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isPseudoFullscreen]);

  return {
    isFullscreen,
    isPseudoFullscreen,
    containerRef,
    handleToggleFullscreen,
  };
}

export type UseTvFullscreenResult = ReturnType<typeof useTvFullscreen>;

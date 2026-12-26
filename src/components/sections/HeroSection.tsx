import { memo, useEffect, useRef, useState } from 'react';
import { m } from "framer-motion";
import { ASSETS, getThemedImage } from "../../constants/assets";
import { ResponsiveImage } from "../ResponsiveImage";

import { useResolvedTheme } from '../../hooks/useResolvedTheme';
import { useDeviceType } from '../../hooks/useDeviceType'; // MOBILE-ONLY
import { useFadeInOnView } from '../../hooks/useFadeInOnView';
import { useDevCSSVarCheck } from '../../utils/dev/cssVarCheck';
import { REQUIRED_HERO_VARS } from '../../constants/cssVarLists';
import { useLightProfileImage } from '../../hooks/useLightProfileImage';
import siteData from '../../../metadata.json';

import { isAutomatedEnv } from '../../utils/env';
import { shouldAutoplayVideo } from '../../utils/networkPolicy';
import { useAppActions } from '../../context/AppContext';
import { getGlassTier } from '../../core/glassTier';

export const HeroSection = memo(() => {
  const { openLiquidGlass } = useAppActions();
  const resolvedTheme = useResolvedTheme();
  const { isMobile } = useDeviceType(); // MOBILE-ONLY
  const isAutomated = isAutomatedEnv();
  const headerRef = useFadeInOnView<HTMLElement>();
  const bioVideoRef = useRef<HTMLVideoElement | null>(null);
  const isLiteTier = getGlassTier() === 'lite';
  const canAutoplayBioVideo = !isMobile && !isLiteTier && shouldAutoplayVideo();
  const hasLoadedVideoRef = useRef(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(
    () => canAutoplayBioVideo && (isAutomated || typeof IntersectionObserver === 'undefined')
  );
  const [isInView, setIsInView] = useState(true);

  useEffect(() => {
    if (!canAutoplayBioVideo) return;
    const video = bioVideoRef.current;
    if (!video) return;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoadVideo(true);
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setShouldLoadVideo(true);
          setIsInView(true);
        } else {
          setIsInView(false);
        }
      },
      { rootMargin: '150px 0px', threshold: 0.05 }
    );
    io.observe(video);

    return () => {
      io.disconnect();
    };
  }, [canAutoplayBioVideo]);

  useEffect(() => {
    const video = bioVideoRef.current;
    if (!video || !shouldLoadVideo || !canAutoplayBioVideo) return;

    const syncPlayback = () => {
      if (isInView && document.visibilityState === 'visible') {
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      } else {
        try {
          video.pause();
        } catch {}
      }
    };

    if (!hasLoadedVideoRef.current) {
      hasLoadedVideoRef.current = true;
      video.load();
    }
    syncPlayback();

    document.addEventListener('visibilitychange', syncPlayback);
    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
    };
  }, [shouldLoadVideo, isInView, canAutoplayBioVideo]);

  // Light theme profile switching logic
  const lightProfileSrc = useLightProfileImage(resolvedTheme);

  // Dev runtime CSS variable integration check
  useDevCSSVarCheck(REQUIRED_HERO_VARS, resolvedTheme, 'Hero Check');

  const profileImages: Record<string, string> = {
    light: lightProfileSrc,
    dark: getThemedImage('profile', 'dark'),
    midnight: getThemedImage('profile', 'midnight'),
    bit: getThemedImage('profile', 'bit'),
    lite: getThemedImage('profile', 'lite'),
    retro: getThemedImage('profile', 'retro'),
  };
  const activeProfileImg = profileImages[resolvedTheme] || profileImages['dark'];

  const bioPosterUrl = ASSETS.profile.bioPoster;
  const bioWebmUrl = ASSETS.profile.bioWebm;
  const bioMp4Url = ASSETS.profile.bioMp4;

  return (
    <header 
      ref={headerRef}
      className={`fade-in-section w-full items-[var(--hero-header-align)] hero-layout-grid ${
        isMobile 
          ? 'flex flex-col-reverse gap-[1.5rem]' // MOBILE-ONLY
          : 'flex flex-col-reverse gap-6'
      }`}
    >
      {/* Outer wrapper playing container chrome */}
      <div 
        className="hero-window flex-1 w-full flex flex-col overflow-hidden" data-cord-id="hero-window"
      >
        {/* Title Bar */}
        <div className="hero-titlebar-main">
          <div className="hero-titlebar-dots">
            <div className="hero-titlebar-dot red" />
            <div className="hero-titlebar-dot yellow" />
            <div className="hero-titlebar-dot green" />
            <span className="hero-titlebar-controls" aria-hidden="true">
              <span title="Minimize" className={isMobile ? 'active:text-black' : 'hover:text-black'}>─</span>
              <span title="Maximize" className={isMobile ? 'active:text-black' : 'hover:text-black'}>□</span>
            </span>
          </div>
          <span className="hero-titlebar-text">
            noureddin_el_mobaraki.profile
          </span>
        </div>

        {/* Menu Bar */}
        <div className="hero-menubar">
          {['File', 'Edit', 'View'].map((item) => (
            <span 
              key={item} 
              className={`px-1.5 h-full flex items-center transition-colors cursor-pointer ${
                isMobile 
                  ? 'active:bg-[#000080] active:text-white' // MOBILE-ONLY
                  : 'hover:bg-[#000080] hover:text-white'
              }`}
            >
              {item}
            </span>
          ))}
        </div>

        {/* Content Area / Hero ContentCard */}
        <div 
          lang="en"
          className={`hero-header-card p-4 sm:p-6 md:p-8 flex-1 relative group overflow-hidden transition-all duration-500 halftone-bg-refactored ${
            isMobile ? 'active:scale-[1.01]' : 'hover:scale-[1.01]' // MOBILE-ONLY
          }`}
          id="header-card"
        >
          {/* Bio Background Video on Desktop / Static Poster Image on Mobile & Data-Saver */}
          <div 
            className={`hero-bio-video-wrap absolute inset-0 z-0 overflow-hidden pointer-events-none transition-transform duration-700 ${
              isMobile 
                ? 'group-active:scale-105' // MOBILE-ONLY
                : 'group-hover:scale-105'
            }`}
          >
            {canAutoplayBioVideo ? (
              <video
                ref={bioVideoRef}
                autoPlay
                loop
                muted
                playsInline
                preload="none"
                poster={bioPosterUrl}
                className="hero-bio-video"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              >
                {shouldLoadVideo && (
                  <>
                    <source src={bioWebmUrl} type="video/webm" />
                    <source src={bioMp4Url} type="video/mp4" />
                  </>
                )}
              </video>
            ) : (
              <img
                src={bioPosterUrl}
                alt=""
                decoding="async"
                className="hero-bio-video"
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )}
          </div>

          {/* Subtle Glass Overlay for Text Legibility */}
          <div className={`absolute inset-0 z-[1] pointer-events-none transition-opacity hero-overlay-element ${
            isMobile ? 'group-active:opacity-20' : 'group-hover:opacity-20' // MOBILE-ONLY
          }`} />
          
          {/* Stable Native Hero Title animation envelope */}
          <m.div
             className="relative z-[2]"
             initial={isAutomated ? { opacity: 1, y: 0 } : { opacity: 0, y: 15 }}
             animate={{ opacity: 1, y: 0 }}
             transition={{ duration: isAutomated ? 0 : 0.6, ease: [0.16, 1, 0.3, 1], delay: isAutomated ? 0 : 0.1 }}
          >
            <h1 
              className="hero-title hero-title-refactored font-[var(--hero-title-font)] font-[var(--hero-title-weight)] tracking-tight text-[var(--hero-title-color)] select-none"
              data-text={siteData.fullName}
            >
              {siteData.fullName}
            </h1>
          </m.div>
          
          {/* BIO Paragraph */}
          <p 
            lang="en"
            className="relative z-[2] hero-bio hero-bio-royal mt-6 hero-bio-refactored hero-bio-text leading-relaxed max-w-2xl"
          >
            {siteData.bio}
          </p>
        </div>

        {/* Status Bar */}
        <div className="hero-statusbar">
          <span>Ready</span>
          <div className="hero-resize-grip" />
        </div>
      </div>

      {/* Unified Profile Card Element */}
      <div
        className="hero-profile-container hero-profile-image cursor-pointer"
        data-cord-id="hero-profile"
        onClick={openLiquidGlass}
      >
        <ResponsiveImage
          src={activeProfileImg}
          alt={`${siteData.fullName} — ${siteData.location} based rap artist (${siteData.aliases.join(' / ')})`}
          width={400}
          height={400}
          className="w-full h-full object-cover"
          loading="eager"
          fetchPriority="high"
        />
      </div>
    </header>
  );
});

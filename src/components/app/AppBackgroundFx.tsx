import React from 'react';

interface AppBackgroundFxProps {
  resolvedTheme: string;
  ambientColor: string | null;
  parallaxRef: React.Ref<HTMLDivElement>;
  heroBgUrl: string;
}

/**
 * Full-page ambient Liquid Glass backdrop for the sole default 'midnight' mode.
 */
const CODED_BG_CSS = `
.nl-cbg { position: fixed; inset: 0; z-index: -2; overflow: hidden; pointer-events: none; }

/* ===== Default Home Mode (midnight): Bright Royal Red with Dark Edge Vignette ===== */
.nl-cbg-midnight { background-color: #160206; }
.nl-cbg-midnight .royal-red-canvas {
  position: absolute; inset: 0;
  background:
    radial-gradient(62% 54% at 50% 38%, rgba(239, 35, 60, 0.78) 0%, rgba(217, 4, 41, 0.52) 42%, rgba(120, 6, 26, 0.24) 72%, transparent 100%),
    radial-gradient(48% 42% at 20% 22%, rgba(255, 77, 109, 0.44) 0%, transparent 66%),
    radial-gradient(50% 44% at 82% 28%, rgba(225, 29, 72, 0.42) 0%, transparent 68%),
    radial-gradient(58% 48% at 50% 82%, rgba(190, 18, 60, 0.38) 0%, transparent 70%),
    linear-gradient(180deg, #3b040e 0%, #7a091e 45%, #2b0208 84%, #0f0103 100%);
}
.nl-cbg-midnight .royal-red-vignette {
  position: absolute; inset: 0;
  background:
    radial-gradient(ellipse 78% 72% at 50% 46%, transparent 32%, rgba(28, 2, 7, 0.62) 74%, rgba(8, 0, 2, 0.92) 100%);
  box-shadow: inset 0 0 130px rgba(5, 0, 2, 0.85);
}
`;

export function AppBackgroundFx({
  ambientColor,
  parallaxRef,
}: AppBackgroundFxProps) {
  const svgHiddenStyle: React.CSSProperties = { position: 'absolute' };

  const parallaxStyle: React.CSSProperties = {
    backgroundImage: 'none',
  };

  const ambientStyle: React.CSSProperties = {
    backgroundImage: ambientColor
      ? `radial-gradient(circle at 2px 2px, var(--halftone-color) 1px, transparent 0), linear-gradient(to bottom, ${ambientColor}22 0%, var(--hero-overlay) 45%)`
      : 'radial-gradient(circle at 2px 2px, var(--halftone-color) 1px, transparent 0)',
    backgroundColor: ambientColor ? undefined : 'var(--hero-overlay)',
    backgroundSize: ambientColor ? '40px 40px, auto' : '40px 40px',
    transition: 'background-color 1.2s ease, background-image 1.2s ease',
    willChange: 'auto',
  };

  return (
    <>
      <svg width="0" height="0" style={svgHiddenStyle}>
        <defs>
          <filter id="rough">
            <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2" />
          </filter>
        </defs>
      </svg>

      <style>{CODED_BG_CSS}</style>
      <div className="nl-cbg nl-cbg-midnight" aria-hidden="true">
        <div className="royal-red-canvas">
          <div className="royal-red-vignette" />
        </div>
      </div>

      <div
        ref={parallaxRef}
        className="fixed inset-[-5%] z-[-2] bg-cover bg-center parallax-bg"
        style={parallaxStyle}
      />
      <div className="fixed inset-0 z-[-1] pointer-events-none" style={ambientStyle} />
    </>
  );
}

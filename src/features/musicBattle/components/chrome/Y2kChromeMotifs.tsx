import React from 'react';

export interface ChromeVsEmblemProps {
  isPlaying?: boolean;
  isOpen?: boolean;
  gateRatio?: number;
  className?: string;
}

/**
 * 88x88px Y2K Chrome hardware VS emblem with brushed silver bezel,
 * cyan radar tick ring, live listen-gate progress arc, and angled Space Grotesk VS lettering.
 */
export const ChromeVsEmblem: React.FC<ChromeVsEmblemProps> = ({
  isPlaying = false,
  isOpen = false,
  gateRatio = 0,
  className = '',
}) => {
  const clampedRatio = Math.max(0, Math.min(1, gateRatio));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedRatio);

  return (
    <div
      className={`mb-chrome-vs-emblem relative inline-flex items-center justify-center w-[88px] h-[88px] select-none ${className}`.trim()}
      data-playing={isPlaying ? 'true' : 'false'}
      data-open={isOpen ? 'true' : 'false'}
    >
      <svg
        viewBox="0 0 88 88"
        width="88"
        height="88"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mb-chrome-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="48%" stopColor="#9fb4c8" />
            <stop offset="100%" stopColor="#5e7992" />
          </linearGradient>
          <linearGradient id="mb-chrome-core-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2a4760" />
            <stop offset="100%" stopColor="#162736" />
          </linearGradient>
          <linearGradient id="mb-chrome-rim-hi" x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#7cd3e8" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#20627a" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Subtle spinning orbital ring when audio plays */}
        <g className={isPlaying ? 'mb-chrome-orbit-spin' : ''}>
          <ellipse
            cx="44"
            cy="44"
            rx="42"
            ry="18"
            transform="rotate(-24 44 44)"
            fill="none"
            stroke="#66c5e0"
            strokeWidth="1.2"
            strokeOpacity={isPlaying ? '0.8' : '0.32'}
            strokeDasharray="6 4"
          />
        </g>

        {/* Outer metallic brushed bezel */}
        <circle
          cx="44"
          cy="44"
          r="38"
          fill="url(#mb-chrome-ring-grad)"
          stroke="#5e7992"
          strokeWidth="1.25"
        />

        {/* Cyan radar tick marks around perimeter */}
        {Array.from({ length: 12 }, (_, idx) => {
          const angle = idx * 30;
          return (
            <line
              key={`tick-${angle}`}
              x1="44"
              y1="8"
              x2="44"
              y2="12"
              stroke={isOpen ? '#20627a' : '#7cd3e8'}
              strokeWidth="1.4"
              strokeLinecap="round"
              transform={`rotate(${angle} 44 44)`}
            />
          );
        })}

        {/* Recessed dark cobalt LCD inner well */}
        <circle
          cx="44"
          cy="44"
          r="29"
          fill="url(#mb-chrome-core-grad)"
          stroke="url(#mb-chrome-rim-hi)"
          strokeWidth="1.5"
        />

        {/* Listen-gate progress arc */}
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="rgba(33, 57, 78, 0.22)"
          strokeWidth="3.2"
        />
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke={isOpen ? '#20627a' : '#66c5e0'}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 44 44)"
        />

        {/* Top glass specular highlight arc */}
        <path
          d="M 24 31 A 23 23 0 0 1 64 31"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.34"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Italic Space Grotesk VS Typography */}
        <text
          x="44"
          y="51"
          textAnchor="middle"
          fill={isOpen ? '#ffffff' : '#e5f4fa'}
          fontFamily="'Space Grotesk', sans-serif"
          fontWeight="700"
          fontStyle="italic"
          fontSize="21"
          letterSpacing="-0.04em"
        >
          VS
        </text>
      </svg>
    </div>
  );
};

export interface HolographicContenderDiscProps {
  isPlaying?: boolean;
  side?: 'A' | 'B';
  className?: string;
}

/**
 * Pure inline SVG compact disc peeking behind contender album art.
 * Slides out and rotates smoothly when playing; pauses cleanly when idle or reduced-motion.
 */
export const HolographicContenderDisc: React.FC<HolographicContenderDiscProps> = ({
  isPlaying = false,
  side = 'A',
  className = '',
}) => (
  <div
    aria-hidden="true"
    data-playing={isPlaying ? 'true' : 'false'}
    data-side={side}
    className={`mb-holo-disc-wrap pointer-events-none select-none ${className}`.trim()}
  >
    <svg
      viewBox="0 0 220 220"
      className="mb-holo-disc-svg w-full h-full"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`mb-disc-base-${side}`} cx="45%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="32%" stopColor="#dce6f0" />
          <stop offset="68%" stopColor="#b5c6d8" />
          <stop offset="100%" stopColor="#839ab0" />
        </radialGradient>
        <linearGradient id={`mb-disc-spec-a-${side}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
          <stop offset="36%" stopColor="#9fd8eb" stopOpacity="0.65" />
          <stop offset="68%" stopColor="#c7d2fe" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.18" />
        </linearGradient>
        <linearGradient id={`mb-disc-spec-b-${side}`} x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7cd3e8" stopOpacity="0.58" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#c7d2fe" stopOpacity="0.55" />
        </linearGradient>
      </defs>

      {/* Outer disc body */}
      <circle
        cx="110"
        cy="110"
        r="104"
        fill={`url(#mb-disc-base-${side})`}
        stroke="#7e94aa"
        strokeWidth="2"
      />

      {/* Iridescent optical wedges */}
      <path
        d="M 110 110 L 38 34 A 104 104 0 0 1 136 10 Z"
        fill={`url(#mb-disc-spec-a-${side})`}
      />
      <path
        d="M 110 110 L 182 186 A 104 104 0 0 1 84 210 Z"
        fill={`url(#mb-disc-spec-a-${side})`}
      />
      <path
        d="M 110 110 L 204 68 A 104 104 0 0 1 188 176 Z"
        fill={`url(#mb-disc-spec-b-${side})`}
      />

      {/* Concentric data track grooves */}
      <circle cx="110" cy="110" r="92" fill="none" stroke="#ffffff" strokeOpacity="0.52" strokeWidth="0.9" />
      <circle cx="110" cy="110" r="78" fill="none" stroke="#5e7992" strokeOpacity="0.28" strokeWidth="0.8" />
      <circle cx="110" cy="110" r="64" fill="none" stroke="#ffffff" strokeOpacity="0.44" strokeWidth="0.8" />
      <circle cx="110" cy="110" r="50" fill="none" stroke="#5e7992" strokeOpacity="0.24" strokeWidth="0.8" />

      {/* Inner clamping hub & metallic spindle hole */}
      <circle
        cx="110"
        cy="110"
        r="34"
        fill="#d5e0ea"
        fillOpacity="0.9"
        stroke="#7a92a8"
        strokeWidth="1.5"
      />
      <circle
        cx="110"
        cy="110"
        r="24"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.85"
        strokeWidth="1.2"
      />
      <circle
        cx="110"
        cy="110"
        r="14"
        fill="#21394e"
        stroke="#9cb0c5"
        strokeWidth="2"
      />
    </svg>
  </div>
);

/**
 * 4 absolute-positioned 8x8px Phillips-head machined hardware screw rivets.
 */
export const HardwareRivetCorners: React.FC<{ className?: string }> = ({ className = '' }) => {
  const positions = [
    'top-2.5 left-2.5',
    'top-2.5 right-2.5',
    'bottom-2.5 left-2.5',
    'bottom-2.5 right-2.5',
  ];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-20 ${className}`.trim()}
    >
      {positions.map((pos) => (
        <svg
          key={pos}
          viewBox="0 0 10 10"
          width="8"
          height="8"
          className={`absolute ${pos} opacity-75`}
          aria-hidden="true"
        >
          <circle cx="5" cy="5" r="4.2" fill="#cfd9e3" stroke="#6d849b" strokeWidth="0.9" />
          <circle cx="4.3" cy="4.2" r="1.4" fill="#ffffff" fillOpacity="0.65" />
          <path d="M 3 5 L 7 5 M 5 3 L 5 7" stroke="#3c546b" strokeWidth="1" strokeLinecap="round" />
        </svg>
      ))}
    </div>
  );
};

/**
 * Crisp geometric 4-point Y2K star flares framing the Champion Artist Showcase Card.
 */
export const ChromeChampionSparkles: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${className}`.trim()}
  >
    <svg
      viewBox="0 0 48 48"
      width="36"
      height="36"
      className="absolute top-4 right-10 opacity-90"
      aria-hidden="true"
    >
      <path
        d="M 24 2 L 28.2 19.8 L 46 24 L 28.2 28.2 L 24 46 L 19.8 28.2 L 2 24 L 19.8 19.8 Z"
        fill="#ffffff"
        stroke="#e8c670"
        strokeWidth="1.2"
      />
    </svg>
    <svg
      viewBox="0 0 32 32"
      width="20"
      height="20"
      className="absolute top-12 right-5 opacity-80"
      aria-hidden="true"
    >
      <path
        d="M 16 2 L 18.8 13.2 L 30 16 L 18.8 18.8 L 16 30 L 13.2 18.8 L 2 16 L 13.2 13.2 Z"
        fill="#e8c670"
      />
    </svg>
    <svg
      viewBox="0 0 32 32"
      width="22"
      height="22"
      className="absolute bottom-6 left-6 opacity-70"
      aria-hidden="true"
    >
      <path
        d="M 16 2 L 18.6 13.4 L 30 16 L 18.6 18.6 L 16 30 L 13.4 18.6 L 2 16 L 13.4 13.4 Z"
        fill="#ffffff"
        stroke="#7cd3e8"
        strokeWidth="1.1"
      />
    </svg>
  </div>
);

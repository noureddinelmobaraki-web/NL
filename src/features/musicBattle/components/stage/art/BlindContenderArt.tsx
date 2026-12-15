import React from 'react';

export interface BlindContenderArtProps {
  variant?: 'A' | 'B';
  className?: string;
}

const PALETTES = {
  A: {
    bgDeep: '#0A0607',
    bgMid: '#26090E',
    accentDark: '#6E111B',
    accentBright: '#9E1B24',
    cloakShadow: '#120507',
    cloakMid: '#2E0A11',
  },
  B: {
    bgDeep: '#09060B',
    bgMid: '#210A29',
    accentDark: '#4E1261',
    accentBright: '#7A2491',
    cloakShadow: '#100614',
    cloakMid: '#290B33',
  },
} as const;

const GOLD_LIGHT = '#FFF3C4';
const GOLD_MID = '#E8C15A';
const GOLD_DEEP = '#C9972E';

const CORNER_FILIGREE_PATH =
  'M 12 58 L 12 18 Q 12 12 18 12 L 58 12 ' +
  'M 18 46 C 18 28 24 18 46 18 ' +
  'M 18 32 C 26 32 32 26 32 18 ' +
  'M 22 22 L 35 35 ' +
  'M 36 12 C 42 12 45 17 41 21 C 38 24 33 21 35 17 ' +
  'M 12 36 C 12 42 17 45 21 41 C 24 38 21 33 17 35';

const EMBER_NODES: ReadonlyArray<{
  cx: number;
  cy: number;
  r: number;
  opacity: number;
  delay: string;
}> = [
  { cx: 74, cy: 112, r: 1.6, opacity: 0.78, delay: '0s' },
  { cx: 92, cy: 174, r: 1.1, opacity: 0.55, delay: '1.1s' },
  { cx: 118, cy: 84, r: 1.4, opacity: 0.72, delay: '2.2s' },
  { cx: 246, cy: 88, r: 1.5, opacity: 0.76, delay: '0.6s' },
  { cx: 278, cy: 136, r: 1.7, opacity: 0.82, delay: '1.7s' },
  { cx: 262, cy: 194, r: 1.1, opacity: 0.52, delay: '2.8s' },
  { cx: 64, cy: 214, r: 1.2, opacity: 0.48, delay: '1.4s' },
  { cx: 294, cy: 218, r: 1.3, opacity: 0.56, delay: '0.4s' },
  { cx: 136, cy: 248, r: 1.0, opacity: 0.44, delay: '2.0s' },
  { cx: 226, cy: 244, r: 1.1, opacity: 0.46, delay: '0.9s' },
  { cx: 156, cy: 52, r: 1.3, opacity: 0.65, delay: '1.5s' },
  { cx: 208, cy: 56, r: 1.2, opacity: 0.62, delay: '2.5s' },
];

export const BlindContenderArt: React.FC<BlindContenderArtProps> = React.memo(
  ({ variant = 'A', className }) => {
    const p = `art-blind-${variant}-`;
    const c = PALETTES[variant];

    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 360 360"
        preserveAspectRatio="xMidYMid slice"
        className={className}
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        <defs>
          <style>{`
            .gm-blind-art-aura {
              transform-box: fill-box;
              transform-origin: center;
              animation: gmBlindAuraBreathe 6.5s ease-in-out infinite;
              will-change: transform, opacity;
            }
            .gm-blind-art-sigil {
              transform-box: fill-box;
              transform-origin: center;
              animation: gmBlindSigilPulse 5.2s ease-in-out infinite;
              will-change: transform, opacity;
            }
            .gm-blind-art-ember {
              animation: gmBlindEmberDrift 5.8s ease-in-out infinite;
              will-change: transform, opacity;
            }
            @keyframes gmBlindAuraBreathe {
              0%, 100% { opacity: 0.74; transform: scale(0.985); }
              50% { opacity: 1; transform: scale(1.035); }
            }
            @keyframes gmBlindSigilPulse {
              0%, 100% { opacity: 0.82; transform: scale(0.98); }
              50% { opacity: 1; transform: scale(1.03); }
            }
            @keyframes gmBlindEmberDrift {
              0%, 100% { opacity: 0.35; transform: translateY(2px); }
              50% { opacity: 0.95; transform: translateY(-4px); }
            }
            @media (prefers-reduced-motion: reduce) {
              .gm-blind-art-aura,
              .gm-blind-art-sigil,
              .gm-blind-art-ember {
                animation: none;
              }
            }
          `}</style>

          <radialGradient id={`${p}bg-radial`} cx="50%" cy="38%" r="68%">
            <stop offset="0%" stopColor={c.accentBright} stopOpacity="0.62" />
            <stop offset="32%" stopColor={c.accentDark} stopOpacity="0.48" />
            <stop offset="68%" stopColor={c.bgMid} stopOpacity="0.92" />
            <stop offset="100%" stopColor={c.bgDeep} stopOpacity="1" />
          </radialGradient>

          <linearGradient id={`${p}spotlight`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={GOLD_LIGHT} stopOpacity="0.34" />
            <stop offset="28%" stopColor={GOLD_MID} stopOpacity="0.14" />
            <stop offset="65%" stopColor={c.accentBright} stopOpacity="0.06" />
            <stop offset="100%" stopColor={c.bgDeep} stopOpacity="0" />
          </linearGradient>

          <radialGradient id={`${p}aura-core`} cx="50%" cy="44%" r="48%">
            <stop offset="0%" stopColor={GOLD_LIGHT} stopOpacity="0.32" />
            <stop offset="24%" stopColor={GOLD_MID} stopOpacity="0.22" />
            <stop offset="56%" stopColor={c.accentBright} stopOpacity="0.34" />
            <stop offset="82%" stopColor={c.accentDark} stopOpacity="0.12" />
            <stop offset="100%" stopColor={c.bgDeep} stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`${p}gold-metal`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={GOLD_LIGHT} />
            <stop offset="36%" stopColor={GOLD_MID} />
            <stop offset="72%" stopColor={GOLD_DEEP} />
            <stop offset="100%" stopColor={GOLD_LIGHT} />
          </linearGradient>

          <linearGradient id={`${p}gold-vert`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={GOLD_LIGHT} stopOpacity="0.95" />
            <stop offset="50%" stopColor={GOLD_MID} stopOpacity="0.82" />
            <stop offset="100%" stopColor={GOLD_DEEP} stopOpacity="0.45" />
          </linearGradient>

          <linearGradient id={`${p}cloak-body`} x1="50%" y1="8%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={c.cloakMid} />
            <stop offset="34%" stopColor={c.cloakShadow} />
            <stop offset="75%" stopColor={c.bgDeep} />
            <stop offset="100%" stopColor="#040204" />
          </linearGradient>

          <linearGradient id={`${p}rim-gold`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={GOLD_LIGHT} stopOpacity="0.92" />
            <stop offset="45%" stopColor={GOLD_MID} stopOpacity="0.55" />
            <stop offset="100%" stopColor={c.accentBright} stopOpacity="0.08" />
          </linearGradient>

          <radialGradient id={`${p}hood-void`} cx="50%" cy="46%" r="55%">
            <stop offset="0%" stopColor="#050305" stopOpacity="1" />
            <stop offset="70%" stopColor={c.bgDeep} stopOpacity="0.98" />
            <stop offset="100%" stopColor={c.cloakMid} stopOpacity="0.88" />
          </radialGradient>

          <linearGradient id={`${p}mask-gold`} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={GOLD_LIGHT} />
            <stop offset="28%" stopColor={GOLD_MID} />
            <stop offset="56%" stopColor={GOLD_DEEP} />
            <stop offset="82%" stopColor={GOLD_MID} />
            <stop offset="100%" stopColor={GOLD_LIGHT} />
          </linearGradient>

          <linearGradient id={`${p}ribbon-wave`} x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor={GOLD_DEEP} stopOpacity="0" />
            <stop offset="22%" stopColor={c.accentBright} stopOpacity="0.45" />
            <stop offset="50%" stopColor={GOLD_LIGHT} stopOpacity="0.68" />
            <stop offset="78%" stopColor={c.accentBright} stopOpacity="0.45" />
            <stop offset="100%" stopColor={GOLD_DEEP} stopOpacity="0" />
          </linearGradient>

          <radialGradient id={`${p}stage-mist`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={c.accentBright} stopOpacity="0.28" />
            <stop offset="48%" stopColor={c.accentDark} stopOpacity="0.16" />
            <stop offset="100%" stopColor={c.bgDeep} stopOpacity="0" />
          </radialGradient>

          <radialGradient id={`${p}sigil-halo`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={GOLD_LIGHT} stopOpacity="0.85" />
            <stop offset="35%" stopColor={GOLD_MID} stopOpacity="0.35" />
            <stop offset="72%" stopColor={c.accentBright} stopOpacity="0.18" />
            <stop offset="100%" stopColor={c.bgDeep} stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`${p}bottom-scrim`} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor={c.bgDeep} stopOpacity="0" />
            <stop offset="58%" stopColor={c.bgDeep} stopOpacity="0" />
            <stop offset="74%" stopColor={c.bgDeep} stopOpacity="0.58" />
            <stop offset="88%" stopColor={c.bgDeep} stopOpacity="0.88" />
            <stop offset="100%" stopColor="#040204" stopOpacity="0.97" />
          </linearGradient>

          <filter id={`${p}glow`} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id={`${p}mist-blur`} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
        </defs>

        <rect width="360" height="360" fill={c.bgDeep} />
        <rect width="360" height="360" fill={`url(#${p}bg-radial)`} />

        <g opacity="0.22" fill="none" stroke={`url(#${p}gold-vert)`}>
          <path d="M 38 350 L 38 148 Q 38 56 180 24 Q 322 56 322 148 L 322 350" strokeWidth="0.9" />
          <path d="M 56 350 L 56 154 Q 56 76 180 42 Q 304 76 304 154 L 304 350" strokeWidth="0.6" strokeDasharray="3 4" />
        </g>

        <polygon points="146,0 214,0 318,320 42,320" fill={`url(#${p}spotlight)`} />

        <g className="gm-blind-art-aura">
          <ellipse cx="180" cy="144" rx="134" ry="126" fill={`url(#${p}aura-core)`} />
          <circle cx="180" cy="132" r="96" fill="none" stroke={`url(#${p}gold-metal)`} strokeWidth="0.85" strokeOpacity="0.45" />
          <circle cx="180" cy="132" r="84" fill="none" stroke={GOLD_MID} strokeWidth="0.6" strokeOpacity="0.34" strokeDasharray="2 5" />
          <circle cx="180" cy="132" r="68" fill="none" stroke={c.accentBright} strokeWidth="1.2" strokeOpacity="0.5" />
        </g>

        <g fill="none" strokeLinecap="round" opacity="0.72">
          <path d="M 16 196 C 72 146, 122 118, 180 128 C 238 138, 286 112, 344 74" stroke={`url(#${p}ribbon-wave)`} strokeWidth="2.1" />
          <path d="M 22 222 C 88 186, 134 156, 180 162 C 228 168, 282 148, 342 118" stroke={`url(#${p}ribbon-wave)`} strokeWidth="1.15" opacity="0.75" />
          <path d="M 18 164 C 76 194, 132 204, 180 190 C 232 176, 286 184, 342 220" stroke={`url(#${p}ribbon-wave)`} strokeWidth="0.9" opacity="0.55" />
        </g>

        <g>
          <path
            d="M 38 360 C 44 294, 62 246, 94 218 C 108 206, 122 196, 132 184 C 122 162, 120 128, 132 98 C 142 74, 160 56, 180 50 C 200 56, 218 74, 228 98 C 240 128, 238 162, 228 184 C 238 196, 252 206, 266 218 C 298 246, 316 294, 322 360 Z"
            fill={`url(#${p}cloak-body)`}
          />
          <path d="M 78 360 C 86 292, 108 244, 138 204 C 120 222, 92 250, 62 360 Z" fill={c.accentDark} opacity="0.34" />
          <path d="M 282 360 C 274 292, 252 244, 222 204 C 240 222, 268 250, 298 360 Z" fill={c.accentDark} opacity="0.34" />
          <path d="M 180 50 C 159 56, 141 75, 132 99 C 120 128, 122 162, 132 184 C 120 198, 102 210, 86 226" fill="none" stroke={`url(#${p}rim-gold)`} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M 180 50 C 201 56, 219 75, 228 99 C 240 128, 238 162, 228 184 C 240 198, 258 210, 274 226" fill="none" stroke={`url(#${p}rim-gold)`} strokeWidth="1.65" strokeLinecap="round" />
          <path
            d="M 180 72 C 155 76, 139 102, 139 136 C 139 164, 155 189, 180 194 C 205 189, 221 164, 221 136 C 221 102, 205 76, 180 72 Z"
            fill={`url(#${p}hood-void)`}
            stroke={GOLD_DEEP}
            strokeOpacity="0.48"
            strokeWidth="0.9"
          />
          <path d="M 132 186 Q 180 214 228 186" fill="none" stroke={`url(#${p}gold-metal)`} strokeWidth="1.15" strokeOpacity="0.65" />
          <path d="M 122 198 Q 180 232 238 198" fill="none" stroke={GOLD_DEEP} strokeWidth="0.7" strokeOpacity="0.42" />
        </g>

        <g filter={`url(#${p}glow)`}>
          <path
            d="M 180 112 C 172 117, 160 116, 145 109 C 142 121, 145 134, 154 142 C 163 149, 173 148, 180 155 C 187 148, 197 149, 206 142 C 215 134, 218 121, 215 109 C 200 116, 188 117, 180 112 Z"
            fill={`url(#${p}mask-gold)`}
            fillOpacity="0.92"
            stroke={GOLD_LIGHT}
            strokeWidth="0.75"
          />
          <path d="M 180 94 L 184 109 L 180 120 L 176 109 Z" fill={GOLD_LIGHT} />
          <path d="M 180 102 C 173 106, 169 111, 165 113 M 180 102 C 187 106, 191 111, 195 113" fill="none" stroke={GOLD_LIGHT} strokeWidth="0.85" strokeLinecap="round" />
          <path d="M 152 127 Q 162 121 171 128 Q 162 134 152 127 Z" fill={c.bgDeep} stroke={GOLD_LIGHT} strokeWidth="0.65" />
          <path d="M 208 127 Q 198 121 189 128 Q 198 134 208 127 Z" fill={c.bgDeep} stroke={GOLD_LIGHT} strokeWidth="0.65" />
          <ellipse cx="162" cy="127.5" rx="2.6" ry="1.1" fill={GOLD_LIGHT} opacity="0.85" />
          <ellipse cx="198" cy="127.5" rx="2.6" ry="1.1" fill={GOLD_LIGHT} opacity="0.85" />
          <path d="M 151 136 Q 162 141 173 139 M 209 136 Q 198 141 187 139" fill="none" stroke={c.bgDeep} strokeWidth="0.7" strokeOpacity="0.65" />
        </g>

        <g fill="none" stroke={GOLD_MID} strokeOpacity="0.52" strokeWidth="0.65">
          <path d="M 156 144 Q 168 164 180 160 Q 192 164 204 144" strokeDasharray="1.5 2.5" />
          <path d="M 164 147 Q 180 174 196 147" strokeDasharray="1.2 2.4" opacity="0.7" />
          <line x1="180" y1="155" x2="180" y2="176" strokeOpacity="0.65" />
          <polygon points="180,174 182.5,178 180,182 177.5,178" fill={GOLD_LIGHT} stroke="none" />
        </g>

        <g className="gm-blind-art-sigil">
          <circle cx="180" cy="236" r="36" fill={`url(#${p}sigil-halo)`} />
          <path d="M 180 202 L 204 236 L 180 270 L 156 236 Z" fill={c.bgDeep} fillOpacity="0.68" stroke={`url(#${p}gold-metal)`} strokeWidth="1.2" />
          <path d="M 180 209 L 198 236 L 180 263 L 162 236 Z" fill="none" stroke={GOLD_MID} strokeWidth="0.65" strokeOpacity="0.7" />
          <path d="M 148 224 Q 140 236 148 248 M 141 218 Q 130 236 141 254" fill="none" stroke={GOLD_MID} strokeWidth="0.9" strokeOpacity="0.62" strokeLinecap="round" />
          <path d="M 212 224 Q 220 236 212 248 M 219 218 Q 230 236 219 254" fill="none" stroke={GOLD_MID} strokeWidth="0.9" strokeOpacity="0.62" strokeLinecap="round" />
          <path d="M 180 218 L 184.5 231.5 L 198 236 L 184.5 240.5 L 180 254 L 175.5 240.5 L 162 236 L 175.5 231.5 Z" fill={`url(#${p}gold-metal)`} filter={`url(#${p}glow)`} />
          <circle cx="180" cy="236" r="3.4" fill={GOLD_LIGHT} />
        </g>

        <g filter={`url(#${p}mist-blur)`} opacity="0.72">
          <ellipse cx="102" cy="264" rx="88" ry="26" fill={`url(#${p}stage-mist)`} />
          <ellipse cx="262" cy="256" rx="92" ry="28" fill={`url(#${p}stage-mist)`} />
          <ellipse cx="180" cy="292" rx="138" ry="30" fill={`url(#${p}stage-mist)`} />
        </g>

        <g>
          {EMBER_NODES.map((ember, idx) => (
            <circle
              key={idx}
              cx={ember.cx}
              cy={ember.cy}
              r={ember.r}
              fill={idx % 3 === 0 ? GOLD_LIGHT : GOLD_MID}
              opacity={ember.opacity}
              className="gm-blind-art-ember"
              style={{ animationDelay: ember.delay }}
            />
          ))}
          <path d="M 88 94 L 89.6 98.4 L 94 100 L 89.6 101.6 L 88 106 L 86.4 101.6 L 82 100 L 86.4 98.4 Z" fill={GOLD_LIGHT} opacity="0.78" className="gm-blind-art-ember" />
          <path d="M 272 106 L 273.4 109.6 L 277 111 L 273.4 112.4 L 272 116 L 270.6 112.4 L 267 111 L 270.6 109.6 Z" fill={GOLD_LIGHT} opacity="0.74" className="gm-blind-art-ember" style={{ animationDelay: '1.3s' }} />
          <g fill={GOLD_MID} stroke={GOLD_MID} strokeWidth="0.9" opacity="0.58">
            <ellipse cx="96" cy="144" rx="2.4" ry="1.7" transform="rotate(-20 96 144)" stroke="none" />
            <path d="M 98.1 143.5 L 98.1 131.5 L 103.5 133.5" fill="none" strokeLinecap="round" />
            <ellipse cx="264" cy="156" rx="2.3" ry="1.6" transform="rotate(-20 264 156)" stroke="none" />
            <path d="M 266 155.5 L 266 144.5 L 271 146.5" fill="none" strokeLinecap="round" />
          </g>
        </g>

        <rect width="360" height="360" fill={`url(#${p}bottom-scrim)`} />

        <g fill="none" stroke={`url(#${p}gold-metal)`} strokeLinecap="round" strokeLinejoin="round">
          <rect x="10" y="10" width="340" height="340" rx="8" strokeWidth="0.8" strokeOpacity="0.46" />
          <rect x="15" y="15" width="330" height="330" rx="5" strokeWidth="0.45" strokeOpacity="0.28" />
          <g strokeWidth="1.05" strokeOpacity="0.82">
            <path d={CORNER_FILIGREE_PATH} />
            <path d={CORNER_FILIGREE_PATH} transform="translate(360 0) scale(-1 1)" />
            <path d={CORNER_FILIGREE_PATH} transform="translate(0 360) scale(1 -1)" />
            <path d={CORNER_FILIGREE_PATH} transform="translate(360 360) scale(-1 -1)" />
          </g>
          <g fill={GOLD_LIGHT} stroke="none" opacity="0.85">
            <circle cx="22" cy="22" r="1.6" />
            <circle cx="338" cy="22" r="1.6" />
            <circle cx="22" cy="338" r="1.6" />
            <circle cx="338" cy="338" r="1.6" />
          </g>
          <path d="M 162 10 L 180 18 L 198 10" strokeWidth="0.95" strokeOpacity="0.72" />
          <polygon points="180,6 183.5,11 180,16 176.5,11" fill={GOLD_MID} stroke="none" opacity="0.88" />
        </g>
      </svg>
    );
  }
);

BlindContenderArt.displayName = 'BlindContenderArt';
export default BlindContenderArt;

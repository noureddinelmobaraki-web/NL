import React from 'react';

export interface AlbumsCardArtProps {
  className?: string;
}

export const AlbumsCardArt: React.FC<AlbumsCardArtProps> = React.memo(({ className }) => {
  return (
    <svg
      viewBox="0 0 320 420"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <style>{`
        .art-albums-vinyl-disc {
          transform-box: view-box;
          transform-origin: 190px 182px;
          transform: translateX(0px) rotate(0deg);
          transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }
        .art-albums-rose-medallion {
          transform-box: fill-box;
          transform-origin: center;
          transform: rotate(0deg) scale(1);
          transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }
        .art-albums-rose-sheen {
          opacity: 0.22;
          transition: opacity 520ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: opacity;
        }
        .art-albums-aura-arcs {
          opacity: 0.82;
          transform: translateY(0px);
          transition:
            transform 640ms cubic-bezier(0.22, 1, 0.36, 1),
            opacity 640ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform, opacity;
        }
        .art-albums-flecks {
          opacity: 0.84;
          transform: translateY(0px);
          transition:
            transform 760ms cubic-bezier(0.22, 1, 0.36, 1),
            opacity 640ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform, opacity;
        }

        .gm-glass-card:hover .art-albums-vinyl-disc,
        .gm-glass-card:focus-visible .art-albums-vinyl-disc {
          transform: translateX(11px) rotate(18deg);
        }
        .gm-glass-card:hover .art-albums-rose-medallion,
        .gm-glass-card:focus-visible .art-albums-rose-medallion {
          transform: rotate(-15deg) scale(1.06);
        }
        .gm-glass-card:hover .art-albums-rose-sheen,
        .gm-glass-card:focus-visible .art-albums-rose-sheen {
          opacity: 0.72;
        }
        .gm-glass-card:hover .art-albums-aura-arcs,
        .gm-glass-card:focus-visible .art-albums-aura-arcs,
        .gm-glass-card:hover .art-albums-flecks,
        .gm-glass-card:focus-visible .art-albums-flecks {
          transform: translateY(-5px);
          opacity: 0.95;
        }

        @media (prefers-reduced-motion: reduce) {
          .art-albums-vinyl-disc,
          .art-albums-rose-medallion,
          .art-albums-rose-sheen,
          .art-albums-aura-arcs,
          .art-albums-flecks {
            transition: none !important;
            will-change: auto;
          }
          .gm-glass-card:hover .art-albums-vinyl-disc,
          .gm-glass-card:focus-visible .art-albums-vinyl-disc,
          .gm-glass-card:hover .art-albums-rose-medallion,
          .gm-glass-card:focus-visible .art-albums-rose-medallion,
          .gm-glass-card:hover .art-albums-aura-arcs,
          .gm-glass-card:focus-visible .art-albums-aura-arcs,
          .gm-glass-card:hover .art-albums-flecks,
          .gm-glass-card:focus-visible .art-albums-flecks {
            transform: none !important;
          }
          .gm-glass-card:hover .art-albums-rose-sheen,
          .gm-glass-card:focus-visible .art-albums-rose-sheen {
            opacity: 0.45;
          }
        }
      `}</style>

      <defs>
        <linearGradient id="art-albums-bg-canvas" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#090705" />
          <stop offset="42%" stopColor="#161007" />
          <stop offset="72%" stopColor="#1B1408" />
          <stop offset="100%" stopColor="#090705" />
        </linearGradient>
        <radialGradient id="art-albums-chiaroscuro-spot" cx="56%" cy="39%" r="58%" fx="48%" fy="32%">
          <stop offset="0%" stopColor="#E5BC52" stopOpacity="0.24" />
          <stop offset="36%" stopColor="#8F6314" stopOpacity="0.14" />
          <stop offset="68%" stopColor="#2A1B08" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="art-albums-crimson-sheen" cx="28%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#64131D" stopOpacity="0.46" />
          <stop offset="52%" stopColor="#3B0B11" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="art-albums-gold-foil" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF3C2" />
          <stop offset="18%" stopColor="#E5BC52" />
          <stop offset="42%" stopColor="#C28E26" />
          <stop offset="62%" stopColor="#6E490D" />
          <stop offset="82%" stopColor="#E5BC52" />
          <stop offset="100%" stopColor="#211505" />
        </linearGradient>
        <linearGradient id="art-albums-gold-vertical" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFF3C2" />
          <stop offset="22%" stopColor="#E5BC52" />
          <stop offset="54%" stopColor="#C28E26" />
          <stop offset="82%" stopColor="#6E490D" />
          <stop offset="100%" stopColor="#211505" />
        </linearGradient>
        <linearGradient id="art-albums-gold-rim" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#FFF3C2" stopOpacity="0.95" />
          <stop offset="30%" stopColor="#C28E26" stopOpacity="0.85" />
          <stop offset="65%" stopColor="#6E490D" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#E5BC52" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id="art-albums-vinyl-body" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1D150A" />
          <stop offset="34%" stopColor="#0D0906" />
          <stop offset="56%" stopColor="#191208" />
          <stop offset="74%" stopColor="#0B0805" />
          <stop offset="91%" stopColor="#1E160A" />
          <stop offset="100%" stopColor="#080604" />
        </radialGradient>
        <linearGradient id="art-albums-specular-flare" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF3C2" stopOpacity="0" />
          <stop offset="34%" stopColor="#E5BC52" stopOpacity="0.28" />
          <stop offset="50%" stopColor="#FFF3C2" stopOpacity="0.68" />
          <stop offset="66%" stopColor="#C28E26" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#6E490D" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-albums-crimson-flare" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#64131D" stopOpacity="0" />
          <stop offset="46%" stopColor="#64131D" stopOpacity="0.48" />
          <stop offset="62%" stopColor="#C28E26" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#211505" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-albums-sleeve-velvet" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#26160E" />
          <stop offset="28%" stopColor="#190C0B" />
          <stop offset="58%" stopColor="#350F15" />
          <stop offset="86%" stopColor="#140C07" />
          <stop offset="100%" stopColor="#0B0705" />
        </linearGradient>
        <linearGradient id="art-albums-sleeve-spine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#211505" />
          <stop offset="28%" stopColor="#6E490D" />
          <stop offset="55%" stopColor="#E5BC52" />
          <stop offset="80%" stopColor="#6E490D" />
          <stop offset="100%" stopColor="#140D06" />
        </linearGradient>
        <radialGradient id="art-albums-crest-label" cx="44%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#851B28" />
          <stop offset="52%" stopColor="#64131D" />
          <stop offset="84%" stopColor="#34090E" />
          <stop offset="100%" stopColor="#1A0608" />
        </radialGradient>
        <radialGradient id="art-albums-medallion-sheen" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF8DC" stopOpacity="0.95" />
          <stop offset="42%" stopColor="#E5BC52" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#E5BC52" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="art-albums-brush-arc" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF3C2" stopOpacity="0" />
          <stop offset="25%" stopColor="#E5BC52" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#C28E26" stopOpacity="0.32" />
          <stop offset="82%" stopColor="#64131D" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#211505" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-albums-bottom-fade" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#090705" stopOpacity="0" />
          <stop offset="24%" stopColor="#0D0905" stopOpacity="0.58" />
          <stop offset="54%" stopColor="#0A0704" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#080604" stopOpacity="0.98" />
        </linearGradient>
        <radialGradient id="art-albums-vignette" cx="50%" cy="42%" r="68%">
          <stop offset="54%" stopColor="#090705" stopOpacity="0" />
          <stop offset="84%" stopColor="#090705" stopOpacity="0.56" />
          <stop offset="100%" stopColor="#050403" stopOpacity="0.92" />
        </radialGradient>
        <filter id="art-albums-glow" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="2.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <clipPath id="art-albums-vinyl-clip">
          <circle cx="190" cy="182" r="95" />
        </clipPath>
      </defs>

      <rect width="320" height="420" fill="url(#art-albums-bg-canvas)" />
      <rect width="320" height="420" fill="url(#art-albums-chiaroscuro-spot)" />
      <rect width="320" height="420" fill="url(#art-albums-crimson-sheen)" />

      <g opacity="0.26">
        <path d="M -20 96 C 64 58, 178 24, 342 74 L 342 108 C 184 64, 72 96, -20 138 Z" fill="url(#art-albums-brush-arc)" />
        <path d="M -18 264 C 78 214, 210 154, 340 124 L 340 156 C 216 188, 92 248, -18 302 Z" fill="url(#art-albums-crimson-flare)" />
      </g>

      <g className="art-albums-aura-arcs" fill="none" strokeLinecap="round">
        <path d="M 102 82 C 154 44, 246 52, 286 116 C 314 162, 304 228, 258 268" stroke="url(#art-albums-brush-arc)" strokeWidth="9.5" opacity="0.44" />
        <path d="M 118 72 C 174 38, 258 56, 294 126" stroke="#FFF3C2" strokeWidth="1.6" opacity="0.48" filter="url(#art-albums-glow)" />
        <path d="M 78 258 C 122 308, 224 316, 278 264 C 306 238, 314 196, 304 156" stroke="url(#art-albums-brush-arc)" strokeWidth="6.5" opacity="0.34" />
        <path d="M 136 62 C 194 34, 274 62, 302 134" stroke="#64131D" strokeWidth="13" opacity="0.32" />
      </g>

      <g className="art-albums-vinyl-disc">
        <circle cx="195" cy="189" r="97" fill="#050302" opacity="0.78" />
        <circle cx="190" cy="182" r="96.5" fill="url(#art-albums-vinyl-body)" stroke="url(#art-albums-gold-rim)" strokeWidth="2.2" />
        <g fill="none">
          <circle cx="190" cy="182" r="92" stroke="#6E490D" strokeWidth="0.7" opacity="0.75" />
          <circle cx="190" cy="182" r="88.5" stroke="#C28E26" strokeWidth="0.55" opacity="0.42" />
          <circle cx="190" cy="182" r="85" stroke="#2D1E0A" strokeWidth="1.1" opacity="0.85" />
          <circle cx="190" cy="182" r="81.5" stroke="#E5BC52" strokeWidth="0.5" opacity="0.34" />
          <circle cx="190" cy="182" r="78" stroke="#6E490D" strokeWidth="0.8" opacity="0.6" />
          <circle cx="190" cy="182" r="74.5" stroke="#241707" strokeWidth="1.0" opacity="0.9" />
          <circle cx="190" cy="182" r="71" stroke="#C28E26" strokeWidth="0.6" opacity="0.48" />
          <circle cx="190" cy="182" r="64" stroke="#E5BC52" strokeWidth="0.5" opacity="0.32" />
          <circle cx="190" cy="182" r="57" stroke="#C28E26" strokeWidth="0.65" opacity="0.52" />
          <circle cx="190" cy="182" r="50" stroke="#FFF3C2" strokeWidth="0.45" opacity="0.28" />
          <circle cx="190" cy="182" r="42.5" stroke="#C28E26" strokeWidth="0.6" opacity="0.56" />
        </g>
        <g clipPath="url(#art-albums-vinyl-clip)">
          <path d="M 190 182 L 242 84 L 288 122 Z" fill="url(#art-albums-specular-flare)" opacity="0.72" />
          <path d="M 190 182 L 138 282 L 94 242 Z" fill="url(#art-albums-specular-flare)" opacity="0.46" />
          <path d="M 190 182 L 278 232 L 228 282 Z" fill="url(#art-albums-crimson-flare)" opacity="0.78" />
          <path d="M 218 98 A 88 88 0 0 1 268 144" fill="none" stroke="#FFF3C2" strokeWidth="1.2" opacity="0.78" />
          <path d="M 214 112 A 74 74 0 0 1 256 150" fill="none" stroke="#E5BC52" strokeWidth="0.9" opacity="0.62" />
          <path d="M 162 266 A 88 88 0 0 1 114 224" fill="none" stroke="#E5BC52" strokeWidth="0.95" opacity="0.45" />
        </g>
        <g>
          <circle cx="190" cy="182" r="35.5" fill="url(#art-albums-crest-label)" stroke="url(#art-albums-gold-foil)" strokeWidth="2.2" />
          <circle cx="190" cy="182" r="31" fill="none" stroke="#E5BC52" strokeWidth="0.75" strokeDasharray="2.2 2.4" opacity="0.82" />
          <path d="M 178 176 L 181 165 L 186 171 L 190 162 L 194 171 L 199 165 L 202 176 Z" fill="url(#art-albums-gold-vertical)" stroke="#FFF3C2" strokeWidth="0.45" />
          <path d="M 177 187 C 176 196, 183 203, 190 205 C 197 203, 204 196, 203 187 C 200 192, 195 196, 190 197 C 185 196, 180 192, 177 187 Z" fill="url(#art-albums-gold-foil)" opacity="0.9" />
          <circle cx="190" cy="182" r="5.4" fill="#070503" stroke="url(#art-albums-gold-foil)" strokeWidth="1.2" />
        </g>
      </g>

      <g>
        <path d="M 156 84 L 176 92 L 176 286 L 156 278 Z" fill="#050302" opacity="0.82" />
        <path d="M 32 88 L 158 88 L 158 164 C 150 168, 150 196, 158 200 L 158 276 L 32 276 Z" fill="url(#art-albums-sleeve-velvet)" stroke="url(#art-albums-gold-foil)" strokeWidth="1.6" />
        <rect x="32" y="88" width="12" height="188" fill="url(#art-albums-sleeve-spine)" />
        <g stroke="#FFF3C2" strokeWidth="0.85" opacity="0.65">
          <line x1="33" y1="112" x2="43" y2="112" />
          <line x1="33" y1="146" x2="43" y2="146" />
          <line x1="33" y1="182" x2="43" y2="182" />
          <line x1="33" y1="218" x2="43" y2="218" />
          <line x1="33" y1="252" x2="43" y2="252" />
        </g>
        <path d="M 52 98 L 148 98 L 148 162 C 142 169, 142 195, 148 202 L 148 266 L 52 266 Z" fill="none" stroke="url(#art-albums-gold-rim)" strokeWidth="1.1" opacity="0.82" />
        <path d="M 66 248 L 66 154 C 66 130, 82 114, 100 109 C 118 114, 134 130, 134 154 L 134 248 Z" fill="#140908" fillOpacity="0.66" stroke="url(#art-albums-gold-foil)" strokeWidth="1.15" />

        <g transform="translate(100, 166)">
          <g className="art-albums-rose-medallion">
            <circle r="22" fill="url(#art-albums-medallion-sheen)" className="art-albums-rose-sheen" />
            <circle r="21" fill="#64131D" fillOpacity="0.34" stroke="url(#art-albums-gold-foil)" strokeWidth="1.1" />
            <circle r="14" fill="none" stroke="#E5BC52" strokeWidth="0.7" opacity="0.75" />
            <path d="M 0 -20 L 4 -5 L 20 0 L 4 5 L 0 20 L -4 5 L -20 0 L -4 -5 Z" fill="url(#art-albums-gold-foil)" opacity="0.92" />
            <circle r="3.6" fill="#FFF3C2" />
          </g>
        </g>

        <path d="M 76 218 C 86 210, 94 210, 100 218 C 106 210, 114 210, 124 218 M 84 230 L 116 230" fill="none" stroke="url(#art-albums-gold-foil)" strokeWidth="1.1" strokeLinecap="round" />
      </g>

      <g fill="none">
        <rect x="12" y="12" width="296" height="396" rx="8" stroke="url(#art-albums-gold-foil)" strokeWidth="1.5" opacity="0.78" />
        <rect x="18" y="18" width="284" height="384" rx="5" stroke="#6E490D" strokeWidth="0.85" opacity="0.75" />
        <path d="M 116 18 C 134 18, 146 28, 160 36 C 174 28, 186 18, 204 18" stroke="url(#art-albums-gold-foil)" strokeWidth="1.4" />
        <path d="M 160 11 L 165 21 L 160 31 L 155 21 Z" fill="url(#art-albums-gold-vertical)" stroke="#FFF3C2" strokeWidth="0.6" />
        <path d="M 18 64 C 18 38, 36 22, 64 18 M 24 54 C 24 34, 38 24, 56 24" stroke="url(#art-albums-gold-foil)" strokeWidth="1.35" strokeLinecap="round" />
        <path d="M 302 64 C 302 38, 284 22, 256 18 M 296 54 C 296 34, 282 24, 264 24" stroke="url(#art-albums-gold-foil)" strokeWidth="1.35" strokeLinecap="round" />
        <path d="M 18 356 C 18 382, 36 398, 64 402 M 302 356 C 302 382, 284 398, 256 402" stroke="url(#art-albums-gold-foil)" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      </g>

      <g className="art-albums-flecks">
        <path d="M 74 52 L 80 49 L 78 55 L 72 56 Z" fill="#FFF3C2" opacity="0.86" />
        <path d="M 252 64 L 258 60 L 257 67 L 251 68 Z" fill="#E5BC52" opacity="0.82" />
        <path d="M 278 96 L 283 94 L 281 100 L 276 99 Z" fill="#FFF3C2" opacity="0.72" />
        <circle cx="240" cy="84" r="1.8" fill="#FFF3C2" opacity="0.85" filter="url(#art-albums-glow)" />
        <circle cx="288" cy="148" r="1.3" fill="#E5BC52" opacity="0.68" />
      </g>

      <rect x="0" y="272" width="320" height="148" fill="url(#art-albums-bottom-fade)" />
      <line x1="44" y1="306" x2="276" y2="306" stroke="url(#art-albums-gold-foil)" strokeWidth="0.65" opacity="0.34" />
      <rect width="320" height="420" fill="url(#art-albums-vignette)" />
    </svg>
  );
});

AlbumsCardArt.displayName = 'AlbumsCardArt';
export default AlbumsCardArt;

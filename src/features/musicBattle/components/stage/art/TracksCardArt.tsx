import React from 'react';

export interface TracksCardArtProps {
  className?: string;
}

const TRACKS_ART_STYLES = `
  .art-tracks-orb-halo,
  .art-tracks-orb-core,
  .art-tracks-orbit-cw,
  .art-tracks-orbit-ccw,
  .art-tracks-tuning-crest,
  .art-tracks-sparks {
    transform-box: view-box;
    transform-origin: 160px 158px;
    transition-property: transform, opacity;
    transition-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
  }

  .art-tracks-orb-halo {
    opacity: 0.78;
    transform: scale(1);
    transition-duration: 560ms;
  }

  .art-tracks-orb-core {
    transform: scale(1);
    transition-duration: 520ms;
  }

  .art-tracks-orbit-cw,
  .art-tracks-orbit-ccw {
    opacity: 0.86;
    transform: rotate(0deg);
    transition-duration: 700ms;
  }

  .art-tracks-tuning-crest {
    transform: translateY(0px) scale(1);
    transition-duration: 460ms;
  }

  .art-tracks-sparks {
    opacity: 0.82;
    transform: translateY(0px);
    transition-duration: 620ms;
  }

  .gm-glass-card:hover .art-tracks-orb-halo,
  .gm-glass-card:focus-visible .art-tracks-orb-halo {
    opacity: 1;
    transform: scale(1.16);
    will-change: transform, opacity;
  }

  .gm-glass-card:hover .art-tracks-orb-core,
  .gm-glass-card:focus-visible .art-tracks-orb-core {
    transform: scale(1.08);
    will-change: transform;
  }

  .gm-glass-card:hover .art-tracks-orbits .art-tracks-orbit-cw,
  .gm-glass-card:focus-visible .art-tracks-orbits .art-tracks-orbit-cw {
    opacity: 1;
    transform: rotate(8deg);
    will-change: transform, opacity;
  }

  .gm-glass-card:hover .art-tracks-orbits .art-tracks-orbit-ccw,
  .gm-glass-card:focus-visible .art-tracks-orbits .art-tracks-orbit-ccw {
    opacity: 1;
    transform: rotate(-6deg);
    will-change: transform, opacity;
  }

  .gm-glass-card:hover .art-tracks-tuning-crest,
  .gm-glass-card:focus-visible .art-tracks-tuning-crest {
    transform: translateY(-4px) scale(1.03);
    will-change: transform;
  }

  .gm-glass-card:hover .art-tracks-sparks,
  .gm-glass-card:focus-visible .art-tracks-sparks {
    opacity: 1;
    transform: translateY(-7px);
    will-change: transform, opacity;
  }

  @media (prefers-reduced-motion: reduce) {
    .art-tracks-orb-halo,
    .art-tracks-orb-core,
    .art-tracks-orbit-cw,
    .art-tracks-orbit-ccw,
    .art-tracks-tuning-crest,
    .art-tracks-sparks {
      transition: none !important;
      will-change: auto !important;
    }

    .gm-glass-card:hover .art-tracks-orb-halo,
    .gm-glass-card:focus-visible .art-tracks-orb-halo,
    .gm-glass-card:hover .art-tracks-orb-core,
    .gm-glass-card:focus-visible .art-tracks-orb-core,
    .gm-glass-card:hover .art-tracks-orbits .art-tracks-orbit-cw,
    .gm-glass-card:focus-visible .art-tracks-orbits .art-tracks-orbit-cw,
    .gm-glass-card:hover .art-tracks-orbits .art-tracks-orbit-ccw,
    .gm-glass-card:focus-visible .art-tracks-orbits .art-tracks-orbit-ccw,
    .gm-glass-card:hover .art-tracks-tuning-crest,
    .gm-glass-card:focus-visible .art-tracks-tuning-crest,
    .gm-glass-card:hover .art-tracks-sparks,
    .gm-glass-card:focus-visible .art-tracks-sparks {
      transform: none !important;
    }
  }
`;

const TracksCardArtComponent: React.FC<TracksCardArtProps> = ({ className }) => {
  return (
    <svg
      viewBox="0 0 320 420"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <style>{TRACKS_ART_STYLES}</style>

      <defs>
        <radialGradient id="art-tracks-bg-obsidian" cx="50%" cy="36%" r="72%" fx="50%" fy="34%">
          <stop offset="0%" stopColor="#261A0A" />
          <stop offset="32%" stopColor="#1B1408" />
          <stop offset="68%" stopColor="#0E0A06" />
          <stop offset="100%" stopColor="#090705" />
        </radialGradient>
        <radialGradient id="art-tracks-crimson-ember" cx="50%" cy="40%" r="48%">
          <stop offset="0%" stopColor="#6A141E" stopOpacity="0.46" />
          <stop offset="45%" stopColor="#4A0D15" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="art-tracks-oil-glaze" cx="50%" cy="32%" r="64%">
          <stop offset="0%" stopColor="#E6BD54" stopOpacity="0.06" />
          <stop offset="48%" stopColor="#734D0E" stopOpacity="0.03" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="art-tracks-orb-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF4CA" stopOpacity="0.92" />
          <stop offset="22%" stopColor="#E6BD54" stopOpacity="0.52" />
          <stop offset="52%" stopColor="#C59228" stopOpacity="0.2" />
          <stop offset="78%" stopColor="#6A141E" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="art-tracks-orb-core" cx="42%" cy="36%" r="58%" fx="38%" fy="32%">
          <stop offset="0%" stopColor="#FFF9E2" />
          <stop offset="24%" stopColor="#FFF4CA" />
          <stop offset="52%" stopColor="#E6BD54" />
          <stop offset="78%" stopColor="#9A6B16" />
          <stop offset="100%" stopColor="#231706" />
        </radialGradient>
        <linearGradient id="art-tracks-gold-foil" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF4CA" />
          <stop offset="22%" stopColor="#E6BD54" />
          <stop offset="48%" stopColor="#C59228" />
          <stop offset="76%" stopColor="#734D0E" />
          <stop offset="100%" stopColor="#231706" />
        </linearGradient>
        <linearGradient id="art-tracks-ribbon-primary" x1="4%" y1="72%" x2="96%" y2="24%">
          <stop offset="0%" stopColor="#231706" stopOpacity="0.1" />
          <stop offset="18%" stopColor="#734D0E" stopOpacity="0.85" />
          <stop offset="42%" stopColor="#E6BD54" />
          <stop offset="54%" stopColor="#FFF4CA" />
          <stop offset="70%" stopColor="#C59228" />
          <stop offset="90%" stopColor="#734D0E" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#231706" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-tracks-ribbon-counter" x1="0%" y1="28%" x2="100%" y2="74%">
          <stop offset="0%" stopColor="#231706" stopOpacity="0" />
          <stop offset="20%" stopColor="#8E5F14" stopOpacity="0.78" />
          <stop offset="48%" stopColor="#F2CE6D" />
          <stop offset="62%" stopColor="#FFF4CA" />
          <stop offset="82%" stopColor="#734D0E" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#231706" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-tracks-ribbon-crimson" x1="0%" y1="60%" x2="100%" y2="35%">
          <stop offset="0%" stopColor="#231706" stopOpacity="0" />
          <stop offset="25%" stopColor="#6A141E" stopOpacity="0.72" />
          <stop offset="55%" stopColor="#9E3B1F" stopOpacity="0.55" />
          <stop offset="80%" stopColor="#6A141E" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#090705" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-tracks-arch-gilt" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#FFF4CA" stopOpacity="0.95" />
          <stop offset="18%" stopColor="#E6BD54" stopOpacity="0.82" />
          <stop offset="52%" stopColor="#C59228" stopOpacity="0.58" />
          <stop offset="78%" stopColor="#734D0E" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#231706" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-tracks-stave-fade" x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#734D0E" stopOpacity="0" />
          <stop offset="18%" stopColor="#C59228" stopOpacity="0.52" />
          <stop offset="50%" stopColor="#FFF4CA" stopOpacity="0.85" />
          <stop offset="82%" stopColor="#E6BD54" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#734D0E" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="art-tracks-bottom-fade" x1="50%" y1="56%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#090705" stopOpacity="0" />
          <stop offset="32%" stopColor="#0D0905" stopOpacity="0.72" />
          <stop offset="58%" stopColor="#0A0705" stopOpacity="0.94" />
          <stop offset="100%" stopColor="#090705" stopOpacity="1" />
        </linearGradient>
        <radialGradient id="art-tracks-vignette" cx="50%" cy="42%" r="68%">
          <stop offset="52%" stopColor="#090705" stopOpacity="0" />
          <stop offset="84%" stopColor="#090705" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#060403" stopOpacity="0.88" />
        </radialGradient>
        <filter id="art-tracks-glow" x="-28%" y="-28%" width="156%" height="156%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="2.8" result="art-tracks-blur" />
          <feMerge>
            <feMergeNode in="art-tracks-blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g id="art-tracks-layer-ground">
        <rect width="320" height="420" fill="url(#art-tracks-bg-obsidian)" />
        <ellipse cx="160" cy="168" rx="145" ry="130" fill="url(#art-tracks-crimson-ember)" />
        <path
          d="M -15 92 C 58 58, 128 118, 206 78 C 254 54, 294 74, 336 46 L 336 122 C 282 146, 232 118, 174 148 C 102 184, 38 142, -15 170 Z"
          fill="#2A1D0B"
          fillOpacity="0.34"
        />
        <path
          d="M -20 220 C 46 188, 114 236, 184 198 C 242 166, 286 196, 338 172 L 338 256 C 276 280, 212 246, 148 276 C 82 308, 30 272, -20 294 Z"
          fill="#1F120A"
          fillOpacity="0.48"
        />
        <path
          d="M 42 28 C 104 82, 142 130, 160 160 C 178 130, 218 82, 278 28 L 224 12 C 188 68, 170 112, 160 138 C 150 112, 132 68, 96 12 Z"
          fill="#E6BD54"
          fillOpacity="0.045"
        />
      </g>

      <g id="art-tracks-layer-gothic-arch" fill="none">
        <path d="M 20 330 L 20 144 C 20 82, 82 34, 160 16 C 238 34, 300 82, 300 144 L 300 330" stroke="url(#art-tracks-arch-gilt)" strokeWidth="1.6" />
        <path d="M 28 320 L 28 146 C 28 90, 86 44, 160 26 C 234 44, 292 90, 292 146 L 292 320" stroke="url(#art-tracks-arch-gilt)" strokeWidth="0.85" strokeOpacity="0.72" />
        <path d="M 46 138 C 48 106, 78 86, 102 92 C 94 64, 126 42, 160 34 C 194 42, 226 64, 218 92 C 242 86, 272 106, 274 138" stroke="url(#art-tracks-arch-gilt)" strokeWidth="0.9" strokeOpacity="0.52" />
        <path d="M 160 6 L 164 16 L 160 28 L 156 16 Z" fill="url(#art-tracks-gold-foil)" stroke="#FFF4CA" strokeWidth="0.5" />
        <path d="M 142 22 C 149 18, 155 15, 160 10 C 165 15, 171 18, 178 22" stroke="#E6BD54" strokeWidth="0.9" strokeOpacity="0.75" />
        <path d="M 12 14 L 78 14 C 52 22, 30 42, 18 72 L 12 72 Z" fill="#231706" fillOpacity="0.45" stroke="#C59228" strokeWidth="0.75" strokeOpacity="0.55" />
        <path d="M 18 22 C 34 20, 44 26, 38 35 C 33 42, 22 40, 24 31 C 26 25, 32 25, 33 29" stroke="#E6BD54" strokeWidth="1.05" strokeLinecap="round" strokeOpacity="0.75" />
        <path d="M 308 14 L 242 14 C 268 22, 290 42, 302 72 L 308 72 Z" fill="#231706" fillOpacity="0.45" stroke="#C59228" strokeWidth="0.75" strokeOpacity="0.55" />
        <path d="M 302 22 C 286 20, 276 26, 282 35 C 287 42, 298 40, 296 31 C 294 25, 288 25, 287 29" stroke="#E6BD54" strokeWidth="1.05" strokeLinecap="round" strokeOpacity="0.75" />
      </g>

      <g id="art-tracks-layer-ripples" fill="none">
        <circle cx="160" cy="158" r="116" stroke="#C59228" strokeWidth="0.6" strokeOpacity="0.24" strokeDasharray="2 5" />
        <circle cx="160" cy="158" r="94" stroke="url(#art-tracks-gold-foil)" strokeWidth="0.85" strokeOpacity="0.34" />
        <circle cx="160" cy="158" r="72" stroke="#E6BD54" strokeWidth="0.7" strokeOpacity="0.42" strokeDasharray="16 6 2 6" />
        <circle cx="160" cy="158" r="52" stroke="#FFF4CA" strokeWidth="0.8" strokeOpacity="0.48" />
        <g id="art-tracks-orbits-group" className="art-tracks-orbits">
          <g className="art-tracks-orbit-cw">
            <ellipse cx="160" cy="158" rx="118" ry="44" transform="rotate(-24 160 158)" stroke="url(#art-tracks-stave-fade)" strokeWidth="1.05" strokeOpacity="0.62" />
          </g>
          <g className="art-tracks-orbit-ccw">
            <ellipse cx="160" cy="158" rx="108" ry="36" transform="rotate(21 160 158)" stroke="url(#art-tracks-stave-fade)" strokeWidth="0.85" strokeOpacity="0.48" />
          </g>
        </g>
      </g>

      <g id="art-tracks-layer-staves" fill="none" stroke="url(#art-tracks-stave-fade)" strokeLinecap="round">
        <path d="M -12 240 C 44 218, 92 226, 158 164 C 214 110, 264 114, 332 76" strokeWidth="0.95" strokeOpacity="0.72" />
        <path d="M -12 248 C 46 226, 94 234, 160 172 C 216 118, 266 122, 332 84" strokeWidth="0.8" strokeOpacity="0.64" />
        <path d="M -12 256 C 48 234, 96 242, 162 180 C 218 126, 268 130, 332 92" strokeWidth="1.05" strokeOpacity="0.78" />
        <path d="M -12 264 C 50 242, 98 250, 164 188 C 220 134, 270 138, 332 100" strokeWidth="0.75" strokeOpacity="0.58" />
        <path d="M -12 272 C 52 250, 100 258, 166 196 C 222 142, 272 146, 332 108" strokeWidth="0.9" strokeOpacity="0.65" />
        <path d="M -10 116 C 52 132, 98 106, 158 156 C 216 204, 266 194, 330 226" strokeWidth="0.75" strokeOpacity="0.46" />
        <path d="M -10 124 C 54 140, 100 114, 160 164 C 218 212, 268 202, 330 234" strokeWidth="0.65" strokeOpacity="0.4" />
        <path d="M -10 132 C 56 148, 102 122, 162 172 C 220 220, 270 210, 330 242" strokeWidth="0.7" strokeOpacity="0.44" />
      </g>

      <g id="art-tracks-layer-ribbons">
        <path d="M -16 232 C 42 184, 104 224, 160 158 C 214 96, 266 138, 336 86 C 276 154, 224 126, 168 184 C 110 246, 48 208, -16 254 Z" fill="url(#art-tracks-ribbon-crimson)" />
        <path d="M -14 142 C 48 164, 104 114, 164 166 C 224 218, 274 188, 336 220 C 272 204, 220 236, 158 184 C 98 132, 46 184, -14 158 Z" fill="url(#art-tracks-ribbon-crimson)" fillOpacity="0.82" />
        <path d="M -18 228 C 36 172, 98 204, 156 152 C 212 102, 266 124, 334 62 C 278 134, 222 120, 166 172 C 106 226, 44 198, -18 242 Z" fill="url(#art-tracks-ribbon-primary)" />
        <path d="M 4 214 C 52 176, 106 202, 158 154 C 212 106, 264 122, 318 76" fill="none" stroke="#FFF4CA" strokeWidth="1.35" strokeLinecap="round" strokeOpacity="0.88" />
        <path d="M 8 232 C 58 196, 112 222, 166 174 C 220 124, 272 138, 322 92" fill="none" stroke="#231706" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.72" />
        <path d="M -14 126 C 46 154, 102 98, 162 154 C 220 208, 272 174, 336 208 C 272 192, 218 226, 156 170 C 98 118, 44 170, -14 140 Z" fill="url(#art-tracks-ribbon-counter)" fillOpacity="0.92" />
        <path d="M 6 134 C 58 156, 106 108, 162 158 C 218 208, 268 182, 316 204" fill="none" stroke="#FFF4CA" strokeWidth="0.95" strokeLinecap="round" strokeOpacity="0.75" />
        <path d="M 160 158 C 134 120, 92 94, 62 112 C 42 124, 46 152, 66 152 C 80 152, 84 138, 74 132 C 66 128, 58 134, 62 140" fill="none" stroke="url(#art-tracks-gold-foil)" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M 160 158 C 186 196, 228 222, 258 204 C 278 192, 274 164, 254 164 C 240 164, 236 178, 246 184 C 254 188, 262 182, 258 176" fill="none" stroke="url(#art-tracks-gold-foil)" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M 34 162 C 52 152, 64 174, 82 158 C 96 146, 108 172, 122 158" fill="none" stroke="#E6BD54" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.72" />
        <path d="M 198 158 C 212 144, 224 170, 238 158 C 256 142, 268 164, 286 154" fill="none" stroke="#E6BD54" strokeWidth="1.2" strokeLinecap="round" strokeOpacity="0.72" />
      </g>

      <g id="art-tracks-layer-sound-orb">
        <circle cx="160" cy="158" r="68" fill="url(#art-tracks-orb-halo)" className="art-tracks-orb-halo" />

        <g id="art-tracks-tuning-crest-group" className="art-tracks-tuning-crest">
          <path d="M 142 156 C 134 134, 134 102, 146 76 C 149 70, 152 72, 150 80 C 142 104, 144 130, 150 148 Z" fill="url(#art-tracks-gold-foil)" stroke="#FFF4CA" strokeWidth="0.65" />
          <path d="M 178 156 C 186 134, 186 102, 174 76 C 171 70, 168 72, 170 80 C 178 104, 176 130, 170 148 Z" fill="url(#art-tracks-gold-foil)" stroke="#FFF4CA" strokeWidth="0.65" />
          <path d="M 160 184 L 164 218 L 160 242 L 156 218 Z" fill="url(#art-tracks-gold-foil)" stroke="#FFF4CA" strokeWidth="0.6" />
          <path d="M 160 54 L 163 66 L 174 69 L 163 72 L 160 84 L 157 72 L 146 69 L 157 66 Z" fill="#FFF4CA" />
        </g>

        <g id="art-tracks-orb-core-group" className="art-tracks-orb-core">
          <circle cx="160" cy="158" r="28" fill="#1B1408" stroke="url(#art-tracks-gold-foil)" strokeWidth="2.4" />
          <circle cx="160" cy="158" r="22.5" fill="url(#art-tracks-orb-core)" />
          <circle cx="160" cy="158" r="16.5" fill="none" stroke="#6A141E" strokeWidth="1.1" strokeOpacity="0.65" />
          <path
            d="M 140 158 C 145 158, 147 148, 151 148 C 155 148, 156 170, 160 170 C 164 170, 165 144, 169 144 C 173 144, 175 158, 180 158"
            fill="none"
            stroke="#FFF9E2"
            strokeWidth="2"
            strokeLinecap="round"
            filter="url(#art-tracks-glow)"
          />
          <path d="M 144 146 C 149 138, 160 135, 169 139" fill="none" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.72" />
        </g>
      </g>

      <g id="art-tracks-layer-sparks" className="art-tracks-sparks">
        <path d="M 86 84 L 88 90 L 94 92 L 88 94 L 86 100 L 84 94 L 78 92 L 84 90 Z" fill="#FFF4CA" fillOpacity="0.9" />
        <path d="M 244 102 L 245.8 107 L 251 108.8 L 245.8 110.6 L 244 116 L 242.2 110.6 L 237 108.8 L 242.2 107 Z" fill="#FFF4CA" fillOpacity="0.88" />
        <path d="M 64 206 L 65.5 210 L 69.5 211.5 L 65.5 213 L 64 217 L 62.5 213 L 58.5 211.5 L 62.5 210 Z" fill="#E6BD54" fillOpacity="0.85" />
        <path d="M 110 202 C 114 196, 121 196, 120 202 C 119 207, 111 207, 110 202 Z M 119 200 L 122 178 C 127 180, 130 184, 128 189" fill="#E6BD54" stroke="#FFF4CA" strokeWidth="0.9" strokeLinecap="round" strokeOpacity="0.78" />
        <path d="M 210 124 C 214 119, 220 119, 219 124 C 218 129, 211 129, 210 124 Z M 218 122 L 220 102 C 225 104, 228 108, 226 112" fill="#E6BD54" stroke="#FFF4CA" strokeWidth="0.9" strokeLinecap="round" strokeOpacity="0.78" />
        <circle cx="118" cy="74" r="1.4" fill="#FFF4CA" fillOpacity="0.82" />
        <circle cx="204" cy="72" r="1.2" fill="#E6BD54" fillOpacity="0.75" />
        <circle cx="72" cy="144" r="1.6" fill="#FFF4CA" fillOpacity="0.7" />
        <circle cx="248" cy="148" r="1.5" fill="#E6BD54" fillOpacity="0.76" />
      </g>

      <g id="art-tracks-layer-finish">
        <rect width="320" height="420" fill="url(#art-tracks-oil-glaze)" style={{ pointerEvents: 'none' }} />
        <rect x="0" y="235" width="320" height="185" fill="url(#art-tracks-bottom-fade)" />
        <path d="M 74 294 C 110 294, 138 291, 160 286 C 182 291, 210 294, 246 294" fill="none" stroke="url(#art-tracks-stave-fade)" strokeWidth="0.85" strokeOpacity="0.48" />
        <path d="M 160 282 L 163 286 L 160 290 L 157 286 Z" fill="#E6BD54" fillOpacity="0.55" />
        <rect width="320" height="420" fill="url(#art-tracks-vignette)" style={{ pointerEvents: 'none' }} />
      </g>
    </svg>
  );
};

export const TracksCardArt = React.memo(TracksCardArtComponent);
TracksCardArt.displayName = 'TracksCardArt';
export default TracksCardArt;

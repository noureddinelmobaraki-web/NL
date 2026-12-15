import React from 'react';

export interface ArtistsCardArtProps {
  className?: string;
}

const ART_STYLES = `
  .art-artists-beams {
    transform-box: view-box;
    transform-origin: 166px 0px;
    transform: scaleX(1) translateY(0px);
    opacity: 0.84;
    transition:
      transform 650ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 650ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform, opacity;
  }

  .art-artists-mic-waves {
    transform-box: view-box;
    transform-origin: 114px 158px;
    transform: scale(1);
    opacity: 0.72;
    transition:
      transform 560ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 520ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform, opacity;
  }

  .art-artists-ribbons {
    transform: translate3d(0px, 0px, 0px);
    transition: transform 700ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform;
  }

  .art-artists-embers {
    transform: translate3d(0px, 0px, 0px);
    opacity: 0.78;
    transition:
      transform 750ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 650ms cubic-bezier(0.22, 1, 0.36, 1);
    will-change: transform, opacity;
  }

  @keyframes art-artists-mic-live {
    0%,
    100% {
      transform: scale(1.12);
      opacity: 1;
    }
    50% {
      transform: scale(1.16);
      opacity: 0.76;
    }
  }

  @keyframes art-artists-ember-shimmer {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.72;
    }
  }

  .gm-glass-card:hover .art-artists-beams,
  .gm-glass-card:focus-visible .art-artists-beams {
    transform: scaleX(1.06) translateY(-4px);
    opacity: 1;
  }

  .gm-glass-card:hover .art-artists-mic-waves,
  .gm-glass-card:focus-visible .art-artists-mic-waves {
    transform: scale(1.12);
    opacity: 1;
    animation: art-artists-mic-live 2.2s cubic-bezier(0.4, 0, 0.2, 1) 420ms infinite;
  }

  .gm-glass-card:hover .art-artists-ribbons,
  .gm-glass-card:focus-visible .art-artists-ribbons {
    transform: translate3d(4px, -3px, 0px);
  }

  .gm-glass-card:hover .art-artists-embers,
  .gm-glass-card:focus-visible .art-artists-embers {
    transform: translate3d(0px, -8px, 0px);
    opacity: 1;
    animation: art-artists-ember-shimmer 2.6s ease-in-out 500ms infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .art-artists-beams,
    .art-artists-mic-waves,
    .art-artists-ribbons,
    .art-artists-embers {
      transition: none !important;
      animation: none !important;
      will-change: auto;
    }

    .gm-glass-card:hover .art-artists-beams,
    .gm-glass-card:focus-visible .art-artists-beams,
    .gm-glass-card:hover .art-artists-mic-waves,
    .gm-glass-card:focus-visible .art-artists-mic-waves,
    .gm-glass-card:hover .art-artists-ribbons,
    .gm-glass-card:focus-visible .art-artists-ribbons,
    .gm-glass-card:hover .art-artists-embers,
    .gm-glass-card:focus-visible .art-artists-embers {
      transform: none !important;
      animation: none !important;
    }
  }
`;

export const ArtistsCardArt: React.FC<ArtistsCardArtProps> = React.memo(
  ({ className = '' }) => {
    const mergedClassName = className
      ? `w-full h-full object-cover ${className}`
      : 'w-full h-full object-cover';

    return (
      <svg
        viewBox="0 0 320 420"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
        className={mergedClassName}
        xmlns="http://www.w3.org/2000/svg"
      >
        <style>{ART_STYLES}</style>
        <defs>
          <radialGradient id="art-artists-bg-obsidian" cx="50%" cy="34%" r="72%" fx="50%" fy="28%">
            <stop offset="0%" stopColor="#261B0B" />
            <stop offset="34%" stopColor="#1B1408" />
            <stop offset="68%" stopColor="#100B06" />
            <stop offset="100%" stopColor="#090705" />
          </radialGradient>
          <radialGradient id="art-artists-crimson-left" cx="22%" cy="58%" r="46%">
            <stop offset="0%" stopColor="#5E121B" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#5E121B" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#5E121B" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-artists-crimson-right" cx="84%" cy="44%" r="42%">
            <stop offset="0%" stopColor="#5E121B" stopOpacity="0.26" />
            <stop offset="60%" stopColor="#5E121B" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#5E121B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="art-artists-beam-main" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0.32" />
            <stop offset="28%" stopColor="#E8C15A" stopOpacity="0.15" />
            <stop offset="64%" stopColor="#C9972E" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#090705" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="art-artists-beam-core" x1="48%" y1="0%" x2="52%" y2="100%">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0.46" />
            <stop offset="38%" stopColor="#E8C15A" stopOpacity="0.18" />
            <stop offset="76%" stopColor="#7C5613" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#090705" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="art-artists-beam-feather" cx="50%" cy="6%" r="64%">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0.28" />
            <stop offset="42%" stopColor="#E8C15A" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#090705" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-artists-halo-radial" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0.46" />
            <stop offset="30%" stopColor="#E8C15A" stopOpacity="0.24" />
            <stop offset="62%" stopColor="#C9972E" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#1B1408" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="art-artists-mic-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0.58" />
            <stop offset="38%" stopColor="#E8C15A" stopOpacity="0.22" />
            <stop offset="72%" stopColor="#C9972E" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#090705" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="art-artists-gold-foil" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF3C4" />
            <stop offset="22%" stopColor="#E8C15A" />
            <stop offset="48%" stopColor="#C9972E" />
            <stop offset="72%" stopColor="#7C5613" />
            <stop offset="88%" stopColor="#E8C15A" />
            <stop offset="100%" stopColor="#FFF3C4" />
          </linearGradient>
          <linearGradient id="art-artists-gold-rim" x1="0%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor="#FFF3C4" />
            <stop offset="35%" stopColor="#E8C15A" />
            <stop offset="75%" stopColor="#C9972E" />
            <stop offset="100%" stopColor="#7C5613" />
          </linearGradient>
          <linearGradient id="art-artists-gold-antique" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#E8C15A" />
            <stop offset="42%" stopColor="#C9972E" />
            <stop offset="78%" stopColor="#7C5613" />
            <stop offset="100%" stopColor="#2A1D08" />
          </linearGradient>
          <linearGradient id="art-artists-gold-stroke" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2A1D08" stopOpacity="0" />
            <stop offset="22%" stopColor="#7C5613" stopOpacity="0.55" />
            <stop offset="52%" stopColor="#E8C15A" stopOpacity="0.88" />
            <stop offset="76%" stopColor="#FFF3C4" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#C9972E" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="art-artists-gold-ribbon-soft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF3C4" stopOpacity="0" />
            <stop offset="30%" stopColor="#C9972E" stopOpacity="0.42" />
            <stop offset="65%" stopColor="#7C5613" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2A1D08" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="art-artists-silhouette-fill" x1="28%" y1="0%" x2="78%" y2="100%">
            <stop offset="0%" stopColor="#2A1D08" />
            <stop offset="28%" stopColor="#161007" />
            <stop offset="68%" stopColor="#0D0905" />
            <stop offset="100%" stopColor="#090705" />
          </linearGradient>
          <linearGradient id="art-artists-bottom-fade" x1="0%" y1="56%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#090705" stopOpacity="0" />
            <stop offset="30%" stopColor="#0D0905" stopOpacity="0.52" />
            <stop offset="58%" stopColor="#0A0705" stopOpacity="0.88" />
            <stop offset="82%" stopColor="#090705" stopOpacity="0.97" />
            <stop offset="100%" stopColor="#090705" stopOpacity="1" />
          </linearGradient>
          <radialGradient id="art-artists-vignette" cx="50%" cy="42%" r="68%">
            <stop offset="52%" stopColor="#090705" stopOpacity="0" />
            <stop offset="84%" stopColor="#090705" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#090705" stopOpacity="0.86" />
          </radialGradient>
          <pattern
            id="art-artists-engraving-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(32)"
          >
            <line x1="0" y1="0" x2="0" y2="6" stroke="#E8C15A" strokeWidth="0.55" strokeOpacity="0.16" />
          </pattern>
          <filter id="art-artists-glow" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect width="320" height="420" fill="url(#art-artists-bg-obsidian)" />
        <rect width="320" height="420" fill="url(#art-artists-crimson-left)" />
        <rect width="320" height="420" fill="url(#art-artists-crimson-right)" />
        <path
          d="M 42 330 L 42 146 C 42 74 96 34 160 22 C 224 34 278 74 278 146 L 278 330 Z"
          fill="url(#art-artists-engraving-hatch)"
          opacity="0.7"
        />

        <g className="art-artists-beams">
          <ellipse cx="166" cy="54" rx="136" ry="158" fill="url(#art-artists-beam-feather)" />
          <path d="M 108 -8 L 214 -8 L 306 322 L 16 322 Z" fill="url(#art-artists-beam-main)" opacity="0.55" />
          <path d="M 122 -8 L 200 -8 L 288 320 L 34 320 Z" fill="url(#art-artists-beam-main)" />
          <path d="M 140 -8 L 184 -8 L 248 310 L 82 310 Z" fill="url(#art-artists-beam-core)" />
          <path d="M 74 -10 L 122 -10 L 244 272 L 154 294 Z" fill="url(#art-artists-beam-main)" opacity="0.52" />

          <circle cx="166" cy="148" r="102" fill="url(#art-artists-halo-radial)" />

          <g opacity="0.44" stroke="url(#art-artists-gold-rim)" strokeLinecap="round">
            <path d="M 166 56 L 166 84" strokeWidth="1.2" />
            <path d="M 124 68 L 138 92" strokeWidth="0.9" />
            <path d="M 208 68 L 194 92" strokeWidth="0.9" />
            <path d="M 92 96 L 116 112" strokeWidth="0.8" />
            <path d="M 240 96 L 216 112" strokeWidth="0.8" />
            <path d="M 74 136 L 104 140" strokeWidth="0.7" />
            <path d="M 258 136 L 228 140" strokeWidth="0.7" />
          </g>
        </g>

        <g className="art-artists-ribbons">
          <path d="M -12 248 C 46 184 114 92 214 82 C 266 76 306 106 332 138 C 296 116 254 96 206 102 C 122 112 62 198 6 266 Z" fill="url(#art-artists-gold-ribbon-soft)" />
          <path d="M 332 234 C 276 174 202 128 112 138 C 62 144 24 176 -8 214 C 28 188 70 162 118 158 C 198 150 264 192 322 252 Z" fill="url(#art-artists-gold-ribbon-soft)" opacity="0.85" />
          <path d="M 14 292 C 74 236 146 218 228 242 C 264 252 292 272 316 294 C 280 282 248 268 214 262 C 142 248 80 262 32 308 Z" fill="#5E121B" fillOpacity="0.34" />
          <path d="M 22 232 C 58 144 132 72 222 86 C 264 92 292 122 302 154 C 282 126 252 106 214 102 C 136 94 74 158 38 242 Z" fill="url(#art-artists-gold-stroke)" opacity="0.72" />
          <path d="M 294 218 C 268 154 206 112 134 114 C 84 116 46 146 26 184 C 52 152 92 128 138 128 C 202 128 254 166 280 228 Z" fill="url(#art-artists-gold-stroke)" opacity="0.56" />
          <path d="M 34 274 C 98 202 184 180 278 214 C 292 220 304 228 312 236 C 294 228 278 222 262 218 C 180 198 106 220 52 284 Z" fill="url(#art-artists-gold-stroke)" opacity="0.62" />
          <path d="M 76 118 C 114 82 174 68 230 88" fill="none" stroke="url(#art-artists-gold-rim)" strokeWidth="2.4" strokeLinecap="round" opacity="0.68" />
          <path d="M 48 194 C 86 146 148 118 216 126" fill="none" stroke="#FFF3C4" strokeWidth="1.35" strokeLinecap="round" opacity="0.54" />
          <path d="M 262 176 C 234 218 178 248 110 250" fill="none" stroke="url(#art-artists-gold-rim)" strokeWidth="2.1" strokeLinecap="round" opacity="0.52" />
          <path d="M 62 252 C 112 266 184 268 258 240" fill="none" stroke="#E8C15A" strokeWidth="1.2" strokeLinecap="round" opacity="0.46" />
        </g>

        <g fill="none" stroke="url(#art-artists-gold-antique)">
          <path d="M 28 364 L 28 144 C 28 66 86 24 160 12 C 234 24 292 66 292 144 L 292 364" strokeWidth="1.15" strokeOpacity="0.68" />
          <path d="M 36 352 L 36 146 C 36 74 90 34 160 22 C 230 34 284 74 284 146 L 284 352" strokeWidth="0.6" strokeOpacity="0.46" />
          <circle cx="166" cy="146" r="68" stroke="url(#art-artists-gold-foil)" strokeWidth="0.85" strokeOpacity="0.42" strokeDasharray="18 5 3 5" />
          <circle cx="166" cy="146" r="56" stroke="#E8C15A" strokeWidth="0.55" strokeOpacity="0.32" />
        </g>

        <g fill="url(#art-artists-gold-foil)" opacity="0.86">
          <path d="M 160 4 L 164 14 L 160 22 L 156 14 Z" />
          <path d="M 160 12 C 151 10 144 16 141 24 C 148 21 154 20 160 24 C 166 20 172 21 179 24 C 176 16 169 10 160 12 Z" opacity="0.78" />
        </g>

        <g fill="none" stroke="url(#art-artists-gold-foil)" strokeLinecap="round" opacity="0.76">
          <path d="M 16 68 L 16 18 L 68 18" strokeWidth="1.2" />
          <path d="M 22 58 C 22 34 34 22 58 22" strokeWidth="0.9" />
          <path d="M 16 42 C 26 40 34 32 36 22 C 30 28 28 36 38 38 C 46 40 50 32 46 26" strokeWidth="0.85" />
          <circle cx="24" cy="24" r="2" fill="#FFF3C4" stroke="none" />
          <path d="M 304 68 L 304 18 L 252 18" strokeWidth="1.2" />
          <path d="M 298 58 C 298 34 286 22 262 22" strokeWidth="0.9" />
          <path d="M 304 42 C 294 40 286 32 284 22 C 290 28 292 36 282 38 C 274 40 270 32 274 26" strokeWidth="0.85" />
          <circle cx="296" cy="24" r="2" fill="#FFF3C4" stroke="none" />
        </g>

        <g>
          <circle cx="114" cy="158" r="46" fill="url(#art-artists-mic-aura)" />
          <g className="art-artists-mic-waves" fill="none" stroke="url(#art-artists-gold-rim)" strokeLinecap="round">
            <path d="M 96 136 C 84 148 84 168 96 180" strokeWidth="1.15" strokeOpacity="0.68" />
            <path d="M 88 128 C 72 146 72 170 88 188" strokeWidth="0.85" strokeOpacity="0.44" />
            <path d="M 131 138 C 142 150 142 166 131 178" strokeWidth="1.25" strokeOpacity="0.78" />
            <path d="M 139 130 C 154 147 154 169 139 186" strokeWidth="0.85" strokeOpacity="0.48" />
          </g>
          <path d="M 112 192 L 116 192 L 118 318 L 110 318 Z" fill="url(#art-artists-gold-antique)" opacity="0.88" />
          <line x1="113" y1="194" x2="113" y2="306" stroke="#FFF3C4" strokeWidth="0.75" strokeOpacity="0.65" />
          <path d="M 98 158 C 98 176 105 186 114 186 C 123 186 130 176 130 158" fill="none" stroke="url(#art-artists-gold-foil)" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="109" y="185" width="10" height="7" rx="2" fill="url(#art-artists-gold-foil)" />
          <rect x="103" y="137" width="22" height="42" rx="11" fill="#161007" stroke="url(#art-artists-gold-foil)" strokeWidth="1.8" />
          <line x1="114" y1="138" x2="114" y2="178" stroke="url(#art-artists-gold-rim)" strokeWidth="1.5" />
          <g stroke="url(#art-artists-gold-foil)" strokeWidth="1.15" strokeLinecap="round">
            <line x1="105.5" y1="145" x2="122.5" y2="145" />
            <line x1="104.5" y1="150" x2="123.5" y2="150" />
            <line x1="104.5" y1="155" x2="123.5" y2="155" />
            <line x1="104.5" y1="160" x2="123.5" y2="160" />
            <line x1="104.5" y1="165" x2="123.5" y2="165" />
            <line x1="105.5" y1="170" x2="122.5" y2="170" />
          </g>
          <path d="M 108 141 C 111 139 116 139 119 141" fill="none" stroke="#FFF3C4" strokeWidth="1.3" strokeLinecap="round" filter="url(#art-artists-glow)" />
        </g>

        <g>
          <path
            d="M 184 96 C 199 95 212 104 216 118 C 220 130 218 144 212 154 C 210 158 212 166 218 172 C 236 184 252 204 260 236 C 268 268 272 302 276 340 L 124 340 C 126 306 130 274 138 244 C 141 232 134 222 126 214 C 121 209 124 202 130 202 C 138 202 146 208 152 214 C 155 204 162 192 170 184 C 172 176 171 168 166 164 C 161 160 154 159 152 154 C 150 150 154 147 157 145 C 153 142 151 138 154 134 C 151 131 151 127 156 123 C 159 120 160 116 162 110 C 166 101 174 96 184 96 Z"
            fill="url(#art-artists-silhouette-fill)"
          />
          <path d="M 164 176 C 178 192 206 196 226 184 C 244 208 256 248 264 304 L 146 304 C 150 256 156 212 164 176 Z" fill="#140E06" opacity="0.82" />
          <path d="M 142 224 C 136 216 128 208 122 203 C 118 200 120 195 125 196 C 130 197 136 202 141 207 C 139 201 137 194 140 192 C 143 190 146 196 148 203 C 151 198 154 196 156 199 C 158 202 155 212 154 220 Z" fill="#1A1208" />
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M 183 97 C 173 97 166 102 162 111 C 160 116 159 120 155 124 C 151 127 151 131 155 134 C 152 138 153 142 157 145 C 154 147 151 150 153 154 C 156 159 162 160 167 165 C 171 170 171 177 168 184" stroke="url(#art-artists-gold-foil)" strokeWidth="2.4" filter="url(#art-artists-glow)" />
            <path d="M 164 111 C 161 118 159 122 155 125 C 152 128 153 131 156 134" stroke="#FFF3C4" strokeWidth="1.2" />
            <path d="M 185 96 C 200 96 212 105 216 120 C 219 130 218 142 213 151" stroke="url(#art-artists-gold-rim)" strokeWidth="1.5" strokeOpacity="0.82" />
            <path d="M 176 104 C 192 102 204 110 209 124 C 212 133 210 144 205 152" stroke="#E8C15A" strokeWidth="0.95" strokeOpacity="0.58" />
            <path d="M 167 177 C 180 192 206 196 226 184" stroke="url(#art-artists-gold-foil)" strokeWidth="1.9" strokeOpacity="0.86" />
            <path d="M 218 173 C 236 186 250 206 258 238 C 263 258 266 280 269 306" stroke="url(#art-artists-gold-rim)" strokeWidth="1.6" strokeOpacity="0.72" />
            <path d="M 166 192 C 160 218 156 248 152 288" stroke="url(#art-artists-gold-antique)" strokeWidth="1.2" strokeOpacity="0.62" />
            <path d="M 122 202 C 120 198 122 195 126 196 C 131 198 136 202 140 207 C 139 200 138 194 141 192" stroke="#FFF3C4" strokeWidth="1.35" strokeOpacity="0.88" />
          </g>
        </g>

        <g className="art-artists-embers">
          <g filter="url(#art-artists-glow)">
            <path d="M 86 92 L 88 98 L 94 100 L 88 102 L 86 108 L 84 102 L 78 100 L 84 98 Z" fill="#FFF3C4" opacity="0.9" />
            <path d="M 238 112 L 239.5 116.5 L 244 118 L 239.5 119.5 L 238 124 L 236.5 119.5 L 232 118 L 236.5 116.5 Z" fill="#FFF3C4" opacity="0.84" />
            <path d="M 148 70 L 149.2 73.8 L 153 75 L 149.2 76.2 L 148 80 L 146.8 76.2 L 143 75 L 146.8 73.8 Z" fill="#E8C15A" opacity="0.8" />
            <path d="M 74 206 L 75.2 209.5 L 78.5 210.5 L 75.2 211.5 L 74 215 L 72.8 211.5 L 69.5 210.5 L 72.8 209.5 Z" fill="#FFF3C4" opacity="0.74" />
          </g>
          <circle cx="102" cy="78" r="1.5" fill="#FFF3C4" opacity="0.86" />
          <circle cx="128" cy="108" r="1.2" fill="#E8C15A" opacity="0.8" />
          <circle cx="198" cy="74" r="1.6" fill="#FFF3C4" opacity="0.82" />
          <circle cx="222" cy="96" r="1.1" fill="#E8C15A" opacity="0.76" />
          <circle cx="254" cy="154" r="1.4" fill="#FFF3C4" opacity="0.72" />
        </g>

        <rect x="0" y="235" width="320" height="185" fill="url(#art-artists-bottom-fade)" />
        <line x1="56" y1="302" x2="264" y2="302" stroke="url(#art-artists-gold-foil)" strokeWidth="0.7" opacity="0.38" />
        <rect width="320" height="420" fill="url(#art-artists-vignette)" />
      </svg>
    );
  },
);

ArtistsCardArt.displayName = 'ArtistsCardArt';
export default ArtistsCardArt;

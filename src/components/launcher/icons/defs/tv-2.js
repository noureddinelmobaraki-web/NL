window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['tv-2'] = {
  name: 'tv-2',
  purpose: 'Nostalgia (Main World)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-tv-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-tv2-frame">
    <path d="M7 21h10"/>
    <rect width="20" height="14" x="2" y="3" rx="2"/>
  </g>
  <line class="nl-tv2-scan" x1="5" y1="6" x2="19" y2="6" stroke-width="1.5"/>
  <circle class="nl-tv2-led" cx="18.2" cy="14" r="0.85" fill="currentColor" stroke="none"/>
</svg>`,
  css: `
.nl-icon-tv-2 .nl-tv2-scan {
  transform-box: view-box;
  animation: nl-tv2-scan-idle 3.2s linear infinite;
}
.nl-icon-tv-2 .nl-tv2-led {
  transform-box: fill-box;
  transform-origin: center;
  animation: nl-tv2-led-idle 2.4s ease-in-out infinite;
}
.nl-icon-tv-2 .nl-tv2-frame {
  transform-box: view-box;
  transform-origin: 12px 10px;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv-2 .nl-tv2-scan {
  animation: nl-tv2-scan-hover 0.95s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv-2 .nl-tv2-led {
  animation: nl-tv2-led-hover 0.65s steps(2, end) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv-2 .nl-tv2-frame {
  animation: nl-tv2-flicker-hover 1.1s ease-in-out infinite;
}
@keyframes nl-tv2-scan-idle {
  0% { opacity: 0; transform: translateY(0); }
  18% { opacity: 0.55; }
  80% { opacity: 0.48; }
  100% { opacity: 0; transform: translateY(8.2px); }
}
@keyframes nl-tv2-scan-hover {
  0% { opacity: 0; transform: translateY(0); }
  15% { opacity: 0.95; }
  50% { opacity: 0.65; }
  85% { opacity: 0.92; }
  100% { opacity: 0; transform: translateY(8.5px); }
}
@keyframes nl-tv2-led-idle {
  0%, 100% { opacity: 0.35; transform: scale(0.9); }
  50% { opacity: 1; transform: scale(1.15); }
}
@keyframes nl-tv2-led-hover {
  0%, 100% { opacity: 0.25; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.4); }
}
@keyframes nl-tv2-flicker-hover {
  0%, 42%, 48%, 74%, 80%, 100% { opacity: 1; }
  45%, 77% { opacity: 0.72; }
}
`
};

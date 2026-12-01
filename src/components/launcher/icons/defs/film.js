window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['film'] = {
  name: 'film',
  purpose: 'Vid Edit (Video Editor)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-film" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect width="18" height="18" x="3" y="3" rx="2"/>
  <path d="M7 3v18"/>
  <path d="M17 3v18"/>
  <path d="M7 12h10" stroke-width="1.5" opacity="0.55"/>
  <line class="nl-flm-sprock" x1="5" y1="4.5" x2="5" y2="19.5" stroke-width="2" stroke-dasharray="0.4 3.6"/>
  <line class="nl-flm-sprock" x1="19" y1="4.5" x2="19" y2="19.5" stroke-width="2" stroke-dasharray="0.4 3.6"/>
  <line class="nl-flm-playhead" x1="9.2" y1="6.5" x2="9.2" y2="17.5" stroke-width="1.7"/>
</svg>`,
  css: `
.nl-icon-film .nl-flm-sprock {
  animation: nl-flm-scroll 2.2s linear infinite;
}
.nl-icon-film .nl-flm-playhead {
  transform-box: view-box;
  animation: nl-flm-scrub-idle 3.4s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-film .nl-flm-sprock {
  animation: nl-flm-scroll 0.85s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-film .nl-flm-playhead {
  animation: nl-flm-scrub-hover 1.2s ease-in-out infinite;
}
@keyframes nl-flm-scroll {
  from { stroke-dashoffset: 0; }
  to { stroke-dashoffset: 8; }
}
@keyframes nl-flm-scrub-idle {
  0%, 100% { transform: translateX(0); opacity: 0.72; }
  50% { transform: translateX(5.6px); opacity: 1; }
}
@keyframes nl-flm-scrub-hover {
  0%, 100% { transform: translateX(-0.3px); opacity: 0.85; }
  50% { transform: translateX(6px); opacity: 1; }
}
`
};

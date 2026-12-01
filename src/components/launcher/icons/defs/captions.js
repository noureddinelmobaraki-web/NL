window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['captions'] = {
  name: 'captions',
  purpose: 'Sub (AI Subtitles)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-captions" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect width="18" height="14" x="3" y="5" rx="2" ry="2"/>
  <path class="nl-cap-line nl-cap-l1" d="M7 11.5h4.5" pathLength="10"/>
  <path class="nl-cap-line nl-cap-l2" d="M14.5 11.5H17" pathLength="10"/>
  <path class="nl-cap-line nl-cap-l3" d="M7 15.2h10" pathLength="10"/>
</svg>`,
  css: `
.nl-icon-captions .nl-cap-line {
  stroke-dasharray: 10;
  stroke-dashoffset: 0;
}
.nl-icon-captions .nl-cap-l1 {
  animation: nl-cap-type-1 3.4s ease-in-out infinite;
}
.nl-icon-captions .nl-cap-l2 {
  animation: nl-cap-type-2 3.4s ease-in-out infinite;
}
.nl-icon-captions .nl-cap-l3 {
  animation: nl-cap-type-3 3.4s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-captions .nl-cap-l1 {
  animation: nl-cap-type-1 1.25s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-captions .nl-cap-l2 {
  animation: nl-cap-type-2 1.25s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-captions .nl-cap-l3 {
  animation: nl-cap-type-3 1.25s linear infinite;
}
@keyframes nl-cap-type-1 {
  0%, 8% { stroke-dashoffset: 10; opacity: 0.25; }
  26%, 78% { stroke-dashoffset: 0; opacity: 1; }
  92%, 100% { stroke-dashoffset: 10; opacity: 0.25; }
}
@keyframes nl-cap-type-2 {
  0%, 24% { stroke-dashoffset: 10; opacity: 0.25; }
  42%, 80% { stroke-dashoffset: 0; opacity: 1; }
  94%, 100% { stroke-dashoffset: 10; opacity: 0.25; }
}
@keyframes nl-cap-type-3 {
  0%, 40% { stroke-dashoffset: 10; opacity: 0.25; }
  66%, 84% { stroke-dashoffset: 0; opacity: 1; }
  96%, 100% { stroke-dashoffset: 10; opacity: 0.25; }
}
`
};

window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['cassette-tape'] = {
  name: 'cassette-tape',
  purpose: 'Retro',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-cassette-tape" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect width="20" height="16" x="2" y="4" rx="2"/>
  <path d="M8 14.2h8" stroke-width="1.5"/>
  <path d="m6 20 .7-2.9A1.4 1.4 0 0 1 8.1 16h7.8a1.4 1.4 0 0 1 1.4 1.1L18 20"/>
  <g class="nl-cas-reel-l">
    <circle cx="8" cy="12" r="2.2"/>
    <path d="M8 9.9v1.5M6.2 13l1.3-.75M9.8 13l-1.3-.75" stroke-width="1.3"/>
  </g>
  <g class="nl-cas-reel-r">
    <circle cx="16" cy="12" r="2.2"/>
    <path d="M16 9.9v1.5M14.2 13l1.3-.75M17.8 13l-1.3-.75" stroke-width="1.3"/>
  </g>
</svg>`,
  css: `
.nl-icon-cassette-tape .nl-cas-reel-l {
  transform-box: view-box;
  transform-origin: 8px 12px;
  animation: nl-cas-spin 3.8s linear infinite;
}
.nl-icon-cassette-tape .nl-cas-reel-r {
  transform-box: view-box;
  transform-origin: 16px 12px;
  animation: nl-cas-spin 3.8s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-cassette-tape .nl-cas-reel-l {
  animation: nl-cas-spin 0.85s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-cassette-tape .nl-cas-reel-r {
  animation: nl-cas-spin 0.85s linear infinite;
}
@keyframes nl-cas-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
`
};

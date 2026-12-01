window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['disc-3'] = {
  name: 'disc-3',
  purpose: 'Sharat / OG Albums',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-disc-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <circle cx="12" cy="12" r="10"/>
  <g class="nl-d3-rotor">
    <path class="nl-d3-groove" d="M6 12c0-1.7.7-3.2 1.8-4.2"/>
    <path class="nl-d3-groove" d="M18 12c0 1.7-.7 3.2-1.8 4.2"/>
    <path class="nl-d3-sheen" d="M12 5.4a6.6 6.6 0 0 1 4.6 1.9" stroke-width="1.5"/>
  </g>
  <circle class="nl-d3-hub" cx="12" cy="12" r="2.1"/>
</svg>`,
  css: `
.nl-icon-disc-3 .nl-d3-rotor {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-d3-spin 5.4s linear infinite;
}
.nl-icon-disc-3 .nl-d3-sheen {
  opacity: 0.55;
  animation: nl-d3-shimmer-idle 2.7s ease-in-out infinite;
}
.nl-icon-disc-3 .nl-d3-hub {
  transform-box: view-box;
  transform-origin: 12px 12px;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-disc-3 .nl-d3-rotor {
  animation: nl-d3-spin 1.35s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-disc-3 .nl-d3-sheen {
  animation: nl-d3-shimmer-hover 0.75s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-disc-3 .nl-d3-hub {
  animation: nl-d3-hub-hover 0.9s ease-in-out infinite;
}
@keyframes nl-d3-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
@keyframes nl-d3-shimmer-idle {
  0%, 100% { opacity: 0.42; }
  50% { opacity: 0.85; }
}
@keyframes nl-d3-shimmer-hover {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
}
@keyframes nl-d3-hub-hover {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.2); }
}
`
};

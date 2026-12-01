window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['arrow-left-right'] = {
  name: 'arrow-left-right',
  purpose: 'Converter',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-arrow-left-right" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-alr-top">
    <path d="M4 7h15"/>
    <path d="m15 3 4 4-4 4"/>
  </g>
  <g class="nl-alr-bot">
    <path d="M20 17H5"/>
    <path d="m9 13-4 4 4 4"/>
  </g>
</svg>`,
  css: `
.nl-icon-arrow-left-right .nl-alr-top {
  transform-box: view-box;
  animation: nl-alr-right-idle 2.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
.nl-icon-arrow-left-right .nl-alr-bot {
  transform-box: view-box;
  animation: nl-alr-left-idle 2.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-arrow-left-right .nl-alr-top {
  animation: nl-alr-right-hover 0.95s cubic-bezier(0.32, 0, 0.18, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-arrow-left-right .nl-alr-bot {
  animation: nl-alr-left-hover 0.95s cubic-bezier(0.32, 0, 0.18, 1) infinite;
}
@keyframes nl-alr-right-idle {
  0%, 100% { transform: translateX(-0.7px); }
  50% { transform: translateX(1.3px); }
}
@keyframes nl-alr-left-idle {
  0%, 100% { transform: translateX(0.7px); }
  50% { transform: translateX(-1.3px); }
}
@keyframes nl-alr-right-hover {
  0%, 100% { transform: translateX(-1.4px); }
  45% { transform: translateX(2.6px); }
  72% { transform: translateX(0.2px); }
}
@keyframes nl-alr-left-hover {
  0%, 100% { transform: translateX(1.4px); }
  45% { transform: translateX(-2.6px); }
  72% { transform: translateX(-0.2px); }
}
`
};

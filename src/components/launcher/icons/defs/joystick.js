window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['joystick'] = {
  name: 'joystick',
  purpose: 'Games (Sub-slice)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-joystick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-joy-stick">
    <path d="M12 15V9"/>
    <circle cx="12" cy="6" r="3"/>
  </g>
  <path d="M21 17a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2Z"/>
  <path class="nl-joy-fire" d="M6 15v-2"/>
  <circle class="nl-joy-led" cx="17.5" cy="18" r="0.85" fill="currentColor" stroke="none"/>
</svg>`,
  css: `
.nl-icon-joystick .nl-joy-stick {
  transform-box: view-box;
  transform-origin: 12px 15px;
  animation: nl-joy-pivot-idle 3.2s cubic-bezier(0.4, 0, 0.25, 1) infinite;
}
.nl-icon-joystick .nl-joy-fire {
  transform-box: view-box;
  transform-origin: 6px 15px;
  animation: nl-joy-fire-idle 2.4s ease-in-out infinite;
}
.nl-icon-joystick .nl-joy-led {
  transform-box: fill-box;
  transform-origin: center;
  animation: nl-joy-led-idle 2.4s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-joystick .nl-joy-stick {
  animation: nl-joy-pivot-hover 0.95s cubic-bezier(0.32, 0, 0.18, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-joystick .nl-joy-fire {
  animation: nl-joy-fire-hover 0.52s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-joystick .nl-joy-led {
  animation: nl-joy-led-hover 0.52s ease-in-out infinite;
}
@keyframes nl-joy-pivot-idle {
  0%, 100% { transform: rotate(0deg); }
  28% { transform: rotate(-13deg); }
  50% { transform: rotate(0deg); }
  78% { transform: rotate(13deg); }
}
@keyframes nl-joy-pivot-hover {
  0%, 100% { transform: rotate(0deg); }
  18% { transform: rotate(-24deg); }
  42% { transform: rotate(24deg); }
  65% { transform: rotate(-18deg); }
  84% { transform: rotate(16deg); }
}
@keyframes nl-joy-fire-idle {
  0%, 70%, 100% { transform: translateY(0); }
  82% { transform: translateY(1.1px); }
}
@keyframes nl-joy-fire-hover {
  0%, 100% { transform: translateY(0); }
  45% { transform: translateY(1.8px); }
}
@keyframes nl-joy-led-idle {
  0%, 100% { opacity: 0.45; transform: scale(0.95); }
  82% { opacity: 1; transform: scale(1.28); }
}
@keyframes nl-joy-led-hover {
  0%, 100% { opacity: 0.4; transform: scale(0.9); }
  45% { opacity: 1; transform: scale(1.55); }
}
`
};

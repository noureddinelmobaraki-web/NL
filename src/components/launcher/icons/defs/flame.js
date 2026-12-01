window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['flame'] = {
  name: 'flame',
  purpose: 'Anime',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-flame" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path class="nl-flm-outer" d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>
  <path class="nl-flm-inner" d="M12 21c-1.9 0-3-1.3-3-2.8 0-1.4 1.1-2.6 2.7-4.2 1.1 1.3 2.3 2.7 2.3 4.2 0 1.5-.8 2.8-2 2.8z" stroke-width="1.5"/>
  <circle class="nl-flm-spark" cx="13.5" cy="4.8" r="0.9" fill="currentColor" stroke="none"/>
</svg>`,
  css: `
.nl-icon-flame .nl-flm-outer {
  transform-box: view-box;
  transform-origin: 12px 21px;
  animation: nl-flm-outer-idle 2.4s ease-in-out infinite;
}
.nl-icon-flame .nl-flm-inner {
  transform-box: view-box;
  transform-origin: 12px 21px;
  animation: nl-flm-inner-idle 1.9s ease-in-out infinite;
}
.nl-icon-flame .nl-flm-spark {
  opacity: 0;
  transform-box: fill-box;
  transform-origin: center;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-flame .nl-flm-outer {
  animation: nl-flm-outer-hover 0.85s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-flame .nl-flm-inner {
  animation: nl-flm-inner-hover 0.68s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-flame .nl-flm-spark {
  animation: nl-flm-spark-hover 0.95s ease-out infinite;
}
@keyframes nl-flm-outer-idle {
  0%, 100% { transform: scale(1, 0.98) skewX(-1.5deg); }
  50% { transform: scale(0.98, 1.05) skewX(2deg); }
}
@keyframes nl-flm-inner-idle {
  0%, 100% { transform: scale(0.96, 0.94) skewX(2.5deg); opacity: 0.72; }
  50% { transform: scale(1.04, 1.1) skewX(-2.5deg); opacity: 1; }
}
@keyframes nl-flm-outer-hover {
  0%, 100% { transform: scale(0.97, 1.02) skewX(-3.5deg); }
  35% { transform: scale(1.04, 1.14) skewX(3.5deg); }
  70% { transform: scale(0.95, 1.08) skewX(-2.5deg); }
}
@keyframes nl-flm-inner-hover {
  0%, 100% { transform: scale(0.92, 1.0) skewX(4.5deg); opacity: 0.82; }
  50% { transform: scale(1.12, 1.24) skewX(-4.5deg); opacity: 1; }
}
@keyframes nl-flm-spark-hover {
  0% { opacity: 0; transform: translate(0, 2px) scale(0.5); }
  35% { opacity: 1; transform: translate(-1.2px, -1.2px) scale(1.15); }
  100% { opacity: 0; transform: translate(1px, -4px) scale(0.4); }
}
`
};

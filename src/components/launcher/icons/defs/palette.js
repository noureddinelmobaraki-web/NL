window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['palette'] = {
  name: 'palette',
  purpose: 'Art / Photos & Museums',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-palette" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-pal-board">
    <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/>
    <circle class="nl-pal-dot nl-pal-d1" cx="6.5" cy="12.5" r="0.9" fill="currentColor" stroke="none"/>
    <circle class="nl-pal-dot nl-pal-d2" cx="8.5" cy="7.5" r="0.9" fill="currentColor" stroke="none"/>
    <circle class="nl-pal-dot nl-pal-d3" cx="13.5" cy="6.5" r="0.9" fill="currentColor" stroke="none"/>
    <circle class="nl-pal-dot nl-pal-d4" cx="17.5" cy="10.5" r="0.9" fill="currentColor" stroke="none"/>
  </g>
</svg>`,
  css: `
.nl-icon-palette .nl-pal-board {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-pal-tilt-idle 4s ease-in-out infinite;
}
.nl-icon-palette .nl-pal-dot {
  transform-box: fill-box;
  transform-origin: center;
  animation: nl-pal-dot-idle 2.8s ease-in-out infinite;
}
.nl-icon-palette .nl-pal-d1 { animation-delay: 0s; }
.nl-icon-palette .nl-pal-d2 { animation-delay: 0.45s; }
.nl-icon-palette .nl-pal-d3 { animation-delay: 0.9s; }
.nl-icon-palette .nl-pal-d4 { animation-delay: 1.35s; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-palette .nl-pal-board {
  animation: nl-pal-tilt-hover 1.5s cubic-bezier(0.36, 0, 0.24, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-palette .nl-pal-dot {
  animation: nl-pal-dot-hover 1.1s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-palette .nl-pal-d1 { animation-delay: 0s; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-palette .nl-pal-d2 { animation-delay: 0.2s; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-palette .nl-pal-d3 { animation-delay: 0.4s; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-palette .nl-pal-d4 { animation-delay: 0.6s; }
@keyframes nl-pal-tilt-idle {
  0%, 100% { transform: rotate(-4deg); }
  50% { transform: rotate(5deg); }
}
@keyframes nl-pal-tilt-hover {
  0%, 100% { transform: rotate(-11deg) scale(1); }
  50% { transform: rotate(12deg) scale(1.05); }
}
@keyframes nl-pal-dot-idle {
  0%, 60%, 100% { transform: scale(1); opacity: 0.78; }
  25% { transform: scale(1.42); opacity: 1; }
}
@keyframes nl-pal-dot-hover {
  0%, 60%, 100% { transform: scale(1); opacity: 0.75; }
  25% { transform: scale(1.85); opacity: 1; }
}
`
};

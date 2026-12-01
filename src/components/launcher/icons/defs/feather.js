window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['feather'] = {
  name: 'feather',
  purpose: 'Poetry',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-feather" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-fth-quill">
    <path d="M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z"/>
    <path d="M16 8 4 20"/>
    <path d="M17.5 15H9"/>
  </g>
  <path class="nl-fth-ink" d="M3.5 21.2c3.2-1.2 6.2.8 9.6-.5 2.4-.9 4.2-.8 6.4.3" stroke-width="1.5" pathLength="20"/>
</svg>`,
  css: `
.nl-icon-feather .nl-fth-quill {
  transform-box: view-box;
  transform-origin: 5px 19px;
  animation: nl-fth-write-idle 3.6s ease-in-out infinite;
}
.nl-icon-feather .nl-fth-ink {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
  animation: nl-fth-ink-idle 3.6s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-feather .nl-fth-quill {
  animation: nl-fth-write-hover 1.35s cubic-bezier(0.36, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-feather .nl-fth-ink {
  animation: nl-fth-ink-hover 1.35s ease-in-out infinite;
}
@keyframes nl-fth-write-idle {
  0%, 100% { transform: rotate(0deg) translateX(0); }
  30% { transform: rotate(7deg) translateX(0.6px); }
  62% { transform: rotate(-5deg) translateX(-0.3px); }
}
@keyframes nl-fth-write-hover {
  0%, 100% { transform: rotate(-6deg) translate(0, 0); }
  25% { transform: rotate(12deg) translate(1.2px, -0.5px); }
  55% { transform: rotate(-10deg) translate(2.1px, 0.3px); }
  80% { transform: rotate(6deg) translate(0.6px, -0.3px); }
}
@keyframes nl-fth-ink-idle {
  0%, 15% { stroke-dashoffset: 20; opacity: 0; }
  52%, 74% { stroke-dashoffset: 0; opacity: 0.65; }
  100% { stroke-dashoffset: -20; opacity: 0; }
}
@keyframes nl-fth-ink-hover {
  0% { stroke-dashoffset: 20; opacity: 0.2; }
  48%, 70% { stroke-dashoffset: 0; opacity: 0.96; }
  100% { stroke-dashoffset: -20; opacity: 0; }
}
`
};

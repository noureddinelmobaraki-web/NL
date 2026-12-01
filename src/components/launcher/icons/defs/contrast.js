window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['contrast'] = {
  name: 'contrast',
  purpose: 'Noir B&W',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-contrast" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-ctr-shell">
    <circle cx="12" cy="12" r="10"/>
    <path class="nl-ctr-half" d="M12 18a6 6 0 0 0 0-12v12z" fill="currentColor" stroke="none"/>
    <path class="nl-ctr-half" d="M12 2a10 10 0 0 1 0 20V2z" fill="currentColor" fill-opacity="0.22" stroke="none"/>
    <line class="nl-ctr-half" x1="12" y1="2.5" x2="12" y2="21.5" stroke-width="1.6"/>
  </g>
</svg>`,
  css: `
.nl-icon-contrast .nl-ctr-shell {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-ctr-idle 6.5s cubic-bezier(0.42, 0, 0.25, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-contrast .nl-ctr-shell {
  animation: nl-ctr-hover 1.5s cubic-bezier(0.24, 0.9, 0.26, 1) infinite;
}
@keyframes nl-ctr-idle {
  0%, 100% { transform: rotate(0deg) scale(1); }
  50% { transform: rotate(180deg) scale(1.02); }
}
@keyframes nl-ctr-hover {
  0%, 12% { transform: rotate(0deg) scale(1); }
  42%, 58% { transform: rotate(180deg) scale(1.09); }
  88%, 100% { transform: rotate(360deg) scale(1); }
}
`
};

window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['wrench'] = {
  name: 'wrench',
  purpose: 'Browser Tools (Main World)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-wrench" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-wr-tool">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
  </g>
  <g class="nl-wr-bolt" stroke-width="1.5">
    <path d="M19.5 2.5 21 1.5"/>
    <path d="M21.5 5.5 22.8 5"/>
  </g>
</svg>`,
  css: `
.nl-icon-wrench .nl-wr-tool {
  transform-box: view-box;
  transform-origin: 18px 6px;
  animation: nl-wr-turn-idle 3.4s cubic-bezier(0.45, 0, 0.25, 1) infinite;
}
.nl-icon-wrench .nl-wr-bolt {
  opacity: 0;
  transform-box: view-box;
  transform-origin: 18px 6px;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-wrench .nl-wr-tool {
  animation: nl-wr-turn-hover 1.35s cubic-bezier(0.32, 0, 0.18, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-wrench .nl-wr-bolt {
  animation: nl-wr-bolt-hover 1.35s ease-out infinite;
}
@keyframes nl-wr-turn-idle {
  0%, 100% { transform: rotate(0deg); }
  22% { transform: rotate(-13deg); }
  36% { transform: rotate(4deg); }
  52% { transform: rotate(0deg); }
}
@keyframes nl-wr-turn-hover {
  0%, 100% { transform: rotate(0deg); }
  16% { transform: rotate(-24deg); }
  28% { transform: rotate(7deg); }
  40% { transform: rotate(-18deg); }
  54% { transform: rotate(9deg); }
  68% { transform: rotate(0deg); }
}
@keyframes nl-wr-bolt-hover {
  0%, 22%, 44%, 72%, 100% { opacity: 0; transform: scale(0.7); }
  28%, 55% { opacity: 0.92; transform: scale(1.1); }
}
`
};

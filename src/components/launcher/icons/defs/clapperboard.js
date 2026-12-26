window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['clapperboard'] = {
  name: 'clapperboard',
  purpose: 'Watch (Main Cinema World)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-clapperboard" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-clap-body">
    <path d="M4 11h16v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8Z"/>
    <path d="M8 15.5h5" stroke-width="1.6" opacity="0.65"/>
  </g>
  <g class="nl-clap-arm">
    <path d="M4 11V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4H4Z"/>
    <path d="M7.5 5 9.5 11"/>
    <path d="M12.5 5 14.5 11"/>
    <path d="M17.2 5.2 19 10.6"/>
  </g>
  <g class="nl-clap-spark" stroke-width="1.5">
    <path d="M19.8 8.2 21.8 6.8"/>
    <path d="M20.4 11 22.3 11"/>
  </g>
</svg>`,
  css: `
.nl-icon-clapperboard .nl-clap-arm {
  transform-box: view-box;
  transform-origin: 4px 11px;
  animation: nl-clapper-arm-idle 3.4s cubic-bezier(0.38, 0, 0.24, 1) infinite;
}
.nl-icon-clapperboard .nl-clap-body {
  transform-box: view-box;
  transform-origin: 12px 16px;
  animation: nl-clapper-body-idle 3.4s ease-in-out infinite;
}
.nl-icon-clapperboard .nl-clap-spark {
  opacity: 0;
  transform-box: view-box;
  transform-origin: 20px 10px;
}
@media (hover: hover) and (pointer: fine) {
  :is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-clapperboard .nl-clap-arm {
    animation: nl-clapper-arm-hover 1.45s cubic-bezier(0.28, 0, 0.18, 1) infinite;
  }
  :is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-clapperboard .nl-clap-body {
    animation: nl-clapper-body-hover 1.45s ease-out infinite;
  }
  :is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-clapperboard .nl-clap-spark {
    animation: nl-clapper-spark-hover 1.45s ease-out infinite;
  }
}
@keyframes nl-clapper-arm-idle {
  0%, 56%, 100% { transform: rotate(0deg); }
  20% { transform: rotate(-15deg); }
  36% { transform: rotate(-13deg); }
  46% { transform: rotate(1.5deg); }
  52% { transform: rotate(0deg); }
}
@keyframes nl-clapper-body-idle {
  0%, 44%, 100% { transform: translateY(0); }
  48% { transform: translateY(0.55px); }
}
@keyframes nl-clapper-arm-hover {
  0%, 100% { transform: rotate(0deg); }
  16% { transform: rotate(-27deg); }
  28% { transform: rotate(2deg); }
  36% { transform: rotate(0deg); }
  54% { transform: rotate(-22deg); }
  66% { transform: rotate(2deg); }
  74% { transform: rotate(0deg); }
}
@keyframes nl-clapper-body-hover {
  0%, 26%, 64%, 100% { transform: translateY(0) scaleY(1); }
  30%, 68% { transform: translateY(0.9px) scaleY(0.96); }
}
@keyframes nl-clapper-spark-hover {
  0%, 25%, 39%, 63%, 78%, 100% { opacity: 0; transform: scale(0.6); }
  29%, 67% { opacity: 0.95; transform: scale(1.1); }
}
`
};

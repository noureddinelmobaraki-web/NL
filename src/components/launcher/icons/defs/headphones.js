window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['headphones'] = {
  name: 'headphones',
  purpose: 'Listen / Audiobooks',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-headphones" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-hp-frame">
    <path d="M5 13.5v-1.5a7 7 0 0 1 14 0v1.5"/>
    <rect class="nl-hp-cup-l" x="4" y="13.5" width="3.6" height="6" rx="1.6"/>
    <rect class="nl-hp-cup-r" x="16.4" y="13.5" width="3.6" height="6" rx="1.6"/>
  </g>
  <path class="nl-hp-wave nl-hp-wave-l" d="M2.2 14.3a4 4 0 0 0 0 4.4" stroke-width="1.6"/>
  <path class="nl-hp-wave nl-hp-wave-r" d="M21.8 14.3a4 4 0 0 1 0 4.4" stroke-width="1.6"/>
</svg>`,
  css: `
.nl-icon-headphones .nl-hp-frame {
  transform-box: view-box;
  transform-origin: 12px 13px;
  animation: nl-hp-beat-idle 2.4s ease-in-out infinite;
}
.nl-icon-headphones .nl-hp-cup-l {
  transform-box: view-box;
  transform-origin: 5.8px 16.5px;
  animation: nl-hp-cup-idle 2.4s ease-in-out infinite;
}
.nl-icon-headphones .nl-hp-cup-r {
  transform-box: view-box;
  transform-origin: 18.2px 16.5px;
  animation: nl-hp-cup-idle 2.4s ease-in-out infinite;
}
.nl-icon-headphones .nl-hp-wave-l {
  transform-box: view-box;
  transform-origin: 4px 16.5px;
  animation: nl-hp-wave-l-idle 2.4s ease-out infinite;
}
.nl-icon-headphones .nl-hp-wave-r {
  transform-box: view-box;
  transform-origin: 20px 16.5px;
  animation: nl-hp-wave-r-idle 2.4s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-headphones .nl-hp-frame {
  animation: nl-hp-beat-hover 1.05s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-headphones .nl-hp-cup-l,
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-headphones .nl-hp-cup-r {
  animation: nl-hp-cup-hover 1.05s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-headphones .nl-hp-wave-l {
  animation: nl-hp-wave-l-hover 0.95s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-headphones .nl-hp-wave-r {
  animation: nl-hp-wave-r-hover 0.95s ease-out infinite;
}
@keyframes nl-hp-beat-idle {
  0%, 100% { transform: translateY(0) scale(1); }
  22% { transform: translateY(-0.55px) scale(1.025, 0.985); }
  45% { transform: translateY(0.25px) scale(0.99, 1.01); }
}
@keyframes nl-hp-cup-idle {
  0%, 100% { transform: scale(1); }
  22% { transform: scale(1.06, 1.04); }
}
@keyframes nl-hp-wave-l-idle {
  0%, 15% { opacity: 0; transform: translateX(0.6px) scale(0.78); }
  45% { opacity: 0.65; transform: translateX(-0.4px) scale(1); }
  100% { opacity: 0; transform: translateX(-1.3px) scale(1.16); }
}
@keyframes nl-hp-wave-r-idle {
  0%, 15% { opacity: 0; transform: translateX(-0.6px) scale(0.78); }
  45% { opacity: 0.65; transform: translateX(0.4px) scale(1); }
  100% { opacity: 0; transform: translateX(1.3px) scale(1.16); }
}
@keyframes nl-hp-beat-hover {
  0%, 100% { transform: translateY(0) scale(1); }
  18% { transform: translateY(-1.25px) scale(1.06, 0.95); }
  36% { transform: translateY(0.45px) scale(0.97, 1.03); }
  56% { transform: translateY(-0.85px) scale(1.04, 0.97); }
}
@keyframes nl-hp-cup-hover {
  0%, 100% { transform: scale(1); }
  20%, 58% { transform: scale(1.13, 1.08); }
}
@keyframes nl-hp-wave-l-hover {
  0% { opacity: 0; transform: translateX(0.8px) scale(0.75); }
  35% { opacity: 0.95; transform: translateX(-0.5px) scale(1.05); }
  100% { opacity: 0; transform: translateX(-1.9px) scale(1.26); }
}
@keyframes nl-hp-wave-r-hover {
  0% { opacity: 0; transform: translateX(-0.8px) scale(0.75); }
  35% { opacity: 0.95; transform: translateX(0.5px) scale(1.05); }
  100% { opacity: 0; transform: translateX(1.9px) scale(1.26); }
}
`
};

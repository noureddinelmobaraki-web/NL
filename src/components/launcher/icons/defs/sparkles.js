window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['sparkles'] = {
  name: 'sparkles',
  purpose: 'AI Tools (Main World)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-sparkles" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path class="nl-spk-main" d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>
  <g class="nl-spk-sat-1">
    <path d="M20 3v4"/>
    <path d="M22 5h-4"/>
  </g>
  <g class="nl-spk-sat-2">
    <path d="M4 17v2"/>
    <path d="M5 18H3"/>
  </g>
</svg>`,
  css: `
.nl-icon-sparkles .nl-spk-main {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-spk-main-idle 3.6s ease-in-out infinite;
}
.nl-icon-sparkles .nl-spk-sat-1 {
  transform-box: view-box;
  transform-origin: 20px 5px;
  animation: nl-spk-sat-idle 2.8s ease-in-out infinite;
}
.nl-icon-sparkles .nl-spk-sat-2 {
  transform-box: view-box;
  transform-origin: 4px 18px;
  animation: nl-spk-sat-idle 2.8s ease-in-out -1.4s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-sparkles .nl-spk-main {
  animation: nl-spk-main-hover 1.3s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-sparkles .nl-spk-sat-1 {
  animation: nl-spk-sat-hover 0.95s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-sparkles .nl-spk-sat-2 {
  animation: nl-spk-sat-hover 0.95s ease-in-out -0.48s infinite;
}
@keyframes nl-spk-main-idle {
  0%, 100% { transform: scale(0.95) rotate(-5deg); opacity: 0.9; }
  50% { transform: scale(1.04) rotate(5deg); opacity: 1; }
}
@keyframes nl-spk-sat-idle {
  0%, 100% { transform: scale(0.78) rotate(0deg); opacity: 0.45; }
  50% { transform: scale(1.12) rotate(18deg); opacity: 1; }
}
@keyframes nl-spk-main-hover {
  0%, 100% { transform: scale(0.92) rotate(-14deg); opacity: 0.9; }
  35% { transform: scale(1.13) rotate(14deg); opacity: 1; }
  70% { transform: scale(0.98) rotate(4deg); opacity: 0.96; }
}
@keyframes nl-spk-sat-hover {
  0%, 100% { transform: scale(0.55) rotate(-15deg); opacity: 0.25; }
  45% { transform: scale(1.42) rotate(45deg); opacity: 1; }
}
`
};

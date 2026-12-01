window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['monitor'] = {
  name: 'monitor',
  purpose: 'Windows XP',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-monitor" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect width="20" height="14" x="2" y="3" rx="2"/>
  <line x1="8" x2="16" y1="21" y2="21"/>
  <line x1="12" x2="12" y1="17" y2="21"/>
  <g class="nl-mon-win">
    <rect x="6.5" y="6.2" width="11" height="7.4" rx="1" stroke-width="1.5"/>
    <line x1="6.8" y1="8.6" x2="17.2" y2="8.6" stroke-width="1.3"/>
  </g>
</svg>`,
  css: `
.nl-icon-monitor .nl-mon-win {
  transform-box: view-box;
  transform-origin: 12px 10px;
  animation: nl-mon-win-idle 3.4s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-monitor .nl-mon-win {
  animation: nl-mon-boot-hover 1.15s cubic-bezier(0.26, 0.85, 0.3, 1) infinite;
}
@keyframes nl-mon-win-idle {
  0%, 100% { transform: translateY(0.35px) scale(0.96); opacity: 0.58; }
  50% { transform: translateY(-0.45px) scale(1); opacity: 0.94; }
}
@keyframes nl-mon-boot-hover {
  0% { transform: scale(0.62, 0.14); opacity: 0.25; }
  26% { transform: scale(1.06, 1.06); opacity: 1; }
  48% { transform: scale(0.98, 0.98); opacity: 0.92; }
  74% { transform: scale(1.03, 1.03); opacity: 1; }
  100% { transform: scale(0.96, 0.96); opacity: 0.78; }
}
`
};

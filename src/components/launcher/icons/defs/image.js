window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['image'] = {
  name: 'image',
  purpose: 'AI Images',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-image" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
  <circle class="nl-img-sun" cx="9" cy="9" r="1.8"/>
  <path class="nl-img-mtn" d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>
  <line class="nl-img-scan" x1="5.5" y1="12.5" x2="12.5" y2="5.5" stroke-width="1.5"/>
</svg>`,
  css: `
.nl-icon-image .nl-img-sun {
  transform-box: view-box;
  transform-origin: 9px 9px;
  animation: nl-img-sun-idle 3.6s ease-in-out infinite;
}
.nl-icon-image .nl-img-scan {
  transform-box: view-box;
  animation: nl-img-scan-idle 3.6s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-image .nl-img-sun {
  animation: nl-img-sun-hover 1.15s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-image .nl-img-scan {
  animation: nl-img-scan-hover 1.15s linear infinite;
}
@keyframes nl-img-sun-idle {
  0%, 100% { transform: translateY(0.4px) scale(0.92); opacity: 0.78; }
  50% { transform: translateY(-0.6px) scale(1.08); opacity: 1; }
}
@keyframes nl-img-sun-hover {
  0%, 100% { transform: translateY(0.5px) scale(0.88); opacity: 0.8; }
  50% { transform: translateY(-1px) scale(1.28); opacity: 1; }
}
@keyframes nl-img-scan-idle {
  0% { opacity: 0; transform: translate(0, 0); }
  20% { opacity: 0.52; }
  75% { opacity: 0.45; }
  100% { opacity: 0; transform: translate(6.2px, 6.2px); }
}
@keyframes nl-img-scan-hover {
  0% { opacity: 0; transform: translate(-0.4px, -0.4px); }
  18% { opacity: 0.95; }
  80% { opacity: 0.88; }
  100% { opacity: 0; transform: translate(6.8px, 6.8px); }
}
`
};

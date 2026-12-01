window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['pen-tool'] = {
  name: 'pen-tool',
  purpose: 'Design',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-pen-tool" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path class="nl-pen-curve" d="M3 20.5c3.2-1.4 5.2-4.8 9.2-3.2 2.4.9 4.8.4 6.8-1.6" stroke-width="1.5" pathLength="20"/>
  <g class="nl-pen-nib">
    <path d="M15.707 21.293a1 1 0 0 1-1.414 0l-1.586-1.586a1 1 0 0 1 0-1.414l5.586-5.586a1 1 0 0 1 1.414 0l1.586 1.586a1 1 0 0 1 0 1.414z"/>
    <path d="m18 13-1.375-6.874a1 1 0 0 0-.746-.776L3.235 2.028a1 1 0 0 0-1.207 1.207L5.35 15.879a1 1 0 0 0 .776.746L13 18"/>
    <path d="m2.3 2.3 7.286 7.286"/>
    <circle class="nl-pen-node" cx="11" cy="11" r="2"/>
  </g>
</svg>`,
  css: `
.nl-icon-pen-tool .nl-pen-nib {
  transform-box: view-box;
  transform-origin: 2.5px 2.5px;
  animation: nl-pen-draw-idle 3.6s ease-in-out infinite;
}
.nl-icon-pen-tool .nl-pen-node {
  transform-box: view-box;
  transform-origin: 11px 11px;
  animation: nl-pen-node-idle 3.6s ease-in-out infinite;
}
.nl-icon-pen-tool .nl-pen-curve {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
  animation: nl-pen-curve-idle 3.6s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-pen-tool .nl-pen-nib {
  animation: nl-pen-draw-hover 1.3s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-pen-tool .nl-pen-node {
  animation: nl-pen-node-hover 1.3s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-pen-tool .nl-pen-curve {
  animation: nl-pen-curve-hover 1.3s ease-in-out infinite;
}
@keyframes nl-pen-draw-idle {
  0%, 100% { transform: rotate(0deg) translate(0, 0); }
  50% { transform: rotate(-6deg) translate(0.5px, 0.4px); }
}
@keyframes nl-pen-draw-hover {
  0%, 100% { transform: rotate(2deg) translate(0, 0); }
  40% { transform: rotate(-13deg) translate(1.2px, 0.8px); }
  75% { transform: rotate(-4deg) translate(0.4px, 0.2px); }
}
@keyframes nl-pen-node-idle {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.18); }
}
@keyframes nl-pen-node-hover {
  0%, 100% { transform: scale(0.95); }
  45% { transform: scale(1.38); }
}
@keyframes nl-pen-curve-idle {
  0%, 12% { stroke-dashoffset: 20; opacity: 0; }
  48%, 72% { stroke-dashoffset: 0; opacity: 0.6; }
  100% { stroke-dashoffset: -20; opacity: 0; }
}
@keyframes nl-pen-curve-hover {
  0% { stroke-dashoffset: 20; opacity: 0.15; }
  45%, 68% { stroke-dashoffset: 0; opacity: 0.95; }
  100% { stroke-dashoffset: -20; opacity: 0; }
}
`
};

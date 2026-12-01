window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['scissors'] = {
  name: 'scissors',
  purpose: 'BG RE (Background Remover)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-scissors" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <line class="nl-sci-cut" x1="15.5" y1="12" x2="22.5" y2="12" stroke-width="1.4" stroke-dasharray="2 2.2"/>
  <g class="nl-sci-blade-a">
    <circle cx="6" cy="18" r="2.8"/>
    <path d="M8.1 15.9 20 4.8"/>
  </g>
  <g class="nl-sci-blade-b">
    <circle cx="6" cy="6" r="2.8"/>
    <path d="M8.1 8.1 20 19.2"/>
  </g>
  <circle cx="12" cy="12" r="0.95" fill="currentColor" stroke="none"/>
</svg>`,
  css: `
.nl-icon-scissors .nl-sci-blade-a {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-sci-a-idle 3.0s cubic-bezier(0.38, 0, 0.22, 1) infinite;
}
.nl-icon-scissors .nl-sci-blade-b {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-sci-b-idle 3.0s cubic-bezier(0.38, 0, 0.22, 1) infinite;
}
.nl-icon-scissors .nl-sci-cut {
  opacity: 0.42;
  animation: nl-sci-cut-idle 3.0s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-scissors .nl-sci-blade-a {
  animation: nl-sci-a-hover 1.15s cubic-bezier(0.28, 0, 0.16, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-scissors .nl-sci-blade-b {
  animation: nl-sci-b-hover 1.15s cubic-bezier(0.28, 0, 0.16, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-scissors .nl-sci-cut {
  animation: nl-sci-cut-hover 1.15s linear infinite;
}
@keyframes nl-sci-a-idle {
  0%, 100% { transform: rotate(-4deg); }
  38% { transform: rotate(-10deg); }
  54% { transform: rotate(18deg); }
  72% { transform: rotate(-4deg); }
}
@keyframes nl-sci-b-idle {
  0%, 100% { transform: rotate(4deg); }
  38% { transform: rotate(10deg); }
  54% { transform: rotate(-18deg); }
  72% { transform: rotate(4deg); }
}
@keyframes nl-sci-a-hover {
  0%, 100% { transform: rotate(-12deg); }
  18% { transform: rotate(24deg); }
  36% { transform: rotate(-13deg); }
  56% { transform: rotate(24deg); }
  76% { transform: rotate(-10deg); }
}
@keyframes nl-sci-b-hover {
  0%, 100% { transform: rotate(12deg); }
  18% { transform: rotate(-24deg); }
  36% { transform: rotate(13deg); }
  56% { transform: rotate(-24deg); }
  76% { transform: rotate(10deg); }
}
@keyframes nl-sci-cut-idle {
  0%, 45%, 100% { opacity: 0.35; stroke-dashoffset: 0; }
  56% { opacity: 0.85; stroke-dashoffset: -4.2; }
}
@keyframes nl-sci-cut-hover {
  0% { opacity: 0.45; stroke-dashoffset: 0; }
  20%, 58% { opacity: 1; }
  100% { opacity: 0.45; stroke-dashoffset: -12.6; }
}
`
};

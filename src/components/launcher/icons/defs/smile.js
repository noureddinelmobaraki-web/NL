window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['smile'] = {
  name: 'smile',
  purpose: 'Cartoon',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-smile" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-sm-face">
    <circle cx="12" cy="12" r="10"/>
    <path class="nl-sm-mouth" d="M8 14s1.5 2.2 4 2.2 4-2.2 4-2.2"/>
    <circle class="nl-sm-eye-l" cx="9" cy="9.2" r="0.9" fill="currentColor" stroke="none"/>
    <ellipse class="nl-sm-eye-r" cx="15" cy="9.2" rx="1.05" ry="0.95" fill="currentColor" stroke="none"/>
  </g>
</svg>`,
  css: `
.nl-icon-smile .nl-sm-face {
  transform-box: view-box;
  transform-origin: 12px 18px;
  animation: nl-sm-squash-idle 3.6s ease-in-out infinite;
}
.nl-icon-smile .nl-sm-eye-r {
  transform-box: view-box;
  transform-origin: 15px 9.2px;
  animation: nl-sm-wink-idle 3.6s ease-in-out infinite;
}
.nl-icon-smile .nl-sm-mouth {
  transform-box: view-box;
  transform-origin: 12px 14.5px;
  animation: nl-sm-mouth-idle 3.6s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-smile .nl-sm-face {
  animation: nl-sm-squash-hover 1.15s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-smile .nl-sm-eye-r {
  animation: nl-sm-wink-hover 1.15s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-smile .nl-sm-mouth {
  animation: nl-sm-mouth-hover 1.15s ease-in-out infinite;
}
@keyframes nl-sm-squash-idle {
  0%, 100% { transform: scale(1, 1) rotate(0deg); }
  45% { transform: scale(1.03, 0.97) rotate(-2deg); }
  70% { transform: scale(0.98, 1.03) rotate(2deg); }
}
@keyframes nl-sm-wink-idle {
  0%, 62%, 78%, 100% { transform: scaleY(1) scaleX(1); }
  70% { transform: scaleY(0.18) scaleX(1.35); }
}
@keyframes nl-sm-mouth-idle {
  0%, 100% { transform: scale(1); }
  70% { transform: scale(1.08, 1.12); }
}
@keyframes nl-sm-squash-hover {
  0%, 100% { transform: translateY(0) scale(1, 1) rotate(0deg); }
  25% { transform: translateY(0.7px) scale(1.09, 0.91) rotate(-5deg); }
  55% { transform: translateY(-1.8px) scale(0.94, 1.09) rotate(5deg); }
  80% { transform: translateY(0.3px) scale(1.03, 0.97) rotate(-2deg); }
}
@keyframes nl-sm-wink-hover {
  0%, 36%, 64%, 100% { transform: scaleY(1) scaleX(1); }
  50% { transform: scaleY(0.14) scaleX(1.55); }
}
@keyframes nl-sm-mouth-hover {
  0%, 100% { transform: scale(1.04, 1.04); }
  50% { transform: scale(1.24, 1.32); }
}
`
};

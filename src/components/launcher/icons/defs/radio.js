window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['radio'] = {
  name: 'radio',
  purpose: 'Vintage Ads',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-radio" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path class="nl-rad-aerial" d="M4.5 9 16.2 3.2"/>
  <path class="nl-rad-wave nl-rad-w1" d="M18.6 2.6a3.2 3.2 0 0 1 1.7 2.8" stroke-width="1.5"/>
  <path class="nl-rad-wave nl-rad-w2" d="M20.4 1.2a5.2 5.2 0 0 1 2.4 4.4" stroke-width="1.4"/>
  <rect x="3" y="9" width="18" height="11.5" rx="2"/>
  <circle cx="8" cy="15" r="2.2"/>
  <line x1="13" y1="13.5" x2="18.2" y2="13.5" stroke-width="1.6"/>
  <line class="nl-rad-needle" x1="14.4" y1="11.8" x2="14.4" y2="15.2" stroke-width="1.6"/>
  <line x1="13.5" y1="17.2" x2="18" y2="17.2" stroke-width="1.6"/>
</svg>`,
  css: `
.nl-icon-radio .nl-rad-aerial {
  transform-box: view-box;
  transform-origin: 4.5px 9px;
  animation: nl-rad-ant-idle 3.6s ease-in-out infinite;
}
.nl-icon-radio .nl-rad-w1 {
  transform-box: view-box;
  transform-origin: 16.2px 3.2px;
  animation: nl-rad-wave-idle 2.8s ease-out infinite;
}
.nl-icon-radio .nl-rad-w2 {
  transform-box: view-box;
  transform-origin: 16.2px 3.2px;
  animation: nl-rad-wave-idle 2.8s ease-out -0.6s infinite;
}
.nl-icon-radio .nl-rad-needle {
  transform-box: view-box;
  animation: nl-rad-tune-idle 3.8s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-radio .nl-rad-aerial {
  animation: nl-rad-ant-hover 0.9s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-radio .nl-rad-w1 {
  animation: nl-rad-wave-hover 0.95s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-radio .nl-rad-w2 {
  animation: nl-rad-wave-hover 0.95s ease-out -0.25s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-radio .nl-rad-needle {
  animation: nl-rad-tune-hover 1.1s ease-in-out infinite;
}
@keyframes nl-rad-ant-idle {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(-2.5deg); }
}
@keyframes nl-rad-ant-hover {
  0%, 100% { transform: rotate(-4deg); }
  50% { transform: rotate(3deg); }
}
@keyframes nl-rad-wave-idle {
  0%, 15% { opacity: 0; transform: scale(0.76); }
  55% { opacity: 0.7; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.22); }
}
@keyframes nl-rad-wave-hover {
  0% { opacity: 0; transform: scale(0.7); }
  40% { opacity: 1; transform: scale(1.06); }
  100% { opacity: 0; transform: scale(1.36); }
}
@keyframes nl-rad-tune-idle {
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(2.4px); }
}
@keyframes nl-rad-tune-hover {
  0%, 100% { transform: translateX(-0.6px); }
  30% { transform: translateX(3.2px); }
  62% { transform: translateX(0.9px); }
  84% { transform: translateX(2.8px); }
}
`
};

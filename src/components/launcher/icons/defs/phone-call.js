window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['phone-call'] = {
  name: 'phone-call',
  purpose: 'Call (AI Voice Call)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-phone-call" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path class="nl-ph-handset" d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
  <path class="nl-ph-wave nl-ph-w1" d="M14.05 6A4 4 0 0 1 18 9.95"/>
  <path class="nl-ph-wave nl-ph-w2" d="M14.05 2a8 8 0 0 1 7.95 7.95"/>
</svg>`,
  css: `
.nl-icon-phone-call .nl-ph-handset {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-ph-rock-idle 3.2s ease-in-out infinite;
}
.nl-icon-phone-call .nl-ph-w1 {
  transform-box: view-box;
  transform-origin: 14px 10px;
  animation: nl-ph-wave-idle 2.6s ease-out infinite;
}
.nl-icon-phone-call .nl-ph-w2 {
  transform-box: view-box;
  transform-origin: 14px 10px;
  animation: nl-ph-wave-idle 2.6s ease-out -0.55s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-phone-call .nl-ph-handset {
  animation: nl-ph-rock-hover 0.72s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-phone-call .nl-ph-w1 {
  animation: nl-ph-wave-hover 0.85s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-phone-call .nl-ph-w2 {
  animation: nl-ph-wave-hover 0.85s ease-out -0.22s infinite;
}
@keyframes nl-ph-rock-idle {
  0%, 58%, 100% { transform: rotate(0deg); }
  14% { transform: rotate(-7deg); }
  28% { transform: rotate(6deg); }
  42% { transform: rotate(-4deg); }
}
@keyframes nl-ph-rock-hover {
  0%, 100% { transform: rotate(0deg); }
  16% { transform: rotate(-14deg); }
  34% { transform: rotate(13deg); }
  52% { transform: rotate(-11deg); }
  70% { transform: rotate(9deg); }
}
@keyframes nl-ph-wave-idle {
  0%, 15% { opacity: 0.15; transform: scale(0.84); }
  55% { opacity: 0.85; transform: scale(1); }
  100% { opacity: 0.1; transform: scale(1.14); }
}
@keyframes nl-ph-wave-hover {
  0% { opacity: 0.1; transform: scale(0.75); }
  40% { opacity: 1; transform: scale(1.06); }
  100% { opacity: 0; transform: scale(1.24); }
}
`
};

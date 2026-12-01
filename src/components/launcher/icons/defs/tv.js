window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['tv'] = {
  name: 'tv',
  purpose: 'NL TV',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-tv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <rect width="20" height="14" x="2" y="7" rx="2" ry="2"/>
  <path class="nl-tv-ant-l" d="M12 7 7.5 2.5"/>
  <path class="nl-tv-ant-r" d="M12 7 16.5 2.5"/>
  <path class="nl-tv-sig nl-tv-sig-l" d="M5.4 4.2a3.2 3.2 0 0 1 1.6-2.8" stroke-width="1.5"/>
  <path class="nl-tv-sig nl-tv-sig-r" d="M18.6 4.2a3.2 3.2 0 0 0-1.6-2.8" stroke-width="1.5"/>
</svg>`,
  css: `
.nl-icon-tv .nl-tv-ant-l {
  transform-box: view-box;
  transform-origin: 12px 7px;
  animation: nl-tv-ant-l-idle 3.2s ease-in-out infinite;
}
.nl-icon-tv .nl-tv-ant-r {
  transform-box: view-box;
  transform-origin: 12px 7px;
  animation: nl-tv-ant-r-idle 3.2s ease-in-out infinite;
}
.nl-icon-tv .nl-tv-sig-l {
  transform-box: view-box;
  transform-origin: 7.5px 2.5px;
  animation: nl-tv-sig-idle 2.8s ease-out infinite;
}
.nl-icon-tv .nl-tv-sig-r {
  transform-box: view-box;
  transform-origin: 16.5px 2.5px;
  animation: nl-tv-sig-idle 2.8s ease-out -0.5s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv .nl-tv-ant-l {
  animation: nl-tv-ant-l-hover 0.8s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv .nl-tv-ant-r {
  animation: nl-tv-ant-r-hover 0.8s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv .nl-tv-sig-l {
  animation: nl-tv-sig-hover 0.85s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-tv .nl-tv-sig-r {
  animation: nl-tv-sig-hover 0.85s ease-out -0.2s infinite;
}
@keyframes nl-tv-ant-l-idle {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(-5deg); }
}
@keyframes nl-tv-ant-r-idle {
  0%, 100% { transform: rotate(0deg); }
  50% { transform: rotate(5deg); }
}
@keyframes nl-tv-ant-l-hover {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-11deg); }
  75% { transform: rotate(5deg); }
}
@keyframes nl-tv-ant-r-hover {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(11deg); }
  75% { transform: rotate(-5deg); }
}
@keyframes nl-tv-sig-idle {
  0%, 20% { opacity: 0; transform: scale(0.7); }
  55% { opacity: 0.72; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.28); }
}
@keyframes nl-tv-sig-hover {
  0% { opacity: 0; transform: scale(0.65); }
  38% { opacity: 1; transform: scale(1.08); }
  100% { opacity: 0; transform: scale(1.45); }
}
`
};

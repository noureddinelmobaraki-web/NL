window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['music'] = {
  name: 'music',
  purpose: 'NL Music',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-music" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-mus-notes">
    <path d="M9 18V5l12-2v13"/>
    <circle class="nl-mus-head-l" cx="6" cy="18" r="3"/>
    <circle class="nl-mus-head-r" cx="18" cy="16" r="3"/>
  </g>
  <path class="nl-mus-pulse" d="M3 8.5c.8-.9 1.7-1.5 2.7-1.8" stroke-width="1.5"/>
</svg>`,
  css: `
.nl-icon-music .nl-mus-notes {
  transform-box: view-box;
  transform-origin: 12px 18px;
  animation: nl-mus-groove-idle 2.4s ease-in-out infinite;
}
.nl-icon-music .nl-mus-head-l {
  transform-box: view-box;
  transform-origin: 6px 18px;
  animation: nl-mus-head-idle 2.4s ease-in-out infinite;
}
.nl-icon-music .nl-mus-head-r {
  transform-box: view-box;
  transform-origin: 18px 16px;
  animation: nl-mus-head-idle 2.4s ease-in-out -0.6s infinite;
}
.nl-icon-music .nl-mus-pulse {
  opacity: 0;
  transform-box: view-box;
  transform-origin: 5px 8px;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-music .nl-mus-notes {
  animation: nl-mus-groove-hover 0.95s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-music .nl-mus-head-l {
  animation: nl-mus-head-hover 0.95s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-music .nl-mus-head-r {
  animation: nl-mus-head-hover 0.95s ease-out -0.25s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-music .nl-mus-pulse {
  animation: nl-mus-pulse-hover 0.95s ease-out infinite;
}
@keyframes nl-mus-groove-idle {
  0%, 100% { transform: translateY(0) rotate(-2deg); }
  50% { transform: translateY(-1px) rotate(3deg); }
}
@keyframes nl-mus-head-idle {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.06); }
}
@keyframes nl-mus-groove-hover {
  0%, 100% { transform: translateY(0) rotate(-5deg) scale(1); }
  22% { transform: translateY(-2.1px) rotate(6deg) scale(1.05, 0.96); }
  44% { transform: translateY(0.4px) rotate(-3deg) scale(0.97, 1.03); }
  66% { transform: translateY(-1.5px) rotate(5deg) scale(1.04, 0.97); }
}
@keyframes nl-mus-head-hover {
  0%, 100% { transform: scale(1); }
  25%, 68% { transform: scale(1.16); }
}
@keyframes nl-mus-pulse-hover {
  0%, 100% { opacity: 0; transform: translate(0.6px, 0.6px) scale(0.75); }
  35% { opacity: 0.92; transform: translate(-0.8px, -1px) scale(1.15); }
  75% { opacity: 0; transform: translate(-1.6px, -2px) scale(1.3); }
}
`
};

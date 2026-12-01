window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['popcorn'] = {
  name: 'popcorn',
  purpose: 'Movies & Series',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-popcorn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-pop-bucket">
    <path d="M5 10h14l-1.5 10a2 2 0 0 1-2 1.7H8.5a2 2 0 0 1-2-1.7L5 10Z"/>
    <path d="M9.5 10 10.2 21.5" stroke-width="1.6"/>
    <path d="M14.5 10 13.8 21.5" stroke-width="1.6"/>
  </g>
  <path class="nl-pop-k nl-pop-k1" d="M6.2 10a2.6 2.6 0 0 1 1.6-4.6 2.5 2.5 0 0 1 2.2 1.2"/>
  <path class="nl-pop-k nl-pop-k2" d="M9.5 7.2a2.7 2.7 0 0 1 5 0"/>
  <path class="nl-pop-k nl-pop-k3" d="M14 6.6a2.5 2.5 0 0 1 2.2-1.2 2.6 2.6 0 0 1 1.6 4.6"/>
  <circle class="nl-pop-fly nl-pop-f1" cx="8.5" cy="6.2" r="0.9" fill="currentColor" stroke="none"/>
  <circle class="nl-pop-fly nl-pop-f2" cx="12" cy="4.8" r="0.95" fill="currentColor" stroke="none"/>
  <circle class="nl-pop-fly nl-pop-f3" cx="15.5" cy="6.2" r="0.9" fill="currentColor" stroke="none"/>
</svg>`,
  css: `
.nl-icon-popcorn .nl-pop-k1 {
  transform-box: view-box;
  transform-origin: 8px 8px;
  animation: nl-pop-k-idle 2.8s cubic-bezier(0.32, 0, 0.24, 1) infinite;
}
.nl-icon-popcorn .nl-pop-k2 {
  transform-box: view-box;
  transform-origin: 12px 6.5px;
  animation: nl-pop-k-idle 2.8s cubic-bezier(0.32, 0, 0.24, 1) -0.95s infinite;
}
.nl-icon-popcorn .nl-pop-k3 {
  transform-box: view-box;
  transform-origin: 16px 8px;
  animation: nl-pop-k-idle 2.8s cubic-bezier(0.32, 0, 0.24, 1) -1.9s infinite;
}
.nl-icon-popcorn .nl-pop-fly {
  opacity: 0;
  transform-box: fill-box;
  transform-origin: center;
}
.nl-icon-popcorn .nl-pop-f1 { animation: nl-pop-fly-l-idle 3.2s ease-out infinite; }
.nl-icon-popcorn .nl-pop-f2 { animation: nl-pop-fly-c-idle 3.2s ease-out -1.1s infinite; }
.nl-icon-popcorn .nl-pop-f3 { animation: nl-pop-fly-r-idle 3.2s ease-out -2.2s infinite; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-popcorn .nl-pop-k1 {
  animation: nl-pop-k-hover 1.05s cubic-bezier(0.28, 0, 0.18, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-popcorn .nl-pop-k2 {
  animation: nl-pop-k-hover 1.05s cubic-bezier(0.28, 0, 0.18, 1) -0.35s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-popcorn .nl-pop-k3 {
  animation: nl-pop-k-hover 1.05s cubic-bezier(0.28, 0, 0.18, 1) -0.7s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-popcorn .nl-pop-f1 {
  animation: nl-pop-fly-l-hover 1.15s ease-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-popcorn .nl-pop-f2 {
  animation: nl-pop-fly-c-hover 1.15s ease-out -0.38s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-popcorn .nl-pop-f3 {
  animation: nl-pop-fly-r-hover 1.15s ease-out -0.76s infinite;
}
@keyframes nl-pop-k-idle {
  0%, 62%, 100% { transform: translateY(0) scale(1); }
  22% { transform: translateY(-1.2px) scale(1.06); }
  42% { transform: translateY(0.15px) scale(0.98); }
}
@keyframes nl-pop-k-hover {
  0%, 58%, 100% { transform: translateY(0) scale(1); }
  22% { transform: translateY(-2.4px) scale(1.13); }
  44% { transform: translateY(0.25px) scale(0.95); }
}
@keyframes nl-pop-fly-l-idle {
  0%, 45%, 100% { opacity: 0; transform: translate(0, 0.4px) scale(0.4); }
  64% { opacity: 0.72; transform: translate(-0.8px, -1.7px) scale(0.95); }
  88% { opacity: 0; transform: translate(-1.4px, -0.4px) scale(0.5); }
}
@keyframes nl-pop-fly-c-idle {
  0%, 45%, 100% { opacity: 0; transform: translate(0, 0.5px) scale(0.4); }
  64% { opacity: 0.75; transform: translate(0, -2.1px) scale(1); }
  88% { opacity: 0; transform: translate(0.2px, -0.6px) scale(0.5); }
}
@keyframes nl-pop-fly-r-idle {
  0%, 45%, 100% { opacity: 0; transform: translate(0, 0.4px) scale(0.4); }
  64% { opacity: 0.72; transform: translate(0.8px, -1.7px) scale(0.95); }
  88% { opacity: 0; transform: translate(1.4px, -0.4px) scale(0.5); }
}
@keyframes nl-pop-fly-l-hover {
  0%, 100% { opacity: 0; transform: translate(0, 0.5px) scale(0.45); }
  38% { opacity: 1; transform: translate(-1.5px, -3.2px) scale(1.15); }
  84% { opacity: 0; transform: translate(-2.6px, -1px) scale(0.55); }
}
@keyframes nl-pop-fly-c-hover {
  0%, 100% { opacity: 0; transform: translate(0, 0.5px) scale(0.45); }
  38% { opacity: 1; transform: translate(0, -3.6px) scale(1.2); }
  84% { opacity: 0; transform: translate(0.4px, -1.2px) scale(0.55); }
}
@keyframes nl-pop-fly-r-hover {
  0%, 100% { opacity: 0; transform: translate(0, 0.5px) scale(0.45); }
  38% { opacity: 1; transform: translate(1.5px, -3.2px) scale(1.15); }
  84% { opacity: 0; transform: translate(2.6px, -1px) scale(0.55); }
}
`
};

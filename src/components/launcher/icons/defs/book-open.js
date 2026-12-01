window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['book-open'] = {
  name: 'book-open',
  purpose: 'Read / Books',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-book-open" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-book-cover">
    <path d="M12 7v14"/>
    <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>
  </g>
  <path class="nl-book-page nl-book-page-1" d="M12 7.5c1.5-1.8 4-2.3 6.8-2.1v10.1c-2.6-.1-5 .5-6.8 2.2" stroke-width="1.65"/>
  <path class="nl-book-page nl-book-page-2" d="M12 7.5c1.5-1.8 4-2.3 6.8-2.1v10.1c-2.6-.1-5 .5-6.8 2.2" stroke-width="1.5"/>
</svg>`,
  css: `
.nl-icon-book-open .nl-book-cover {
  transform-box: view-box;
  transform-origin: 12px 19px;
  animation: nl-book-breath-idle 3.6s ease-in-out infinite;
}
.nl-icon-book-open .nl-book-page-1 {
  transform-box: view-box;
  transform-origin: 12px 13px;
  animation: nl-book-turn-idle 3.6s cubic-bezier(0.42, 0, 0.25, 1) infinite;
}
.nl-icon-book-open .nl-book-page-2 {
  transform-box: view-box;
  transform-origin: 12px 13px;
  opacity: 0;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-book-open .nl-book-cover {
  animation: nl-book-breath-hover 1.5s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-book-open .nl-book-page-1 {
  animation: nl-book-turn-hover 1.4s cubic-bezier(0.38, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-book-open .nl-book-page-2 {
  animation: nl-book-turn-hover 1.4s cubic-bezier(0.38, 0, 0.22, 1) -0.7s infinite;
}
@keyframes nl-book-breath-idle {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.02, 0.99); }
}
@keyframes nl-book-breath-hover {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.045, 0.975); }
}
@keyframes nl-book-turn-idle {
  0%, 15% { opacity: 0; transform: scaleX(0.95) translateY(0); }
  24% { opacity: 0.82; transform: scaleX(0.88) translateY(-0.5px); }
  52% { opacity: 0.95; transform: scaleX(0.06) translateY(-1.5px); }
  80% { opacity: 0.78; transform: scaleX(-0.88) translateY(-0.4px); }
  92%, 100% { opacity: 0; transform: scaleX(-0.96) translateY(0); }
}
@keyframes nl-book-turn-hover {
  0% { opacity: 0; transform: scaleX(0.96) translateY(0); }
  14% { opacity: 0.95; transform: scaleX(0.82) translateY(-0.8px); }
  50% { opacity: 1; transform: scaleX(0.05) translateY(-2.1px); }
  84% { opacity: 0.9; transform: scaleX(-0.86) translateY(-0.6px); }
  100% { opacity: 0; transform: scaleX(-0.98) translateY(0); }
}
`
};

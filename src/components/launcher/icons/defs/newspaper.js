window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['newspaper'] = {
  name: 'newspaper',
  purpose: 'Magazines',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-newspaper" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-news-page">
    <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0v-9a2 2 0 0 1 2-2h2"/>
    <path class="nl-news-fold" d="M4 11v9a2 2 0 0 1-2 2"/>
    <rect x="10" y="6" width="8" height="4" rx="1"/>
    <path class="nl-news-bar nl-news-b1" d="M10 14h8" pathLength="10"/>
    <path class="nl-news-bar nl-news-b2" d="M10 18h5.5" pathLength="10"/>
  </g>
</svg>`,
  css: `
.nl-icon-newspaper .nl-news-page {
  transform-box: view-box;
  transform-origin: 12px 18px;
  animation: nl-news-lift-idle 4s ease-in-out infinite;
}
.nl-icon-newspaper .nl-news-fold {
  transform-box: view-box;
  transform-origin: 6px 19px;
  animation: nl-news-curl-idle 4s ease-in-out infinite;
}
.nl-icon-newspaper .nl-news-bar {
  stroke-dasharray: 10;
  stroke-dashoffset: 0;
}
.nl-icon-newspaper .nl-news-b1 { animation: nl-news-sweep-1 3.4s ease-in-out infinite; }
.nl-icon-newspaper .nl-news-b2 { animation: nl-news-sweep-2 3.4s ease-in-out infinite; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-newspaper .nl-news-page {
  animation: nl-news-lift-hover 1.3s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-newspaper .nl-news-fold {
  animation: nl-news-curl-hover 1.3s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-newspaper .nl-news-b1 {
  animation: nl-news-sweep-1 1.15s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-newspaper .nl-news-b2 {
  animation: nl-news-sweep-2 1.15s linear infinite;
}
@keyframes nl-news-lift-idle {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-0.5px) rotate(-1.5deg); }
}
@keyframes nl-news-lift-hover {
  0%, 100% { transform: translateY(0) rotate(-1deg); }
  50% { transform: translateY(-1.6px) rotate(3deg); }
}
@keyframes nl-news-curl-idle {
  0%, 100% { transform: scaleX(1); }
  50% { transform: scaleX(0.88) rotate(-3deg); }
}
@keyframes nl-news-curl-hover {
  0%, 100% { transform: scaleX(1); }
  50% { transform: scaleX(0.75) rotate(-8deg); }
}
@keyframes nl-news-sweep-1 {
  0%, 12% { stroke-dashoffset: 10; opacity: 0.35; }
  36%, 78% { stroke-dashoffset: 0; opacity: 1; }
  94%, 100% { stroke-dashoffset: 10; opacity: 0.35; }
}
@keyframes nl-news-sweep-2 {
  0%, 28% { stroke-dashoffset: 10; opacity: 0.35; }
  54%, 82% { stroke-dashoffset: 0; opacity: 1; }
  96%, 100% { stroke-dashoffset: 10; opacity: 0.35; }
}
`
};

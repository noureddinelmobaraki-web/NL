window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['audio-lines'] = {
  name: 'audio-lines',
  purpose: 'Txt to Audio (TTS)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-audio-lines" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <line class="nl-aud-bar nl-aud-b1" x1="4" y1="9.5" x2="4" y2="14.5"/>
  <line class="nl-aud-bar nl-aud-b2" x1="8" y1="6.5" x2="8" y2="17.5"/>
  <line class="nl-aud-bar nl-aud-b3" x1="12" y1="4" x2="12" y2="20"/>
  <line class="nl-aud-bar nl-aud-b4" x1="16" y1="7" x2="16" y2="17"/>
  <line class="nl-aud-bar nl-aud-b5" x1="20" y1="9.5" x2="20" y2="14.5"/>
</svg>`,
  css: `
.nl-icon-audio-lines .nl-aud-bar {
  transform-box: fill-box;
  transform-origin: center;
}
.nl-icon-audio-lines .nl-aud-b1 { animation: nl-aud-wave-idle 1.8s ease-in-out infinite; }
.nl-icon-audio-lines .nl-aud-b2 { animation: nl-aud-wave-idle 1.8s ease-in-out -0.36s infinite; }
.nl-icon-audio-lines .nl-aud-b3 { animation: nl-aud-wave-idle 1.8s ease-in-out -0.72s infinite; }
.nl-icon-audio-lines .nl-aud-b4 { animation: nl-aud-wave-idle 1.8s ease-in-out -1.08s infinite; }
.nl-icon-audio-lines .nl-aud-b5 { animation: nl-aud-wave-idle 1.8s ease-in-out -1.44s infinite; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-audio-lines .nl-aud-b1 {
  animation: nl-aud-wave-hover 0.72s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-audio-lines .nl-aud-b2 {
  animation: nl-aud-wave-hover 0.72s ease-in-out -0.15s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-audio-lines .nl-aud-b3 {
  animation: nl-aud-wave-hover 0.72s ease-in-out -0.3s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-audio-lines .nl-aud-b4 {
  animation: nl-aud-wave-hover 0.72s ease-in-out -0.45s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-audio-lines .nl-aud-b5 {
  animation: nl-aud-wave-hover 0.72s ease-in-out -0.6s infinite;
}
@keyframes nl-aud-wave-idle {
  0%, 100% { transform: scaleY(0.68); }
  50% { transform: scaleY(1.16); }
}
@keyframes nl-aud-wave-hover {
  0%, 100% { transform: scaleY(0.38); }
  45% { transform: scaleY(1.36); }
  75% { transform: scaleY(0.62); }
}
`
};

window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['gamepad-2'] = {
  name: 'gamepad-2',
  purpose: 'Play (Games Main World)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-gamepad-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-gp-body">
    <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z"/>
    <g class="nl-gp-dpad">
      <line x1="6" x2="10" y1="11" y2="11"/>
      <line x1="8" x2="8" y1="9" y2="13"/>
    </g>
    <circle class="nl-gp-btn nl-gp-b1" cx="15" cy="12" r="0.95" fill="currentColor" stroke="none"/>
    <circle class="nl-gp-btn nl-gp-b2" cx="18" cy="10" r="0.95" fill="currentColor" stroke="none"/>
  </g>
</svg>`,
  css: `
.nl-icon-gamepad-2 .nl-gp-body {
  transform-box: view-box;
  transform-origin: 12px 12px;
  animation: nl-gp-tilt-idle 3.2s ease-in-out infinite;
}
.nl-icon-gamepad-2 .nl-gp-dpad {
  transform-box: view-box;
  transform-origin: 8px 11px;
  animation: nl-gp-dpad-idle 2.6s ease-in-out infinite;
}
.nl-icon-gamepad-2 .nl-gp-b1 {
  transform-box: fill-box;
  transform-origin: center;
  animation: nl-gp-btn-idle 2.2s ease-in-out infinite;
}
.nl-icon-gamepad-2 .nl-gp-b2 {
  transform-box: fill-box;
  transform-origin: center;
  animation: nl-gp-btn-idle 2.2s ease-in-out -1.1s infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-gamepad-2 .nl-gp-body {
  animation: nl-gp-tilt-hover 0.95s cubic-bezier(0.36, 0, 0.24, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-gamepad-2 .nl-gp-dpad {
  animation: nl-gp-dpad-hover 0.72s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-gamepad-2 .nl-gp-b1 {
  animation: nl-gp-btn-hover 0.52s ease-in-out infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-gamepad-2 .nl-gp-b2 {
  animation: nl-gp-btn-hover 0.52s ease-in-out -0.26s infinite;
}
@keyframes nl-gp-tilt-idle {
  0%, 100% { transform: rotate(-2.5deg) translateY(0); }
  50% { transform: rotate(2.5deg) translateY(-0.4px); }
}
@keyframes nl-gp-tilt-hover {
  0%, 100% { transform: rotate(-7.5deg) translateY(0); }
  25% { transform: rotate(6.5deg) translateY(-1px); }
  50% { transform: rotate(-6deg) translateY(0.3px); }
  75% { transform: rotate(7.5deg) translateY(-0.8px); }
}
@keyframes nl-gp-dpad-idle {
  0%, 100% { transform: rotate(0deg); }
  30% { transform: rotate(-7deg); }
  70% { transform: rotate(7deg); }
}
@keyframes nl-gp-dpad-hover {
  0%, 100% { transform: rotate(-14deg) scale(1.06); }
  50% { transform: rotate(14deg) scale(1.06); }
}
@keyframes nl-gp-btn-idle {
  0%, 60%, 100% { transform: scale(1); opacity: 0.78; }
  30% { transform: scale(1.42); opacity: 1; }
}
@keyframes nl-gp-btn-hover {
  0%, 55%, 100% { transform: scale(0.75); opacity: 0.45; }
  25% { transform: scale(1.75); opacity: 1; }
}
`
};

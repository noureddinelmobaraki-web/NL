window.NL_ICON_DEFS = window.NL_ICON_DEFS || {};
window.NL_ICON_DEFS['message-square-text'] = {
  name: 'message-square-text',
  purpose: 'Chat (AI Chat)',
  svg: `<svg xmlns="http://www.w3.org/2000/svg" class="nl-icon-svg nl-icon-message-square-text" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <g class="nl-msg-bubble">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
    <path class="nl-msg-line nl-msg-l1" d="M7.5 7.5h9" pathLength="10"/>
    <path class="nl-msg-line nl-msg-l2" d="M7.5 11h7" pathLength="10"/>
    <path class="nl-msg-line nl-msg-l3" d="M7.5 14.5h4.5" pathLength="10"/>
  </g>
</svg>`,
  css: `
.nl-icon-message-square-text .nl-msg-bubble {
  transform-box: view-box;
  transform-origin: 4px 20px;
  animation: nl-msg-pop-idle 3.6s ease-in-out infinite;
}
.nl-icon-message-square-text .nl-msg-line {
  stroke-dasharray: 10;
  stroke-dashoffset: 0;
}
.nl-icon-message-square-text .nl-msg-l1 { animation: nl-msg-stream-1 3.4s ease-in-out infinite; }
.nl-icon-message-square-text .nl-msg-l2 { animation: nl-msg-stream-2 3.4s ease-in-out infinite; }
.nl-icon-message-square-text .nl-msg-l3 { animation: nl-msg-stream-3 3.4s ease-in-out infinite; }
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-message-square-text .nl-msg-bubble {
  animation: nl-msg-pop-hover 1.1s cubic-bezier(0.32, 0, 0.22, 1) infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-message-square-text .nl-msg-l1 {
  animation: nl-msg-stream-1 1.2s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-message-square-text .nl-msg-l2 {
  animation: nl-msg-stream-2 1.2s linear infinite;
}
:is(.nl-icon.is-hovered, .lum-orb-hit:hover, .lum-orb-hit.is-linked-lit, .mob-lum-orb-hit.is-focused, .orbit-wedge.is-expanded) .nl-icon-message-square-text .nl-msg-l3 {
  animation: nl-msg-stream-3 1.2s linear infinite;
}
@keyframes nl-msg-pop-idle {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.025); }
}
@keyframes nl-msg-pop-hover {
  0%, 100% { transform: scale(1) translateY(0); }
  35% { transform: scale(1.075) translateY(-0.8px); }
  70% { transform: scale(0.99) translateY(0.1px); }
}
@keyframes nl-msg-stream-1 {
  0%, 6% { stroke-dashoffset: 10; opacity: 0.2; }
  25%, 78% { stroke-dashoffset: 0; opacity: 1; }
  92%, 100% { stroke-dashoffset: 10; opacity: 0.2; }
}
@keyframes nl-msg-stream-2 {
  0%, 24% { stroke-dashoffset: 10; opacity: 0.2; }
  45%, 80% { stroke-dashoffset: 0; opacity: 1; }
  94%, 100% { stroke-dashoffset: 10; opacity: 0.2; }
}
@keyframes nl-msg-stream-3 {
  0%, 44% { stroke-dashoffset: 10; opacity: 0.2; }
  66%, 84% { stroke-dashoffset: 0; opacity: 1; }
  96%, 100% { stroke-dashoffset: 10; opacity: 0.2; }
}
`
};

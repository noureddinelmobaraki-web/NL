import React from 'react';
import type { SpiritCardArtworkProps } from '../../spiritCardTypes';

export const ChatCard: React.FC<SpiritCardArtworkProps> = React.memo(({ hovered, accent = '#F97316' }) => (
  <svg viewBox="0 0 180 96" className="nl-spirit-svg" data-hovered={hovered ? 'true' : 'false'} aria-hidden="true">
    <defs>
      <radialGradient id="chat-g" cx="68%" cy="48%" r="46%">
        <stop offset="0%" stopColor={accent} stopOpacity=".3" />
        <stop offset="60%" stopColor="#FAF9F5" stopOpacity=".12" />
        <stop offset="100%" stopColor="#FAF9F5" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="124" cy="48" rx="54" ry="36" fill="url(#chat-g)" />
    <path className="nl-sp-dash" d="M94 34L124 24L156 38L146 68L106 66M94 34L128 48L156 38" fill="none" stroke="#FAF9F5" strokeOpacity=".34" strokeDasharray="5 4" />
    <g className="nl-sp-float" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M108 40L118 48L108 56" stroke="#FAF9F5" strokeWidth="2.2" />
      <rect x="122" y="54" width="12" height="2.4" rx="1" fill={accent} />
      <path d="M158 18H166V26M90 72H82V64" stroke={accent} strokeOpacity=".65" strokeWidth="1.1" />
    </g>
    <g className="nl-sp-pulse">
      <circle cx="94" cy="34" r="3" fill="#FAF9F5" opacity=".88" />
      <circle cx="124" cy="24" r="3.4" fill={accent} />
      <circle cx="156" cy="38" r="3.2" fill="#FAF9F5" />
      <circle cx="146" cy="68" r="2.8" fill={accent} />
      <circle cx="106" cy="66" r="2.4" fill="#FAF9F5" opacity=".72" />
      <circle cx="142" cy="48" r="2.1" fill="#FAF9F5" />
      <circle cx="149" cy="48" r="2.1" fill={accent} />
      <circle cx="156" cy="48" r="2.1" fill="#FAF9F5" opacity=".7" />
    </g>
  </svg>
));
ChatCard.displayName = 'ChatCard';
export default ChatCard;

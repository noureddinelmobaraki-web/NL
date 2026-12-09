import { memo } from 'react';

const FLOWERS = ['🌸', '🌺', '🌼', '🌷', '🌻', '🪷'] as const;

export interface FlowersSignatureProps {
  signature?: string;
  seed?: string;
  editable?: boolean;
  onChange?: (next: string) => void;
}

function pickFlowerIndex(seed: string): number {
  let acc = 0;
  for (let i = 0; i < seed.length; i += 1) {
    acc = (acc * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return acc % FLOWERS.length;
}

export const FlowersSignature = memo(function FlowersSignature({
  signature,
  seed = '',
  editable = false,
  onChange,
}: FlowersSignatureProps) {
  const flower = FLOWERS[pickFlowerIndex(seed || signature || 'nl')];

  if (editable) {
    return (
      <div className="nl-flower-row">
        <span aria-hidden="true" className="flower-emblem">
          {flower}
        </span>
        <input
          type="text"
          className="nl-sig-direct-input"
          value={signature ?? ''}
          maxLength={48}
          placeholder="Signature (optional)..."
          aria-label="Signature"
          onChange={(e) => onChange?.(e.target.value)}
        />
      </div>
    );
  }

  const trimmed = signature?.trim();
  if (!trimmed) return null;

  return (
    <div className="flower-sig-btn" dir="auto">
      <span aria-hidden="true">{flower}</span>
      <span>{trimmed}</span>
    </div>
  );
});

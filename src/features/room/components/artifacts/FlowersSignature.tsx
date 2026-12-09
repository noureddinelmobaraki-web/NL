import { memo } from 'react';

const FLOWER_NUMS = [1, 2, 3, 4, 5, 6] as const;

export interface FlowersSignatureProps {
  signature?: string;
  seed?: string;
  editable?: boolean;
  onChange?: (next: string) => void;
}

function FlowerPetalsCluster() {
  return (
    <>
      {FLOWER_NUMS.map((n) => (
        <div key={n} className={`flower flower${n}`} aria-hidden="true">
          <div className="petal one" />
          <div className="petal two" />
          <div className="petal three" />
          <div className="petal four" />
        </div>
      ))}
    </>
  );
}

export const FlowersSignature = memo(function FlowersSignature({
  signature,
  editable = false,
  onChange,
}: FlowersSignatureProps) {
  if (editable) {
    return (
      <div className="flower-sig-btn is-editable" dir="auto">
        <div className="wrapper">
          <input
            type="text"
            className="text nl-sig-direct-input"
            value={signature ?? ''}
            maxLength={48}
            placeholder="Signature (optional)..."
            aria-label="Signature"
            onChange={(e) => onChange?.(e.target.value)}
          />
          <FlowerPetalsCluster />
        </div>
      </div>
    );
  }

  const trimmed = signature?.trim();
  if (!trimmed) return null;

  return (
    <button
      type="button"
      className="flower-sig-btn"
      dir="auto"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="wrapper">
        <span className="text">{trimmed}</span>
        <FlowerPetalsCluster />
      </div>
    </button>
  );
});

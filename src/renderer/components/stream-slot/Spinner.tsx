import React from 'react';

/**
 * Small spinning arc shown in a tile's channel-name pill while the stream loads. Animated with
 * SVG (no CSS keyframes needed); decorative, the tile itself carries `aria-busy`.
 */
export default function Spinner({ size }: { size: number }) {
  return (
    <svg
      data-testid="tile-spinner"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ flexShrink: 0, marginLeft: size / 2 }}
    >
      <circle cx="12" cy="12" r="9" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="3" />
      <path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round">
        <animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.9s" repeatCount="indefinite" />
      </path>
    </svg>
  );
}

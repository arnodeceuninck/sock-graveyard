import React from 'react';
import { theme } from '../theme';

// Sags in the middle, like the one on the front page
export default function Rope() {
  return (
    <svg
      viewBox="0 0 400 20"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 20 }}
    >
      <path d="M0 2Q200 26 400 2" fill="none" stroke={theme.colors.rope} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

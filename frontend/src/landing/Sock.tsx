import React from 'react';

export type Pattern = 'wide' | 'thin' | 'dots' | 'toes' | 'argyle' | 'zigzag';

interface SockProps {
  id: string; // unique on the page: SVG patterns are looked up by id
  pattern: Pattern;
  asleep?: boolean;
  flip?: boolean;
}

// The mascot's silhouette, drawn so that it can wear any pattern
const OUTLINE =
  'M57 5C38 5 27 18 26 37C25 52 21 62 13 73C5 84 6 98 15 108C27 122 43 137 61 147C78 156 97 151 105 137C113 123 108 107 95 98C84 90 78 82 80 68C81 57 86 47 86 34C86 16 75 5 57 5Z';

const COLOURS: Record<Pattern, { base: string; mark: string }> = {
  wide: { base: '#efe6d2', mark: '#b5473c' },
  thin: { base: '#efe6d2', mark: '#c2604a' },
  dots: { base: '#5b3f63', mark: '#e6c25c' },
  toes: { base: '#c9cbd6', mark: '#4d7a5a' },
  argyle: { base: '#2f6f78', mark: '#e9dcc0' },
  zigzag: { base: '#d98236', mark: '#4a2f3a' },
};

function Tile({ id, pattern }: { id: string; pattern: Pattern }) {
  const { mark } = COLOURS[pattern];
  switch (pattern) {
    case 'wide':
      return (
        <pattern id={id} width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(14)">
          <rect width="30" height="15" fill={mark} />
        </pattern>
      );
    case 'thin':
      return (
        <pattern id={id} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(14)">
          <rect width="12" height="4" fill={mark} />
        </pattern>
      );
    case 'dots':
      return (
        <pattern id={id} width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="5" cy="5" r="4" fill={mark} />
          <circle cx="16" cy="16" r="4" fill={mark} />
        </pattern>
      );
    case 'argyle':
      return (
        <pattern id={id} width="28" height="40" patternUnits="userSpaceOnUse">
          <path d="M14 4L25 20L14 36L3 20Z" fill={mark} />
          <path d="M0 0L28 40M28 0L0 40" stroke="#14172b" strokeWidth="1.2" fill="none" />
        </pattern>
      );
    case 'zigzag':
      return (
        <pattern id={id} width="20" height="22" patternUnits="userSpaceOnUse">
          <path d="M-2 14L10 4L22 14" stroke={mark} strokeWidth="5" fill="none" />
        </pattern>
      );
    default:
      return null;
  }
}

export default function Sock({ id, pattern, asleep, flip }: SockProps) {
  const { base, mark } = COLOURS[pattern];
  return (
    <svg className="sock" viewBox="0 0 114 156" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <defs>
        <Tile id={id} pattern={pattern} />
        <clipPath id={`${id}-clip`}>
          <path d={OUTLINE} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="114" height="156" fill={base} />
        {pattern === 'toes' ? (
          <path d="M70 160C64 138 74 112 98 96L120 100V160ZM0 66C16 70 30 88 28 118L0 116Z" fill={mark} />
        ) : (
          <rect width="114" height="156" fill={`url(#${id})`} />
        )}
      </g>
      <path d={OUTLINE} fill="none" stroke="#241d22" strokeWidth="5" strokeLinejoin="round" />
      <ellipse cx="57" cy="33" rx="24" ry="15" fill={base} />
      <g className={asleep ? 'eyes eyes-asleep' : 'eyes'}>
        <g className="eyes-open" fill="#241d22">
          <ellipse cx="48" cy="33" rx="6" ry="9" transform="rotate(12 48 33)" />
          <ellipse cx="67" cy="34" rx="6" ry="9" transform="rotate(12 67 34)" />
          <circle cx="50" cy="29" r="2" fill="#fff" />
          <circle cx="69" cy="30" r="2" fill="#fff" />
        </g>
        <path
          className="eyes-shut"
          d="M41 33Q48 40 55 33M60 34Q67 41 74 34"
          fill="none"
          stroke="#241d22"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

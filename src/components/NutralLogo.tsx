import React from 'react';

interface NutralLogoProps {
  className?: string;
  size?: number;
}

/**
 * Signature Nutral.ai emblem fusing:
 * - Woven hex-knot orbital arcs (ChatGPT-inspired symmetry)
 * - Precision starburst radial core (Claude-inspired rays)
 * - Bold diagonal orbital slash & open ring (Grok-inspired cut)
 */
export const NutralLogo: React.FC<NutralLogoProps> = ({ className = '', size = 28 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Grok-inspired broken orbital ring */}
      <path
        d="M14.5 48.2C7.2 40.3 6.1 28.4 11.8 19.3C17.8 9.8 29.7 6 40.2 10.1"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.92"
      />
      <path
        d="M49.5 15.8C56.8 23.7 57.9 35.6 52.2 44.7C46.2 54.2 34.3 58 23.8 53.9"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.92"
      />

      {/* ChatGPT-inspired woven 6-petal hex loops */}
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" opacity="0.88">
        <path d="M32 14 C37 14, 41 18, 39 24 C37.5 28.5, 32 30, 32 30" />
        <path d="M47.6 23 C50.1 27.3, 48.6 32.8, 42.4 34 C37.8 34.9, 33.7 31, 33.7 31" />
        <path d="M47.6 41 C45.1 45.3, 39.6 46.8, 35.4 42 C32.3 38.4, 33.7 33, 33.7 33" />
        <path d="M32 50 C27 50, 23 46, 25 40 C26.5 35.5, 32 34, 32 34" />
        <path d="M16.4 41 C13.9 36.7, 15.4 31.2, 21.6 30 C26.2 29.1, 30.3 33, 30.3 33" />
        <path d="M16.4 23 C18.9 18.7, 24.4 17.2, 28.6 22 C31.7 25.6, 30.3 31, 30.3 31" />
      </g>

      {/* Claude-inspired central geometric starburst rays */}
      <g stroke="#FAFAFA" strokeWidth="2.2" strokeLinecap="round">
        <line x1="32" y1="22" x2="32" y2="27.5" />
        <line x1="32" y1="36.5" x2="32" y2="42" />
        <line x1="22" y1="32" x2="27.5" y2="32" />
        <line x1="36.5" y1="32" x2="42" y2="32" />
      </g>

      {/* Grok-inspired bold diagonal slash */}
      <path
        d="M15 49L49 15"
        stroke="#000000"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <path
        d="M15 49L49 15"
        stroke="#3B82F6"
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Precision core nexus */}
      <circle cx="32" cy="32" r="3.4" fill="#FAFAFA" />
    </svg>
  );
};

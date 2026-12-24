// Sock Graveyard Theme - Spooky Dark Mode Design System

import { Platform } from 'react-native';

export const theme = {
  // Loaded by public/index.html, so only on the web
  fonts: {
    display: Platform.select({ web: "'Grenze Gotisch', Grenze, Georgia, serif" }),
    body: Platform.select({ web: 'Grenze, Georgia, serif' }),
  },

  // Core Colors - Dark graveyard palette
  colors: {
    // Backgrounds - Night sky theme
    background: '#14172b', // Deep midnight blue background
    surface: '#1e2240', // Card/surface background with blue tint
    surfaceLight: '#2a2f55', // Lighter surface with night sky feel
    overlay: 'rgba(20, 23, 43, 0.95)', // Semi-transparent overlay
    
    // Primary - Moonlight
    primary: '#f3e0a0', // Moonlight
    primaryLight: '#fff0bd', // Brighter moonlight
    primaryDark: '#c9b776', // Moon behind a cloud
    
    // Accent - Moss, for links and highlights
    accent: '#a3c78f', // Moss
    accentDark: '#7fa36d', // Moss in the shade
    
    // Graveyard colors
    moss: '#40583f', // The hill that the graves stand on
    ink: '#241d22', // Lettering on stone and on light buttons
    rope: '#b9b3a4', // Clothesline
    peg: '#c79a62', // Clothes pegs
    tombstone: '#454a70', // Dark blue-gray for borders
    mist: 'rgba(163, 199, 143, 0.1)', // Mist
    fog: 'rgba(191, 193, 208, 0.12)', // Fog
    nightSky: '#14172b', // Deep night sky
    starLight: 'rgba(255, 255, 255, 0.05)', // Subtle star shimmer
    
    // Status colors
    success: '#a3c78f', // Matched/success
    warning: '#ffa94d', // Warning
    danger: '#ff8a80', // Delete/danger
    info: '#4d9dff', // Info
    
    // Text
    text: '#f3f1ea', // Primary text
    textSecondary: '#bfc1d0', // Secondary text
    textMuted: '#a2a5bb', // Muted text
    textInverse: '#0a0a0f', // Text on light backgrounds
    
    // Ghost-specific
    ghostWhite: '#f0f0ff',
    ghostGlow: 'rgba(0, 0, 0, 0.35)',
    
    // Match/heart colors
    heartGlow: '#ff6b9d',
    heartDark: '#cc4d7a',
  },
  
  // Typography
  typography: {
    h1: {
      fontSize: 32,
      fontWeight: '700' as const,
      letterSpacing: 0.5,
    },
    h2: {
      fontSize: 24,
      fontWeight: '600' as const,
      letterSpacing: 0.3,
    },
    h3: {
      fontSize: 20,
      fontWeight: '600' as const,
    },
    body: {
      fontSize: 16,
      fontWeight: '400' as const,
    },
    bodySmall: {
      fontSize: 14,
      fontWeight: '400' as const,
    },
    caption: {
      fontSize: 12,
      fontWeight: '400' as const,
    },
    button: {
      fontSize: 16,
      fontWeight: '600' as const,
    },
  },
  
  // Spacing
  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
  },
  
  // Border radius
  borderRadius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    round: 999,
  },
  
  // Shadows
  shadows: {
    small: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 2,
    },
    medium: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 4,
    },
    large: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.4,
      shadowRadius: 16,
      elevation: 8,
    },
    glow: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.5,
      shadowRadius: 12,
      elevation: 6,
    },
  },
  
  // Animations
  animations: {
    fast: 200,
    normal: 300,
    slow: 500,
  },
};

// Ghost emoji variations for different states
export const GHOST_EMOJIS = {
  default: '👻',
  happy: '😊👻',
  sad: '😢👻',
  search: '🔍👻',
  upload: '📤👻',
  matched: '💕👻',
  lonely: '🥺👻',
};

// Sock-related emojis
export const SOCK_EMOJIS = {
  single: '🧦',
  pair: '🧦',
  ghost: '👻',
  matched: '💕',
  heart: '❤️',
  sparkle: '✨',
  rip: '🪦',
  moon: '🌙',
  star: '⭐',
};

export type Theme = typeof theme;

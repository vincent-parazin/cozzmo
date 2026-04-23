// COZZMO color palette — modern and college-friendly with Mizzou gold
export const Colors = {
  // Primary brand colors
  primary: '#F1B82D',        // Mizzou Gold
  primaryDark: '#D4A017',    // Darker gold for pressed states
  primaryLight: '#F5CC6A',   // Lighter gold for highlights

  // Secondary / accent
  secondary: '#1A1A2E',      // Deep navy-black (modern dark base)
  secondaryDark: '#0F0F1A',
  secondaryLight: '#2D2D4A',

  // Neutral backgrounds
  background: '#0F0F1A',     // Dark app background
  surface: '#1C1C2E',        // Card/surface background
  surfaceElevated: '#252540', // Slightly elevated surface

  // Text
  textPrimary: '#FFFFFF',
  textSecondary: '#B0B0C8',
  textMuted: '#6B6B8A',
  textOnPrimary: '#1A1A2E',  // Text on gold background

  // Status / semantic colors
  success: '#4CAF82',
  successLight: '#E8F5EE',
  error: '#FF5252',
  errorLight: '#FFEAEA',
  warning: '#FFB74D',
  warningLight: '#FFF3E0',
  info: '#42A5F5',
  infoLight: '#E3F2FD',

  // Border & dividers
  border: '#2A2A40',
  borderLight: '#3A3A55',
  divider: '#1E1E30',

  // Tab bar
  tabBarBackground: '#141424',
  tabBarActive: '#F1B82D',
  tabBarInactive: '#4A4A6A',

  // Overlays
  overlay: 'rgba(0, 0, 0, 0.6)',
  overlayLight: 'rgba(0, 0, 0, 0.3)',

  // QR / Scanner accent
  scannerAccent: '#F1B82D',
  scannerOverlay: 'rgba(15, 15, 26, 0.7)',

  // Heat map gradient colors (for Google Maps heatmap)
  heatmapLow: 'rgba(241, 184, 45, 0.3)',
  heatmapMid: 'rgba(241, 184, 45, 0.6)',
  heatmapHigh: 'rgba(255, 80, 80, 0.9)',

  // Streak / gamification
  streakFire: '#FF6B35',
  streakGold: '#F1B82D',
  rewardBadge: '#9C27B0',

  // White & transparent utilities
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export type ColorKey = keyof typeof Colors;

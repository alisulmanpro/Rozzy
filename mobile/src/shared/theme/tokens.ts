export const fonts = {
  heading: 'Poppins',
  body: 'Inter',
  /** Urdu script (what the phone heard). Noto Nastaliq needs a tall line height. */
  urdu: 'NotoNastaliqUrdu',
} as const;

export const fontSizes = {
  caption: 13,
  small: 14,
  body: 15,
  bodyLarge: 16,
  input: 17,
  heading: 22,
  title: 26,
  display: 28,
} as const;

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 12,
  md: 14,
  lg: 16,
  xl: 18,
  xxl: 20,
  sheet: 28,
  pill: 999,
} as const;

export const sizes = {
  touchTarget: 48,
  inputHeight: 54,
  buttonHeight: 56,
  segmentedHeight: 52,
  searchBarHeight: 50,
  tabBarHeight: 76,
} as const;

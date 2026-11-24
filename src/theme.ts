import { useColorScheme } from 'react-native';

export type Colors = {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textSecondary: string;
  accent: string;
  accentText: string;
  danger: string;
  warning: string;
};

const light: Colors = {
  background: '#F2F5F8',
  surface: '#FFFFFF',
  surfaceAlt: '#E6ECF2',
  border: '#D5DDE5',
  text: '#0E1A24',
  textSecondary: '#5A6B7A',
  accent: '#0A72C2',
  accentText: '#FFFFFF',
  danger: '#C62828',
  warning: '#9A6400',
};

const dark: Colors = {
  background: '#0A1117',
  surface: '#141E27',
  surfaceAlt: '#1E2C38',
  border: '#2A3A48',
  text: '#ECF2F7',
  textSecondary: '#93A5B5',
  accent: '#4DA8F0',
  accentText: '#04121E',
  danger: '#EF6B6B',
  warning: '#E5B04A',
};

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, pill: 999 } as const;

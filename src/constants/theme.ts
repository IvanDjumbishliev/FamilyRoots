import { Platform } from 'react-native';

import {
  brand,
  darkBotanical,
  darkColors,
  lightBotanical,
  lightColors,
} from '@/constants/palette';

const editorialSerif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  web: 'Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif',
});

const shared = {
  typography: {
    display: {
      fontFamily: editorialSerif,
      fontSize: 54,
      lineHeight: 60,
      fontWeight: '400',
    },
    title: {
      fontFamily: editorialSerif,
      fontSize: 32,
      lineHeight: 39,
      fontWeight: '700',
    },
    heading: {
      fontFamily: editorialSerif,
      fontSize: 22,
      lineHeight: 29,
      fontWeight: '600',
    },
    body: { fontSize: 16, lineHeight: 25 },
    label: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
    detail: { fontSize: 13.5, lineHeight: 19 },
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 },
  borders: { width: 1, control: 12, card: 20, hero: 28 },
  layout: { contentWidth: 1140, controlHeight: 46, tablet: 640, desktop: 1024 },
} as const;

function createTheme(
  colors: typeof lightColors,
  botanical: typeof lightBotanical,
  cardShadow: string,
  floatingShadow: string,
) {
  return {
    ...shared,
    brand,
    colors,
    botanical,
    shadows: {
      card: Platform.select({
        android: { elevation: 2 },
        default: { boxShadow: cardShadow },
      }),
      floating: Platform.select({
        android: { elevation: 6 },
        default: { boxShadow: floatingShadow },
      }),
    },
  };
}

export const themes = {
  light: createTheme(
    lightColors,
    lightBotanical,
    '0px 6px 24px rgba(27, 45, 35, 0.07)',
    '0px 12px 34px rgba(23, 43, 33, 0.14)',
  ),
  dark: createTheme(
    darkColors,
    darkBotanical,
    '0px 6px 24px rgba(0, 0, 0, 0.28)',
    '0px 14px 38px rgba(0, 0, 0, 0.46)',
  ),
};

export type Theme = (typeof themes)['light'];
export type AppearancePreference = 'system' | keyof typeof themes;

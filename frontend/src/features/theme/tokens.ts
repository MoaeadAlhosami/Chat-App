export type ThemeTokens = {
  primary: string; secondary: string; accent: string;
  bg: string; text: string; muted: string;
  success: string; warning: string; danger: string;
};

export const lightTokens: ThemeTokens = {
  primary: '59 130 246',
  secondary: '99 102 241',
  accent: '236 72 153',
  bg: '250 250 250',
  text: '15 23 42',
  muted: '100 116 139',
  success: '34 197 94',
  warning: '234 179 8',
  danger: '239 68 68'
};

export const darkTokens: ThemeTokens = {
  primary: '96 165 250',
  secondary: '129 140 248',
  accent: '244 114 182',
  bg: '15 23 42',
  text: '226 232 240',
  muted: '148 163 184',
  success: '74 222 128',
  warning: '250 204 21',
  danger: '248 113 113'
};

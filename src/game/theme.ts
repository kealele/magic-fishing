/** Визуальные константы прототипа. */
export const THEME = {
  font: 'system-ui, "Segoe UI", Roboto, sans-serif',
  text: '#eaf6ff',
  textDim: '#8fb3c9',
  panel: 0x0b2233,
  panelBorder: 0x2f6a8a,
  accent: 0x9fe8ff,
  stroke: 0x9fe8ff,
  fail: 0xff6b6b,
  near: 0xffd36b,
  skyTop: 0x0b1c33,
  skyBottom: 0x1d3f5e,
  waterTop: 0x0f4a63,
  waterBottom: 0x041722,
} as const;

export const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

export const textStyle = (size: number, color: string = THEME.text, extra: Record<string, unknown> = {}) => ({
  fontFamily: THEME.font,
  fontSize: `${size}px`,
  color,
  resolution: Math.min(2, window.devicePixelRatio || 1),
  ...extra,
});

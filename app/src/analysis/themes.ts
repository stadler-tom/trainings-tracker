// Colour schemes of the PC analysis, each in a light and a dark variant; both choices are kept in the browser.
// Traffic-light colours (rising / stalled / falling) are the same in every scheme, with their own dark values.

export interface Theme {
  id: string;
  name: string;
  accent: string;                  // navigation, active buttons, frames
  chart: string;                   // e1RM line, bars
  record: string;                  // record marks
  bg: string;
  surface: string;
  text: string;
  muted: string;
  line: string;
  line2: string;
  neutral: string;
  dark: Omit<Theme, 'id' | 'name' | 'dark'>;
}

export const THEMES: Theme[] = [
  { id: 'navy', name: 'Dunkelblau & Amber', accent: '#1e3a8a', chart: '#1e3a8a', record: '#b45309', bg: '#f1f4f9',
    surface: '#ffffff', text: '#111b33', muted: '#4a5674', line: '#dde3ee', line2: '#c5cfe0', neutral: '#a2b0cb',
    dark: { accent: '#8fb0ff', chart: '#8fb0ff', record: '#f59e0b', bg: '#0e1320', surface: '#182033', text: '#e7ecf5', muted: '#9aa6bf', line: '#26304a', line2: '#36425f', neutral: '#5d6b8a' } },
  { id: 'petrol', name: 'Petrol & Orange', accent: '#0f766e', chart: '#0f766e', record: '#c2410c', bg: '#eef3f3',
    surface: '#ffffff', text: '#12262b', muted: '#4b5f63', line: '#dbe5e6', line2: '#c3d2d4', neutral: '#9db4b7',
    dark: { accent: '#2dd4bf', chart: '#2dd4bf', record: '#fb923c', bg: '#0c1615', surface: '#15221f', text: '#e3efed', muted: '#93aba7', line: '#22332f', line2: '#30453f', neutral: '#5b7672' } },
  { id: 'slate', name: 'Schiefer & Grün', accent: '#15803d', chart: '#334155', record: '#15803d', bg: '#f1f5f9',
    surface: '#ffffff', text: '#0f172a', muted: '#475569', line: '#e2e8f0', line2: '#cbd5e1', neutral: '#94a3b8',
    dark: { accent: '#4ade80', chart: '#a5b4cc', record: '#4ade80', bg: '#0f141c', surface: '#1a2130', text: '#e6ebf2', muted: '#98a3b5', line: '#273042', line2: '#374257', neutral: '#64748b' } },
  { id: 'red', name: 'Rot wie die alte App', accent: '#c62828', chart: '#c62828', record: '#2563eb', bg: '#f3f4f6',
    surface: '#ffffff', text: '#1f2937', muted: '#4b5563', line: '#e5e7eb', line2: '#d1d5db', neutral: '#9ca3af',
    dark: { accent: '#f87171', chart: '#f87171', record: '#60a5fa', bg: '#121315', surface: '#1d1f23', text: '#ececef', muted: '#a1a5ad', line: '#2c2f35', line2: '#3b3f47', neutral: '#6b7280' } },
];

const THEME_KEY = 'tt.analysis.theme';

export function loadThemeId(): string {
  try {
    const id = localStorage.getItem(THEME_KEY);
    if (id && THEMES.some((t) => t.id === id)) return id;
  } catch {
    // storage unavailable: default scheme
  }
  return THEMES[0].id;
}

export function saveThemeId(id: string): void {
  try {
    localStorage.setItem(THEME_KEY, id);
  } catch {
    // ignore: the choice lasts for this visit
  }
}

export type Mode = 'light' | 'dark';
const MODE_KEY = 'tt.analysis.mode';

export function loadMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveMode(mode: Mode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // ignore: the choice lasts for this visit
  }
}

// status colours (good / warning / bad / info) and the volume heat map, light and dark
const STATUS: Record<Mode, Record<string, string>> = {
  light: { good: '#15803d', 'good-bg': '#dcfce7', 'good-text': '#166534', warn: '#b45309', 'warn-bg': '#fef3c7', 'warn-text': '#92400e',
    bad: '#b91c1c', 'bad-bg': '#fee2e2', 'bad-text': '#7f1d1d', info: '#1d4ed8', 'info-bg': '#dbeafe', 'info-text': '#1e40af',
    'band': '#dcfce7', 'band-line': '#86efac', 'heat-under': '#fde68a', 'heat-in': '#bbf7d0', 'heat-text': '#1f2937', rim: 'rgb(255 255 255 / 45%)' },
  dark: { good: '#4ade80', 'good-bg': '#14532d', 'good-text': '#bbf7d0', warn: '#fbbf24', 'warn-bg': '#422006', 'warn-text': '#fde68a',
    bad: '#f87171', 'bad-bg': '#450a0a', 'bad-text': '#fecaca', info: '#60a5fa', 'info-bg': '#172554', 'info-text': '#bfdbfe',
    'band': 'rgb(34 197 94 / 16%)', 'band-line': '#22c55e', 'heat-under': '#a16207', 'heat-in': '#15803d', 'heat-text': '#f8fafc', rim: 'rgb(255 255 255 / 10%)' },
};

/** CSS custom properties for the page root. */
export function themeStyle(theme: Theme, mode: Mode = 'light'): Record<string, string> {
  const c = mode === 'dark' ? theme.dark : theme;
  const style: Record<string, string> = {
    '--a-accent': c.accent, '--a-chart': c.chart, '--a-record': c.record, '--a-bg': c.bg,
    '--a-surface': c.surface, '--a-text': c.text, '--a-muted': c.muted, '--a-line': c.line,
    '--a-line2': c.line2, '--a-neutral': c.neutral, 'color-scheme': mode,
  };
  for (const [key, value] of Object.entries(STATUS[mode])) style[`--a-${key}`] = value;
  return style;
}

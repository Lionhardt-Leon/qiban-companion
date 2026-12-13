/* Pure dual-theme token table & contrast resolver (zero DOM, synced with iOS/Android native palettes). */

export const DEFAULT_THEME_MODE = 'obsidian';

export const THEME_PALETTES = Object.freeze({
  obsidian: Object.freeze({
    id: 'obsidian',
    label: '暗夜丝绒',
    colorScheme: 'dark',
    canvas: '#0C0D12',
    surface: '#151722',
    elevated: '#1C1F2E',
    drawer: 'rgba(18, 20, 29, 0.96)',
    border: 'rgba(255, 255, 255, 0.08)',
    defaultAccentId: 'champagne',
    accentIds: Object.freeze(['champagne', 'amethyst'])
  }),
  paper: Object.freeze({
    id: 'paper',
    label: '暖调宣纸',
    colorScheme: 'light',
    canvas: '#F7F4EE',
    surface: '#FFFDF9',
    elevated: '#EFEAE0',
    drawer: 'rgba(250, 247, 241, 0.97)',
    border: 'rgba(38, 32, 24, 0.09)',
    defaultAccentId: 'daiblue',
    accentIds: Object.freeze(['daiblue', 'plum'])
  })
});

export const ACCENT_PRESETS = Object.freeze([
  { id: 'champagne', name: '香槟金', color: '#DFC191', mode: 'obsidian' },
  { id: 'amethyst', name: '柔紫晶', color: '#9B87F5', mode: 'obsidian' },
  { id: 'daiblue', name: '黛蓝', color: '#3B5B8C', mode: 'paper' },
  { id: 'plum', name: '绛紫', color: '#7C4D6B', mode: 'paper' },
  { id: 'sage', name: '苔雾绿', color: '#4D8B72', mode: 'both' },
  { id: 'slate', name: '雾蓝灰', color: '#5B6B8C', mode: 'both' }
]);

const DEFAULT_ACCENT_BY_MODE = Object.freeze({
  obsidian: 'champagne',
  paper: 'daiblue'
});

const PAIRED_ACCENT_SWITCH = Object.freeze({
  champagne: 'daiblue',
  amethyst: 'plum',
  daiblue: 'champagne',
  plum: 'amethyst'
});

export function normalizeThemeMode(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'paper' || s === 'light') return 'paper';
  if (s === 'obsidian' || s === 'dark') return 'obsidian';
  return DEFAULT_THEME_MODE;
}

export function pairedAccentForMode(currentAccentId, nextMode) {
  const mode = normalizeThemeMode(nextMode);
  const preset = ACCENT_PRESETS.find(p => p.id === currentAccentId);
  if (!preset || preset.mode === 'both' || preset.mode === mode) return currentAccentId || DEFAULT_ACCENT_BY_MODE[mode];
  return PAIRED_ACCENT_SWITCH[preset.id] || DEFAULT_ACCENT_BY_MODE[mode];
}

export function computeAccentInk(hexColor = '#DFC191') {
  const m = String(hexColor || '').trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return '#FFFFFF';
  const num = parseInt(m[1], 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma >= 0.68 ? '#111218' : '#FFFDF9';
}

export function resolveThemeVisuals(theme = {}) {
  const mode = normalizeThemeMode(theme.mode);
  const palette = THEME_PALETTES[mode];
  const preset = ACCENT_PRESETS.find(p => p.id === theme.accentId);
  const customOk = theme.accentId === 'custom' && /^#[0-9a-f]{6}$/i.test(theme.customAccent || '');
  const accent = customOk ? theme.customAccent : (preset?.color || ACCENT_PRESETS.find(p => p.id === palette.defaultAccentId).color);
  return {
    mode,
    palette,
    accent,
    accentInk: computeAccentInk(accent)
  };
}

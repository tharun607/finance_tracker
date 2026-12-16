import type { TextStyle } from 'react-native'
import { useAppStore } from './store/useAppStore'

const dark = {
  isDark: true,
  background: '#0B1016', surface: '#141C25', raised: '#202B37', border: '#293540',
  text: '#F4F7FA', muted: '#A1AFBF', primary: '#65E5C1', onPrimary: '#092920',
  tint: '#173B35', positive: '#66E3AE', negative: '#FF8C94',
  blue: '#86BBFF', violet: '#B7A3FF', gold: '#F2C276', scrim: 'rgba(0, 6, 13, 0.64)',
}
export type Palette = typeof dark

const light: Palette = {
  isDark: false,
  background: '#F4F7FA', surface: '#FFFFFF', raised: '#EAF0F5', border: '#DDE4EB',
  text: '#121D2A', muted: '#546578', primary: '#006C55', onPrimary: '#FFFFFF',
  tint: '#D7F5EB', positive: '#007153', negative: '#BE374A',
  blue: '#225EB4', violet: '#7046C4', gold: '#915B06', scrim: 'rgba(7, 16, 30, 0.42)',
}

export function useTheme() {
  return useAppStore(s => s.settings.theme === 'light' ? light : dark)
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, page: 20, xl: 24, xxl: 32 }
export const numeric: TextStyle = { fontVariant: ['tabular-nums'] }
export const typography = {
  hero: { ...numeric, fontSize: 38, fontWeight: '700', letterSpacing: -1.4 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.7 },
  heading: { fontSize: 18, fontWeight: '600', letterSpacing: -0.4 },
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 14, fontWeight: '600' },
  small: { fontSize: 13, fontWeight: '500' },
  caption: { fontSize: 12, fontWeight: '500' },
} satisfies Record<string, TextStyle>

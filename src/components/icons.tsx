import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import type { Account } from '../types'
import { useTheme, type Palette } from '../theme'
import type { IconName } from './ui'

type Glyph = readonly [IconName, 'blue' | 'violet' | 'gold' | 'primary' | 'negative' | 'positive']
export const accountIcons: Record<Account['type'], Glyph> = {
  bank: ['business-outline', 'blue'], cash: ['cash-outline', 'primary'],
  savings: ['wallet-outline', 'violet'], credit: ['card-outline', 'gold'],
}

const categories = new Map<string, Glyph>(Object.entries<Glyph>({
  'Food & Dining': ['restaurant-outline', 'gold'],
  Groceries: ['basket-outline', 'positive'],
  Transport: ['bus-outline', 'blue'],
  'Hostel/Rent': ['home-outline', 'violet'],
  Utilities: ['flash-outline', 'gold'],
  Shopping: ['bag-handle-outline', 'negative'],
  Health: ['medkit-outline', 'negative'],
  Entertainment: ['film-outline', 'violet'],
  Education: ['school-outline', 'blue'],
  Subscriptions: ['repeat-outline', 'primary'],
  'Salary/Allowance': ['wallet-outline', 'positive'],
  Transfer: ['swap-horizontal', 'blue'],
}))

export function categoryGlyph(name: string, c: Palette) {
  const [icon, tone] = categories.get(name) ?? ['pricetags-outline', 'primary']
  return { icon, color: c[tone] }
}

export function CategoryIcon({ name, size = 40 }: { name: string; size?: number }) {
  const { icon, color } = categoryGlyph(name, useTheme())
  return (
    <View style={{
      backgroundColor: color + '1A', alignItems: 'center', justifyContent: 'center',
      width: size, height: size, borderRadius: size * 0.34,
    }}>
      <Ionicons name={icon} size={size * 0.5} color={color} />
    </View>
  )
}

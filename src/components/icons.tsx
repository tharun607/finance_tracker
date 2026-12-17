import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import type { Account, Category } from '../types'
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

function glyph([fallback, tone]: Glyph, c: Palette, item?: Category | Account) {
  const icon = item?.icon && Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, item.icon) ? item.icon as IconName : fallback
  return { icon, color: item?.color ?? c[tone] }
}

export function accountGlyph(account: Account, c: Palette) {
  return glyph(accountIcons[account.type], c, account)
}

export function categoryGlyph(category: string | Category, c: Palette) {
  const name = typeof category === 'string' ? category : category.name
  return glyph(categories.get(name) ?? ['pricetags-outline', 'primary'], c,
    typeof category === 'string' ? undefined : category)
}

export function CategoryIcon({ name, size = 40 }: { name: string | Category; size?: number }) {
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

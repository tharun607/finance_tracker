import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { spacing, useTheme } from '../theme'
import type { DateRange, Period } from '../utils/analytics'
import { months } from '../utils/dates'
import { IconButton, Label, Touchable } from './ui'

type Props<T extends string> = {
  title: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  children: ReactNode
}

export function TabPage<T extends string>({ title, options, value, onChange, children }: Props<T>) {
  const c = useTheme()
  const { top } = useSafeAreaInsets()
  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingTop: top + spacing.lg }]}>
      <Label variant="title" accessibilityRole="header">{title}</Label>
      <View style={[styles.tabs, { backgroundColor: c.surface }]}>
        {options.map(option => {
          const selected = value === option
          return (
            <Touchable key={option} accessibilityRole="tab" accessibilityState={{ selected }}
              style={[styles.tab, selected && { backgroundColor: c.primary }]} onPress={() => onChange(option)}>
              <Label variant="label" color={selected ? c.onPrimary : c.muted} numberOfLines={1} adjustsFontSizeToFit>
                {option}
              </Label>
            </Touchable>
          )
        })}
      </View>
      {children}
    </ScrollView>
  )
}

export function shortDate(date: string, year = false) {
  const month = months[Number(date.slice(5, 7)) - 1].slice(0, 3)
  return Number(date.slice(8, 10)) + ' ' + month + (year ? ' ' + date.slice(0, 4) : '')
}

export function periodTitle(period: Period, { start, end }: DateRange) {
  if (period === 'Year') return start.slice(0, 4)
  if (period === 'Month') return months[Number(start.slice(5, 7)) - 1] + ' ' + start.slice(0, 4)
  if (start === end) return shortDate(start, true)
  return shortDate(start, start.slice(0, 4) !== end.slice(0, 4)) + ' – ' + shortDate(end, true)
}

export function PeriodNavigator({ period, range, move }: {
  period: Period; range: DateRange; move: (step: number) => void
}) {
  const navigate = period !== 'All Time'
  return (
    <View style={styles.nav}>
      {navigate && <IconButton name="chevron-back" label={'Previous ' + period.toLowerCase()} onPress={() => move(-1)} />}
      <Label variant="label" style={styles.center} accessibilityLiveRegion="polite">
        {periodTitle(period, range)}
      </Label>
      {navigate && <IconButton name="chevron-forward" label={'Next ' + period.toLowerCase()} onPress={() => move(1)} />}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { gap: spacing.lg, paddingHorizontal: spacing.page, paddingBottom: 72 },
  tabs: { flexDirection: 'row', borderRadius: 16, padding: spacing.xs },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 12 },
  nav: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  center: { flex: 1, textAlign: 'center', fontSize: 16 },
})

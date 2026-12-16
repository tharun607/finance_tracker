import { StyleSheet, View } from 'react-native'
import { numeric, spacing, useTheme } from '../../theme'
import type { cashFlow } from '../../utils/analytics'
import { Card, Label, Money } from '../ui'

export function CashFlow({ incomePaise, expensePaise, netPaise, savingsRate }: ReturnType<typeof cashFlow>) {
  const c = useTheme()
  const bars = [
    { name: 'Income', value: incomePaise, color: c.positive },
    { name: 'Expense', value: expensePaise, color: c.negative },
  ]
  const peak = Math.max(incomePaise, expensePaise, 1)
  const tone = savingsRate === null ? c.muted : savingsRate < 0 ? c.negative : c.positive
  return (
    <Card>
      <View style={styles.row}>
        <Label variant="heading">Cash flow</Label>
        <Label variant="small" color={tone} style={[styles.badge, { backgroundColor: tone + '1A' }]}>
          Savings rate {savingsRate === null ? '—' : Number(savingsRate.toFixed(1)) + '%'}
        </Label>
      </View>
      <View style={styles.row}>
        {bars.map(bar => (
          <View key={bar.name} style={styles.column}>
            <View style={styles.plot}>
              <View style={[styles.bar, { backgroundColor: bar.color,
                height: bar.value ? Math.max(2, bar.value / peak * 80) : 0 }]} />
            </View>
            <Label variant="small" color={c.muted}>{bar.name}</Label>
            <Money variant="label" paise={bar.value} />
          </View>
        ))}
      </View>
      <View style={[styles.row, styles.net, { borderTopColor: c.border }]}>
        <Label variant="small" color={c.muted}>Net savings</Label>
        <Money variant="label" color={netPaise < 0 ? c.negative : c.text} paise={netPaise} style={{ flexShrink: 1 }} />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  badge: { ...numeric, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 16, flexShrink: 1 },
  column: { flex: 1, alignItems: 'center', gap: spacing.xs },
  plot: { justifyContent: 'flex-end', height: 80, marginBottom: 4 },
  bar: { width: 56, borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  net: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
})

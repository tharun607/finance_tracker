import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { PieChart } from 'react-native-gifted-charts'
import { useAppStore } from '../../store/useAppStore'
import { numeric, spacing, useTheme } from '../../theme'
import type { Transaction } from '../../types'
import { categoryTotals } from '../../utils/analytics'
import { shortDate } from '../TabPage'
import { Card, Label, Money, Sheet, Touchable } from '../ui'

type Props = { entries: Transaction[]; total: number; title: string }

export function CategoryBreakdown({ entries, total, title }: Props) {
  const c = useTheme()
  const categories = useAppStore(s => s.categories)
  const accounts = useAppStore(s => s.accounts)
  // null is a real group for expenses with no category.
  const [selected, setSelected] = useState<number | null>()
  const colors = [c.primary, c.blue, c.gold, c.violet, c.negative,
    '#26ABC6', '#DB789F', '#A0BA49', '#E8864D', '#778AE0', '#4BAB8C', '#A28A72']
  const rows = categoryTotals(entries).map(({ categoryId, amountPaise, percentage }, i) => ({
    categoryId, percentage, value: amountPaise,
    color: categories.find(cat => cat.id === categoryId)?.color ?? colors[i % colors.length],
    name: categories.find(cat => cat.id === categoryId)?.name ?? 'Uncategorised',
    onPress: () => setSelected(categoryId),
  }))
  const group = rows.find(row => row.categoryId === selected)

  return (
    <Card>
      <Label variant="heading">Category breakdown</Label>
      <View style={styles.donut}>
        <PieChart donut radius={92} innerRadius={70} innerCircleColor={c.surface}
          data={rows.length ? rows : [{ value: 1, color: c.raised }]}
          strokeColor={c.surface} strokeWidth={rows.length > 1 ? 2 : 0}
          centerLabelComponent={() => (
            <View style={styles.center}>
              <Label variant="caption" color={c.muted}>Total spent</Label>
              <Money variant="heading" paise={total} />
            </View>
          )} />
      </View>
      {rows.length === 0 && (
        <Label variant="small" color={c.muted} style={{ textAlign: 'center' }}>No spending to break down</Label>
      )}
      <View>
        {rows.map(row => (
          <Touchable key={row.categoryId ?? 'none'} accessibilityHint="Show expenses in this category"
            style={[styles.row, styles.category, { borderTopColor: c.border }]} onPress={row.onPress}>
            <View style={[styles.dot, { backgroundColor: row.color }]} />
            <Label variant="label" style={styles.grow} numberOfLines={2}>{row.name}</Label>
            <View style={styles.values}>
              <Money variant="label" paise={row.value} />
              <Label variant="caption" style={numeric} color={c.muted}>{Number(row.percentage.toFixed(1))}%</Label>
            </View>
            <Ionicons name="chevron-forward" size={16} color={c.muted} />
          </Touchable>
        ))}
      </View>
      {group && (
        <Sheet title="Category expenses" onClose={() => setSelected(undefined)}>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: group.color }]} />
            <View style={styles.grow}>
              <Label variant="label">{group.name}</Label>
              <Label variant="caption" color={c.muted}>{title}</Label>
            </View>
            <Money variant="heading" style={styles.values} paise={group.value} />
          </View>
          <Card>
            {entries.filter(tx => tx.type === 'expense' && tx.categoryId === selected)
              .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
              .map(tx => (
                <View key={tx.id} style={styles.row}>
                  <View style={styles.grow}>
                    <Label variant="label" numberOfLines={2}>{tx.note || group.name}</Label>
                    <Label variant="caption" color={c.muted}>
                      {shortDate(tx.date, true)} · {accounts.find(a => a.id === tx.accountId)?.name ?? 'Unknown account'}
                    </Label>
                  </View>
                  <Money variant="label" paise={tx.amountPaise} style={styles.values} />
                </View>
              ))}
          </Card>
        </Sheet>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  donut: { alignItems: 'center', paddingVertical: spacing.sm },
  center: { alignItems: 'center', gap: spacing.xs, width: 124 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, gap: spacing.xs },
  values: { alignItems: 'flex-end', maxWidth: '45%', gap: spacing.xs },
  category: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.md },
  dot: { height: 11, width: 11, borderRadius: 6 },
})

import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CashFlow } from '../../src/components/charts/CashFlow'
import { CategoryBreakdown } from '../../src/components/charts/CategoryBreakdown'
import { SpendingTrend } from '../../src/components/charts/SpendingTrend'
import { PeriodNavigator, periodTitle, shortDate, TabPage } from '../../src/components/TabPage'
import { Card, Label, Money } from '../../src/components/ui'
import { useAppStore } from '../../src/store/useAppStore'
import { numeric, spacing, useTheme } from '../../src/theme'
import {
  averageDailySpend, cashFlow, filterPeriod, highestSpendingDay, monthOverMonth,
  periodRange, periods, shiftPeriod, spendingBuckets, type Period, type SpendingBucket,
} from '../../src/utils/analytics'
import { months } from '../../src/utils/dates'
import { useToday } from '../../src/utils/useToday'

type InsightsProps = {
  average: number
  highest: SpendingBucket | null
  comparison: string
  change: number | null
}

function Insights({ average, highest, comparison, change }: InsightsProps) {
  const c = useTheme()
  const index = Number(comparison.slice(5, 7)) - 1
  const color = change === null || change === 0 ? c.muted : change > 0 ? c.negative : c.positive
  return (
    <Card style={styles.strip}>
      <View style={styles.stat}>
        <Label variant="caption" color={c.muted}>Daily average</Label>
        <Money variant="label" paise={average} />
      </View>
      <View style={[styles.stat, styles.middle, { borderColor: c.border }]}>
        <Label variant="caption" color={c.muted}>Highest day</Label>
        {highest ? (
          <>
            <Money variant="label" paise={highest.amountPaise} />
            <Label variant="caption" color={c.muted}>{shortDate(highest.date, true)}</Label>
          </>
        ) : <Label variant="label">—</Label>}
      </View>
      <View style={styles.stat}>
        <Label variant="caption" color={c.muted}>MoM change</Label>
        <Label variant="label" color={color} style={numeric} numberOfLines={1} adjustsFontSizeToFit>
          {change === null ? '—' : (change > 0 ? '+' : '') + Number(change.toFixed(1)) + '%'}
        </Label>
        <Label variant="caption" color={c.muted}>
          {months[index].slice(0, 3)} vs {months[(index + 11) % 12].slice(0, 3)}
        </Label>
      </View>
    </Card>
  )
}

export default function Stats() {
  const today = useToday()
  const transactions = useAppStore(s => s.transactions)
  const [period, setPeriod] = useState<Period>('Month')
  const [offset, setOffset] = useState(0)
  const { range, entries, buckets, flow, insights } = useMemo(() => {
    const range = periodRange(period, shiftPeriod(period, today, offset), transactions)
    const entries = filterPeriod(transactions, range)
    const comparison = range.start <= today && today <= range.end ? today : range.end
    return {
      range, entries, flow: cashFlow(entries), buckets: spendingBuckets(entries, period, range),
      insights: {
        average: averageDailySpend(entries, range, today),
        highest: highestSpendingDay(entries),
        comparison, change: monthOverMonth(transactions, comparison),
      },
    }
  }, [period, offset, transactions, today])

  return (
    <TabPage title="Stats" options={periods} value={period} onChange={value => {
      setPeriod(value)
      setOffset(0)
    }}>
      <PeriodNavigator period={period} range={range} move={step => setOffset(n => n + step)} />
      <SpendingTrend buckets={buckets} period={period} />
      <Insights {...insights} />
      <CategoryBreakdown entries={entries} total={flow.expensePaise} title={periodTitle(period, range)} />
      <CashFlow {...flow} />
    </TabPage>
  )
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md },
  stat: { flex: 1, gap: spacing.xs, alignItems: 'center' },
  middle: { flex: 1.15, borderLeftWidth: 1, borderRightWidth: 1, paddingHorizontal: spacing.xs },
})

import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { BarChart } from 'react-native-gifted-charts'
import { numeric, spacing, typography, useTheme } from '../../theme'
import type { Period, SpendingBucket } from '../../utils/analytics'
import { formatINR } from '../../utils/currency'
import { months } from '../../utils/dates'
import { Card, Label, Money, Touchable } from '../ui'

type Props = { buckets: SpendingBucket[]; period: Period }
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const axisWidth = 44

function dateLabels(date: string, period: Period) {
  const [year, month, day] = date.split('-').map(Number)
  const short = months[month - 1].slice(0, 3)
  const monthly = period === 'Year' || period === 'All Time'
  const full = monthly ? `${months[month - 1]} ${year}` : `${day} ${short} ${year}`
  switch (period) {
    case 'Week': return { full, tick: weekdays[new Date(date).getUTCDay()] }
    case 'Month': return { full, tick: day === 1 || day % 5 === 0 ? String(day) : '' }
    case 'Year': return { full, tick: short[0] }
    case 'All Time': return { full, tick: `${short} ’${date.slice(2, 4)}` }
  }
}

function Plot({ buckets, period, width }: Props & { width: number }) {
  const c = useTheme()
  const [selection, select] = useState<number>()
  const selected = selection === undefined ? undefined : buckets[selection]
  const plotWidth = Math.max(width - axisWidth, period === 'All Time' ? buckets.length * 54 : 0)
  const slot = plotWidth / buckets.length
  const barWidth = Math.min(36, slot * 0.68)
  const gap = slot - barWidth
  const peak = buckets.reduce((max, b) => Math.max(max, b.amountPaise), 0)
  const unit = Math.max(1, 10 ** Math.floor(Math.log10(peak / 3)))
  const step = Math.ceil(peak / 3 / unit) * unit
  const data = buckets.map(({ amountPaise }, i) => ({
    value: amountPaise,
    frontColor: !amountPaise ? 'transparent' : selected && i !== selection ? c.primary + '66' : c.primary,
  }))

  return (
    <>
      <ScrollView horizontal scrollEnabled={plotWidth > width - axisWidth} showsHorizontalScrollIndicator={false}>
        <View style={{ width: plotWidth + axisWidth }}>
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <BarChart data={data} width={plotWidth} height={132} disableScroll disablePress
              barWidth={barWidth} minHeight={2} spacing={gap} initialSpacing={gap / 2} endSpacing={0}
              barBorderTopLeftRadius={4} barBorderTopRightRadius={4}
              noOfSections={3} maxValue={step * 3} yAxisLabelWidth={axisWidth}
              yAxisLabelTexts={[0, 1, 2, 3].map(i => formatINR(i * step, true))}
              yAxisTextStyle={{ ...typography.caption, color: c.muted, fontSize: 11 }}
              yAxisThickness={0} rulesColor={c.border} xAxisColor={c.border} />
          </View>
          {/* Give every bar the full column as a tap target, including zero-spend days. */}
          <View style={[StyleSheet.absoluteFill, { left: axisWidth, flexDirection: 'row' }]}>
            {buckets.map(({ date, amountPaise }, i) => {
              const { tick, full } = dateLabels(date, period)
              return (
                <Touchable key={date} onPress={() => select(i)}
                  style={[styles.column, i === selection && { backgroundColor: c.primary + '12' }]}
                  accessibilityLabel={`${full}, ${formatINR(amountPaise)}`} accessibilityState={{ selected: selection === i }}>
                  <Label variant="caption" color={selection === i ? c.primary : c.muted}
                    numberOfLines={1} maxFontSizeMultiplier={1.1}
                    style={[styles.tick, { width: Math.max(20, slot) }, i === buckets.length - 1 && { alignSelf: 'flex-end' }]}>
                    {tick}
                  </Label>
                </Touchable>
              )
            })}
          </View>
        </View>
      </ScrollView>
      <Label variant="small" color={selected ? c.primary : c.muted} style={styles.readout} accessibilityLiveRegion="polite">
        {selected ? `${dateLabels(selected.date, period).full}  ·  ${formatINR(selected.amountPaise)}`
          : 'Tap a bar for the exact amount'}
      </Label>
    </>
  )
}

export function SpendingTrend({ buckets, period }: Props) {
  const c = useTheme()
  const [width, setWidth] = useState(0)
  const total = buckets.reduce((sum, b) => sum + b.amountPaise, 0)
  return (
    <Card>
      <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ gap: spacing.xs }}>
        <View style={styles.header}>
          <Label variant="heading">Spending trend</Label>
          <Label variant="small" color={c.muted}>{period === 'Week' || period === 'Month' ? 'Daily' : 'Monthly'}</Label>
        </View>
        <Money variant="hero" paise={total} />
      </View>
      {!total ? <Label color={c.muted}>No expenses in this period.</Label> : width > axisWidth && (
        <Plot key={period + buckets[0].date} buckets={buckets} period={period} width={width} />
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  tick: { ...numeric, fontSize: 11, textAlign: 'center' },
  readout: { ...numeric, textAlign: 'center' },
})

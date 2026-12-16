import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Keyboard, StyleSheet, View } from 'react-native'
import { numeric, spacing, useTheme } from '../theme'
import { dateLabel, localDate, months } from '../utils/dates'
import { IconButton, Label, Sheet, Touchable } from './ui'

const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

export function DatePicker({ value, onChange, title = 'Transaction date' }: {
  value: string; onChange: (date: string) => void; title?: string
}) {
  const colors = useTheme()
  const [month, setMonth] = useState<Date | null>(null)
  const today = localDate()
  const label = dateLabel(value, today)
  const showYear = label !== 'Yesterday' && value.slice(0, 4) !== today.slice(0, 4)

  function open() {
    Keyboard.dismiss()
    const start = new Date(`${value.slice(0, 7)}-01T12:00:00`)
    setMonth(Number.isNaN(start.getTime()) ? new Date(`${today.slice(0, 7)}-01T12:00:00`) : start)
  }

  function select(iso: string) {
    onChange(iso)
    setMonth(null)
  }

  function shift(offset: number) {
    if (!month) return
    const next = new Date(month)
    next.setMonth(next.getMonth() + offset)
    if (next.getFullYear() > 0 && next.getFullYear() <= 9999) setMonth(next)
  }

  function calendar(start: Date) {
    const title = `${months[start.getMonth()]} ${start.getFullYear()}`
    const first = (start.getDay() + 6) % 7
    const last = new Date(start)
    last.setMonth(last.getMonth() + 1, 0)
    const prefix = localDate(start).slice(0, 8)
    return (
      <View>
        <View style={styles.row}>
          <IconButton name="play-skip-back-outline" label="Previous year" onPress={() => shift(-12)} />
          <IconButton name="chevron-back" label="Previous month" onPress={() => shift(-1)} />
          <Label variant="label" style={styles.center} accessibilityLiveRegion="polite">{title}</Label>
          <IconButton name="chevron-forward" label="Next month" onPress={() => shift(1)} />
          <IconButton name="play-skip-forward-outline" label="Next year" onPress={() => shift(12)} />
        </View>
        <View style={styles.row}>
          {weekdays.map(day => (
            <Label key={day} variant="caption" color={colors.muted} style={styles.center}>{day}</Label>
          ))}
        </View>
        {Array.from({ length: 6 }, (_, week) => (
          <View key={week} style={styles.row}>
            {weekdays.map((key, column) => {
              const day = week * 7 + column + 1 - first
              if (day < 1 || day > last.getDate()) return <View key={key} style={styles.cell} />
              const iso = prefix + String(day).padStart(2, '0')
              const selected = iso === value
              return (
                <Touchable
                  key={key}
                  accessibilityLabel={`${day} ${title}`}
                  accessibilityState={{ selected }}
                  onPress={() => select(iso)}
                  style={[styles.cell, selected && { backgroundColor: colors.primary }]}
                >
                  <Label variant="label" style={numeric}
                    color={selected ? colors.onPrimary : iso === today ? colors.primary : colors.text}>
                    {day}
                  </Label>
                </Touchable>
              )
            })}
          </View>
        ))}
      </View>
    )
  }

  return (
    <>
      <Touchable accessibilityLabel={`Change date, ${value}`} onPress={open}
        style={[styles.pill, { backgroundColor: colors.raised }]}>
        <Ionicons name="calendar-outline" size={17} color={colors.primary} />
        <Label variant="label">{showYear ? `${label} ${value.slice(0, 4)}` : label}</Label>
        <Ionicons name="chevron-down" size={14} color={colors.muted} />
      </Touchable>
      {month && (
        <Sheet title={title} onClose={() => setMonth(null)}>
          {calendar(month)}
          <Touchable style={[styles.pill, { backgroundColor: colors.tint }]} onPress={() => select(today)}>
            <Label variant="label" color={colors.primary}>Today</Label>
          </Touchable>
        </Sheet>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  center: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  pill: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', minHeight: 44,
    gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 14,
  },
})

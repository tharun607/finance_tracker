import Ionicons from '@expo/vector-icons/Ionicons'
import { Keyboard, StyleSheet, Switch, View } from 'react-native'
import { useAppStore } from '../store/useAppStore'
import { numeric, spacing, useTheme } from '../theme'
import type { Account, Transaction } from '../types'
import { evaluateAmount } from '../utils/calculator'
import { formatINR } from '../utils/currency'
import { normalizeTags } from '../utils/transactionDetails'
import { AmountPad } from './AmountPad'
import { accountGlyph, categoryGlyph } from './icons'
import { Card, Chip, Field, Label, Touchable } from './ui'

type Input<T> = { value: T; onChange: (next: T) => void }

export function EntryType({ value, onChange }: Input<Transaction['type']>) {
  const c = useTheme()
  return (
    <View style={[styles.types, { backgroundColor: c.surface }]}>
      {(['expense', 'income', 'transfer'] as const).map(type => {
        const active = type === value
        return (
          <Touchable key={type} accessibilityState={{ selected: active }} onPress={() => onChange(type)}
            style={[styles.segment, active && { backgroundColor: c.primary }]}>
            <Label variant="label" color={active ? c.onPrimary : c.muted}>
              {type[0].toUpperCase() + type.slice(1)}
            </Label>
          </Touchable>
        )
      })}
    </View>
  )
}

export function AmountEntry({ value, onChange }: Input<string>) {
  const c = useTheme()
  const result = evaluateAmount(value)
  const expression = /[+×÷-]/.test(value) && !/[+×÷-]$/.test(value)
  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.display}>
        <Label variant="hero" numberOfLines={1} adjustsFontSizeToFit color={value ? c.text : c.muted}
          accessibilityLiveRegion="polite" style={{ textAlign: 'center' }}>₹{value || '0'}</Label>
        {expression && (
          <Label variant="small" style={numeric} color={result === null ? c.muted : c.primary}>
            {result === null ? 'Enter a valid calculation' : '= ' + formatINR(result)}
          </Label>
        )}
      </View>
      <AmountPad value={value} onChange={next => { Keyboard.dismiss(); onChange(next) }} />
    </View>
  )
}

export function CategoryGrid({ value, onChange, type }: Input<number | null> & { type: Transaction['type'] }) {
  const c = useTheme()
  const categories = useAppStore(s => s.categories)
  return (
    <View style={{ gap: spacing.md }}>
      <Label variant="label">Category</Label>
      <View style={styles.grid}>
        {categories.filter(cat => cat.type === type && (!cat.archived || value === cat.id)).map(cat => {
          const selected = value === cat.id
          const { icon, color } = categoryGlyph(cat, c)
          return (
            <Touchable key={cat.id} accessibilityState={{ selected }}
              onPress={() => onChange(selected ? null : cat.id)} style={styles.tile}>
              <View style={[styles.inner, { backgroundColor: selected ? c.tint : c.surface,
                borderColor: selected ? c.primary : c.surface }]}>
                <Ionicons name={icon} color={selected ? c.primary : color} size={21} />
                <Label variant="caption" color={selected ? c.primary : c.text}
                  numberOfLines={2} adjustsFontSizeToFit style={{ textAlign: 'center' }}>{cat.name}</Label>
              </View>
            </Touchable>
          )
        })}
      </View>
    </View>
  )
}

export function AccountPicker({ value, onChange, title, exclude }: {
  value?: number; onChange: (a: Account) => void; title: string; exclude?: number
}) {
  const c = useTheme()
  const accounts = useAppStore(s => s.accounts)
  return (
    <View style={{ gap: spacing.md }}>
      <Label variant="label">{title}</Label>
      <View style={styles.wrap}>
        {accounts.filter(a => !a.archived || value === a.id).map(a => (
          <Chip key={a.id} label={a.name} icon={accountGlyph(a, c).icon} selected={a.id === value}
            disabled={a.id === exclude} onPress={() => onChange(a)} />
        ))}
      </View>
    </View>
  )
}

export type LoanForm = { enabled: boolean; person: string; partial: boolean; amount: string }

export function Lending({ value, onChange, total }: Input<LoanForm> & { total: number }) {
  const c = useTheme()
  const update = (change: Partial<LoanForm>) => onChange({ ...value, ...change })
  return (
    <Card>
      <View style={styles.toggle}>
        <Label variant="label" style={{ flex: 1 }}>Paid for a Friend / Lent</Label>
        <Switch accessibilityLabel="Paid for a Friend / Lent" value={value.enabled}
          onValueChange={enabled => update({ enabled })} trackColor={{ true: c.primary, false: c.border }} />
      </View>
      {value.enabled && (
        <>
          <Field value={value.person} onChangeText={person => update({ person })}
            accessibilityLabel="Person’s name" placeholder="Person’s name" autoCapitalize="words" />
          <View style={styles.wrap}>
            <Chip label={'Full · ' + formatINR(total)} selected={!value.partial} onPress={() => update({ partial: false })} />
            <Chip label="Partial" selected={value.partial} onPress={() => update({ partial: true })} />
          </View>
          {value.partial && (
            <Field keyboardType="decimal-pad" accessibilityLabel="Amount lent in rupees" placeholder="Amount lent (₹)"
              value={value.amount} onChangeText={amount => update({ amount })} style={numeric} />
          )}
          <Label variant="small" color={c.muted}>The amount lent will appear in Owed to You.</Label>
        </>
      )}
    </Card>
  )
}

export function Tags({ value, onChange }: Input<string>) {
  const tags = normalizeTags(value)
  function toggle(tag: string) {
    const next = tags.includes(tag) ? tags.filter(t => t !== tag) : [...tags, tag]
    onChange(next.map(t => '#' + t).join(' '))
  }
  return (
    <View style={{ gap: spacing.sm }}>
      <Label variant="label">Tags</Label>
      <Field value={value} onChangeText={onChange} autoCapitalize="none" autoCorrect={false}
        placeholder="Add tags separated by spaces" accessibilityLabel="Tags" />
      <View style={styles.wrap}>
        {normalizeTags([...tags, 'hostel', 'food', 'trip'].join(' ')).map(tag => (
          <Chip key={tag} label={'#' + tag} selected={tags.includes(tag)} onPress={() => toggle(tag)} />
        ))}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  types: { flexDirection: 'row', padding: 4, borderRadius: 15 },
  segment: { flex: 1, minHeight: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  display: { minHeight: 68, justifyContent: 'center', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -3 },
  tile: { width: '25%', padding: 3 },
  inner: {
    borderRadius: 14, minHeight: 72, borderWidth: 1, flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 3, paddingVertical: 7, gap: 5,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
})

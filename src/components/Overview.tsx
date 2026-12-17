import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { useMemo, useState } from 'react'
import { Alert, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { useAppStore } from '../store/useAppStore'
import { numeric, spacing, useTheme } from '../theme'
import { formatINR } from '../utils/currency'
import { monthlySnapshot, outstanding, type FeedItem } from '../utils/dashboard'
import { months } from '../utils/dates'
import { paiseInput, parseAmount } from '../utils/calculator'
import { accountGlyph, categoryGlyph } from './icons'
import { Button, Card, Field, IconButton, Label, Money, Sheet, Touchable } from './ui'

function NetWorth() {
  const c = useTheme()
  const { accounts, debts, debtRepayments, actions } = useAppStore()
  const total = accounts.filter(a => !a.archived).reduce((sum, a) => sum + a.balancePaise, 0)
  const { lent, borrowed } = outstanding(debts, debtRepayments)
  const target = c.isDark ? 'light' : 'dark'
  const toggleTheme = () => actions.settings.set('theme', target)
    .catch(() => Alert.alert('Couldn’t change the theme', 'Try again in a moment.'))

  return (
    <View style={styles.hero}>
      <View style={styles.pattern} pointerEvents="none">
        <Svg width={190} height={150} viewBox="0 0 190 150">
          {Array.from({ length: 18 }, (_, i) => (
            <Path key={i} d={`M 0 ${114 + i * 2} C 100 ${160 - i * 7}, 82 ${-24 + i * 6}, 200 ${10 + i * 4}`}
              stroke={c.primary} strokeWidth={1} opacity={0.06 + i * 0.012} fill="none" />
          ))}
        </Svg>
      </View>
      <View style={styles.between}>
        <View style={styles.row}>
          <Ionicons name="wallet-outline" size={18} color={c.primary} />
          <Label variant="label" color={c.muted}>Net worth</Label>
        </View>
        <IconButton label={`Switch to ${target} mode`} onPress={toggleTheme}
          name={c.isDark ? 'sunny-outline' : 'moon-outline'} />
      </View>
      <Money variant="hero" paise={total} style={{ alignSelf: 'flex-start', maxWidth: '100%' }} />
      <View style={[styles.row, { marginTop: 16 }]}>
        {([['Owed to You', lent, c.positive, 'arrow-down'], ['You Owe', borrowed, c.negative, 'arrow-up']] as const)
          .map(([label, amount, color, direction]) => (
            <View key={label} style={[styles.pill, { backgroundColor: color + '16' }]}>
              <Ionicons name={direction} size={16}
                color={color} style={{ transform: [{ rotate: '45deg' }] }} />
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Label variant="caption" color={color}>{label}</Label>
                <Money variant="label" color={color} paise={amount} />
              </View>
            </View>
          ))}
      </View>
    </View>
  )
}

type AccountFilter = { selected?: number; select: (id?: number) => void }

function AccountCards({ selected, select }: AccountFilter) {
  const c = useTheme()
  const accounts = useAppStore(s => s.accounts).filter(a => !a.archived)
  const width = Math.min(190, Math.max(146, useWindowDimensions().width * 0.41))
  return (
    <View style={{ gap: spacing.md }}>
      <View style={[styles.between, styles.inset]}>
        <Label variant="heading">Accounts</Label>
        {selected !== undefined && (
          <Touchable hitSlop={8} onPress={() => select()}>
            <Label variant="small" color={c.primary}>Show all</Label>
          </Touchable>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}
        snapToInterval={width + spacing.md} decelerationRate="fast">
        {accounts.map(account => {
          const active = selected === account.id
          const { icon, color } = accountGlyph(account, c)
          return (
            <Touchable key={account.id} accessibilityState={{ selected: active }}
              accessibilityHint="Filter recent transactions for this account"
              onPress={() => select(active ? undefined : account.id)}
              style={[styles.account, { width, backgroundColor: c.surface, borderColor: active ? color : c.border }]}>
              <LinearGradient colors={[color + (active ? '38' : '1D'), color + '04']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.accountContent}>
                <View style={[styles.ring, { borderColor: color + '14' }]} />
                <View style={styles.between}>
                  <Ionicons name={icon} color={color} size={22} />
                  {active && <Ionicons name="checkmark-circle" color={color} size={18} />}
                </View>
                <Label numberOfLines={1} variant="small" color={c.muted} style={{ marginTop: 9 }}>{account.name}</Label>
                <Money variant="heading" paise={account.balancePaise} />
              </LinearGradient>
            </Touchable>
          )
        })}
        {!accounts.length && <Label color={c.muted}>No accounts</Label>}
      </ScrollView>
    </View>
  )
}

function BudgetEditor({ setting, budget, close }: { setting: string; budget: number; close: () => void }) {
  const { actions, settings } = useAppStore()
  const c = useTheme()
  const [input, setInput] = useState(budget ? paiseInput(budget) : '')
  const amount = parseAmount(input)
  const [busy, setBusy] = useState(false)
  async function save(reset: boolean) {
    setBusy(true)
    try {
      if (reset) await actions.settings.remove(setting)
      else await actions.settings.set(setting, String(amount))
      close()
    } catch {
      setBusy(false)
      Alert.alert('Couldn’t save your budget', 'Please try again.')
    }
  }
  return (
    <Sheet title="Overall monthly budget" onClose={close}>
      <Label color={c.muted}>Set a spending limit for this month across all categories.</Label>
      <Field value={input} onChangeText={setInput} placeholder="₹0.00" autoFocus
        accessibilityLabel="Budget in rupees" style={numeric} keyboardType="decimal-pad" />
      <Button label="Save budget" disabled={busy || !amount} onPress={() => save(false)} />
      {!!settings[setting] && (
        <Touchable disabled={busy} onPress={() => save(true)} style={{ alignItems: 'center', padding: 8 }}>
          <Label color={c.primary} variant="label">Reset to category budgets</Label>
        </Touchable>
      )}
    </Sheet>
  )
}

function Snapshot({ items, month }: { items: FeedItem[]; month: string }) {
  const c = useTheme()
  const { budgets, settings, categories } = useAppStore()
  const summary = useMemo(() => monthlySnapshot(items, budgets, month), [items, budgets, month])
  const setting = 'budget:' + month
  const overall = Number(settings[setting])
  const budget = Number.isSafeInteger(overall) && overall > 0 ? overall : summary.budget
  const ratio = budget ? summary.spent / budget : 0
  const [editing, setEditing] = useState(false)
  const color = ratio > 1 ? c.negative : c.primary
  return (
    <Card style={{ marginHorizontal: spacing.page }}>
      <View style={styles.between}>
        <Label variant="heading">Monthly snapshot</Label>
        <Label variant="small" color={c.muted}>{months[Number(month.slice(5)) - 1].slice(0, 3)} {month.slice(0, 4)}</Label>
      </View>
      <View style={[styles.between, { gap: spacing.sm }]}>
        <View style={{ flex: 1 }}>
          <Label variant="caption" color={c.muted}>Spent</Label>
          <Money variant="title" paise={summary.spent} />
        </View>
        <Touchable accessibilityLabel={budget ? 'Edit monthly budget' : 'Set monthly budget'}
          onPress={() => setEditing(true)} style={{ alignItems: 'flex-end', flexShrink: 1, gap: 4 }} hitSlop={6}>
          <View style={styles.row}>
            <Label variant="small" color={c.primary}>{budget ? 'Budget' : 'Set budget'}</Label>
            <Ionicons name={budget ? 'pencil-outline' : 'add-circle-outline'} size={15} color={c.primary} />
          </View>
          {budget > 0 && <Money variant="label" paise={budget} />}
        </Touchable>
      </View>
      <View style={[styles.track, { backgroundColor: c.raised }]} accessibilityRole="progressbar"
        accessibilityLabel="Budget spent" accessibilityValue={{ text: budget ? Math.round(ratio * 100) + '%' : 'No budget set' }}>
        <View style={[styles.track, { width: `${Math.min(1, ratio) * 100}%`, backgroundColor: color }]} />
      </View>
      {budget > 0 && (
        <Label variant="small" style={numeric} color={ratio > 1 ? color : c.muted}>
          {formatINR(Math.abs(budget - summary.spent))} {ratio > 1 ? 'over budget' : 'left'} · {Math.round(ratio * 100)}% spent
        </Label>
      )}
      {!!summary.top.length && (
        <View style={[styles.row, styles.top, { borderTopColor: c.border }]}>
          {summary.top.map(({ name, amount }) => {
            const category = categories.find(cat => cat.type === 'expense' && cat.name === name)
            const glyph = categoryGlyph(category ?? name, c)
            return (
              <View style={{ flex: 1, gap: 6 }} key={name}>
                <Ionicons name={glyph.icon} color={glyph.color} size={17} />
                <Label variant="caption" color={c.muted} numberOfLines={1}>{name}</Label>
                <Money variant="label" paise={amount} />
              </View>
            )
          })}
        </View>
      )}
      {editing && <BudgetEditor setting={setting} budget={budget} close={() => setEditing(false)} />}
    </Card>
  )
}

export function Overview({ items, month, ...filter }: AccountFilter & { items: FeedItem[]; month: string }) {
  return (
    <View style={{ gap: spacing.xl }}>
      <NetWorth />
      <AccountCards {...filter} />
      <Snapshot items={items} month={month} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inset: { paddingHorizontal: spacing.page },
  hero: { paddingHorizontal: spacing.page, paddingTop: 10, overflow: 'hidden' },
  pattern: { position: 'absolute', top: 0, right: -8 },
  pill: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  carousel: { paddingHorizontal: spacing.page, gap: spacing.md },
  account: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  accountContent: { padding: 14, gap: 3 },
  ring: { position: 'absolute', top: -49, right: -42, width: 116, height: 116, borderRadius: 58, borderWidth: 15 },
  track: { height: 7, borderRadius: 6 },
  top: { paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth },
})

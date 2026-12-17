import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { useAppStore } from '../../store/useAppStore'
import { spacing, useTheme } from '../../theme'
import type { RecurringRule } from '../../types'
import { paiseInput, parseAmount } from '../../utils/calculator'
import { dateLabel } from '../../utils/dates'
import { useToday } from '../../utils/useToday'
import { DatePicker } from '../DatePicker'
import { AccountPicker, CategoryGrid } from '../EntryFields'
import { CategoryIcon } from '../icons'
import { Button, Card, Chip, Field, IconButton, Label, Money, Sheet, Touchable } from '../ui'
import { AmountField } from './AmountField'

const frequencies = ['daily', 'weekly', 'monthly', 'yearly'] as const
const frequencyLabels = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' }

function dueLabel(date: string, today: string) {
  const day = dateLabel(date, today)
  const year = date.slice(0, 4)
  const suffix = year !== today.slice(0, 4) && day !== 'Yesterday' ? ' ' + year : ''
  if (date < today) return 'Overdue · ' + (day === 'Yesterday' ? 'yesterday' : day + suffix)
  return date === today ? 'Due today' : 'Due ' + day + suffix
}

export function RecurringBills() {
  const c = useTheme()
  const today = useToday()
  const accounts = useAppStore(s => s.accounts)
  const categories = useAppStore(s => s.categories)
  const rules = useAppStore(s => s.recurringRules)
  const markPaid = useAppStore(s => s.actions.recurringRules.markPaid)
  const [editor, setEditor] = useState<RecurringRule | 'new' | null>(null)
  const [paying, setPaying] = useState<number | null>(null)
  const [paid, setPaid] = useState<number | null>(null)
  const upcoming = rules.filter(r => r.active && r.type === 'expense')
    .sort((a, b) => a.nextDate.localeCompare(b.nextDate) || a.id - b.id)

  useEffect(() => {
    if (paid === null) return
    const timeout = setTimeout(() => setPaid(null), 2200)
    return () => clearTimeout(timeout)
  }, [paid])

  async function pay(rule: RecurringRule) {
    if (paying !== null || paid === rule.id) return
    setPaying(rule.id)
    try {
      await markPaid(rule.id, rule.nextDate)
      setPaid(rule.id)
    } catch {
      Alert.alert('Could not record payment', 'Check the bill details and try again.')
    } finally {
      setPaying(null)
    }
  }

  return (
    <>
      <View style={styles.row}>
        <Label variant="heading" style={styles.grow}>Upcoming Bills</Label>
        <Touchable onPress={() => setEditor('new')} style={styles.action}>
          <Ionicons name="add" size={20} color={c.primary} />
          <Label variant="label" color={c.primary}>Add bill</Label>
        </Touchable>
      </View>
      {upcoming.length === 0 && (
        <Card style={styles.empty}>
          <Ionicons name="calendar-outline" size={32} color={c.primary} />
          <Label variant="label">No upcoming bills</Label>
          <Label color={c.muted} variant="small" style={{ textAlign: 'center' }}>
            Add rent, Wi-Fi or a subscription to track due dates and record payments here.
          </Label>
        </Card>
      )}
      {upcoming.map(rule => {
        const account = accounts.find(a => a.id === rule.accountId)
        const category = categories.find(cat => cat.id === rule.categoryId)
        const name = rule.note || category?.name || 'Bill'
        const recorded = paid === rule.id
        const dueColor = rule.nextDate < today ? c.negative : rule.nextDate === today ? c.gold : c.muted
        return (
          <Card key={rule.id}>
            <View style={styles.row}>
              <CategoryIcon name={category ?? 'Uncategorised'} />
              <View style={styles.grow}>
                <Label variant="label" numberOfLines={2}>{name}</Label>
                <Label variant="small" color={c.muted}>
                  {frequencyLabels[rule.frequency]} · {account?.name ?? 'Unknown account'}
                </Label>
              </View>
              <IconButton name="create-outline" label={`Edit ${name}`} disabled={paying === rule.id}
                onPress={() => setEditor(rule)} />
            </View>
            <View style={styles.row}>
              <View style={styles.grow}>
                <Money variant="heading" paise={rule.amountPaise} />
                <Label variant="small" color={dueColor}>{dueLabel(rule.nextDate, today)}</Label>
              </View>
              <Touchable accessibilityLabel={recorded ? `${name} paid` : `Mark as Paid, ${name}`}
                disabled={paying !== null || recorded} onPress={() => pay(rule)}
                style={[styles.action, styles.pay, { backgroundColor: c.tint }]}>
                <Ionicons name={recorded ? 'checkmark-done' : 'checkmark'} size={18} color={c.primary} />
                <Label variant="label" color={c.primary} accessibilityLiveRegion="polite">
                  {recorded ? 'Paid' : paying === rule.id ? 'Saving…' : 'Mark as Paid'}
                </Label>
              </Touchable>
            </View>
          </Card>
        )
      })}
      {editor && (
        <BillEditor rule={editor === 'new' ? undefined : editor} today={today}
          onClose={() => setEditor(null)} />
      )}
    </>
  )
}

function BillEditor({ rule, today, onClose }: { rule?: RecurringRule; today: string; onClose: () => void }) {
  const c = useTheme()
  const actions = useAppStore(s => s.actions.recurringRules)
  const accounts = useAppStore(s => s.accounts)
  const [name, setName] = useState(rule?.note ?? '')
  const [amount, setAmount] = useState(rule ? paiseInput(rule.amountPaise) : '')
  const [accountId, setAccountId] = useState(rule?.accountId ?? accounts.find(a => !a.archived)?.id)
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? null)
  const [frequency, setFrequency] = useState(rule?.frequency ?? 'monthly')
  const [nextDate, setNextDate] = useState(rule?.nextDate ?? today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function commit(change: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await change()
      onClose()
    } catch {
      setError('Could not save your changes. Please try again.')
      setBusy(false)
    }
  }

  function save() {
    const amountPaise = parseAmount(amount)
    if (!name.trim()) return setError('Enter a bill name.')
    if (!amountPaise) return setError('Enter a valid bill amount.')
    if (accountId === undefined || !accounts.some(a => a.id === accountId && !a.archived)) return setError('Choose an account.')
    const bill = {
      type: 'expense' as const, note: name.trim(), amountPaise, accountId,
      categoryId, toAccountId: null, frequency, nextDate, active: true,
    }
    commit(() => rule ? actions.update(rule.id, bill) : actions.create(bill))
  }

  function confirmDelete() {
    if (!rule) return
    Alert.alert('Delete bill?', 'Payments already recorded will stay in your transaction history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => commit(() => actions.remove(rule.id)) },
    ])
  }

  return (
    <Sheet title={rule ? 'Edit bill' : 'Add bill'} onClose={() => { if (!busy) onClose() }}>
      <View style={styles.field}>
        <Label variant="label">Bill name</Label>
        <Field accessibilityLabel="Bill name" placeholder="e.g. Hostel rent" value={name} onChangeText={setName} />
      </View>
      <AmountField value={amount} onChange={setAmount} />
      <View style={styles.field}>
        <Label variant="label">Repeats</Label>
        <View style={styles.wrap}>
          {frequencies.filter(f => f !== 'daily' || rule?.frequency === f).map(f => (
            <Chip key={f} label={frequencyLabels[f]} selected={frequency === f} onPress={() => setFrequency(f)} />
          ))}
        </View>
      </View>
      <View style={styles.row}>
        <Label variant="label" style={styles.grow}>Next due date</Label>
        <DatePicker title="Next due date" value={nextDate} onChange={setNextDate} />
      </View>
      <AccountPicker title="Pay from" value={accountId} onChange={a => setAccountId(a.id)} />
      <CategoryGrid type="expense" value={categoryId} onChange={setCategoryId} />
      {!!error && <Label accessibilityRole="alert" variant="small" color={c.negative}>{error}</Label>}
      <Button label="Save bill" disabled={busy} onPress={save} />
      {rule && (
        <Touchable style={styles.action} disabled={busy} onPress={confirmDelete}>
          <Label variant="label" color={c.negative}>Delete bill</Label>
        </Touchable>
      )}
    </Sheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, gap: spacing.xs },
  field: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  empty: { alignItems: 'center', padding: spacing.xl },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: 44 },
  pay: { paddingHorizontal: spacing.md, borderRadius: 14 },
})

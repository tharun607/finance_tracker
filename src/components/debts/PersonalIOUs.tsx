import Ionicons from '@expo/vector-icons/Ionicons'
import { useMemo, useState } from 'react'
import { Alert, Share, StyleSheet, Switch, View } from 'react-native'
import { useAppStore } from '../../store/useAppStore'
import { spacing, useTheme } from '../../theme'
import type { Debt } from '../../types'
import { parseAmount } from '../../utils/calculator'
import { formatINR } from '../../utils/currency'
import { outstanding } from '../../utils/dashboard'
import { personalLedgers, reminder, type LedgerEntry, type PersonLedger } from '../../utils/personalDebts'
import { useToday } from '../../utils/useToday'
import { DatePicker } from '../DatePicker'
import { AccountPicker } from '../EntryFields'
import { AmountField } from '../planning/AmountField'
import { shortDate } from '../TabPage'
import { Button, Card, Chip, Field, Label, Money, Sheet, Touchable } from '../ui'

function Due({ date, today }: { date: string; today: string }) {
  const c = useTheme()
  const day = shortDate(date, date.slice(0, 4) !== today.slice(0, 4))
  return (
    <Label variant="caption" color={date < today ? c.negative : date === today ? c.gold : c.muted}>
      {date === today ? 'Due today' : (date < today ? 'Overdue · ' : 'Due ') + day}
    </Label>
  )
}

function Balance({ ledger: { person, net, nextDue, open }, today }: { ledger: PersonLedger; today: string }) {
  const c = useTheme()
  const color = net > 0 ? c.positive : net < 0 ? c.negative : c.muted
  return (
    <>
      <View style={[styles.avatar, { backgroundColor: color + '1A' }]}>
        <Label variant="heading" color={color}>{Array.from(person)[0]?.toUpperCase()}</Label>
      </View>
      <View style={styles.grow}>
        <Label variant="label" numberOfLines={2}>{person}</Label>
        {nextDue ? <Due date={nextDue} today={today} /> : (
          <Label variant="caption" color={c.muted}>{open ? `${open} open` : 'All settled'}</Label>
        )}
      </View>
      <View style={{ maxWidth: '42%', alignItems: 'flex-end', gap: spacing.xs }}>
        <Money variant="heading" color={color} paise={Math.abs(net)} />
        <Label variant="caption" color={c.muted}>{net > 0 ? 'Owes you' : net < 0 ? 'You owe' : 'Net balance'}</Label>
      </View>
    </>
  )
}

function Section({ title, onAdd }: { title: string; onAdd: () => void }) {
  const c = useTheme()
  return (
    <View style={styles.row}>
      <Label variant="heading" style={styles.grow}>{title}</Label>
      <Touchable style={styles.action} onPress={onAdd}>
        <Ionicons name="add" size={20} color={c.primary} />
        <Label variant="label" color={c.primary}>Add IOU</Label>
      </Touchable>
    </View>
  )
}

export function PersonalIOUs() {
  const c = useTheme()
  const today = useToday()
  const debts = useAppStore(s => s.debts)
  const repayments = useAppStore(s => s.debtRepayments)
  const people = useMemo(() => personalLedgers(debts, repayments), [debts, repayments])
  const totals = useMemo(() => outstanding(debts, repayments), [debts, repayments])
  const summary = [
    ['Total Owed to You', totals.lent, c.positive, 'arrow-down'],
    ['Total You Owe', totals.borrowed, c.negative, 'arrow-up'],
  ] as const
  const [person, setPerson] = useState<string>()
  const [form, setForm] = useState<'add' | number>()
  const ledger = people.find(l => l.person === person)
  const entry = ledger?.entries.find(e => e.id === form)
  const [busy, setBusy] = useState(false)

  function close() {
    if (busy) return
    if (form !== undefined) setForm(undefined)
    else setPerson(undefined)
  }

  return (
    <>
      <Card style={styles.row}>
        {summary.map(([label, amount, color, icon]) => (
          <View key={label} style={styles.grow}>
            <View style={[styles.row, { gap: spacing.xs }]}>
              <Ionicons name={icon} color={color} size={15} style={{ transform: [{ rotate: '45deg' }] }} />
              <Label variant="caption" color={c.muted} style={{ flexShrink: 1 }}>{label}</Label>
            </View>
            <Money variant="title" color={color} paise={amount} />
          </View>
        ))}
      </Card>
      <Section title="People" onAdd={() => setForm('add')} />
      {!people.length && (
        <Card style={{ alignItems: 'center', padding: spacing.xl }}>
          <Ionicons name="people-outline" size={32} color={c.primary} />
          <Label variant="label">No IOUs yet</Label>
          <Label variant="small" color={c.muted} style={{ textAlign: 'center' }}>
            Add money you lent or borrowed to track repayments and due dates.
          </Label>
        </Card>
      )}
      {people.map(l => (
        <Touchable key={l.person} accessibilityHint="See history and record repayments" onPress={() => setPerson(l.person)}>
          <Card style={styles.row}>
            <Balance ledger={l} today={today} />
            <Ionicons name="chevron-forward" size={16} color={c.muted} />
          </Card>
        </Touchable>
      ))}
      {(ledger || form === 'add') && (
        <Sheet onClose={close} contentKey={String(form ?? 'history')}
          title={entry ? 'Record repayment' : form === 'add' ? 'Add IOU' : 'Personal ledger'}>
          {ledger && form === undefined ? (
            <History ledger={ledger} today={today} onAdd={() => setForm('add')} onRepay={setForm} />
          ) : (
            <IOUForm person={person} entry={entry} today={today} totals={totals} busy={busy} setBusy={setBusy}
              onSaved={() => setForm(undefined)} />
          )}
        </Sheet>
      )}
    </>
  )
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  const c = useTheme()
  return (
    <View style={styles.row}>
      <Label variant="label" style={styles.grow}>{label}</Label>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange}
        trackColor={{ true: c.primary, false: c.border }} />
    </View>
  )
}

function History({ ledger, today, onAdd, onRepay }: {
  ledger: PersonLedger; today: string; onAdd: () => void; onRepay: (id: number) => void
}) {
  const c = useTheme()
  const { name, upiId } = useAppStore(s => s.settings)
  const [includeLink, setIncludeLink] = useState(true)

  async function share() {
    try {
      await Share.share({ message: reminder(ledger, name, includeLink ? upiId : undefined) })
    } catch {
      Alert.alert('Couldn’t share this balance', 'Please check your profile and try again.')
    }
  }

  return (
    <>
      <View style={styles.row}><Balance ledger={ledger} today={today} /></View>
      {ledger.net > 0 && !!name && !!upiId && (
        <Toggle label="Include UPI payment link" value={includeLink} onChange={setIncludeLink} />
      )}
      <Button label="Remind / Share" icon="share-outline" onPress={share} />
      <Section title="History" onAdd={onAdd} />
      {ledger.entries.map(e => (
        <Card key={e.id}>
          <View style={styles.row}>
            <View style={styles.grow}>
              <Label variant="label">{e.type === 'lent' ? 'Lent' : 'Borrowed'}</Label>
              <Label color={c.muted} variant="caption">{shortDate(e.date, true)}</Label>
            </View>
            <Money variant="heading" paise={e.amountPaise} style={{ flexShrink: 1 }} />
          </View>
          {!!e.note && <Label>{e.note}</Label>}
          {e.payments.map(p => (
            <View style={styles.row} key={p.id}>
              <Label variant="small" style={styles.grow} color={c.muted}>
                {e.type === 'lent' ? 'Received' : 'Repaid'} · {shortDate(p.date, true)}
              </Label>
              <Money variant="small" paise={p.amountPaise} color={c.muted} style={{ maxWidth: '45%' }} />
            </View>
          ))}
          <View style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: spacing.md }]}>
            {e.remaining ? (
              <>
                <View style={styles.grow}>
                  <Label variant="small">{formatINR(e.remaining)} left</Label>
                  {e.dueDate && <Due date={e.dueDate} today={today} />}
                </View>
                <Chip label="Record repayment" selected onPress={() => onRepay(e.id)} />
              </>
            ) : <Label variant="small" color={c.positive}>Paid in full</Label>}
          </View>
        </Card>
      ))}
    </>
  )
}

function IOUForm({ person, entry, today, totals, busy, setBusy, onSaved }: {
  person?: string; entry?: LedgerEntry; today: string; totals: ReturnType<typeof outstanding>
  busy: boolean; setBusy: (saving: boolean) => void; onSaved: () => void
}) {
  const c = useTheme()
  const actions = useAppStore(s => s.actions)
  const accounts = useAppStore(s => s.accounts)
  const [name, setName] = useState(person ?? '')
  const [type, setType] = useState<Debt['type']>(entry?.type ?? 'lent')
  const [amount, setAmount] = useState('')
  const [full, setFull] = useState(!!entry)
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today)
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [post, setPost] = useState(false)
  const [accountId, setAccountId] = useState(accounts.find(a => !a.archived)?.id)
  const [error, setError] = useState('')
  const inflow = entry ? type === 'lent' : type === 'borrowed'

  async function save() {
    if (busy) return
    const amountPaise = full && entry ? entry.remaining : parseAmount(amount)
    if (!name.trim()) return setError('Enter a name.')
    if (!amountPaise) return setError('Enter a positive amount.')
    if (!entry && !Number.isSafeInteger(totals[type] + amountPaise)) return setError('The total is too large.')
    if (entry && amountPaise > entry.remaining) return setError('Repayment exceeds the remaining balance.')
    if (entry && date < entry.date) return setError('Choose a repayment date on or after the IOU date.')
    if (dueDate && dueDate < date) return setError('Choose a due date on or after the IOU date.')
    if (post && !accounts.some(a => a.id === accountId && !a.archived)) return setError('Choose an active account.')
    setBusy(true)
    setError('')
    try {
      if (entry) {
        await actions.debtRepayments.create({ debtId: entry.id, amountPaise, date }, post ? accountId : undefined)
      } else {
        await actions.debts.create({
          person: name.trim(), type, amountPaise, date, dueDate, note: note.trim(), upiId: null,
        }, post ? accountId : undefined)
      }
      onSaved()
    } catch {
      setError('Couldn’t save this entry. Check the amount and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {person ? <Label variant="heading">{person}</Label> : (
        <Field accessibilityLabel="Person’s name" placeholder="Person’s name" autoCapitalize="words"
          value={name} onChangeText={setName} />
      )}
      {entry ? (
        <>
          <Label color={c.muted}>{inflow ? 'To receive' : 'To repay'} · {formatINR(entry.remaining)}</Label>
          <View style={styles.row}>
            <Chip label="Full" selected={full} onPress={() => setFull(true)} />
            <Chip label="Partial" selected={!full} onPress={() => setFull(false)} />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <Chip label="Lent" selected={type === 'lent'} onPress={() => setType('lent')} />
          <Chip label="Borrowed" selected={type === 'borrowed'} onPress={() => setType('borrowed')} />
        </View>
      )}
      {!full && <AmountField value={amount} onChange={setAmount} />}
      <View style={styles.row}>
        <Label variant="label" style={styles.grow}>{entry ? 'Repayment date' : 'IOU date'}</Label>
        <DatePicker title={entry ? 'Repayment date' : 'IOU date'} value={date} onChange={setDate} />
      </View>
      {!entry && (
        <>
          <Toggle label="Set a due date" value={!!dueDate} onChange={v => setDueDate(v ? date : null)} />
          {dueDate && <DatePicker title="Due date" value={dueDate} onChange={setDueDate} />}
          <Field accessibilityLabel="Note" placeholder="Note (optional)" value={note} onChangeText={setNote} />
        </>
      )}
      <Toggle label="Update my account balance" value={post} onChange={setPost} />
      {post && <AccountPicker title={inflow ? 'Receive into' : 'Pay from'} value={accountId}
        onChange={a => setAccountId(a.id)} />}
      {!!error && <Label variant="small" color={c.negative} accessibilityRole="alert">{error}</Label>}
      <Button label={entry ? 'Save repayment' : 'Save IOU'} onPress={save} disabled={busy} />
    </>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  grow: { flex: 1, gap: spacing.xs },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
})

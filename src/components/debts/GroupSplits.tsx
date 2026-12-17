import Ionicons from '@expo/vector-icons/Ionicons'
import { useMemo, useState } from 'react'
import { Alert, Share, StyleSheet, View } from 'react-native'
import { simplifyDebts } from '../../engine/debtSimplifier'
import { useAppStore } from '../../store/useAppStore'
import { numeric, spacing, useTheme } from '../../theme'
import type { Member, Split, SplitExpense, SplitGroup, Transfer } from '../../types'
import { parseAmount } from '../../utils/calculator'
import { formatINR } from '../../utils/currency'
import { localDate } from '../../utils/dates'
import { parseSplit, participants } from '../../utils/groupSplits'
import { DatePicker } from '../DatePicker'
import { AmountField } from '../planning/AmountField'
import { shortDate } from '../TabPage'
import { Button, Card, Chip, Field, IconButton, Label, Money, Sheet, Touchable } from '../ui'

const splitLabels = { equal: 'Equal', exact: 'Exact ₹', shares: 'Shares' }

export function GroupSplits() {
  const c = useTheme()
  const groups = useAppStore(s => s.splitGroups)
  const expenses = useAppStore(s => s.splitExpenses)
  const [selected, select] = useState<number>()
  const [editor, setEditor] = useState<'new' | 'edit' | 'expense' | null>(null)
  const group = groups.find(g => g.id === selected) ?? groups[0]
  const entries = useMemo(() => expenses.filter(e => e.groupId === group?.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id), [expenses, group?.id])
  const total = entries.reduce((sum, e) => e.settled ? sum : sum + e.amountPaise, 0)
  const close = () => setEditor(null)

  return (
    <>
      <View style={styles.row}>
        <Label variant="heading" style={styles.grow}>Groups</Label>
        <Touchable style={styles.action} onPress={() => setEditor('new')}>
          <Ionicons name="add" color={c.primary} size={20} />
          <Label variant="label" color={c.primary}>New group</Label>
        </Touchable>
      </View>
      {groups.length > 1 && (
        <View style={styles.wrap}>
          {groups.map(g => (
            <Chip key={g.id} label={g.name} selected={g.id === group.id} onPress={() => select(g.id)} />
          ))}
        </View>
      )}
      {!group ? (
        <Card style={{ alignItems: 'center', padding: spacing.xl }}>
          <Ionicons name="people-outline" size={32} color={c.primary} />
          <Label variant="label">No groups yet</Label>
          <Label variant="small" color={c.muted} style={{ textAlign: 'center' }}>
            Create a group to split a trip, hostel rent or a late-night order with friends.
          </Label>
        </Card>
      ) : (
        <>
          <Card>
            <View style={styles.row}>
              <View style={styles.grow}>
                <Label variant="heading">{group.name}</Label>
                <Label variant="small" color={c.muted}>{group.members.map(m => m.name).join(' · ')}</Label>
              </View>
              <IconButton label="Edit group" name="create-outline" onPress={() => setEditor('edit')} />
            </View>
            <View style={styles.row}>
              <View style={styles.grow}>
                <Label variant="caption" color={c.muted}>Total spent</Label>
                <Money variant="heading" paise={total} />
              </View>
              <Chip label="Add expense" icon="add" selected onPress={() => setEditor('expense')} />
            </View>
          </Card>
          <Settlement group={group} entries={entries} />
          {entries.length > 0 && <History group={group} entries={entries} />}
          {editor === 'expense' && <ExpenseEditor group={group} total={total} onClose={close} />}
        </>
      )}
      {(editor === 'new' || editor === 'edit') && (
        <GroupEditor group={editor === 'edit' ? group : undefined} entries={editor === 'edit' ? entries : []}
          onSelect={select} onClose={close} />
      )}
    </>
  )
}

type GroupDetails = { group: SplitGroup; entries: SplitExpense[] }

function Settlement({ group, entries }: GroupDetails) {
  const c = useTheme()
  const settle = useAppStore(s => s.actions.splitGroups.settle)
  const [saving, setSaving] = useState(false)
  const { transfers, summary } = useMemo(() => simplifyDebts(group.members, entries), [group, entries])
  const names = new Map(group.members.map(m => [m.id, m.name]))

  async function record(transfer: Transfer) {
    if (saving) return
    setSaving(true)
    try {
      await settle(group.id, transfer)
    } catch {
      Alert.alert('Could not record payment', 'Check the current transfers and try again.')
    } finally {
      setSaving(false)
    }
  }

  function share() {
    Share.share({ message: `${group.name} · UPI settlement\n${summary}` })
      .catch(() => Alert.alert('Could not share the settlement. Please try again.'))
  }

  return (
    <Card>
      <View style={styles.row}>
        <Label variant="heading" style={styles.grow}>Settle Up</Label>
        {transfers.length > 0 && (
          <Label variant="small" color={c.primary}>
            {transfers.length} UPI transfer{transfers.length === 1 ? '' : 's'}
          </Label>
        )}
      </View>
      {!transfers.length ? (
        <Label variant="small" color={entries.length ? c.positive : c.muted} accessibilityLiveRegion="polite">
          {entries.length ? 'All settled' : 'Add an expense to see who pays whom.'}
        </Label>
      ) : (
        <Label variant="small" color={c.muted}>Mark a transfer settled once the recipient has been paid.</Label>
      )}
      {transfers.map(t => {
        const label = `${names.get(t.from)} → ${names.get(t.to)}`
        return (
          <View key={JSON.stringify([t.from, t.to])} style={[styles.row, styles.divider, { borderColor: c.border }]}>
            <View style={styles.grow}>
              <Label variant="label">{label}</Label>
              <Money variant="heading" paise={t.amountPaise} />
            </View>
            <Touchable style={[styles.action, styles.settle, { backgroundColor: c.tint }]} disabled={saving}
              accessibilityLabel={`Mark Settled, ${label}, ${formatINR(t.amountPaise)}`} onPress={() => record(t)}>
              <Ionicons name="checkmark" color={c.primary} size={17} />
              <Label variant="small" color={c.primary}>Mark Settled</Label>
            </Touchable>
          </View>
        )
      })}
      {entries.length > 0 && (
        <Touchable style={styles.action} onPress={share}>
          <Ionicons name="share-outline" color={c.primary} size={19} />
          <Label variant="label" color={c.primary} style={{ flexShrink: 1 }}>Share Settlement Summary</Label>
        </Touchable>
      )}
    </Card>
  )
}

function History({ group, entries }: GroupDetails) {
  const c = useTheme()
  const remove = useAppStore(s => s.actions.splitExpenses.remove)
  const names = new Map(group.members.map(m => [m.id, m.name]))

  function confirm(entry: SplitExpense) {
    Alert.alert(entry.settled ? 'Undo settlement?' : 'Delete expense?',
      'This removes the entry and recalculates the group balances.', [
        { text: 'Cancel', style: 'cancel' },
        { text: entry.settled ? 'Undo' : 'Delete', style: 'destructive',
          onPress: () => remove(entry.id).catch(() => Alert.alert('Could not remove this entry.')) },
      ])
  }

  return (
    <Card>
      <Label variant="heading">Activity</Label>
      {entries.map(entry => {
        const payer = names.get(entry.paidBy)
        const { split } = entry
        const people = participants(split).map(id => {
          if (split.type === 'exact') return `${names.get(id)} ${formatINR(split.amountsPaise[id])}`
          if (split.type === 'shares') return `${names.get(id)} ×${split.shares[id]}`
          return names.get(id)
        })
        return (
          <View key={entry.id} style={[styles.row, styles.divider, { borderColor: c.border }]}>
            <View style={styles.grow}>
              <Label variant="label">{entry.settled ? `${payer} paid ${people[0]}` : entry.note || 'Expense'}</Label>
              {!entry.settled && (
                <Label variant="small" color={c.muted}>{payer} paid · {splitLabels[split.type]} · {people.join(', ')}</Label>
              )}
              <Label variant="caption" color={c.muted}>{shortDate(entry.date, true)}</Label>
            </View>
            {entry.settled ? <Label variant="small" color={c.positive}>Settled</Label> :
              <Money variant="label" paise={entry.amountPaise} style={{ maxWidth: '35%' }} />}
            <IconButton name={entry.settled ? 'arrow-undo-outline' : 'trash-outline'} color={c.muted}
              label={entry.settled ? 'Undo settlement' : 'Delete expense'} onPress={() => confirm(entry)} />
          </View>
        )
      })}
    </Card>
  )
}

function useSave(onClose: () => void) {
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
      setError('Could not save your changes. Check the details and try again.')
      setBusy(false)
    }
  }
  return { busy, error, setError, commit }
}

function GroupEditor({ group, entries, onSelect, onClose }: {
  group?: SplitGroup; entries: SplitExpense[]; onSelect: (id: number) => void; onClose: () => void
}) {
  const c = useTheme()
  const profileName = useAppStore(s => s.settings.name)
  const groups = useAppStore(s => s.splitGroups)
  const actions = useAppStore(s => s.actions.splitGroups)
  const [name, setName] = useState(group?.name ?? '')
  const [members, setMembers] = useState<Member[]>(group?.members ?? [
    { id: 'm1', name: profileName ?? '' }, { id: 'm2', name: '' },
  ])
  const { busy, error, setError, commit } = useSave(onClose)
  const used = useMemo(() => new Set(entries.flatMap(e => [e.paidBy, ...participants(e.split)])), [entries])

  function addMember() {
    let next = members.length + 1
    while (members.some(m => m.id === 'm' + next)) next++
    setMembers([...members, { id: 'm' + next, name: '' }])
  }

  function save() {
    if (!name.trim()) return setError('Enter a group name.')
    if (groups.some(g => g.id !== group?.id && g.name.toLowerCase() === name.trim().toLowerCase())) {
      return setError('Choose a different group name.')
    }
    const people = members.map(m => ({ ...m, name: m.name.trim().replace(/\s+/g, ' ') }))
    if (people.length < 2 || people.some(m => !m.name)) return setError('Enter a name for each member.')
    if (new Set(people.map(m => m.name.toLowerCase())).size !== people.length) {
      return setError('Give each member a distinct name.')
    }
    const input = { name: name.trim(), members: people }
    commit(async () => {
      if (group) await actions.update(group.id, input)
      else onSelect(await actions.create(input))
    })
  }

  function confirmDelete() {
    if (!group) return
    Alert.alert('Delete group?', 'This will permanently remove its expenses and settlement history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => commit(() => actions.remove(group.id)) },
    ])
  }

  return (
    <Sheet title={group ? 'Edit group' : 'New group'} onClose={() => { if (!busy) onClose() }}>
      <View style={styles.field}>
        <Label variant="label">Group name</Label>
        <Field accessibilityLabel="Group name" value={name} onChangeText={setName} placeholder="e.g. Goa Trip" />
      </View>
      <View style={styles.field}>
        <Label variant="label">Members</Label>
        {members.map((m, i) => (
          <View key={m.id} style={styles.row}>
            <Field accessibilityLabel={`Member ${i + 1}`} placeholder={`Member ${i + 1}`} autoCapitalize="words"
              value={m.name} style={styles.grow}
              onChangeText={value => setMembers(members.map(p => p.id === m.id ? { ...p, name: value } : p))} />
            {members.length > 2 && (
              <IconButton label={`Remove ${m.name || 'member'}`} name="remove-outline" disabled={used.has(m.id)}
                onPress={() => setMembers(members.filter(p => p.id !== m.id))} />
            )}
          </View>
        ))}
        {used.size > 0 && (
          <Label variant="caption" color={c.muted}>Members in the group history can be renamed but can’t be removed.</Label>
        )}
        <Touchable style={styles.action} onPress={addMember}>
          <Ionicons name="person-add-outline" size={18} color={c.primary} />
          <Label variant="label" color={c.primary}>Add member</Label>
        </Touchable>
      </View>
      {!!error && <Label accessibilityRole="alert" variant="small" color={c.negative}>{error}</Label>}
      <Button label={group ? 'Save group' : 'Create group'} onPress={save} disabled={busy} />
      {group && (
        <Touchable style={styles.action} onPress={confirmDelete} disabled={busy}>
          <Label variant="label" color={c.negative}>Delete group</Label>
        </Touchable>
      )}
    </Sheet>
  )
}

function ExpenseEditor({ group, total, onClose }: { group: SplitGroup; total: number; onClose: () => void }) {
  const c = useTheme()
  const create = useAppStore(s => s.actions.splitExpenses.create)
  const { members } = group
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(localDate)
  const [paidBy, setPaidBy] = useState(members[0].id)
  const [type, setType] = useState<Split['type']>('equal')
  const initial = (value: string) => Object.fromEntries(members.map(m => [m.id, value]))
  const [fields, setFields] = useState<Record<string, string>>(() => initial('1'))
  const { busy, error, commit } = useSave(onClose)
  const amountPaise = parseAmount(amount) ?? 0
  const result = parseSplit(members, type, amountPaise, fields)
  const tooLarge = !Number.isSafeInteger(total + amountPaise)
  const hint = tooLarge ? 'The group total would be too large.' : amountPaise ? result.error : undefined

  function save() {
    if (!amountPaise || !result.split || tooLarge) return
    const expense = { groupId: group.id, note: note.trim(), paidBy, amountPaise, date, split: result.split }
    commit(() => create(expense))
  }

  return (
    <Sheet title="Add group expense" onClose={() => { if (!busy) onClose() }}>
      <Field accessibilityLabel="Expense description" placeholder="What was it for? (optional)"
        value={note} onChangeText={setNote} />
      <AmountField value={amount} onChange={setAmount} />
      <View style={styles.row}>
        <Label variant="label" style={styles.grow}>Expense date</Label>
        <DatePicker title="Expense date" value={date} onChange={setDate} />
      </View>
      <View style={styles.field}>
        <Label variant="label">Paid by</Label>
        <View style={styles.wrap}>
          {members.map(m => (
            <Chip key={m.id} label={m.name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
          ))}
        </View>
      </View>
      <View style={styles.field}>
        <Label variant="label">Split by</Label>
        <View style={styles.wrap}>
          {(['equal', 'exact', 'shares'] as const).map(key => (
            <Chip key={key} label={splitLabels[key]} selected={type === key} onPress={() => {
              if (key === type) return
              setType(key)
              setFields(initial(key === 'exact' ? '' : '1'))
            }} />
          ))}
        </View>
      </View>
      <View style={styles.field}>
        <Label variant="small" color={c.muted}>
          {type === 'equal' ? 'Choose who shares this expense.' :
            type === 'exact' ? 'Enter each person’s cost in rupees.' : 'Enter whole shares. Use 0 to exclude someone.'}
        </Label>
        {type === 'equal' ? (
          <View style={styles.wrap}>
            {members.map(m => {
              const included = fields[m.id] === '1'
              return (
                <Chip key={m.id} label={m.name} selected={included} icon={included ? 'checkmark' : 'add'}
                  onPress={() => setFields({ ...fields, [m.id]: included ? '0' : '1' })} />
              )
            })}
          </View>
        ) : members.map(m => (
          <View key={m.id} style={styles.row}>
            <Label style={styles.grow}>{m.name}</Label>
            <Field accessibilityLabel={m.name + (type === 'exact' ? ' rupees' : ' shares')}
              value={fields[m.id]} keyboardType={type === 'exact' ? 'decimal-pad' : 'number-pad'}
              style={[numeric, { width: '48%', textAlign: 'right' }]} placeholder="0"
              onChangeText={value => setFields({ ...fields, [m.id]: value })} />
          </View>
        ))}
      </View>
      {!!(hint || error) && <Label accessibilityRole="alert" variant="small" color={c.negative}>{hint || error}</Label>}
      <Button label="Save expense" disabled={busy || !amountPaise || !result.split || tooLarge} onPress={save} />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1, gap: spacing.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { gap: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: 44 },
  settle: { paddingHorizontal: spacing.md, borderRadius: 14 },
})

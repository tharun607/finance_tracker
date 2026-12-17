import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { useAppStore } from '../../store/useAppStore'
import { numeric, spacing, useTheme } from '../../theme'
import type { Account, Category } from '../../types'
import { paiseInput, parseAmount } from '../../utils/calculator'
import { formatINR } from '../../utils/currency'
import { accountGlyph, accountIcons, categoryGlyph } from '../icons'
import { Button, Card, Chip, Field, Label, Sheet, Touchable, type IconName } from '../ui'
import { SettingRow } from './SettingRow'

type Kind = 'accounts' | 'categories'
type Item = Account | Category
const accountTypes = ['bank', 'cash', 'savings', 'credit'] as const
const categoryTypes = ['expense', 'income'] as const
const labels = { bank: 'Bank', cash: 'Cash', savings: 'Savings', credit: 'Credit', expense: 'Expense', income: 'Income' }
const icons: IconName[] = [
  'business-outline', 'cash-outline', 'wallet-outline', 'card-outline', 'trending-up-outline', 'gift-outline',
  'restaurant-outline', 'cafe-outline', 'basket-outline', 'bus-outline', 'home-outline', 'flash-outline',
  'bag-handle-outline', 'medkit-outline', 'film-outline', 'school-outline', 'airplane-outline', 'fitness-outline',
]
const colors = { Teal: '#13A18C', Blue: '#4286E5', Violet: '#9370DB', Pink: '#DB569F', Orange: '#E68332', Red: '#E35761' }

export function Manager({ kind, close }: { kind: Kind; close: () => void }) {
  const c = useTheme()
  const items = useAppStore(s => s[kind])
  const [target, setTarget] = useState<Item | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const noun = kind === 'accounts' ? 'account' : 'category'
  const back = () => setTarget(null)

  async function commit(change: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    try {
      await change()
      back()
    } catch {
      Alert.alert('Couldn’t save this ' + noun, 'Check your changes and try again.')
    } finally {
      setBusy(false)
    }
  }

  const title = target ? (target === 'new' ? 'Add ' : 'Edit ') + noun : 'Manage ' + kind
  return (
    <Sheet title={title} contentKey={title} onClose={() => { if (!busy) (target ? back : close)() }}>
      {target ? (
        <Editor kind={kind} item={target === 'new' ? undefined : target} busy={busy} commit={commit} />
      ) : (
        <>
          <Button label={'Add ' + noun} icon="add" onPress={() => setTarget('new')} />
          {[false, true].map(archived => {
            const group = items.filter(item => !!item.archived === archived)
            if (!group.length) return null
            return (
              <View key={String(archived)} style={styles.stack}>
                {archived && <Label variant="label" color={c.muted}>Archived</Label>}
                <Card style={{ gap: 0, paddingVertical: spacing.xs }}>
                  {group.map(item => {
                    const account = 'balancePaise' in item
                    const glyph = account ? accountGlyph(item, c) : categoryGlyph(item, c)
                    const detail = labels[item.type] + (account ? ' · ' + formatINR(item.balancePaise) : '')
                    return <SettingRow key={item.id} {...glyph} title={item.name} detail={detail}
                      onPress={() => setTarget(item)} />
                  })}
                </Card>
              </View>
            )
          })}
        </>
      )}
    </Sheet>
  )
}

function Editor({ item, kind, busy, commit }: {
  item?: Item; kind: Kind; busy: boolean; commit: (change: () => Promise<unknown>) => void
}) {
  const c = useTheme()
  const { actions, accounts, categories, transactions, budgets, recurringRules } = useAppStore()
  const account = kind === 'accounts'
  const opening = item && 'openingBalancePaise' in item ? item.openingBalancePaise : 0
  const [name, setName] = useState(item?.name ?? '')
  const [type, setType] = useState(item?.type ?? (account ? 'bank' : 'expense'))
  const [amount, setAmount] = useState(opening ? paiseInput(Math.abs(opening)) : '')
  const [negative, setNegative] = useState(opening < 0)
  const [icon, setIcon] = useState(item?.icon ?? null)
  const [color, setColor] = useState(item?.color ?? null)
  const isCategory = type === 'income' || type === 'expense'
  const fallback = isCategory ? categoryGlyph(name.trim(), c)
    : { icon: accountIcons[type][0], color: c[accountIcons[type][1]] }
  const paise = parseAmount(amount || '0')
  const duplicate = (account ? accounts : categories).some(other =>
    item?.id !== other.id && (account || other.type === type) &&
    other.name.toLowerCase() === name.trim().toLowerCase())
  const lockedType = !account && !!item && (transactions.some(t => t.categoryId === item.id)
    || budgets.some(b => b.categoryId === item.id) || recurringRules.some(r => r.categoryId === item.id))
  const inUse = !!item && recurringRules.some(r => r.active && (account
    ? r.accountId === item.id || r.toAccountId === item.id : r.categoryId === item.id))
  const lastAccount = account && accounts.filter(a => !a.archived).length === 1
  const blocked = !item?.archived && (inUse || lastAccount)

  function save() {
    const base = { name: name.trim(), icon, color, archived: !!item?.archived }
    if (isCategory) {
      const input = { ...base, type }
      commit(() => item ? actions.categories.update(item.id, input) : actions.categories.create(input))
    } else if (paise !== null) {
      const input = { ...base, type, openingBalancePaise: negative ? -paise : paise }
      commit(() => item ? actions.accounts.update(item.id, input) : actions.accounts.create(input))
    }
  }

  function archive(row: Item) {
    const toggle = () => commit(() => 'balancePaise' in row
      ? actions.accounts.update(row.id, { ...row, archived: !row.archived })
      : actions.categories.update(row.id, { ...row, archived: !row.archived }))
    if (row.archived) return toggle()
    const detail = account
      ? 'This hides the account from new entries and excludes its balance from net worth. Your history stays intact.'
      : 'This hides the category from new entries. Your history stays intact.'
    Alert.alert('Archive ' + row.name + '?', detail, [
      { text: 'Cancel', style: 'cancel' }, { text: 'Archive', onPress: toggle },
    ])
  }

  return (
    <>
      <View style={styles.stack}>
        <Label variant="label">Name</Label>
        <Field value={name} onChangeText={setName} accessibilityLabel={account ? 'Account name' : 'Category name'}
          placeholder={account ? 'e.g. SBI savings' : 'e.g. Weekend trips'} />
        {duplicate && <Label variant="small" color={c.negative}>This name is already in use.</Label>}
      </View>
      <View style={styles.stack}>
        <Label variant="label">Type</Label>
        <View style={styles.wrap}>
          {(account ? accountTypes : categoryTypes).map(option => (
            <Chip key={option} label={labels[option]} selected={type === option}
              disabled={lockedType && type !== option} onPress={() => setType(option)} />
          ))}
        </View>
        {lockedType && <Label variant="small" color={c.muted}>The type is fixed once a category is in use.</Label>}
      </View>
      {account && (
        <View style={styles.stack}>
          <Label variant="label">Opening balance (₹)</Label>
          <View style={styles.row}>
            <Chip label="Negative" selected={negative} onPress={() => setNegative(!negative)} />
            <Field accessibilityLabel="Opening balance in rupees" value={amount} onChangeText={setAmount}
              keyboardType="decimal-pad" placeholder="0.00" style={[numeric, { flex: 1 }]} />
          </View>
          {paise === null ? <Label variant="small" color={c.negative}>Use up to two decimal places.</Label>
            : <Label variant="small" color={c.muted}>Starting balance · {formatINR(negative ? -paise : paise)}</Label>}
        </View>
      )}
      <View style={styles.stack}>
        <Label variant="label">Color</Label>
        <View style={styles.row}>
          <Chip label="Auto" selected={!color} onPress={() => setColor(null)} />
          {Object.entries(colors).map(([label, hex]) => (
            <Touchable key={hex} accessibilityLabel={label} accessibilityState={{ selected: color === hex }}
              hitSlop={4} onPress={() => setColor(hex)} style={[styles.swatch, { backgroundColor: hex }]}>
              {color === hex && <Ionicons name="checkmark" size={22} color="white" />}
            </Touchable>
          ))}
        </View>
      </View>
      <View style={styles.stack}>
        <Label variant="label">Icon</Label>
        <View style={styles.wrap}>
          <Chip label="Auto" icon={fallback.icon} selected={!icon} onPress={() => setIcon(null)} />
          {icons.map(option => (
            <Touchable key={option} accessibilityLabel={option.replace('-outline', '').replace(/-/g, ' ') + ' icon'}
              accessibilityState={{ selected: option === icon }} onPress={() => setIcon(option)}
              style={[styles.choice, { borderWidth: 1, borderColor: option === icon ? c.primary : c.border,
                backgroundColor: option === icon ? c.tint : c.surface }]}>
              <Ionicons name={option} size={21} color={color ?? fallback.color} />
            </Touchable>
          ))}
        </View>
      </View>
      <Button label={account ? 'Save account' : 'Save category'} onPress={save}
        disabled={busy || !name.trim() || paise === null || duplicate} />
      {item && (blocked ? (
        <Label variant="small" color={c.muted}>{inUse ? 'Reassign the active bill before archiving.'
          : 'Keep at least one account active.'}</Label>
      ) : (
        <Touchable disabled={busy} onPress={() => archive(item)} style={[styles.row, { minHeight: 44 }]}>
          <Label variant="label" color={c.primary}>{item.archived ? 'Unarchive' : 'Archive'}</Label>
        </Touchable>
      ))}
    </>
  )
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { flex: 1, maxWidth: 40, aspectRatio: 1, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  choice: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
})

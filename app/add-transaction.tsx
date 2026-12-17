import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DatePicker } from '../src/components/DatePicker'
import { AccountPicker, AmountEntry, CategoryGrid, EntryType, Lending, Tags } from '../src/components/EntryFields'
import { Button, Chip, Field, IconButton, Label } from '../src/components/ui'
import type { Draft } from '../src/db/repositories'
import { useAppStore } from '../src/store/useAppStore'
import { spacing, useTheme } from '../src/theme'
import type { Transaction } from '../src/types'
import { evaluateAmount, paiseInput, parseAmount } from '../src/utils/calculator'
import { localDate } from '../src/utils/dates'
import { defaultMethod, getDetails, normalizeTags, paymentMethods } from '../src/utils/transactionDetails'

function close() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}

export default function AddTransaction() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const transactions = useAppStore(s => s.transactions)
  const item = transactions.find(tx => tx.id === Number(id))
  if (id !== undefined && !item) {
    return (
      <SafeAreaView style={styles.missing}>
        <Label>This transaction no longer exists.</Label>
        <Button label="Close" onPress={close} />
      </SafeAreaView>
    )
  }
  return <Editor key={id} item={item} />
}

function Editor({ item }: { item?: Transaction }) {
  const c = useTheme()
  const { accounts, actions, settings, debts } = useAppStore()
  const initial = accounts.find(a => a.id === item?.accountId) ?? accounts.find(a => !a.archived)
  const details = item && getDetails(settings, item, initial?.type ?? 'bank')
  const debt = debts.find(d => d.id === details?.debtId)
  const [type, setType] = useState(item?.type ?? 'expense')
  const [amount, setAmount] = useState(item ? paiseInput(item.amountPaise) : '')
  const [accountId, setAccountId] = useState(initial?.id)
  const [destination, setDestination] = useState(item?.toAccountId ?? accounts.find(a => !a.archived && a.id !== accountId)?.id)
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? null)
  const [method, setMethod] = useState(details?.method ?? defaultMethod(initial?.type ?? 'bank'))
  const [date, setDate] = useState(item?.date ?? localDate())
  const [note, setNote] = useState(item?.note ?? '')
  const [tags, setTags] = useState(details?.tags.map(tag => '#' + tag).join(' ') ?? '')
  const [loan, setLoan] = useState({
    enabled: !!debt, person: debt?.person ?? '',
    partial: !!debt && debt.amountPaise !== item?.amountPaise,
    amount: debt ? paiseInput(debt.amountPaise) : '',
  })
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const amountPaise = evaluateAmount(amount)

  async function submit(operation: () => Promise<unknown>) {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    Keyboard.dismiss()
    try {
      await operation()
      close()
    } catch (error) {
      submitting.current = false
      setBusy(false)
      Alert.alert('Couldn’t update transactions', error instanceof Error ? error.message : 'Please try again.')
    }
  }

  function save() {
    if (!amountPaise) return Alert.alert('Enter an amount greater than zero.')
    if (!accountId) return Alert.alert('Choose an account.')
    if (type === 'transfer' && (!destination || destination === accountId)) {
      return Alert.alert('Choose two different accounts.')
    }
    const common = { amountPaise, accountId, date, note }
    const input: Draft<Transaction> = type === 'transfer'
      ? { ...common, type, categoryId: null, toAccountId: destination! }
      : { ...common, type, categoryId, toAccountId: null }

    const lending = type === 'expense' && loan.enabled
    const lent = loan.partial ? parseAmount(loan.amount) : amountPaise
    if (lending && !loan.person.trim()) return Alert.alert('Enter the name of the person you paid for.')
    if (lending && (!lent || lent > amountPaise)) {
      return Alert.alert('Enter a positive amount up to the expense total.')
    }
    submit(() => actions.transactions.save(input, {
      method, tags: normalizeTags(tags),
      loan: lending && lent ? { person: loan.person.trim(), amountPaise: lent } : undefined,
    }, item?.id))
  }

  function remove() {
    if (!item) return
    Alert.alert('Delete transaction?', debt
      ? 'This will reverse the balance change and delete the linked loan.'
      : 'This will reverse the balance change on each affected account.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => submit(() => actions.transactions.remove(item.id)) },
    ])
  }

  return (
    <SafeAreaView style={styles.flex}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <IconButton name="close" label="Cancel" disabled={busy} onPress={close} />
          <Label variant="heading">{item ? 'Edit transaction' : 'Add transaction'}</Label>
          {item ? <IconButton name="trash-outline" label="Delete transaction" disabled={busy} color={c.negative}
            onPress={remove} /> : <View style={{ width: 40 }} />}
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={{ gap: 8 }}>
            <EntryType value={type} onChange={next => {
              if (next !== type) {
                setType(next)
                setCategoryId(null)
              }
            }} />
            <AmountEntry value={amount} onChange={setAmount} />
          </View>
          {type !== 'transfer' && <CategoryGrid type={type} value={categoryId} onChange={setCategoryId} />}
          <AccountPicker title={type === 'transfer' ? 'From' : 'Account'} value={accountId} onChange={a => {
            if (a.id === accountId) return
            if (a.id === destination) setDestination(accountId)
            setAccountId(a.id)
            setMethod(defaultMethod(a.type))
          }} />
          {type === 'transfer' && <AccountPicker title="To" value={destination} exclude={accountId}
            onChange={a => setDestination(a.id)} />}
          <View style={{ gap: spacing.md }}>
            <Label variant="label">Payment method</Label>
            <View style={styles.methods}>
              {paymentMethods.map(m => (
                <Chip key={m} label={m} selected={method === m} onPress={() => setMethod(m)} />
              ))}
            </View>
          </View>
          {type === 'expense' && <Lending value={loan} onChange={setLoan} total={amountPaise ?? 0} />}
          <View style={styles.date}>
            <Label variant="label">Date</Label>
            <DatePicker value={date} onChange={setDate} />
          </View>
          <Field accessibilityLabel="Note" placeholder="Add a note" value={note} onChangeText={setNote} />
          <Tags value={tags} onChange={setTags} />
        </ScrollView>
        <View style={[styles.footer, { borderColor: c.border }]}>
          <Button icon="checkmark" disabled={busy} onPress={save}
            label={busy ? 'Working…' : item ? 'Save changes' : 'Save ' + type} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.page, paddingVertical: spacing.md,
  },
  content: { paddingHorizontal: spacing.page, gap: spacing.xl, paddingBottom: spacing.xl },
  methods: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  date: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.page, paddingVertical: 10 },
})

import Ionicons from '@expo/vector-icons/Ionicons'
import { useMemo, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { useAppStore } from '../../store/useAppStore'
import { numeric, spacing, useTheme } from '../../theme'
import type { Budget, Category } from '../../types'
import { periodRange, shiftPeriod } from '../../utils/analytics'
import { budgetProgress, monthlyBudgets } from '../../utils/budgets'
import { paiseInput, parseAmount } from '../../utils/calculator'
import { formatINR } from '../../utils/currency'
import { useToday } from '../../utils/useToday'
import { PeriodNavigator, periodTitle } from '../TabPage'
import { CategoryIcon } from '../icons'
import { Button, Card, Label, Money, Sheet, Touchable } from '../ui'
import { AmountField } from './AmountField'

function Progress({ spent, limit }: { spent: number; limit: number }) {
  const c = useTheme()
  const { remaining, tone, ratio } = budgetProgress(spent, limit)
  const percent = Math.floor(spent * 100 / limit) + '% used'
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={[styles.track, { backgroundColor: c.raised }]} accessibilityRole="progressbar"
        accessibilityLabel="Budget used" accessibilityValue={{ text: percent }}>
        <View style={[styles.track, { width: `${Math.min(100, ratio * 100)}%`, backgroundColor: c[tone] }]} />
      </View>
      <View style={styles.row}>
        <Label color={c[tone]} variant="small" style={[numeric, styles.grow]}>
          {formatINR(Math.abs(remaining))} {remaining < 0 ? 'overspent' : 'remaining'}
        </Label>
        <Label color={c.muted} variant="small" style={numeric}>{percent}</Label>
      </View>
    </View>
  )
}

type Target = { category?: Category; budget?: Budget }

function LimitEditor({ target, month, title, setting, overall, close }: {
  target: Target; month: string; title: string; setting: string; overall: number; close: () => void
}) {
  const c = useTheme()
  const actions = useAppStore(s => s.actions)
  const { category, budget } = target
  const previous = category ? budget?.limitPaise : overall
  const [amount, setAmount] = useState(previous ? paiseInput(previous) : '')
  const [busy, setBusy] = useState(false)
  const limitPaise = parseAmount(amount)

  async function save(remove = false) {
    if (busy) return
    setBusy(true)
    try {
      if (remove) {
        if (budget) await actions.budgets.remove(budget.id)
        else await actions.settings.remove(setting)
      } else if (limitPaise && category) {
        const input = { categoryId: category.id, month, limitPaise }
        if (budget) await actions.budgets.update(budget.id, input)
        else await actions.budgets.create(input)
      } else if (limitPaise) {
        await actions.settings.set(setting, String(limitPaise))
      }
      close()
    } catch {
      setBusy(false)
      Alert.alert('Couldn’t save your budget', 'Please try again.')
    }
  }

  return (
    <Sheet title={category ? 'Category budget' : 'Overall monthly budget'} onClose={() => { if (!busy) close() }}>
      <Label color={c.muted}>{category?.name ?? 'All expenses'} · {title}</Label>
      <AmountField value={amount} onChange={setAmount} />
      <Button label="Save budget" onPress={() => save()} disabled={busy || !limitPaise} />
      {!!previous && (
        <Touchable style={styles.remove} disabled={busy} onPress={() => save(true)}>
          <Label variant="label" color={c.negative}>{category ? 'Remove budget' : 'Remove overall limit'}</Label>
        </Touchable>
      )}
    </Sheet>
  )
}

export function Budgets() {
  const c = useTheme()
  const today = useToday()
  const [offset, setOffset] = useState(0)
  const [target, setTarget] = useState<Target | null>(null)
  const range = periodRange('Month', shiftPeriod('Month', today, offset))
  const month = range.start.slice(0, 7)
  const { transactions, categories, budgets, settings } = useAppStore()
  const summary = useMemo(() => monthlyBudgets(transactions, categories, budgets, settings, month),
    [transactions, categories, budgets, settings, month])

  return (
    <>
      <PeriodNavigator period="Month" range={range} move={step => setOffset(n => n + step)} />
      <Card>
        <View style={styles.row}>
          <Label variant="heading" style={styles.grow}>Monthly budget</Label>
          <Touchable style={styles.edit} onPress={() => setTarget({})} accessibilityLabel="Set overall monthly budget">
            <Ionicons name={summary.overall ? 'pencil-outline' : 'add'} color={c.primary} size={17} />
            <Label variant="label" color={c.primary}>{summary.overall ? 'Edit' : 'Set limit'}</Label>
          </Touchable>
        </View>
        <View style={styles.row}>
          <View style={styles.grow}>
            <Label variant="caption" color={c.muted}>Spent</Label>
            <Money variant="title" paise={summary.spent} />
          </View>
          {summary.limit > 0 && (
            <View style={styles.limit}>
              <Label variant="caption" color={c.muted}>{summary.overall ? 'Overall limit' : 'Category limits'}</Label>
              <Money variant="heading" paise={summary.limit} />
            </View>
          )}
        </View>
        {summary.limit > 0 ? <Progress spent={summary.spent} limit={summary.limit} /> : (
          <Label variant="small" color={c.muted}>Set an overall limit or assign budgets by category.</Label>
        )}
      </Card>
      <Label variant="heading">Category budgets</Label>
      <Card style={{ gap: 0, paddingVertical: 0 }}>
        {summary.rows.map(({ category, budget, spent }, index) => (
          <Touchable key={category.id} disabled={category.archived && !budget} onPress={() => setTarget({ category, budget })}
            accessibilityHint={budget ? 'Edit category budget' : 'Set category budget'}
            style={[styles.category, { borderTopColor: c.border, borderTopWidth: index ? StyleSheet.hairlineWidth : 0 }]}>
            <View style={styles.row}>
              <CategoryIcon name={category} size={36} />
              <View style={[styles.grow, { gap: spacing.xs }]}>
                <Label variant="label">{category.name}</Label>
                <Label variant="small" color={c.muted} style={numeric}>
                  {formatINR(spent)}{budget ? ' of ' + formatINR(budget.limitPaise) : ' spent'}
                </Label>
              </View>
              {(!category.archived || budget) &&
                <Ionicons name={budget ? 'pencil-outline' : 'add-circle-outline'} size={20} color={c.primary} />}
            </View>
            {budget && <Progress spent={spent} limit={budget.limitPaise} />}
          </Touchable>
        ))}
      </Card>
      {target && (
        <LimitEditor target={target} month={month} title={periodTitle('Month', range)}
          setting={summary.key} overall={summary.overall} close={() => setTarget(null)} />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grow: { flex: 1 },
  limit: { flex: 1, alignItems: 'flex-end' },
  track: { height: 8, borderRadius: 4 },
  edit: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 40 },
  remove: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  category: { paddingVertical: spacing.lg, gap: spacing.md },
})

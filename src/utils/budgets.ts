import type { Budget, Category, Paise, Settings, Transaction } from '../types'
import { categoryTotals, cashFlow, filterPeriod, periodRange } from './analytics'

export function budgetProgress(spent: Paise, limit: Paise) {
  const ratio = spent / limit
  return {
    ratio,
    remaining: limit - spent,
    tone: ratio >= 1 ? 'negative' : ratio >= 0.75 ? 'gold' : 'primary',
  } as const
}

export function monthlyBudgets(
  transactions: Transaction[], categories: Category[], budgets: Budget[], settings: Settings, month: string,
) {
  const entries = filterPeriod(transactions, periodRange('Month', month + '-01'))
  const totals = new Map(categoryTotals(entries).map(row => [row.categoryId, row.amountPaise]))
  const limits = budgets.filter(b => b.month === month)
  const byCategory = new Map(limits.map(b => [b.categoryId, b]))
  const rows = categories.filter(cat => cat.type === 'expense' &&
    (!cat.archived || byCategory.has(cat.id) || totals.has(cat.id))).map(cat => ({
    category: cat, budget: byCategory.get(cat.id), spent: totals.get(cat.id) ?? 0,
  })).sort((a, b) => Number(!!b.budget) - Number(!!a.budget) || b.spent - a.spent)

  // Home uses the summed category limits unless an overall limit overrides them.
  const key = 'budget:' + month
  const value = Number(settings[key])
  const overall = Number.isSafeInteger(value) && value > 0 ? value : 0
  const limit = overall || limits.reduce((sum, b) => sum + b.limitPaise, 0)
  return { key, overall, limit, spent: cashFlow(entries).expensePaise, rows }
}

import { budgetProgress, monthlyBudgets } from '../budgets'
import type { Category, Transaction } from '../../types'

test('budget warnings switch at the exact limits, including an overspent balance', () => {
  expect(budgetProgress(7499, 10000).tone).toBe('primary')
  expect(budgetProgress(7500, 10000).tone).toBe('gold')
  expect(budgetProgress(9999, 10000).tone).toBe('gold')
  expect(budgetProgress(10000, 10000)).toEqual({ tone: 'negative', remaining: 0, ratio: 1 })
  expect(budgetProgress(10200, 10000)).toEqual({ tone: 'negative', remaining: -200, ratio: 1.02 })
})

test('the overall budget includes uncategorised spending and overrides category limits for the chosen month', () => {
  const month = '2026-04'
  const categories: Category[] = [
    { id: 1, name: 'Food', type: 'expense' }, { id: 2, name: 'Salary', type: 'income' },
  ]
  const food = {
    id: 1, type: 'expense', categoryId: 1, accountId: 1, toAccountId: null,
    date: '2026-04-01', amountPaise: 500, note: '',
  } as const
  const entries: Transaction[] = [
    food, { ...food, categoryId: null }, { ...food, date: '2026-03-31' },
    { ...food, type: 'income', categoryId: 2 }, { ...food, type: 'transfer', categoryId: null, toAccountId: 2 },
  ]
  const budget = { id: 1, month, categoryId: 1, limitPaise: 2000 }
  const budgets = [budget, { ...budget, month: '2026-05', limitPaise: 600 }]
  expect(monthlyBudgets(entries, categories, budgets, {}, month)).toMatchObject({
    limit: 2000, spent: 1000, rows: [{ category: categories[0], spent: 500, budget }],
  })
  expect(monthlyBudgets(entries, categories, budgets, { 'budget:2026-04': '5000' }, month).limit).toBe(5000)
})

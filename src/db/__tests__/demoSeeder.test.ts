import { openDatabaseAsync } from 'expo-sqlite'
import { simplifyDebts } from '../../engine/debtSimplifier'
import { cashFlow } from '../../utils/analytics'
import { outstanding } from '../../utils/dashboard'
import { migrate } from '../database'
import { seedDemo } from '../demoSeeder'
import { createRepositories } from '../repositories'

jest.mock('expo-sqlite', () => require('../testDatabase'))

test.each([
  ['2026-01-01', '2025-08'],
  ['2024-02-29', '2023-09'],
  ['2026-03-31', '2025-10'],
])('demo through %s has six balanced months and usable ledgers', async (today, firstMonth) => {
  const connection = await openDatabaseAsync(':memory:')
  try {
    await migrate(connection)
    const db = createRepositories(connection)
    await connection.withTransactionAsync(() => seedDemo(db, today))
    const transactions = await db.transactions.list()
    const months = new Set(transactions.map(tx => tx.date.slice(0, 7)))
    expect(months.size).toBe(6)
    expect(months.has(firstMonth)).toBe(true)
    expect(transactions.every(tx => tx.date <= today)).toBe(true)
    expect(new Set((await db.budgets.list()).map(b => b.month))).toEqual(months)
    const accounts = await db.accounts.list()
    expect(accounts.every(a => a.type === 'credit' || a.balancePaise >= 0)).toBe(true)
    expect(accounts.reduce((total, a) => total + a.balancePaise, 0)).toBe(cashFlow(transactions).netPaise)

    const bills = await db.recurringRules.list()
    expect(bills.length).toBeGreaterThan(1)
    for (const bill of bills) {
      expect(bill.nextDate >= today).toBe(true)
      expect(transactions.some(tx => tx.note === bill.note && tx.date === bill.nextDate)).toBe(false)
    }
    const remaining = outstanding(await db.debts.list(), await db.debtRepayments.list())
    expect(remaining.lent).toBeGreaterThan(0)
    expect(remaining.borrowed).toBeGreaterThan(0)
    const [group] = await db.splitGroups.list()
    const expenses = await db.splitExpenses.list()
    expect(new Set(expenses.map(e => e.split.type))).toEqual(new Set(['equal', 'exact', 'shares']))
    expect(simplifyDebts(group.members, expenses).transfers.length).toBeGreaterThan(0)
  } finally {
    await connection.closeAsync()
  }
})

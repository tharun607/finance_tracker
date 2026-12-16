import type { SQLInputValue } from 'node:sqlite'
import { useAppStore } from '../../store/useAppStore'
import { localDate } from '../../utils/dates'
import { detailsKey, getDetails } from '../../utils/transactionDetails'
import { getDatabase, migrate } from '../database'
import { createRepositories } from '../repositories'

jest.mock('expo-sqlite', () => ({
  async openDatabaseAsync() {
    const { DatabaseSync } = jest.requireActual<typeof import('node:sqlite')>('node:sqlite')
    const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
    return {
      execAsync: async (sql: string) => db.exec(sql),
      closeAsync: async () => db.close(),
      getAllAsync: async (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args),
      getFirstAsync: async (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).get(...args) ?? null,
      async runAsync(sql: string, ...args: SQLInputValue[]) {
        const { changes, lastInsertRowid } = db.prepare(sql).run(...args.flat())
        return { changes, lastInsertRowId: lastInsertRowid }
      },
      async withTransactionAsync(task: () => Promise<void>) {
        db.exec('BEGIN')
        try {
          await task()
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      },
    }
  },
}))

const state = useAppStore.getState
const { actions, load } = state()
const date = '2026-03-01'
const balances = () => state().accounts.map((account) => account.balancePaise)

beforeAll(load)
afterAll(async () => (await getDatabase()).closeAsync())

test('reopening the database preserves seeds without duplicates', async () => {
  await migrate(await getDatabase())
  await load()
  expect(state().accounts.map((a) => a.name)).toEqual(['UPI / Bank', 'Cash', 'Savings', 'Credit Card'])
  expect(state().categories).toHaveLength(12)
})

test('transfers, edits, and deletes reconcile both balances, even after failed writes', async () => {
  const transfer = {
    type: 'transfer',
    accountId: 1,
    toAccountId: 2,
    amountPaise: 10050,
    categoryId: null,
    note: '',
    date,
  } as const
  const id = await actions.transactions.create(transfer)
  expect(balances()).toEqual([-10050, 10050, 0, 0])
  expect(state().transactions).toEqual([{ id, ...transfer }])
  await actions.transactions.update(id, { ...transfer, accountId: 2, toAccountId: 3, amountPaise: 1 })
  await expect(actions.transactions.update(id, { ...transfer, toAccountId: 99 })).rejects.toThrow()
  await expect(actions.transactions.create({ ...transfer, toAccountId: 1 })).rejects.toThrow()
  await expect(actions.transactions.create({ ...transfer, amountPaise: 0.1 })).rejects.toThrow()
  await load()
  expect(balances()).toEqual([0, -1, 1, 0])
  await actions.transactions.remove(id)
  expect(balances()).toEqual([0, 0, 0, 0])
})

test('concurrent income and expense writes survive changes in opening balance', async () => {
  const account = { name: 'Pocket', type: 'cash', openingBalancePaise: 100 } as const
  const accountId = await actions.accounts.create(account)
  const common = { accountId, toAccountId: null, date, note: '' }
  const ids = await Promise.all([
    actions.transactions.create({ ...common, type: 'income', categoryId: 11, amountPaise: 200 }),
    actions.transactions.create({ ...common, type: 'expense', categoryId: 1, amountPaise: 55 }),
  ])
  expect(balances().at(-1)).toBe(245)
  await actions.accounts.update(accountId, { ...account, openingBalancePaise: -50 })
  expect(balances().at(-1)).toBe(95)
  await expect(actions.accounts.remove(accountId)).rejects.toThrow()
  await Promise.all(ids.map((id) => actions.transactions.remove(id)))
  await actions.accounts.remove(accountId)
})

test('budgets, recurring rules and settings round-trip without posting a transaction', async () => {
  const budget = { categoryId: 1, month: '2026-03', limitPaise: 50000 }
  const rule = {
    type: 'expense',
    categoryId: 1,
    accountId: 1,
    toAccountId: null,
    amountPaise: 1250,
    note: 'Lunch',
    active: true,
    nextDate: date,
    frequency: 'weekly',
  } as const
  const budgetId = await actions.budgets.create(budget)
  await expect(actions.budgets.create(budget)).rejects.toThrow()
  const ruleId = await actions.recurringRules.create(rule)
  await actions.settings.set('theme', 'dark')
  await actions.settings.set('theme', 'light')
  await load()
  expect(state().settings.theme).toBe('light')
  expect(state().budgets).toContainEqual({ ...budget, id: budgetId })
  expect(state().recurringRules).toContainEqual({ ...rule, id: ruleId })
  expect(balances()).toEqual([0, 0, 0, 0])
})

const bill = {
  type: 'expense', accountId: 2, toAccountId: null, categoryId: 5,
  note: 'Wi-Fi', amountPaise: 49950, active: true, frequency: 'monthly', nextDate: '2026-01-31',
} as const

test('paying a bill once per due date debits the chosen account and preserves the schedule', async () => {
  const rules = actions.recurringRules
  const id = await rules.create(bill)
  const current = () => state().recurringRules.find((rule) => rule.id === id)!
  const [first] = await Promise.all([
    rules.markPaid(id, bill.nextDate),
    expect(rules.markPaid(id, bill.nextDate)).rejects.toThrow(/no longer due/),
  ])
  expect(state().transactions).toEqual([{
    id: first, date: localDate(), type: 'expense', accountId: 2, toAccountId: null,
    categoryId: 5, amountPaise: 49950, note: 'Wi-Fi',
  }])
  expect(balances()).toEqual([0, -49950, 0, 0])
  expect(current().nextDate).toBe('2026-02-28')

  await rules.update(id, { ...current(), amountPaise: 50000 })
  await load()
  const second = await rules.markPaid(id, current().nextDate)
  expect(current().nextDate).toBe('2026-03-31')
  expect(balances()).toEqual([0, -99950, 0, 0])
  await rules.remove(id)
  await actions.transactions.remove(first)
  await actions.transactions.remove(second)
})

test('inactive bills cannot be paid and a failed schedule update rolls back the expense', async () => {
  const rules = actions.recurringRules
  const id = await rules.create({ ...bill, active: false })
  await expect(rules.markPaid(id, bill.nextDate)).rejects.toThrow(/no longer due/)
  await rules.update(id, bill)

  const db = await getDatabase()
  await db.execAsync(`CREATE TEMP TRIGGER fail_schedule BEFORE UPDATE ON recurring_rules
    BEGIN SELECT RAISE(ABORT, 'Schedule failed'); END;`)
  try {
    await expect(rules.markPaid(id, bill.nextDate)).rejects.toThrow(/Schedule failed/)
    await load()
    expect(state().transactions).toEqual([])
    expect(balances()).toEqual([0, 0, 0, 0])
    expect(state().recurringRules).toContainEqual({ id, ...bill })
  } finally {
    await db.execAsync('DROP TRIGGER fail_schedule')
    await rules.remove(id)
  }
})

test('repayments cannot exceed principal and follow debt deletion', async () => {
  const debt = {
    person: 'Neha',
    type: 'lent',
    upiId: null,
    date,
    dueDate: null,
    amountPaise: 100,
    note: '',
  } as const
  const debtId = await actions.debts.create(debt)
  await actions.debtRepayments.create({ debtId, date, amountPaise: 75 })
  await expect(actions.debtRepayments.create({ debtId, date, amountPaise: 26 })).rejects.toThrow()
  await expect(actions.debts.update(debtId, { ...debt, amountPaise: 74 })).rejects.toThrow()
  await actions.debts.remove(debtId)
  expect(state().debtRepayments).toEqual([])
})

test('group edits cannot invalidate saved splits', async () => {
  const members = [
    { id: 'a', name: 'Amar' },
    { id: 'b', name: 'Bina' },
  ]
  const groupId = await actions.splitGroups.create({ name: 'Flat', members })
  const split = { type: 'equal' as const, memberIds: ['a', 'b'] }
  const expense = { groupId, paidBy: 'a', date, amountPaise: 101, note: '', split }
  const id = await actions.splitExpenses.create(expense)
  const repo = createRepositories(await getDatabase())
  expect(await repo.splitExpenses.get(id)).toEqual({ ...expense, id })
  await expect(
    actions.splitGroups.update(groupId, { name: 'Flat', members: members.slice(0, 1) }),
  ).rejects.toThrow()
  await actions.splitGroups.remove(groupId)
  expect(state().splitExpenses).toEqual([])
})

const lunch = {
  type: 'expense',
  accountId: 1,
  categoryId: 1,
  toAccountId: null,
  amountPaise: 20450,
  date,
  note: 'Lunch #2',
} as const

test('saving, editing and removing a shared expense keeps one linked loan and restores balances', async () => {
  const settings = state().settings
  const id = await actions.transactions.save(lunch, {
    method: 'NetBanking',
    tags: ['#food', 'Hostel', 'FOOD'],
    loan: { person: ' Ravi ', amountPaise: 10000 },
  })
  await load()
  const [tx] = state().transactions
  const [debt] = state().debts
  expect(tx).toEqual({ id, ...lunch })
  expect(debt).toMatchObject({ type: 'lent', amountPaise: 10000, person: 'Ravi', date })
  expect(getDetails(state().settings, tx, 'bank')).toEqual({
    method: 'NetBanking', tags: ['food', 'Hostel'], debtId: debt.id,
  })
  expect(balances()).toEqual([-20450, 0, 0, 0])

  const edit = { ...lunch, date: '2026-03-02', accountId: 2, amountPaise: 21000 }
  await actions.transactions.save(edit, {
    method: 'Cash', tags: [], loan: { person: 'Ravi', amountPaise: edit.amountPaise },
  }, id)
  expect(state().debts).toEqual([{ ...debt, amountPaise: edit.amountPaise, date: edit.date }])
  expect(balances()).toEqual([0, -21000, 0, 0])
  await actions.transactions.remove(id)
  expect(state().settings).toEqual(settings)
  expect(state().debts).toEqual([])
  expect(balances()).toEqual([0, 0, 0, 0])
})

test('failed loan writes roll back the posting and edits cannot erase repayments', async () => {
  const details = { method: 'UPI' as const, tags: ['trip'] }
  const loan = { person: 'Anu', amountPaise: 20000 }
  await expect(actions.transactions.save({ ...lunch, amountPaise: 100 }, { ...details, loan }))
    .rejects.toThrow(/expense total/)
  await load()
  expect(state().transactions).toEqual([])
  expect(balances()).toEqual([0, 0, 0, 0])

  const id = await actions.transactions.save(lunch, { ...details, loan })
  const debtId = state().debts[0].id
  const repayment = await actions.debtRepayments.create({ debtId, date, amountPaise: 2500 })
  await expect(actions.transactions.save({ ...lunch, accountId: 2 }, details, id))
    .rejects.toThrow(/repayments/)
  await expect(actions.transactions.remove(id)).rejects.toThrow(/repayments/)
  await load()
  expect(state().debtRepayments).toHaveLength(1)
  expect(balances()).toEqual([-20450, 0, 0, 0])
  await actions.debtRepayments.remove(repayment)
  await actions.transactions.save(lunch, details, id)
  expect(state().debts).toEqual([])
  expect(getDetails(state().settings, state().transactions[0], 'bank').debtId).toBeUndefined()
  await actions.transactions.remove(id)
  expect(state().settings[detailsKey(id)]).toBeUndefined()
})

test('converting a linked expense to a transfer clears the loan and reconciles both accounts', async () => {
  const id = await actions.transactions.save(lunch, {
    method: 'UPI', tags: [], loan: { person: 'Sam', amountPaise: lunch.amountPaise },
  })
  const transfer = {
    ...lunch, type: 'transfer', categoryId: null, accountId: 2, toAccountId: 3,
  } as const
  await actions.transactions.save(transfer, { method: 'Cash', tags: ['trip'] }, id)
  await load()
  expect(state().debts).toEqual([])
  expect(getDetails(state().settings, state().transactions[0], 'cash')).toEqual({
    method: 'Cash', tags: ['trip'], debtId: undefined,
  })
  expect(balances()).toEqual([0, -lunch.amountPaise, lunch.amountPaise, 0])
  await actions.transactions.remove(id)
  expect(balances()).toEqual([0, 0, 0, 0])
})

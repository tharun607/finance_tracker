import { openDatabaseAsync } from 'expo-sqlite'
import { simplifyDebts } from '../../engine/debtSimplifier'
import { useAppStore } from '../../store/useAppStore'
import { monthlyBudgets } from '../../utils/budgets'
import { getDatabase, migrate } from '../database'
import { createRepositories } from '../repositories'
import { migrations } from '../schema'

jest.mock('expo-sqlite', () => require('../testDatabase'))

const state = useAppStore.getState
const { load, actions } = state()
const { data, accounts, categories, transactions, settings } = actions
const expense = {
  date: '2026-04-02', type: 'expense', accountId: 1, categoryId: 1,
  toAccountId: null, amountPaise: 10005, note: 'Lunch',
} as const

beforeEach(data.reset)
afterAll(async () => (await getDatabase()).closeAsync())

test('the Milestone 3 migration keeps user records and adds active defaults', async () => {
  const connection = await openDatabaseAsync(':memory:')
  try {
    await connection.execAsync(migrations[0] + 'PRAGMA user_version = 1;')
    const db = createRepositories(connection)
    const id = await db.transactions.create(expense)
    await migrate(connection)
    await migrate(connection)
    expect(await db.transactions.get(id)).toEqual({ ...expense, id })
    expect(await db.accounts.get(1)).toMatchObject({ archived: false, balancePaise: -10005 })
    expect(await db.categories.get(1)).toMatchObject({ archived: false, icon: null, color: null })
  } finally {
    await connection.closeAsync()
  }
})

test('profile updates are atomic and the theme persists', async () => {
  await settings.setProfile(' Aditi ', ' aditi@bank ')
  await settings.set('theme', 'light')
  await expect(settings.setProfile('Other', 'bad id')).rejects.toThrow()
  await load()
  expect(state().settings).toEqual({ name: 'Aditi', upiId: 'aditi@bank', theme: 'light' })
})

test('editing and archiving preserve history and recalculate the opening balance only once', async () => {
  const style = { color: '#7654BA', icon: 'gift-outline' }
  const account = { type: 'savings', name: 'Travel', openingBalancePaise: 11005, ...style } as const
  const category = { type: 'expense', name: 'Gifts', ...style } as const
  const accountId = await accounts.create(account)
  const categoryId = await categories.create(category)
  const id = await transactions.create({ ...expense, accountId, categoryId })
  await accounts.update(accountId, { ...account, archived: true, openingBalancePaise: 12005 })
  await categories.update(categoryId, { ...category, archived: true, name: 'Birthday gifts' })
  await load()
  expect(state().accounts.at(-1)).toMatchObject({ ...style, archived: true, balancePaise: 2000 })
  expect(state().categories.at(-1)).toMatchObject({ ...style, archived: true, name: 'Birthday gifts' })
  expect(state().transactions).toEqual([{ ...expense, id, accountId, categoryId }])
  const rows = (month: string) => monthlyBudgets(state().transactions, state().categories, [], {}, month).rows
  expect(rows('2026-04').find(r => r.category.id === categoryId)?.spent).toBe(10005)
  expect(rows('2026-05').some(r => r.category.id === categoryId)).toBe(false)
})

test('active bill references and the final active account cannot be archived', async () => {
  const [bank, ...others] = state().accounts
  const [food] = state().categories
  const id = await actions.recurringRules.create({
    ...expense, nextDate: expense.date, active: true, frequency: 'monthly',
  })
  await expect(accounts.update(bank.id, { ...bank, archived: true })).rejects.toThrow(/active bills/)
  await expect(categories.update(food.id, { ...food, archived: true })).rejects.toThrow(/active bills/)
  await actions.recurringRules.remove(id)
  for (const account of others) await accounts.update(account.id, { ...account, archived: true })
  await expect(accounts.update(bank.id, { ...bank, archived: true })).rejects.toThrow(/at least one/)
})

test('CSV uses decimal rupees, quotes text fields, preserves newlines and escapes formulas', async () => {
  await transactions.save({ ...expense, note: '=2+2,"chai"\n₹100' }, { method: 'Cash', tags: ['Food', 'PG'] })
  await transactions.create({ ...expense, categoryId: null, type: 'transfer', toAccountId: 2, amountPaise: 1 })
  const csv = await data.csv()
  expect(csv).toContain('2026-04-02,transfer,0.01,"UPI / Bank","Cash"')
  expect(csv).toContain(`expense,100.05,"UPI / Bank","","Food & Dining","Cash","'=2+2,""chai""\n₹100","Food PG"`)
})

test('a full JSON round trip preserves gaps in IDs, metadata, repayments, balances and settlements', async () => {
  await data.seed()
  await settings.setProfile('Aditi', 'aditi@bank')
  await settings.set('theme', 'light')
  const [group] = state().splitGroups
  const { transfers } = simplifyDebts(group.members, state().splitExpenses)
  await actions.splitGroups.settle(group.id, transfers[0])
  const gap = await transactions.create(expense)
  await transactions.remove(gap)
  const last = await transactions.create(expense)
  const [cash] = state().accounts.filter(a => a.type === 'cash')
  await accounts.update(cash.id, { ...cash, archived: true, icon: 'gift-outline', color: '#13A18C' })
  const saved = await data.backup()
  await data.reset()
  expect(state()).toMatchObject({
    transactions: [], debts: [], debtRepayments: [], splitGroups: [], splitExpenses: [],
    recurringRules: [], budgets: [], settings: {},
  })
  expect(state().categories).toHaveLength(12)
  expect(state().accounts.map(a => a.balancePaise)).toEqual([0, 0, 0, 0])
  await data.restore(saved)
  await load()
  expect(JSON.parse(await data.backup())).toEqual(JSON.parse(saved))
  expect(await transactions.create(expense)).toBeGreaterThan(last)
})

test('invalid files and failed inserts roll back without replacing the existing ledger', async () => {
  await data.seed()
  const source = await data.backup()
  const corrupt = JSON.parse(source)
  corrupt.data.debtRepayments[0].debtId = 9876
  const badDate = JSON.parse(source)
  badDate.data.transactions[0].date = '2026-02-31'
  const badSplit = JSON.parse(source)
  badSplit.data.splitExpenses[0].paidBy = 'missing'
  const wrongBalance = JSON.parse(source)
  wrongBalance.data.accounts[0].balancePaise++
  await data.reset()
  await settings.setProfile('Keep me', '')
  await transactions.create(expense)
  const original = await data.backup()
  for (const json of ['{', '{}', ...[corrupt, badDate, badSplit, wrongBalance].map(obj => JSON.stringify(obj))]) {
    await expect(data.restore(json)).rejects.toThrow(/valid Finance Tracker/)
    await load()
    expect(await data.backup()).toEqual(original)
  }
})

test('a failed seed rolls back its reset as well', async () => {
  await transactions.create(expense)
  const original = await data.backup()
  const db = await getDatabase()
  await db.execAsync(`CREATE TEMP TRIGGER fail_seed BEFORE INSERT ON debts
    BEGIN SELECT RAISE(ABORT, 'Seed failed'); END;`)
  try {
    await expect(data.seed()).rejects.toThrow(/Seed failed/)
    await load()
    expect(await data.backup()).toEqual(original)
  } finally {
    await db.execAsync('DROP TRIGGER fail_seed')
  }
})

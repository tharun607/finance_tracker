import { useAppStore } from '../../store/useAppStore'
import { outstanding } from '../../utils/dashboard'
import { getDatabase } from '../database'

jest.mock('expo-sqlite', () => require('../testDatabase'))

const state = useAppStore.getState
const { actions, load } = state()
const { debts, debtRepayments } = actions
const loan = {
  person: 'Neha', type: 'lent', amountPaise: 10_005, date: '2026-03-01',
  dueDate: '2026-03-20', upiId: null, note: 'Train tickets',
} as const
const date = '2026-03-10'
const balances = () => state().accounts.map(a => a.balancePaise)
const remaining = () => outstanding(state().debts, state().debtRepayments)

beforeEach(actions.data.reset)
afterAll(async () => (await getDatabase()).closeAsync())

test.each(['lent', 'borrowed'] as const)('%s IOUs and repayments post opposite flows to the chosen accounts', async type => {
  const [bank, cash] = state().accounts
  const sign = type === 'lent' ? -1 : 1
  const flow = sign > 0 ? 'income' : 'expense'
  const reverse = sign > 0 ? 'expense' : 'income'
  const debtId = await debts.create({ ...loan, type }, bank.id)
  expect(balances()).toEqual([sign * 10_005, 0, 0, 0])

  await debtRepayments.create({ debtId, date, amountPaise: 4_000 }, cash.id)
  expect(balances()).toEqual([sign * 10_005, -sign * 4_000, 0, 0])
  expect(remaining()[type]).toBe(6_005)
  await debtRepayments.create({ debtId, date, amountPaise: 6_005 }, bank.id)
  await load()
  expect(balances()).toEqual([sign * 4_000, -sign * 4_000, 0, 0])
  expect(remaining()[type]).toBe(0)
  expect(state().transactions).toMatchObject([
    { type: flow, accountId: bank.id, amountPaise: 10_005, date: loan.date },
    { type: reverse, accountId: cash.id, amountPaise: 4_000, date },
    { type: reverse, accountId: bank.id, amountPaise: 6_005, date },
  ])
})

test('ledger-only IOUs, partial payments and payoffs leave all accounts untouched', async () => {
  const debtId = await debts.create(loan)
  await debtRepayments.create({ debtId, date, amountPaise: 5 })
  expect(remaining().lent).toBe(10_000)
  await debtRepayments.create({ debtId, date, amountPaise: 10_000 })
  await load()
  expect(remaining().lent).toBe(0)
  expect(state().debtRepayments).toHaveLength(2)
  expect(state().transactions).toEqual([])
  expect(balances()).toEqual([0, 0, 0, 0])
})

test('a failed posting rolls back its IOU or repayment, even after reloading', async () => {
  const db = await getDatabase()
  const accountId = state().accounts[0].id
  const debtId = await debts.create(loan)
  await db.execAsync(`CREATE TEMP TRIGGER fail_post BEFORE INSERT ON transactions
    BEGIN SELECT RAISE(ABORT, 'Posting failed'); END;`)
  try {
    await expect(debts.create(loan, accountId)).rejects.toThrow(/Posting failed/)
    await expect(debtRepayments.create({ debtId, date, amountPaise: 100 }, accountId)).rejects.toThrow(/Posting failed/)
    await load()
    expect(state().debts).toEqual([{ id: debtId, ...loan }])
    expect(state().debtRepayments).toEqual([])
    expect(state().transactions).toEqual([])
    expect(balances()).toEqual([0, 0, 0, 0])
  } finally {
    await db.execAsync('DROP TRIGGER fail_post')
  }
})

test('repayments cannot predate a loan, use archived accounts or double-post the final amount', async () => {
  const [bank, cash] = state().accounts
  await actions.accounts.update(cash.id, { ...cash, archived: true })
  const debtId = await debts.create(loan)
  const payment = { debtId, date, amountPaise: loan.amountPaise }
  await expect(debtRepayments.create({ ...payment, date: '2026-02-01' }, bank.id)).rejects.toThrow()
  await expect(debtRepayments.create(payment, cash.id)).rejects.toThrow()
  await Promise.all([
    debtRepayments.create(payment, bank.id),
    expect(debtRepayments.create(payment, bank.id)).rejects.toThrow(),
  ])
  await load()
  expect(state().debtRepayments).toMatchObject([payment])
  expect(state().transactions).toHaveLength(1)
  expect(balances()).toEqual([loan.amountPaise, 0, 0, 0])
})

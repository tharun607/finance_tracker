import type { SQLiteDatabase } from 'expo-sqlite'
import { create } from 'zustand'
import { backup, restore, reset, transactionsCsv } from '../db/backup'
import { getDatabase } from '../db/database'
import { recordDebt, repay, settleTransfer } from '../db/debts'
import { seedDemo } from '../db/demoSeeder'
import { createRepositories, type Draft, type Repositories, type RepositoryData } from '../db/repositories'
import type { Debt, DebtRepayment, RecurringRule, Transaction, Transfer } from '../types'
import { isUpiId } from '../utils/currency'
import { localDate } from '../utils/dates'
import { advanceRule } from '../utils/recurrence'
import {
  detailsKey,
  normalizeTags,
  readDetails,
  type Loan,
  type PaymentMethod,
} from '../utils/transactionDetails'

type Key = keyof Repositories
type Mutations<T> = {
  create(input: T): Promise<number>
  update(id: number, input: T): Promise<void>
  remove(id: number): Promise<void>
}

const initial: RepositoryData = {
  accounts: [],
  categories: [],
  transactions: [],
  budgets: [],
  recurringRules: [],
  debts: [],
  debtRepayments: [],
  splitGroups: [],
  splitExpenses: [],
  settings: {},
}

const allKeys = Object.keys(initial) as Key[]
const ruleDayKey = (id: number) => `recurring-day:${id}`

type EntryDetails = { method: PaymentMethod; tags: string[]; loan?: Loan }

async function syncLoan(db: Repositories, old: Debt | null, tx?: Draft<Transaction>, loan?: Loan) {
  if (old && old.type !== 'lent') throw new Error('The linked debt is no longer a loan.')
  if (old && (!loan || loan.amountPaise < old.amountPaise)) {
    const repayments = await db.debtRepayments.list()
    const repaid = repayments.reduce((sum, r) => (r.debtId === old.id ? sum + r.amountPaise : sum), 0)
    if (repaid && !loan) throw new Error('This loan has repayments. Remove them before deleting it.')
    if (loan && loan.amountPaise < repaid) throw new Error('Amount lent cannot be less than repayments.')
  }
  if (!tx || !loan) {
    if (old) await db.debts.remove(old.id)
    return undefined
  }
  if (tx.type !== 'expense') throw new Error('Only expenses can have a linked loan.')
  if (!loan.person.trim()) throw new Error('Enter a name for the person you paid for.')
  if (!Number.isSafeInteger(loan.amountPaise) || loan.amountPaise <= 0 || loan.amountPaise > tx.amountPaise) {
    throw new Error('Enter a positive amount up to the expense total.')
  }
  const debt: Draft<Debt> = {
    type: 'lent',
    person: loan.person.trim(),
    amountPaise: loan.amountPaise,
    date: tx.date,
    note: tx.note,
    upiId: old?.upiId ?? null,
    dueDate: old?.dueDate ?? null,
  }
  if (!old) return db.debts.create(debt)
  await db.debts.update(old.id, debt)
  return old.id
}

function makeActions(run: <T>(operation: (db: Repositories) => Promise<T>, keys: Key[]) => Promise<T>) {
  function mutations<T>(select: (db: Repositories) => Mutations<T>, ...keys: Key[]): Mutations<T> {
    return {
      create: (input) => run((db) => select(db).create(input), keys),
      update: (id, input) => run((db) => select(db).update(id, input), keys),
      remove: (id) => run((db) => select(db).remove(id), keys),
    }
  }

  // Serialize the whole SQLite transaction, then publish one coherent store refresh.
  function writeLedger<T>(
    operation: (db: Repositories, connection: SQLiteDatabase) => Promise<T>,
    keys: Key[] = ['transactions', 'accounts', 'settings', 'debts', 'debtRepayments'],
  ) {
    return run(async (db) => {
      const connection = await getDatabase()
      let result!: T
      await connection.withTransactionAsync(async () => {
        result = await operation(db, connection)
      })
      return result
    }, keys)
  }

  function save(input: Draft<Transaction>, details?: EntryDetails, id?: number) {
    return writeLedger(async (db) => {
      const rowId = id ?? (await db.transactions.create(input))
      if (id !== undefined) await db.transactions.update(id, input)
      const key = detailsKey(rowId)
      const prior = id === undefined ? {} : readDetails(await db.settings.get(key))
      if (!details && !prior.debtId) return rowId
      const old = prior.debtId ? await db.debts.get(prior.debtId) : null
      const loan = details ? details.loan : (old ?? undefined)
      const debtId = await syncLoan(db, old, input, loan)
      const method = details?.method ?? prior.method
      const tags = details ? normalizeTags(details.tags.join(' ')) : prior.tags
      await db.settings.set(key, JSON.stringify({ method, tags, debtId }))
      return rowId
    })
  }

  return {
    accounts: mutations((db) => db.accounts, 'accounts'),
    categories: mutations((db) => db.categories, 'categories'),
    transactions: {
      create: (input: Draft<Transaction>) => save(input),
      async update(id: number, input: Draft<Transaction>) {
        await save(input, undefined, id)
      },
      save,
      remove: (id: number) =>
        writeLedger(async (db) => {
          const key = detailsKey(id)
          const { debtId } = readDetails(await db.settings.get(key))
          if (debtId) await syncLoan(db, await db.debts.get(debtId))
          await db.settings.remove(key)
          await db.transactions.remove(id)
        }),
    },
    budgets: mutations((db) => db.budgets, 'budgets'),
    recurringRules: {
      create: (input: Draft<RecurringRule>) => run((db) => db.recurringRules.create(input), ['recurringRules']),
      update: (id: number, input: Draft<RecurringRule>) =>
        writeLedger(async (db) => {
          const old = await db.recurringRules.get(id)
          if (old?.nextDate !== input.nextDate || old.frequency !== input.frequency) {
            await db.settings.remove(ruleDayKey(id))
          }
          await db.recurringRules.update(id, input)
        }, ['recurringRules', 'settings']),
      remove: (id: number) =>
        writeLedger(async (db) => {
          await db.settings.remove(ruleDayKey(id))
          await db.recurringRules.remove(id)
        }, ['recurringRules', 'settings']),
      markPaid: (id: number, expectedNextDate: string) =>
        writeLedger(async (db) => {
          const rule = await db.recurringRules.get(id)
          if (!rule?.active || rule.type !== 'expense' || rule.nextDate !== expectedNextDate) {
            throw new Error('This bill is no longer due on the selected date.')
          }
          const key = ruleDayKey(id)
          const savedDay = await db.settings.get(key)
          const { nextDate, preferredDay } = advanceRule(rule, savedDay)
          const { accountId, categoryId, amountPaise, note } = rule
          const transactionId = await db.transactions.create({
            type: 'expense', accountId, categoryId, amountPaise, note, toAccountId: null, date: localDate(),
          })
          await db.recurringRules.update(id, { ...rule, nextDate })
          if (preferredDay) await db.settings.set(key, preferredDay)
          else if (savedDay) await db.settings.remove(key)
          return transactionId
        }, ['transactions', 'accounts', 'recurringRules', 'settings']),
    },
    debts: {
      ...mutations((db) => db.debts, 'debts', 'debtRepayments'),
      create: (input: Draft<Debt>, accountId?: number) =>
        writeLedger(db => recordDebt(db, input, accountId)),
    },
    debtRepayments: {
      ...mutations((db) => db.debtRepayments, 'debtRepayments'),
      create: (input: Draft<DebtRepayment>, accountId?: number) =>
        writeLedger(db => repay(db, input, accountId)),
    },
    splitGroups: {
      ...mutations((db) => db.splitGroups, 'splitGroups', 'splitExpenses'),
      settle: (groupId: number, transfer: Transfer) =>
        writeLedger(db => settleTransfer(db, groupId, transfer), ['splitExpenses']),
    },
    splitExpenses: mutations((db) => db.splitExpenses, 'splitExpenses'),
    data: {
      backup: () => run(backup, []),
      csv: () => run(transactionsCsv, []),
      restore: (json: string) => writeLedger((db, connection) => restore(db, connection, json), allKeys),
      reset: () => writeLedger((_, connection) => reset(connection), allKeys),
      seed: () => writeLedger(async (db, connection) => {
        await reset(connection)
        await seedDemo(db)
      }, allKeys),
    },
    settings: {
      setProfile: (name: string, upiId: string) => writeLedger(async db => {
        if (upiId.trim() && (!name.trim() || !isUpiId(upiId))) {
          throw new Error('Enter your name and a valid UPI ID.')
        }
        await db.settings.set('name', name.trim())
        await db.settings.set('upiId', upiId.trim())
      }, ['settings']),
      set: (key: string, value: string) => run((db) => db.settings.set(key, value), ['settings']),
      remove: (key: string) => run((db) => db.settings.remove(key), ['settings']),
    },
  }
}

type AppState = RepositoryData & {
  ready: boolean
  load(): Promise<void>
  actions: ReturnType<typeof makeActions>
}

export const useAppStore = create<AppState>((set, get) => {
  let pending = Promise.resolve()
  let repositories: Repositories | undefined

  function enqueue<T>(operation: (db: Repositories) => Promise<T>) {
    const task = pending.then(async () => {
      repositories ??= createRepositories(await getDatabase())
      return operation(repositories)
    })
    pending = task.then(
      () => undefined,
      () => undefined,
    )
    return task
  }

  async function refresh(db: Repositories, keys = allKeys) {
    const rows = await Promise.all(keys.map(async (key) => [key, await db[key].list()]))
    set({ ...Object.fromEntries(rows), ready: true })
  }

  return {
    ...initial,
    ready: false,
    load: () => enqueue(refresh),
    actions: makeActions((operation, keys) =>
      enqueue(async (db) => {
        const result = await operation(db)
        if (keys.length) await refresh(db, get().ready ? keys : allKeys)
        return result
      }),
    ),
  }
})

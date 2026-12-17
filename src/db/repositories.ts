import type { SQLiteDatabase } from 'expo-sqlite'
import { validateExpense, validateMembers } from '../engine/debtSimplifier'
import type {
  Account,
  Budget,
  Category,
  Debt,
  DebtRepayment,
  RecurringRule,
  Settings,
  SplitExpense,
  SplitGroup,
  Transaction,
} from '../types'

export type Draft<T> = T extends unknown ? Omit<T, 'id' | 'balancePaise'> : never

type Options<T> = {
  validate?: (input: Draft<T>, id?: number) => Promise<void>
  insertOnly?: (input: Draft<T>) => Record<string, number>
}

function bind(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'boolean') return Number(value)
  if (typeof value === 'string' || value === null) return value
  if (typeof value === 'object') return JSON.stringify(value)
  throw new TypeError('Expected a SQLite value with safe integer amounts')
}

function read<T extends object>(row: T): T {
  const value = { ...row }
  if ('archived' in value) value.archived = Boolean(value.archived)
  if ('settled' in value) value.settled = value.settled ? true : undefined
  if ('active' in value) value.active = Boolean(value.active)
  if ('members' in value && typeof value.members === 'string') value.members = JSON.parse(value.members)
  if ('split' in value && typeof value.split === 'string') value.split = JSON.parse(value.split)
  return value
}

function crud<T extends { id: number }>(
  db: SQLiteDatabase,
  table: string,
  fields: (keyof Draft<T> & string)[],
  options: Options<T> = {},
) {
  // Omitted appearance fields keep their SQLite defaults or existing values.
  const provided = (input: Draft<T>) =>
    fields.filter(key => input[key] !== undefined || !['icon', 'color', 'archived', 'settled'].includes(key))
  return {
    async list() {
      const rows = await db.getAllAsync<T>(`SELECT * FROM ${table} ORDER BY id`)
      return rows.map((row) => read(row))
    },
    async get(id: number) {
      const row = await db.getFirstAsync<T>(`SELECT * FROM ${table} WHERE id = ?`, id)
      return row && read(row)
    },
    async create(input: Draft<T>, restoreId?: number) {
      await options.validate?.(input)
      const extra = options.insertOnly?.(input) ?? {}
      if (restoreId !== undefined) extra.id = restoreId
      const keys = provided(input)
      const columns = [...keys, ...Object.keys(extra)]
      const result = await db.runAsync(
        `INSERT INTO ${table} (${columns.join()}) VALUES (${columns.map(() => '?').join()})`,
        [...keys.map(key => bind(input[key])), ...Object.values(extra)],
      )
      return result.lastInsertRowId
    },
    async update(id: number, input: Draft<T>) {
      await options.validate?.(input, id)
      const keys = provided(input)
      const result = await db.runAsync(
        `UPDATE ${table} SET ${keys.map((key) => key + ' = ?').join()} WHERE id = ?`,
        [...keys.map(key => bind(input[key])), id],
      )
      if (!result.changes) throw new Error(`Missing ${table} row ${id}`)
    },
    async remove(id: number) {
      const result = await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, id)
      if (!result.changes) throw new Error(`Missing ${table} row ${id}`)
    },
  }
}

export function createRepositories(db: SQLiteDatabase) {
  const appearance = ['archived', 'icon', 'color'] as const
  const posting = ['accountId', 'toAccountId', 'categoryId', 'type', 'amountPaise', 'note'] as const
  const splitGroups = crud<SplitGroup>(db, 'split_groups', ['name', 'members'], {
    async validate({ members }, id) {
      validateMembers(members)
      if (id === undefined) return
      const expenses = await db.getAllAsync<SplitExpense>(
        'SELECT * FROM split_expenses WHERE groupId = ?',
        id,
      )
      for (const expense of expenses) validateExpense(members, read(expense))
    },
  })

  return {
    accounts: crud<Account>(db, 'accounts', ['name', 'type', 'openingBalancePaise', ...appearance], {
      insertOnly: (input) => ({ balancePaise: input.openingBalancePaise }),
    }),
    categories: crud<Category>(db, 'categories', ['name', 'type', ...appearance]),
    transactions: crud<Transaction>(db, 'transactions', [...posting, 'date']),
    budgets: crud<Budget>(db, 'budgets', ['categoryId', 'month', 'limitPaise']),
    recurringRules: crud<RecurringRule>(db, 'recurring_rules', [
      ...posting,
      'frequency',
      'nextDate',
      'active',
    ]),
    debts: crud<Debt>(db, 'debts', ['person', 'upiId', 'type', 'amountPaise', 'date', 'dueDate', 'note']),
    debtRepayments: crud<DebtRepayment>(db, 'debt_repayments', ['debtId', 'amountPaise', 'date']),
    splitGroups,
    splitExpenses: crud<SplitExpense>(
      db,
      'split_expenses',
      ['groupId', 'paidBy', 'amountPaise', 'split', 'date', 'note', 'settled'],
      {
        async validate(expense) {
          const group = await splitGroups.get(expense.groupId)
          if (!group) throw new Error('Unknown split group')
          validateExpense(group.members, expense)
        },
      },
    ),
    settings: {
      async list(): Promise<Settings> {
        const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT * FROM app_settings')
        return Object.fromEntries(rows.map(({ key, value }) => [key, value]))
      },
      async get(key: string) {
        const row = await db.getFirstAsync<{ value: string }>(
          'SELECT value FROM app_settings WHERE key = ?',
          key,
        )
        return row?.value ?? null
      },
      async set(key: string, value: string) {
        await db.runAsync(
          'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          key,
          value,
        )
      },
      async remove(key: string) {
        await db.runAsync('DELETE FROM app_settings WHERE key = ?', key)
      },
    },
  }
}

export type Repositories = ReturnType<typeof createRepositories>
export type RepositoryData = { [K in keyof Repositories]: Awaited<ReturnType<Repositories[K]['list']>> }

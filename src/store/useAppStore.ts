import { create } from 'zustand'
import { getDatabase } from '../db/database'
import { createRepositories, type Repositories } from '../db/repositories'

type Key = keyof Repositories
type Data = { [K in Key]: Awaited<ReturnType<Repositories[K]['list']>> }
type Mutations<T> = {
  create(input: T): Promise<number>
  update(id: number, input: T): Promise<void>
  remove(id: number): Promise<void>
}

const initial: Data = {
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

function makeActions(run: <T>(operation: (db: Repositories) => Promise<T>, keys: Key[]) => Promise<T>) {
  function mutations<T>(select: (db: Repositories) => Mutations<T>, ...keys: Key[]): Mutations<T> {
    return {
      create: (input) => run((db) => select(db).create(input), keys),
      update: (id, input) => run((db) => select(db).update(id, input), keys),
      remove: (id) => run((db) => select(db).remove(id), keys),
    }
  }

  return {
    accounts: mutations((db) => db.accounts, 'accounts'),
    categories: mutations((db) => db.categories, 'categories'),
    transactions: mutations((db) => db.transactions, 'transactions', 'accounts'),
    budgets: mutations((db) => db.budgets, 'budgets'),
    recurringRules: mutations((db) => db.recurringRules, 'recurringRules'),
    debts: mutations((db) => db.debts, 'debts', 'debtRepayments'),
    debtRepayments: mutations((db) => db.debtRepayments, 'debtRepayments'),
    splitGroups: mutations((db) => db.splitGroups, 'splitGroups', 'splitExpenses'),
    splitExpenses: mutations((db) => db.splitExpenses, 'splitExpenses'),
    settings: {
      set: (key: string, value: string) => run((db) => db.settings.set(key, value), ['settings']),
      remove: (key: string) => run((db) => db.settings.remove(key), ['settings']),
    },
  }
}

type AppState = Data & {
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
        await refresh(db, get().ready ? keys : allKeys)
        return result
      }),
    ),
  }
})

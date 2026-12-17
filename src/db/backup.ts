import type { SQLiteDatabase } from 'expo-sqlite'
import { simplifyDebts } from '../engine/debtSimplifier'
import { isUpiId } from '../utils/currency'
import { buildFeed, outstanding } from '../utils/dashboard'
import { detailsKey, readDetails } from '../utils/transactionDetails'
import type { Repositories, RepositoryData } from './repositories'
import { defaults } from './schema'

const format = 'finance-tracker/v1'

export async function backup(db: Repositories) {
  const keys = Object.keys(db) as (keyof Repositories)[]
  const rows = await Promise.all(keys.map(async key => [key, await db[key].list()]))
  return JSON.stringify({ format, data: Object.fromEntries(rows) })
}

function csvCell(value: string) {
  // Quoting alone doesn't stop spreadsheets interpreting notes as formulas.
  const text = /^\s*[=+@-]/.test(value) ? "'" + value : value
  return '"' + text.replace(/"/g, '""') + '"'
}

export async function transactionsCsv(db: Repositories) {
  const items = buildFeed(await db.transactions.list(), await db.accounts.list(),
    await db.categories.list(), await db.settings.list(), await db.debts.list())
  const rows = items.map(t => {
    const amount = String(t.amountPaise).padStart(3, '0')
    return [t.id, t.date, t.type, amount.slice(0, -2) + '.' + amount.slice(-2),
      ...[t.account, t.destination ?? '', t.category, t.method, t.note, t.tags.join(' '), t.person ?? ''].map(csvCell),
    ].join(',')
  })
  return ['ID,Date,Type,Amount (INR),Account,To account,Category,Method,Note,Tags,Person', ...rows].join('\r\n') + '\r\n'
}

// The store wraps clear + import (or seed) in one SQLite transaction.
const clear = `
    DELETE FROM app_settings;
    DELETE FROM transactions;
    DELETE FROM recurring_rules;
    DELETE FROM budgets;
    DELETE FROM debts;
    DELETE FROM split_groups;
    DELETE FROM accounts;
    DELETE FROM categories;
    DELETE FROM sqlite_sequence;
`

export function reset(connection: SQLiteDatabase) {
  return connection.execAsync(clear + defaults)
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid backup data.')
}

function validDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function validate(data: RepositoryData) {
  const { accounts, categories, recurringRules, settings, debts, debtRepayments, splitGroups, splitExpenses } = data
  check(settings && typeof settings === 'object' && !Array.isArray(settings))
  check(Object.values(settings).every(value => typeof value === 'string'))
  check(!settings.upiId || (settings.name?.trim() && isUpiId(settings.upiId)))
  check(accounts.some(a => !a.archived))
  check(Number.isSafeInteger(accounts.reduce((sum, a) => a.archived ? sum : sum + a.balancePaise, 0)))
  for (const row of [...accounts, ...categories]) {
    check(typeof row.archived === 'boolean')
    check(row.color === null || (typeof row.color === 'string' && /^#[0-9a-f]{6}$/i.test(row.color)))
    check(row.icon === null || typeof row.icon === 'string')
  }
  for (const rule of recurringRules) {
    check(typeof rule.active === 'boolean' && validDate(rule.nextDate))
    if (!rule.active) continue
    check(!accounts.some(a => a.archived && (a.id === rule.accountId || a.id === rule.toAccountId)))
    check(!categories.some(c => c.archived && c.id === rule.categoryId))
  }
  check(Object.values(outstanding(debts, debtRepayments)).every(Number.isSafeInteger))
  for (const debt of debts) check(debt.dueDate === null || validDate(debt.dueDate))
  const linked = new Set<number>()
  for (const tx of data.transactions) {
    const { debtId } = readDetails(settings[detailsKey(tx.id)])
    if (!debtId) continue
    const debt = debts.find(d => d.id === debtId)
    check(!linked.has(debtId) && tx.type === 'expense' && debt?.type === 'lent' && debt.amountPaise <= tx.amountPaise)
    linked.add(debtId)
  }
  for (const group of splitGroups) {
    check(Array.isArray(group.members) && group.members.length >= 2)
    const entries = splitExpenses.filter(e => e.groupId === group.id)
    check(Number.isSafeInteger(entries.reduce((sum, e) => e.settled ? sum : sum + e.amountPaise, 0)))
    for (const e of entries) {
      if (e.settled) check(e.split.type === 'exact' && Object.keys(e.split.amountsPaise).length === 1)
    }
    simplifyDebts(group.members, entries)
  }
}

// Only repository-defined fields can be bound. Preserve IDs (including gaps)
// so references in transactions, repayments and settings continue to resolve.
async function replay<T extends { id: number }>(rows: T[], insert: (row: T, id: number) => Promise<number>) {
  check(Array.isArray(rows))
  for (const row of rows) {
    check(Number.isSafeInteger(row.id) && row.id > 0)
    if ('date' in row) check(validDate(row.date))
    for (const [key, value] of Object.entries(row)) {
      if (key.endsWith('Paise') || (key.endsWith('Id') && key !== 'upiId' && value !== null)) {
        check(Number.isSafeInteger(value))
      } else if (key === 'settled') {
        check(typeof value === 'boolean')
      } else if (!['id', 'active', 'archived', 'members', 'split'].includes(key)) {
        check(typeof value === 'string' || value === null)
      }
    }
    await insert(row, row.id)
  }
}

export async function restore(db: Repositories, connection: SQLiteDatabase, json: string) {
  try {
    const payload = JSON.parse(json)
    check(payload.format === format)
    const data: RepositoryData = payload.data
    validate(data)
    await connection.execAsync(clear)
    await replay(data.accounts, db.accounts.create)
    await replay(data.categories, db.categories.create)
    await replay(data.transactions, db.transactions.create)
    await replay(data.budgets, db.budgets.create)
    await replay(data.recurringRules, db.recurringRules.create)
    await replay(data.debts, db.debts.create)
    await replay(data.debtRepayments, db.debtRepayments.create)
    await replay(data.splitGroups, db.splitGroups.create)
    await replay(data.splitExpenses, db.splitExpenses.create)
    for (const [key, value] of Object.entries(data.settings)) await db.settings.set(key, value)

    // Account triggers replayed the transactions from each opening balance.
    const expected = new Map(data.accounts.map(a => [a.id, a.balancePaise]))
    for (const account of await db.accounts.list()) check(account.balancePaise === expected.get(account.id))
  } catch {
    throw new Error('Could not restore this file. Choose a valid Finance Tracker JSON backup. Your data is unchanged.')
  }
}

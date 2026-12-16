import type { Account, Budget, Category, Debt, DebtRepayment, Settings, Transaction } from '../types'
import { getDetails, type PaymentMethod } from './transactionDetails'

export type Filters = {
  query?: string
  accountId?: number
  categoryId?: number
  type?: Transaction['type']
  tag?: string
}

export type FeedItem = Transaction & {
  category: string
  account: string
  destination?: string
  method: PaymentMethod
  tags: string[]
  person?: string
}

export function buildFeed(
  transactions: Transaction[], accounts: Account[], categories: Category[], settings: Settings, debts: Debt[],
): FeedItem[] {
  const wallets = new Map(accounts.map(a => [a.id, a]))
  const names = new Map(categories.map(c => [c.id, c.name]))
  const people = new Map(debts.map(d => [d.id, d.person]))
  return transactions.map(tx => {
    const account = wallets.get(tx.accountId)
    const { method, tags, debtId } = getDetails(settings, tx, account?.type ?? 'bank')
    return {
      ...tx, method, tags,
      account: account?.name ?? 'Unknown account',
      destination: tx.type === 'transfer' ? wallets.get(tx.toAccountId)?.name : undefined,
      category: tx.type === 'transfer' ? 'Transfer' : names.get(tx.categoryId ?? -1) ?? 'Uncategorised',
      person: debtId ? people.get(debtId) : undefined,
    }
  }).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
}

export function groupFeed(items: FeedItem[], filters: Filters) {
  const { accountId, categoryId, type } = filters
  const tag = filters.tag?.trim().replace(/^#/, '').toLowerCase()
  const words = filters.query?.toLowerCase().split(/\s+/).filter(Boolean)
  const groups = new Map<string, FeedItem[]>()
  for (const item of items) {
    if (accountId !== undefined && item.accountId !== accountId && item.toAccountId !== accountId) continue
    if (categoryId !== undefined && item.categoryId !== categoryId) continue
    if (type && item.type !== type) continue
    if (tag && !item.tags.some(t => t.toLowerCase() === tag)) continue
    if (words?.length) {
      const text = [
        item.note, item.person, item.account, item.destination, item.category,
        item.method, item.type, ...item.tags.map(t => '#' + t),
      ].join(' ').toLowerCase()
      if (!words.every(word => text.includes(word))) continue
    }
    const day = item.date.slice(0, 10)
    if (!groups.has(day)) groups.set(day, [])
    groups.get(day)!.push(item)
  }
  return Array.from(groups, ([date, data]) => ({ date, data }))
}

export function monthlySnapshot(items: FeedItem[], budgets: Budget[], month: string) {
  const totals = new Map<string, number>()
  let spent = 0
  for (const item of items) {
    if (item.type !== 'expense' || item.date.slice(0, 7) !== month) continue
    spent += item.amountPaise
    totals.set(item.category, (totals.get(item.category) ?? 0) + item.amountPaise)
  }
  const budget = budgets.reduce((sum, b) => b.month === month ? sum + b.limitPaise : sum, 0)
  const top = Array.from(totals, ([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    .slice(0, 3)
  return { spent, budget, top }
}

export function outstanding(debts: Debt[], repayments: DebtRepayment[]) {
  const remaining = { lent: 0, borrowed: 0 }
  const paid = new Map<number, number>()
  for (const r of repayments) paid.set(r.debtId, (paid.get(r.debtId) ?? 0) + r.amountPaise)
  for (const d of debts) remaining[d.type] += d.amountPaise - (paid.get(d.id) ?? 0)
  return remaining
}

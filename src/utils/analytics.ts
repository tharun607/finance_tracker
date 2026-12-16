import type { Paise, Transaction } from '../types'

export const periods = ['Week', 'Month', 'Year', 'All Time'] as const
export type Period = typeof periods[number]

export interface SpendingBucket {
  date: string
  amountPaise: Paise
}

export interface CategoryTotal {
  categoryId: number | null
  amountPaise: Paise
  percentage: number
}

export function cashFlow(entries: readonly Transaction[]) {
  let incomePaise = 0
  let expensePaise = 0
  for (const entry of entries) {
    if (entry.type === 'income') incomePaise += entry.amountPaise
    if (entry.type === 'expense') expensePaise += entry.amountPaise
  }
  const netPaise = incomePaise - expensePaise
  const savingsRate = incomePaise > 0 ? (netPaise / incomePaise) * 100 : null
  return { incomePaise, expensePaise, netPaise, savingsRate }
}

export type DateRange = { start: string; end: string }

// ISO day strings are local ledger dates. UTC arithmetic keeps each step one calendar day across DST.
const iso = (date: Date) => date.toISOString().slice(0, 10)
const day = (date: string) => date.slice(0, 10)

export function shiftPeriod(period: Period, anchor: string, offset: number) {
  const d = new Date(day(anchor))
  switch (period) {
    case 'Week':
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7 + 7 * offset)
      break
    case 'Month':
      d.setUTCMonth(d.getUTCMonth() + offset, 1)
      break
    case 'Year':
      d.setUTCFullYear(d.getUTCFullYear() + offset, 0, 1)
      break
    case 'All Time':
      return anchor
  }
  return iso(d)
}

export function periodRange(period: Period, anchor: string, entries: readonly Transaction[] = []): DateRange {
  if (period === 'All Time') {
    let start = anchor
    let end = anchor
    for (const tx of entries) {
      if (tx.type === 'transfer') continue
      const date = day(tx.date)
      if (date < start) start = date
      if (date > end) end = date
    }
    return { start, end }
  }
  const start = shiftPeriod(period, anchor, 0)
  const end = new Date(shiftPeriod(period, anchor, 1))
  end.setUTCDate(end.getUTCDate() - 1)
  return { start, end: iso(end) }
}

export function filterPeriod(entries: readonly Transaction[], { start, end }: DateRange) {
  return entries.filter(tx => {
    const date = day(tx.date)
    return tx.type !== 'transfer' && date >= start && date <= end
  })
}

function expenseTotals<K>(entries: readonly Transaction[], key: (tx: Transaction) => K) {
  const totals = new Map<K, Paise>()
  for (const tx of entries) {
    if (tx.type !== 'expense') continue
    const k = key(tx)
    totals.set(k, (totals.get(k) ?? 0) + tx.amountPaise)
  }
  return totals
}

export function spendingBuckets(entries: readonly Transaction[], period: Period, range: DateRange): SpendingBucket[] {
  const monthly = period === 'Year' || period === 'All Time'
  const bucketDate = (date: string) => monthly ? date.slice(0, 7) + '-01' : day(date)
  const totals = expenseTotals(entries, tx => bucketDate(tx.date))
  const buckets: SpendingBucket[] = []
  const cursor = new Date(bucketDate(range.start))
  const end = Date.parse(range.end)
  while (cursor.getTime() <= end) {
    const date = iso(cursor)
    buckets.push({ date, amountPaise: totals.get(date) ?? 0 })
    if (monthly) cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    else cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return buckets
}

export function categoryTotals(entries: readonly Transaction[]): CategoryTotal[] {
  const totals = expenseTotals(entries, tx => tx.categoryId)
  const total = Array.from(totals.values()).reduce((sum, value) => sum + value, 0)
  return Array.from(totals, ([categoryId, amountPaise]) => ({
    categoryId, amountPaise, percentage: total ? amountPaise / total * 100 : 0,
  })).sort((a, b) => b.amountPaise - a.amountPaise)
}

export function highestSpendingDay(entries: readonly Transaction[]) {
  let highest: SpendingBucket | null = null
  for (const [date, amountPaise] of expenseTotals(entries, tx => day(tx.date))) {
    if (!highest || amountPaise > highest.amountPaise ||
      (amountPaise === highest.amountPaise && date < highest.date)) {
      highest = { date, amountPaise }
    }
  }
  return highest
}

// Count zero-spend days, but don't dilute a current period with days that haven't elapsed.
export function averageDailySpend(entries: readonly Transaction[], { start, end }: DateRange, today: string) {
  const through = today < end ? today : end
  if (through < start) return 0
  const days = (Date.parse(through) - Date.parse(start)) / 86400000 + 1
  const { expensePaise } = cashFlow(filterPeriod(entries, { start, end: through }))
  return Math.round(expensePaise / days)
}

export function monthOverMonth(entries: readonly Transaction[], anchor: string) {
  const month = anchor.slice(0, 7)
  const prior = shiftPeriod('Month', anchor, -1).slice(0, 7)
  let current = 0
  let previous = 0
  for (const tx of entries) {
    if (tx.type !== 'expense') continue
    if (tx.date.startsWith(month)) current += tx.amountPaise
    if (tx.date.startsWith(prior)) previous += tx.amountPaise
  }
  return previous ? (current - previous) / previous * 100 : null
}

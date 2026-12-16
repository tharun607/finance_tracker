import type { Transaction } from '../../types'
import {
  averageDailySpend, cashFlow, categoryTotals, filterPeriod, highestSpendingDay, monthOverMonth,
  periodRange, shiftPeriod, spendingBuckets,
} from '../analytics'

function expense(date: string, amountPaise: number, categoryId: number | null = 1) {
  return { id: 1, date, type: 'expense', accountId: 1, categoryId, toAccountId: null, note: '', amountPaise } satisfies Transaction
}

const transfer: Transaction = {
  ...expense('2024-02-01', 90000), type: 'transfer', toAccountId: 2, categoryId: null,
}
const income: Transaction = { ...expense('2024-02-01', 2000), type: 'income' }
const entries = [
  expense('2024-02-29T23:30:00', 300, null),
  transfer,
  expense('2024-02-01', 250),
  expense('2024-02-02', 100, 2),
  expense('2024-02-29', 50),
  income,
  expense('2024-02-01', 300),
]
const feb = periodRange('Month', '2024-02-19')

test('weeks run Monday through Sunday and navigate across a year boundary', () => {
  expect(periodRange('Week', '2023-01-01')).toEqual({ start: '2022-12-26', end: '2023-01-01' })
  expect(shiftPeriod('Week', '2023-01-01', 1)).toBe('2023-01-02')
  expect(shiftPeriod('Week', '2023-01-02', -1)).toBe('2022-12-26')
})

test('calendar navigation cannot skip a short month or roll over a leap day', () => {
  expect(shiftPeriod('Month', '2024-01-31', 1)).toBe('2024-02-01')
  expect(shiftPeriod('Month', '2024-01-31', -1)).toBe('2023-12-01')
  expect(feb).toEqual({ start: '2024-02-01', end: '2024-02-29' })
  expect(periodRange('Year', '2024-02-29')).toEqual({ start: '2024-01-01', end: '2024-12-31' })
  expect(shiftPeriod('Year', '2024-02-29', 1)).toBe('2025-01-01')
})

test('filter includes both boundary dates, including time-stamped postings, and ignores transfers', () => {
  const all = [expense('2024-01-31', 100), ...entries, expense('2024-03-01', 900)]
  expect(filterPeriod(all, feb)).toEqual(entries.filter(tx => tx !== transfer))
})

test('all time spans the ledger through today with continuous monthly buckets, ignoring earlier transfers', () => {
  const all = [{ ...transfer, date: '2020-01-01' }, expense('2023-12-31', 500), ...entries]
  const range = periodRange('All Time', '2024-03-06', all)
  expect(range).toEqual({ start: '2023-12-31', end: '2024-03-06' })
  expect(shiftPeriod('All Time', '2024-03-06', -1)).toBe('2024-03-06')
  expect(spendingBuckets(all, 'All Time', range)).toEqual([
    { date: '2023-12-01', amountPaise: 500 },
    { date: '2024-01-01', amountPaise: 0 },
    { date: '2024-02-01', amountPaise: 1000 },
    { date: '2024-03-01', amountPaise: 0 },
  ])
})

test('trend sums expenses only, filling days and months with no activity', () => {
  const daily = spendingBuckets(entries, 'Month', feb)
  expect(daily).toHaveLength(29)
  expect(daily[0]).toEqual({ date: '2024-02-01', amountPaise: 550 })
  expect(daily.at(-1)).toEqual({ date: '2024-02-29', amountPaise: 350 })
  const week = periodRange('Week', '2024-02-02')
  expect(spendingBuckets(entries, 'Week', week).map(b => b.amountPaise)).toEqual([0, 0, 0, 550, 100, 0, 0])
  const yearly = spendingBuckets(entries, 'Year', periodRange('Year', '2024-12-31'))
  expect(yearly).toHaveLength(12)
  expect(yearly[1]).toEqual({ date: '2024-02-01', amountPaise: 1000 })
  expect(yearly[11]).toEqual({ date: '2024-12-01', amountPaise: 0 })
})

test('ranked percentages include uncategorised spending and use only total expenses', () => {
  expect(categoryTotals(entries)).toEqual([
    { categoryId: 1, amountPaise: 600, percentage: 60 },
    { categoryId: null, amountPaise: 300, percentage: 30 },
    { categoryId: 2, amountPaise: 100, percentage: 10 },
  ])
})

test('cash flow includes negative saving and distinguishes no income from breaking even', () => {
  expect(cashFlow(entries)).toEqual({ incomePaise: 2000, expensePaise: 1000, netPaise: 1000, savingsRate: 50 })
  expect(cashFlow([income, expense('2024-02-02', 2500)]).savingsRate).toBe(-25)
  expect(cashFlow([income, expense('2024-02-02', 2000)]).savingsRate).toBe(0)
  expect(cashFlow([transfer, expense('2024-02-02', 1000)]).savingsRate).toBeNull()
})

test('daily insights aggregate split days, count elapsed days and break ties by earliest date', () => {
  expect(averageDailySpend(entries, feb, '2024-02-05')).toBe(130)
  expect(averageDailySpend(entries, feb, '2024-03-01')).toBe(34)
  expect(averageDailySpend(entries, feb, '2024-01-01')).toBe(0)
  expect(highestSpendingDay(entries)).toEqual({ date: '2024-02-01', amountPaise: 550 })
  expect(highestSpendingDay([...entries, expense('2024-02-29', 200)])?.date).toBe('2024-02-01')
})

test('month-over-month compares expenses across years, with a missing baseline left undefined', () => {
  const rows = [expense('2023-12-02', 1000), expense('2024-01-01', 500), ...entries]
  expect(monthOverMonth(rows, '2024-01-10')).toBe(-50)
  expect(monthOverMonth(rows, '2024-02-29')).toBe(100)
  expect(monthOverMonth(rows, '2024-03-01')).toBe(-100)
  expect(monthOverMonth(rows, '2023-12-01')).toBeNull()
})

test('no expenses produce stable empty summaries', () => {
  expect(cashFlow([transfer])).toEqual({ incomePaise: 0, expensePaise: 0, netPaise: 0, savingsRate: null })
  expect(categoryTotals([transfer, income])).toEqual([])
  expect(highestSpendingDay([])).toBeNull()
  expect(averageDailySpend([], feb, '2024-02-20')).toBe(0)
})

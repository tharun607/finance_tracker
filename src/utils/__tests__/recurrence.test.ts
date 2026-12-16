import { advanceRule } from '../recurrence'

test('daily and weekly rules advance by calendar days across month and year boundaries', () => {
  expect(advanceRule({ frequency: 'daily', nextDate: '2024-02-28' }).nextDate).toBe('2024-02-29')
  expect(advanceRule({ frequency: 'weekly', nextDate: '2026-12-30' }).nextDate).toBe('2027-01-06')
})

test('a yearly leap-day rule returns to the 29th in the next leap year', () => {
  let nextDate = '2024-02-29'
  let preferredDay: string | null = null
  for (const expected of ['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']) {
    const result = advanceRule({ frequency: 'yearly', nextDate }, preferredDay)
    expect(result.nextDate).toBe(expected)
    nextDate = result.nextDate
    preferredDay = result.preferredDay
  }
  expect(preferredDay).toBeNull()
})

test('invalid dates cannot silently roll over to a different month', () => {
  expect(() => advanceRule({ frequency: 'monthly', nextDate: '2026-02-30' })).toThrow(/valid due date/)
})

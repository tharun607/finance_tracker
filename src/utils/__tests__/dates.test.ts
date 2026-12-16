import { dateLabel, localDate } from '../dates'

test('group headings use local calendar dates across month and year boundaries', () => {
  const today = localDate(new Date(2026, 0, 1, 0, 1))
  expect(today).toBe('2026-01-01')
  expect(dateLabel(today, today)).toBe('Today')
  expect(dateLabel('2025-12-31', today)).toBe('Yesterday')
  expect(dateLabel('2025-12-02', today)).toBe('02 Dec')
  expect(dateLabel('2024-02-29', '2024-03-01')).toBe('Yesterday')
})

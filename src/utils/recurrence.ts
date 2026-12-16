import type { RecurringRule } from '../types'
import { localDate } from './dates'

/** Advance one scheduled occurrence, irrespective of when it was paid. */
export function advanceRule(
  { nextDate: due, frequency }: Pick<RecurringRule, 'nextDate' | 'frequency'>,
  savedDay?: string | null,
) {
  const date = new Date(`${due}T12:00:00`)
  if (localDate(date) !== due) throw new Error('Choose a valid due date.')

  let preferredDay: string | null = null
  if (frequency === 'daily' || frequency === 'weekly') {
    date.setDate(date.getDate() + (frequency === 'weekly' ? 7 : 1))
  } else {
    const day = savedDay && /^(29|30|31)$/.test(savedDay) ? Number(savedDay) : date.getDate()
    const months = frequency === 'monthly' ? 1 : 12
    // Day zero of the following month is the last day of the target month.
    date.setMonth(date.getMonth() + months + 1, 0)
    // Keep the original day only while a shorter month prevents its use.
    if (day > date.getDate()) preferredDay = String(day)
    else date.setDate(day)
  }
  if (date.getFullYear() > 9999) throw new Error('The next due date is out of range.')
  return { nextDate: localDate(date), preferredDay }
}

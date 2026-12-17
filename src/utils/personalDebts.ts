import type { Debt, DebtRepayment } from '../types'
import { buildUpiLink, formatINR } from './currency'

export type LedgerEntry = Debt & { payments: DebtRepayment[]; remaining: number }

export interface PersonLedger {
  person: string
  entries: LedgerEntry[]
  open: number
  net: number
  nextDue: string | null
}

export function personalLedgers(debts: Debt[], repayments: DebtRepayment[]) {
  const byDebt = new Map<number, DebtRepayment[]>()
  for (const payment of repayments) {
    const payments = byDebt.get(payment.debtId) ?? []
    payments.push(payment)
    byDebt.set(payment.debtId, payments)
  }

  const people = new Map<string, PersonLedger>()
  for (const debt of debts) {
    const person = debt.person.trim().replace(/\s+/g, ' ')
    const key = person.toLowerCase()
    let ledger = people.get(key)
    if (!ledger) {
      ledger = { person, entries: [], open: 0, net: 0, nextDue: null }
      people.set(key, ledger)
    }
    const payments = byDebt.get(debt.id) ?? []
    payments.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    const remaining = payments.reduce((value, p) => value - p.amountPaise, debt.amountPaise)
    ledger.entries.push({ ...debt, payments, remaining })
    if (remaining > 0) {
      ledger.open++
      ledger.net += debt.type === 'lent' ? remaining : -remaining
      if (debt.dueDate && (!ledger.nextDue || debt.dueDate < ledger.nextDue)) ledger.nextDue = debt.dueDate
    }
  }

  const ledgers = Array.from(people.values())
  for (const ledger of ledgers) {
    ledger.entries.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  }
  return ledgers.sort((a, b) => {
    if (a.nextDue !== b.nextDue) {
      if (!a.nextDue) return 1
      if (!b.nextDue) return -1
      return a.nextDue.localeCompare(b.nextDue)
    }
    return Number(!a.open) - Number(!b.open) || a.person.localeCompare(b.person)
  })
}

export function reminder({ person, net, entries }: PersonLedger, name?: string, upiId?: string) {
  const lent = entries.reduce((sum, e) => e.type === 'lent' ? sum + e.remaining : sum, 0)
  const borrowed = lent - net
  const summary = lent && borrowed
    ? `My records show ${formatINR(lent)} due to me and ${formatINR(borrowed)} due to you. ` : ''
  const amount = formatINR(Math.abs(net))
  const balance = net > 0
    ? `Could you please send me the remaining ${amount} when you get a chance?`
    : net < 0 ? `I still owe you ${amount}. Please let me know how you'd like to be paid.`
    : 'Our balance is even.'
  const message = `Hi ${person}! ${summary}${balance} Thanks!${name ? ' — ' + name : ''}`
  if (net <= 0 || !name || !upiId) return message
  return message + '\n' + buildUpiLink(upiId, name, net, 'IOU repayment')
}

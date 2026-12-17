import { simplifyDebts } from '../engine/debtSimplifier'
import type { Debt, DebtRepayment, Transfer } from '../types'
import { localDate } from '../utils/dates'
import type { Draft, Repositories } from './repositories'

async function post(db: Repositories, accountId: number, debt: Draft<Debt>, repayment?: Draft<DebtRepayment>) {
  const account = await db.accounts.get(accountId)
  if (!account || account.archived) throw new Error('Choose an active account.')
  const lent = debt.type === 'lent'
  const label = repayment
    ? (lent ? 'Repayment from' : 'Repaid')
    : (lent ? 'Lent to' : 'Borrowed from')
  const { date, amountPaise } = repayment ?? debt
  await db.transactions.create({
    accountId, date, amountPaise, categoryId: null, toAccountId: null,
    type: lent === !!repayment ? 'income' : 'expense',
    note: [label + ' ' + debt.person, debt.note].filter(Boolean).join(' · '),
  })
}

export async function recordDebt(db: Repositories, debt: Draft<Debt>, accountId?: number) {
  const id = await db.debts.create(debt)
  if (accountId !== undefined) await post(db, accountId, debt)
  return id
}

export async function repay(db: Repositories, payment: Draft<DebtRepayment>, accountId?: number) {
  const debt = await db.debts.get(payment.debtId)
  if (!debt) throw new Error('This IOU no longer exists.')
  if (payment.date < debt.date) throw new Error('The repayment cannot predate the IOU.')
  const id = await db.debtRepayments.create(payment)
  if (accountId !== undefined) await post(db, accountId, debt, payment)
  return id
}

export async function settleTransfer(db: Repositories, groupId: number, { from, to, amountPaise }: Transfer) {
  const group = await db.splitGroups.get(groupId)
  if (!group) throw new Error('This group no longer exists.')
  const expenses = (await db.splitExpenses.list()).filter(e => e.groupId === groupId)
  const { transfers } = simplifyDebts(group.members, expenses)
  if (!transfers.some(t => t.from === from && t.to === to && t.amountPaise === amountPaise)) {
    throw new Error('This transfer is no longer outstanding.')
  }

  // A payment credits the sender and debits only the recipient. Keeping the
  // original expenses intact lets later splits net against completed payments.
  return db.splitExpenses.create({
    groupId, amountPaise, paidBy: from, date: localDate(), settled: true, note: 'Settlement',
    split: { type: 'exact', amountsPaise: { [to]: amountPaise } },
  })
}

import type { Debt } from '../../types'
import { personalLedgers, reminder } from '../personalDebts'

const loan: Debt = {
  id: 1, person: 'Diya Rao', type: 'lent', amountPaise: 50_005, date: '2026-02-01',
  dueDate: '2026-02-20', note: 'Private memo', upiId: 'diya@upi',
}

test('groups by normalized name, applies payments to their own IOUs and preserves history', () => {
  const [diya, neha] = personalLedgers([
    loan,
    { ...loan, id: 2, person: ' diya   RAO ', date: '2026-02-03', type: 'borrowed', amountPaise: 10000 },
    { ...loan, id: 3, person: 'Neha', dueDate: '2026-02-04' },
    { ...loan, id: 4, dueDate: '2026-02-05' },
  ], [
    { id: 1, debtId: 1, amountPaise: 5000, date: '2026-02-09' },
    { id: 2, debtId: 2, amountPaise: 1000, date: '2026-02-09' },
    { id: 3, debtId: 1, amountPaise: 4000, date: '2026-02-04' },
    { id: 4, debtId: 3, amountPaise: 50_005, date: '2026-02-03' },
    { id: 5, debtId: 4, amountPaise: 50_005, date: '2026-02-03' },
  ])
  expect(diya).toMatchObject({ person: 'Diya Rao', net: 32_005, open: 2, nextDue: loan.dueDate })
  expect(diya.entries.map(e => [e.id, e.remaining])).toEqual([[2, 9000], [4, 0], [1, 41_005]])
  expect(diya.entries[2].payments.map(p => p.id)).toEqual([3, 1])
  expect(neha).toMatchObject({ person: 'Neha', net: 0, open: 0, nextDue: null })
})

test('distinguishes offsetting loans from fully repaid loans', () => {
  const [person] = personalLedgers([loan, { ...loan, id: 2, type: 'borrowed' }], [])
  expect(person).toMatchObject({ open: 2, net: 0 })
  expect(reminder(person, 'Arun', 'arun@bank')).not.toContain('upi://')
})

test('requests only the net receivable using the saved payee and omits private notes', () => {
  const [person] = personalLedgers([loan, { ...loan, id: 2, type: 'borrowed', amountPaise: 10_000 }], [])
  const message = reminder(person, 'A & B', 'arun@bank')
  expect(message).toContain('Diya Rao')
  expect(message).toContain('₹500.05 due to me and ₹100.00 due to you')
  expect(message).toContain('₹400.05')
  expect(message).toContain('upi://pay?pa=arun%40bank&pn=A%20%26%20B&am=400.05&cu=INR')
  expect(message).not.toContain(loan.note)
  expect(reminder(person, 'A & B')).not.toContain('upi://')
})

test('never requests a transfer to yourself when you owe money', () => {
  const [person] = personalLedgers([{ ...loan, type: 'borrowed' }], [])
  const message = reminder(person, 'Arun', 'arun@bank')
  expect(message).toContain('I still owe you ₹500.05')
  expect(message).not.toContain('upi://')
})

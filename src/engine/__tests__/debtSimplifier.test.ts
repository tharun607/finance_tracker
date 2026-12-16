import type { Expense, Split } from '../../types'
import { simplifyDebts } from '../debtSimplifier'

const members = [
  { id: 'a', name: 'Asha' },
  { id: 'b', name: 'Bhav' },
  { id: 'c', name: 'Chitra' },
]

function exact(paidBy: string, amountsPaise: Record<string, number>): Expense {
  return {
    paidBy,
    amountPaise: Object.values(amountsPaise).reduce((sum, n) => sum + n, 0),
    split: { type: 'exact', amountsPaise },
  }
}

test('equal splits give leftover paise to the first participants in split order', () => {
  const result = simplifyDebts(members, [
    {
      paidBy: 'a',
      amountPaise: 10_001,
      split: { type: 'equal', memberIds: ['b', 'a', 'c'] },
    },
  ])
  expect(result.balances).toEqual({ a: 6667, b: -3334, c: -3333 })
  expect(result.summary).toBe('Bhav pays Asha ₹33.34\nChitra pays Asha ₹33.33')
})

test('exact amounts collapse a chain to one payment, retaining settled members', () => {
  const result = simplifyDebts(members, [exact('a', { a: 125, b: 250 }), exact('b', { c: 250 })])
  expect(result.balances).toEqual({ a: 250, b: 0, c: -250 })
  expect(result.transfers).toEqual([{ from: 'c', to: 'a', amountPaise: 250 }])
})

test('weighted shares assign each extra paise to the largest fractional remainder', () => {
  const split: Split = { type: 'shares', shares: { a: 1, b: 2, c: 3 } }
  const result = simplifyDebts(members, [{ paidBy: 'a', amountPaise: 7, split }])
  expect(result.balances).toEqual({ a: 6, b: -2, c: -4 })
})

test('weighted splits stay exact when products exceed the safe integer range', () => {
  const amountPaise = Number.MAX_SAFE_INTEGER
  const split: Split = { type: 'shares', shares: { b: 3, c: 3 } }
  const result = simplifyDebts(members, [{ paidBy: 'a', amountPaise, split }])
  expect(result.balances).toEqual({ a: amountPaise, b: -4_503_599_627_370_496, c: -4_503_599_627_370_495 })
})

test('finds four transfers when paying largest balances first would take five', () => {
  const group = [...members, ...['d', 'e', 'f'].map((id) => ({ id, name: id }))]
  const expenses = [exact('d', { a: 8, b: 5 }), exact('e', { b: 2, c: 3 }), exact('f', { c: 3 })]
  const { balances, transfers } = simplifyDebts(group, expenses)
  expect(transfers).toHaveLength(4)
  const remaining = { ...balances }
  for (const { from, to, amountPaise } of transfers) {
    remaining[from] += amountPaise
    remaining[to] -= amountPaise
  }
  expect(Object.values(remaining)).toEqual([0, 0, 0, 0, 0, 0])
})

test('empty and mutually cancelled expenses require no transfers', () => {
  for (const expenses of [[], [exact('a', { b: 5 }), exact('b', { a: 5 }), exact('a', { c: 0 })]]) {
    expect(simplifyDebts(members, expenses)).toEqual({
      balances: { a: 0, b: 0, c: 0 },
      transfers: [],
      summary: 'All settled',
    })
  }
})

test.each<Split>([
  { type: 'equal', memberIds: [] },
  { type: 'equal', memberIds: ['b', 'b'] },
  { type: 'exact', amountsPaise: { x: 10 } },
  { type: 'exact', amountsPaise: { a: 9 } },
  { type: 'exact', amountsPaise: { b: 1.5, c: 8.5 } },
  { type: 'shares', shares: { b: 0, c: 0 } },
  { type: 'shares', shares: { a: -1, b: 2 } },
])('rejects invalid splits %j', (split) => {
  expect(() => simplifyDebts(members, [{ paidBy: 'a', amountPaise: 10, split }])).toThrow()
})

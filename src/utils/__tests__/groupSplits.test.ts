import { simplifyDebts } from '../../engine/debtSimplifier'
import { parseSplit, participants } from '../groupSplits'

const members = [{ id: 'a', name: 'Aditya' }, { id: 'b', name: 'Rahul' }, { id: 'c', name: 'Priya' }]

test('equal splits preserve member order even if selected in reverse and paid for by a non-participant', () => {
  const { split } = parseSplit(members, 'equal', 101, { c: '1', b: '1' })
  expect(split).toEqual({ type: 'equal', memberIds: ['b', 'c'] })
  const { balances } = simplifyDebts(members, [{ paidBy: 'a', amountPaise: 101, split: split! }])
  expect(balances).toEqual({ a: 101, b: -51, c: -50 })
  expect(parseSplit(members, 'equal', 101, {}).error).toBeDefined()
})

test('exact splits compare integer paise and report the remaining amount', () => {
  const exact = (a: string) => parseSplit(members, 'exact', 10001, { a, b: '65.75', c: '0' })
  expect(exact('34.25').error).toContain('₹0.01 left')
  expect(exact('34.27').error).toContain('₹0.01 over')
  expect(exact('34.261').error).toContain('Aditya')
  const { split } = exact('34.26')
  expect(split).toEqual({ type: 'exact', amountsPaise: { a: 3426, b: 6575 } })
  expect(participants(split!)).toEqual(['a', 'b'])
})

test('shares support exclusions and reject fractional, negative or all-zero weights', () => {
  const shares = (b: string) => parseSplit(members, 'shares', 6000, { a: '1', b, c: '' })
  for (const value of ['-1', '.5', '1e2', '9007199254740992']) {
    expect(shares(value).error).toContain('Rahul')
  }
  expect(parseSplit(members, 'shares', 6000, { b: '0' }).error).toBeDefined()
  const { split } = shares('2')
  expect(participants(split!)).toEqual(['a', 'b'])
  const result = simplifyDebts(members, [{ paidBy: 'a', amountPaise: 6000, split: split! }])
  expect(result.summary).toBe('Rahul pays Aditya ₹40.00')
})

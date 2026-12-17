import { simplifyDebts } from '../../engine/debtSimplifier'
import { useAppStore } from '../../store/useAppStore'
import { getDatabase } from '../database'

jest.mock('expo-sqlite', () => require('../testDatabase'))

const state = useAppStore.getState
const { load, actions: { splitGroups, splitExpenses } } = state()
const members = [
  { id: 'a', name: 'Aditya' }, { id: 'r', name: 'Rahul' }, { id: 'p', name: 'Pooja' },
]
const ride = {
  date: '2026-01-04', note: 'Taxi', amountPaise: 102000, paidBy: 'a',
  split: { type: 'equal' as const, memberIds: ['a', 'r', 'p'] },
}

const entries = (id: number) => state().splitExpenses.filter(entry => entry.groupId === id)
function settlement(id: number) {
  const group = state().splitGroups.find(g => g.id === id)!
  return simplifyDebts(group.members, entries(id))
}

beforeAll(load)
afterAll(async () => (await getDatabase()).closeAsync())

test('one payment survives reload and a double tap, stays in its group and can be undone', async () => {
  const trip = await splitGroups.create({ name: 'Goa', members })
  const hostel = await splitGroups.create({ name: 'Hostel', members })
  await splitExpenses.create({ ...ride, groupId: trip })
  await splitExpenses.create({ ...ride, groupId: hostel })
  const transfer = { from: 'r', to: 'a', amountPaise: 34000 }
  const [paymentId] = await Promise.all([
    splitGroups.settle(trip, transfer),
    expect(splitGroups.settle(trip, transfer)).rejects.toThrow(/no longer outstanding/),
  ])
  await load()
  expect(entries(trip)).toHaveLength(2)
  expect(entries(trip)[1]).toMatchObject({
    id: paymentId, settled: true, paidBy: 'r', amountPaise: 34000,
    split: { type: 'exact', amountsPaise: { a: 34000 } },
  })
  expect(settlement(trip).summary).toBe('Pooja pays Aditya ₹340.00')
  expect(settlement(hostel).transfers).toHaveLength(2)
  expect(state().transactions).toEqual([])

  await splitExpenses.remove(paymentId)
  expect(settlement(trip)).toEqual(settlement(hostel))
  await splitGroups.remove(trip)
  await splitGroups.remove(hostel)
})

test('new expenses supersede stale suggestions and renaming members preserves settled shares', async () => {
  const id = await splitGroups.create({ name: 'Trip', members })
  await splitExpenses.create({ ...ride, groupId: id })
  const old = settlement(id).transfers.find(t => t.from === 'r')!
  await splitExpenses.create({
    groupId: id, paidBy: 'r', amountPaise: 30000, date: '2026-01-05', note: 'Lunch',
    split: { type: 'shares', shares: { a: 2, r: 1 } },
  })
  await expect(splitGroups.settle(id, old)).rejects.toThrow(/no longer outstanding/)
  const current = settlement(id).transfers.find(t => t.from === 'r')!
  expect(current.amountPaise).toBe(14000)
  await splitGroups.settle(id, current)
  const updated = [{ id: 'a', name: 'Adi' }, ...members.slice(1), { id: 's', name: 'Sam' }]
  await splitGroups.update(id, { name: 'Mumbai', members: updated })
  expect(settlement(id).summary).toBe('Pooja pays Adi ₹340.00')
  await splitGroups.settle(id, settlement(id).transfers[0])
  expect(settlement(id).summary).toBe('All settled')
  await splitGroups.remove(id)
  expect(entries(id)).toEqual([])
})

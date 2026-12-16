import { buildFeed, groupFeed, monthlySnapshot, outstanding } from '../dashboard'
import { detailsKey } from '../transactionDetails'

const date = '2026-03-01'
const expense = {
  date, accountId: 1, type: 'expense', amountPaise: 22500, note: 'Cafe',
  categoryId: 1, toAccountId: null, id: 1,
} as const
const account = { id: 1, name: 'Wallet', type: 'cash', openingBalancePaise: 0, balancePaise: 0 } as const
const debt = {
  date, person: 'Ravi', amountPaise: 12000, id: 1, type: 'lent', note: '', dueDate: null, upiId: null,
} as const
const items = buildFeed(
  [
    expense,
    { ...expense, id: 2, date: '2026-02-28', categoryId: null },
    { ...expense, id: 3, type: 'transfer', categoryId: null, toAccountId: 2, note: '' },
    { ...expense, id: 4, type: 'income', categoryId: null, date: '2026-03-02' },
  ],
  [account, { ...account, id: 2, name: 'Savings', type: 'savings' }],
  [{ id: 1, name: 'Dining', type: 'expense' }],
  { [detailsKey(1)]: JSON.stringify({ method: 'Card', tags: ['Trip'], debtId: 1 }) },
  [debt],
)

test('groups newest first, using payment defaults and matching either transfer account', () => {
  expect(groupFeed(items, {}).map(g => [g.date, g.data.map(t => t.id)])).toEqual([
    ['2026-03-02', [4]], [date, [3, 1]], ['2026-02-28', [2]],
  ])
  expect(groupFeed(items, { accountId: 2 })[0].data).toEqual([items[1]])
  expect(groupFeed(items, { accountId: 1, query: 'SAVINGS transfer' })[0].data).toEqual([items[1]])
  expect(items[3]).toMatchObject({ category: 'Uncategorised', method: 'Cash' })
})

test('combines text, account, category, type and exact tag filters', () => {
  const filters = {
    query: 'cafe RAVI dining #trip card wallet', accountId: 1, categoryId: 1,
    type: 'expense', tag: 'TRIP',
  } as const
  expect(groupFeed(items, filters)).toEqual([{ date, data: [items[2]] }])
  for (const change of [{ query: 'other' }, { accountId: 2 }, { categoryId: 2 }, { type: 'income' }, { tag: 'tri' }] as const) {
    expect(groupFeed(items, { ...filters, ...change })).toEqual([])
  }
})

test('snapshot totals all monthly expenses and ranks the three largest categories', () => {
  const budget = { id: 1, month: '2026-03', categoryId: 1, limitPaise: 50000 }
  const more = ['Travel', 'Dining', 'Rent', 'Health'].map((category, i) => ({
    ...items[2], category, id: i + 5, amountPaise: (i + 1) * 1000,
  }))
  expect(monthlySnapshot([...items, ...more], [
    budget, { ...budget, id: 2, categoryId: 2 }, { ...budget, id: 3, month: '2026-02' },
  ], budget.month)).toEqual({
    spent: 32500, budget: 100000, top: [
      { name: 'Dining', amount: 24500 }, { name: 'Health', amount: 4000 }, { name: 'Rent', amount: 3000 },
    ],
  })
  expect(monthlySnapshot(items, [budget], '2026-01')).toEqual({ spent: 0, budget: 0, top: [] })
})

test('debt summaries account for multiple partial and full repayments', () => {
  expect(outstanding([debt, { ...debt, id: 2, type: 'borrowed' }], [
    { id: 1, date, debtId: 1, amountPaise: 3000 },
    { id: 2, date, debtId: 2, amountPaise: 12000 },
    { id: 3, date, debtId: 1, amountPaise: 2000 },
  ])).toEqual({ lent: 7000, borrowed: 0 })
})

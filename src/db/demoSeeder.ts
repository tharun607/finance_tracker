import { localDate } from '../utils/dates'
import { detailsKey } from '../utils/transactionDetails'
import type { Repositories } from './repositories'

// Called inside the store's reset transaction, with the default accounts and categories.
export async function seedDemo(db: Repositories, today = localDate()): Promise<void> {
  const { bank, cash, savings, credit } = Object.fromEntries((await db.accounts.list()).map(a => [a.type, a.id]))
  const category = Object.fromEntries((await db.categories.list()).map(c => [c.name, c.id]))
  const [year, month, day] = today.split('-').map(Number)
  const date = (offset: number, d: number) => localDate(new Date(year, month - 1 + offset, d, 12))
  const relative = (days: number) => date(0, day + days)
  const bills = [
    [4, 'Hostel/Rent', 'Koramangala PG rent', 8500],
    [12, 'Utilities', 'Airtel broadband', 589],
    [23, 'Subscriptions', 'Spotify Premium', 139],
  ] as const
  const budgets = { 'Hostel/Rent': 8500, 'Food & Dining': 3500, Groceries: 2000, Transport: 1500, Shopping: 1800 }
  const purchases = [
    ['Backpack', 799], ['Running shoes', 1599], ['Phone case', 499],
    ['Headphones', 2299], ['Kurta', 999], ['Desk lamp', 1399],
  ] as const

  await db.settings.set('name', 'Aditya')
  for (let m = -5; m <= 0; m++) {
    const monthKey = date(m, 1).slice(0, 7)
    for (const [name, limit] of Object.entries(budgets)) {
      await db.budgets.create({ categoryId: category[name], month: monthKey, limitPaise: limit * 100 })
    }
    await db.transactions.create({
      type: 'income', date: date(m, 1), accountId: bank, toAccountId: null, note: 'Internship stipend',
      amountPaise: m < -2 ? 2300000 : 2500000, categoryId: category['Salary/Allowance'],
    })

    for (const [d, name, note, rupees] of bills) {
      const bill = {
        type: 'expense' as const, accountId: bank, toAccountId: null, categoryId: category[name],
        note, amountPaise: rupees * 100,
      }
      if (date(m, d) < today) await db.transactions.create({ ...bill, date: date(m, d) })
      if (m === 0) {
        await db.recurringRules.create({
          ...bill, active: true, frequency: 'monthly', nextDate: date(d < day ? 1 : 0, d),
        })
      }
    }

    const [purchase, shopping] = purchases[m + 5]
    for (const [d, toAccountId, note, rupees] of [
      [1, cash, 'ATM withdrawal', 500], [2, savings, 'Emergency fund', 3500], [25, credit, 'Card payment', shopping],
    ] as const) {
      if (date(m, d) > today) continue
      await db.transactions.create({
        type: 'transfer', date: date(m, d), accountId: bank, toAccountId, note,
        categoryId: null, amountPaise: rupees * 100,
      })
    }

    async function spend(d: number, name: string, note: string, rupees: number, accountId = bank) {
      if (date(m, d) > today) return
      await db.transactions.create({
        type: 'expense', date: date(m, d), accountId, categoryId: category[name],
        toAccountId: null, note, amountPaise: rupees * 100,
      })
    }
    await spend(3, 'Shopping', purchase, shopping, credit)
    await spend(11, 'Education', 'Online workshop', 499 - m * 50)
    await spend(18, 'Entertainment', 'PVR movie night', 320 - m * 20)
    const meals = ['Masala dosa', 'Office canteen', 'Chole bhature', 'Veg thali']
    for (let week = 0; week < 4; week++) {
      const start = week * 7
      const variation = (week * 17 - m * 23) % 90
      await spend(start + 1, 'Food & Dining', meals[week], 75 + variation)
      await spend(start + 2, 'Transport', 'Namma Metro recharge', 300)
      await spend(start + 3, 'Groceries', 'DMart essentials', 385 + variation * 2)
      await spend(start + 4, 'Food & Dining', 'Chai and samosas', 45, cash)
      await spend(start + 5, 'Food & Dining', 'Tiffin service', 450)
      await spend(start + 6, 'Transport', 'Shared auto', 70, cash)
      await spend(start + 7, 'Food & Dining', week % 2 ? 'Swiggy biryani' : 'Darshini lunch', 175 + variation)
    }
  }

  const lent = await db.debts.create({
    type: 'lent', person: 'Meera', amountPaise: 150000, date: relative(-16), dueDate: relative(3),
    note: 'Train tickets', upiId: null,
  })
  const ticket = await db.transactions.create({
    type: 'expense', accountId: bank, toAccountId: null, categoryId: category.Transport,
    amountPaise: 300000, date: relative(-16), note: 'Train tickets',
  })
  await db.settings.set(detailsKey(ticket), JSON.stringify({ method: 'UPI', tags: ['travel'], debtId: lent }))
  await db.debtRepayments.create({ debtId: lent, amountPaise: 50000, date: relative(-5) })
  await db.transactions.create({
    type: 'income', accountId: bank, toAccountId: null, categoryId: null,
    amountPaise: 50000, date: relative(-5), note: 'Meera · partial repayment',
  })
  await db.debts.create({
    type: 'borrowed', person: 'Meera', amountPaise: 18000, date: relative(-2), dueDate: null,
    note: 'Station auto', upiId: null,
  })
  await db.debts.create({
    type: 'borrowed', person: 'Kabir', amountPaise: 80000, date: relative(-9), dueDate: relative(5),
    note: 'Badminton court booking', upiId: null,
  })

  const members = ['Aditya', 'Rahul', 'Anjali', 'Isha'].map(name => ({ name, id: name.toLowerCase() }))
  const groupId = await db.splitGroups.create({ name: 'Goa Trip', members })
  const stay = { date: relative(-8), amountPaise: 480000, note: 'Anjuna homestay' }
  const booking = await db.transactions.create({
    ...stay, type: 'expense', accountId: bank, toAccountId: null, categoryId: category['Hostel/Rent'],
  })
  await db.settings.set(detailsKey(booking), JSON.stringify({ method: 'UPI', tags: ['travel', 'goa'] }))
  await db.splitExpenses.create({
    ...stay, groupId, paidBy: 'aditya',
    split: { type: 'equal', memberIds: members.map(member => member.id) },
  })
  await db.splitExpenses.create({
    groupId, date: relative(-7), paidBy: 'rahul', amountPaise: 160000, note: 'Scooter rentals',
    split: { type: 'shares', shares: { aditya: 2, rahul: 2, anjali: 1, isha: 1 } },
  })
  await db.splitExpenses.create({
    groupId, date: relative(-6), paidBy: 'anjali', amountPaise: 128000, note: 'Beach shack dinner',
    split: { type: 'exact', amountsPaise: { aditya: 32000, rahul: 35000, anjali: 28000, isha: 33000 } },
  })
}

import type { Expense, Member, Transfer } from '../types'
import { formatINR } from '../utils/currency'

export function validateMembers(members: readonly Member[]) {
  const names = new Map<string, string>()
  for (const { id, name } of members) {
    if (!id.trim() || !name.trim() || names.has(id)) {
      throw new Error('Members need unique IDs and nonempty names')
    }
    names.set(id, name)
  }
  return names
}

const nonnegativeInteger = (value: number) => Number.isSafeInteger(value) && value >= 0

function allocate(names: Map<string, string>, { paidBy, amountPaise, split }: Expense) {
  if (!names.has(paidBy)) throw new Error('Unknown payer')
  if (!nonnegativeInteger(amountPaise)) throw new Error('Invalid expense amount')

  let entries: [string, number][]
  switch (split.type) {
    case 'equal':
      entries = split.memberIds.map((id) => [id, 1])
      break
    case 'exact':
      entries = Object.entries(split.amountsPaise)
      break
    case 'shares':
      entries = Object.entries(split.shares)
      break
    default:
      throw new Error('Unknown split type')
  }
  if (!entries.length || new Set(entries.map(([id]) => id)).size !== entries.length) {
    throw new Error('A split needs distinct participants')
  }
  let total = 0n
  for (const [id, value] of entries) {
    if (!names.has(id)) throw new Error('Unknown participant')
    if (!nonnegativeInteger(value)) throw new Error('Invalid split amount or share')
    total += BigInt(value)
  }
  const amount = BigInt(amountPaise)
  if (split.type === 'exact') {
    if (amount !== total) throw new Error('Exact amounts must sum to the expense')
    return entries.map(([id, value]) => ({ id, cost: BigInt(value) }))
  }
  if (!total) throw new Error('Total shares must be positive')

  let remaining = amount
  const parts = entries.map(([id, weight]) => {
    const product = amount * BigInt(weight)
    const cost = product / total
    remaining -= cost
    return { id, cost, remainder: product % total }
  })
  parts.sort((a, b) => Number(b.remainder - a.remainder))
  for (let i = 0; i < remaining; i++) parts[i]!.cost += 1n
  return parts
}

export function validateExpense(members: readonly Member[], expense: Expense) {
  allocate(validateMembers(members), expense)
}

interface Position {
  id: string
  net: number
}

function settle(open: Position[]): Transfer[] {
  let best: Transfer[] | undefined
  const path: Transfer[] = []
  const seen = new Map<string, number>()

  function search(positions: Position[]) {
    if (!positions.length) {
      if (!best || path.length < best.length) best = [...path]
      return
    }
    positions.sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
    const debtors = positions.filter((p) => p.net < 0)
    const creditors = positions.filter((p) => p.net > 0)
    const credits = new Set(creditors.map((p) => p.net))
    const pair = debtors.find((p) => credits.has(-p.net))
    // Without an exact pair, each independent settlement needs at least three members.
    const lower = Math.max(debtors.length, creditors.length, pair ? 0 : Math.ceil((2 * positions.length) / 3))
    if (best && path.length + lower >= best.length) return
    const key = positions.map((p) => p.net).join(',')
    if ((seen.get(key) ?? Infinity) <= path.length) return
    seen.set(key, path.length)

    // Try largest balances first, then only alternatives that can beat the greedy path.
    const debtor = pair ?? debtors[0]!
    let previous = 0
    for (const creditor of creditors) {
      if (creditor.net === previous || (pair && creditor.net !== -pair.net)) continue
      previous = creditor.net
      const next = positions.filter((p) => p !== debtor && p !== creditor)
      const net = debtor.net + creditor.net
      if (net) next.push({ id: net < 0 ? debtor.id : creditor.id, net })
      path.push({ from: debtor.id, to: creditor.id, amountPaise: Math.min(-debtor.net, creditor.net) })
      search(next)
      path.pop()
      if (pair || (best && path.length + lower >= best.length)) break
    }
  }

  search(open)
  return best ?? []
}

export function simplifyDebts(members: readonly Member[], expenses: readonly Expense[]) {
  const names = validateMembers(members)
  const net = new Map(members.map(({ id }) => [id, 0n]))
  for (const expense of expenses) {
    const parts = allocate(names, expense)
    net.set(expense.paidBy, net.get(expense.paidBy)! + BigInt(expense.amountPaise))
    for (const { id, cost } of parts) net.set(id, net.get(id)! - cost)
  }
  const balances = Object.fromEntries(
    [...net].map(([id, value]) => {
      const amount = Number(value)
      if (!Number.isSafeInteger(amount)) throw new RangeError('Balance exceeds safe integer range')
      return [id, amount]
    }),
  )
  const transfers = settle(
    Object.entries(balances)
      .filter(([, n]) => n)
      .map(([id, net]) => ({ id, net })),
  )
  const summary =
    transfers
      .map(
        ({ from, to, amountPaise }) => `${names.get(from)} pays ${names.get(to)} ${formatINR(amountPaise)}`,
      )
      .join('\n') || 'All settled'
  return { balances, transfers, summary }
}

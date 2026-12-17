import type { Member, Split } from '../types'
import { parseAmount } from './calculator'
import { formatINR } from './currency'

export function participants(split: Split) {
  switch (split.type) {
    case 'equal': return split.memberIds
    case 'exact': return Object.keys(split.amountsPaise)
    case 'shares': return Object.keys(split.shares)
  }
}

type SplitResult = { split: Split; error?: never } | { split?: never; error: string }

// Equal uses the selected IDs in member order so leftover paise are predictable.
export function parseSplit(
  members: Member[], type: Split['type'], amountPaise: number, fields: Record<string, string>,
): SplitResult {
  if (type === 'equal') {
    const memberIds = members.filter(m => fields[m.id] === '1').map(m => m.id)
    return memberIds.length ? { split: { type, memberIds } } : { error: 'Choose at least one person.' }
  }

  const entries: [string, number][] = []
  for (const { id, name } of members) {
    const input = fields[id]?.trim() || '0'
    if (type === 'exact') {
      const value = parseAmount(input)
      if (value === null) return { error: `Enter a valid rupee amount for ${name}.` }
      if (value) entries.push([id, value])
    } else {
      const value = Number(input)
      if (!/^\d+$/.test(input) || !Number.isSafeInteger(value)) {
        return { error: `Enter a whole number of shares for ${name}.` }
      }
      if (value) entries.push([id, value])
    }
  }
  if (type === 'shares') {
    if (!entries.length) return { error: 'Assign at least one share.' }
    return { split: { type, shares: Object.fromEntries(entries) } }
  }

  const total = entries.reduce((sum, [, value]) => sum + value, 0)
  if (!Number.isSafeInteger(total)) return { error: 'The combined amount is too large.' }
  const remaining = amountPaise - total
  if (remaining > 0) return { error: formatINR(remaining) + ' left to assign.' }
  if (remaining < 0) return { error: formatINR(-remaining) + ' over the expense total.' }
  return { split: { type, amountsPaise: Object.fromEntries(entries) } }
}

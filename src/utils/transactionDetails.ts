import type { Account, Paise, Settings, Transaction } from '../types'

export const paymentMethods = ['UPI', 'Cash', 'Card', 'NetBanking'] as const
export type PaymentMethod = (typeof paymentMethods)[number]
export type Loan = { person: string; amountPaise: Paise }

export function defaultMethod(type: Account['type']): PaymentMethod {
  return ({ bank: 'UPI', cash: 'Cash', credit: 'Card', savings: 'NetBanking' } as const)[type]
}

export function normalizeTags(text: string): string[] {
  const seen = new Set<string>()
  return text.split(/[\s,#]+/).filter((tag) => {
    const key = tag.toLowerCase()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// Keep free-form notes intact and give older transactions a sensible fallback.
export const detailsKey = (id: number) => `transaction:${id}`

export function readDetails(value?: string | null): {
  method?: PaymentMethod
  tags?: string[]
  debtId?: number
} {
  if (!value) return {}
  try {
    const { method, tags, debtId } = JSON.parse(value)
    return {
      method: paymentMethods.includes(method) ? method : undefined,
      tags: Array.isArray(tags) && tags.every((tag) => typeof tag === 'string') ? tags : undefined,
      debtId: Number.isSafeInteger(debtId) && debtId > 0 ? debtId : undefined,
    }
  } catch {
    return {}
  }
}

export function getDetails(settings: Settings, tx: Transaction, accountType: Account['type']) {
  const { method, tags, debtId } = readDetails(settings[detailsKey(tx.id)])
  return { method: method ?? defaultMethod(accountType), tags: tags ?? [], debtId }
}

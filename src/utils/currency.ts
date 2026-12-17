const indian = new Intl.NumberFormat('en-IN')
const units = [
  [1_000_000_000, 'Cr'],
  [10_000_000, 'L'],
  [100_000, 'K'],
] as const

function assertPaise(paise: number) {
  if (!Number.isSafeInteger(paise)) throw new RangeError('Expected integer paise')
}

function decimal(paise: number, grouped: boolean): string {
  const rupees = Math.floor(paise / 100)
  const fraction = String(paise % 100).padStart(2, '0')
  return `${grouped ? indian.format(rupees) : rupees}.${fraction}`
}

export function formatINR(paise: number, compact = false): string {
  assertPaise(paise)
  const amount = Math.abs(paise)
  const prefix = paise < 0 ? '-₹' : '₹'
  if (compact) {
    for (const [unit, suffix] of units) {
      if (amount >= unit) {
        const tenths = Math.round(amount / (unit / 10))
        return `${prefix}${tenths / 10}${suffix}`
      }
    }
    if (amount % 100 === 0) return prefix + amount / 100
  }
  return prefix + decimal(amount, true)
}

export function isUpiId(value: string) {
  return /^[^@\s]+@[^@\s]+$/.test(value.trim())
}

export function buildUpiLink(upiId: string, name: string, paise: number, note: string): string {
  assertPaise(paise)
  if (paise <= 0) throw new RangeError('Payment amount must be positive')
  if (!isUpiId(upiId) || !name.trim()) {
    throw new TypeError('Expected a UPI ID and payee name')
  }

  const payee = `pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(name.trim())}`
  return `upi://pay?${payee}&am=${decimal(paise, false)}&cu=INR&tn=${encodeURIComponent(note)}`
}

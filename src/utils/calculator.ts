const maxLength = 64
const operators = '+-×÷'

export function parseAmount(value: string): number | null {
  const input = value.trim()
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(input)) return null
  const [whole, fraction = ''] = input.split('.')
  const paise = Number(whole + fraction.padEnd(2, '0'))
  return Number.isSafeInteger(paise) ? paise : null
}

export function paiseInput(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) throw new RangeError('Expected non-negative paise')
  const digits = String(paise).padStart(3, '0')
  const fraction = digits.slice(-2).replace(/0+$/, '')
  return digits.slice(0, -2) + (fraction ? '.' + fraction : '')
}

// Keep each product as a fraction of a paise, rounding only the final sum.
export function evaluateAmount(value: string): number | null {
  if (value.length > maxLength) return null
  const terms = value.split(/([+-])/)
  let sum = 0n
  let denominator = 1n
  for (let i = 0; i < terms.length; i += 2) {
    const factors = terms[i].split(/([×÷*/])/)
    let top = terms[i - 1] === '-' ? -100n : 100n
    let bottom = 1n
    for (let j = 0; j < factors.length; j += 2) {
      const amount = parseAmount(factors[j])
      if (amount === null) return null
      const divide = factors[j - 1] === '÷' || factors[j - 1] === '/'
      if (divide && amount === 0) return null
      top *= divide ? 100n : BigInt(amount)
      bottom *= divide ? BigInt(amount) : 100n
    }
    sum = sum * bottom + top * denominator
    denominator *= bottom
  }
  const rounded = Number((sum + denominator / 2n) / denominator)
  return sum >= 0n && Number.isSafeInteger(rounded) ? rounded : null
}

export function pressKey(value: string, key: string): string {
  if (key === 'AC') return ''
  if (key === '⌫') return value.slice(0, -1)
  if (key === '=') {
    const result = evaluateAmount(value)
    return result === null ? value : paiseInput(result)
  }
  const current = value.split(/[+×÷-]/).pop() ?? ''
  if (operators.includes(key)) {
    if (!value) return value
    if (!current) return value.slice(0, -1) + key
    return value.length < maxLength ? value + key : value
  }
  const next = key === '.' && !current ? '0.' : (current + key).replace(/^0+(?=\d)/, '')
  const result = value.slice(0, value.length - current.length) + next
  return result.length <= maxLength && parseAmount(next) !== null ? result : value
}

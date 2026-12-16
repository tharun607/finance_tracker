import { buildUpiLink, formatINR } from '../currency'

describe('formatINR', () => {
  it.each([
    [0, '₹0.00'],
    [1, '₹0.01'],
    [-50, '-₹0.50'],
    [10_050, '₹100.50'],
    [12_450_000, '₹1,24,500.00'],
    [Number.MAX_SAFE_INTEGER, '₹9,00,71,99,25,47,409.91'],
  ] as const)('formats %i paise with Indian grouping', (paise, expected) => {
    expect(formatINR(paise)).toBe(expected)
  })

  it.each([
    [0, '₹0'],
    [5, '₹0.05'],
    [100_000, '₹1K'],
    [-125_000, '-₹1.3K'],
    [12_450_000, '₹1.2L'],
    [2_500_000_000, '₹2.5Cr'],
  ] as const)('abbreviates %i paise for chart axes', (paise, expected) => {
    expect(formatINR(paise, true)).toBe(expected)
  })

  it.each([1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])('rejects %p', (paise) => {
    expect(() => formatINR(paise)).toThrow(RangeError)
  })
})

describe('buildUpiLink', () => {
  it('encodes user input and requests an ungrouped INR amount', () => {
    expect(buildUpiLink('diya@upi', 'Diya & Co', 12_450_005, 'Rent #2 + ₹')).toBe(
      'upi://pay?pa=diya%40upi&pn=Diya%20%26%20Co&am=124500.05&cu=INR&tn=Rent%20%232%20%2B%20%E2%82%B9',
    )
  })

  it.each([0, -1, 0.5, Number.MAX_SAFE_INTEGER + 1])('rejects payment of %p paise', (paise) => {
    expect(() => buildUpiLink('diya@upi', 'Diya', paise, '')).toThrow(RangeError)
  })

  it('rejects a missing UPI handle or payee', () => {
    expect(() => buildUpiLink('diya', 'Diya', 1, '')).toThrow(TypeError)
    expect(() => buildUpiLink('diya@upi', ' ', 1, '')).toThrow(TypeError)
  })
})

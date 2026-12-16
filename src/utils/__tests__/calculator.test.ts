import { evaluateAmount, paiseInput, parseAmount, pressKey } from '../calculator'

test('rupee input preserves every paise including the safe integer limit', () => {
  for (const amount of [0, 1, 10, 99, 100, 110, 123456, Number.MAX_SAFE_INTEGER]) {
    expect(parseAmount(paiseInput(amount))).toBe(amount)
  }
  expect(parseAmount(' .5 ')).toBe(50)
  expect(parseAmount('1.')).toBe(100)
  for (const input of ['1.111', '.', '-4', '2e3', '1+1', '90071992547409.92']) {
    expect(parseAmount(input)).toBeNull()
  }
})

test('calculator respects precedence, performs exact arithmetic and rounds once', () => {
  expect(evaluateAmount('1+2×3-4÷2')).toBe(500)
  expect(evaluateAmount('0.1+0.2-0.3')).toBe(0)
  expect(evaluateAmount('1÷3×3')).toBe(100)
  expect(evaluateAmount('1.01÷2')).toBe(51)
  expect(evaluateAmount('90071992547409.91-90071992547409.90')).toBe(1)
})

test('invalid expressions cannot be saved', () => {
  for (const value of ['', '3+', '1÷0', '4--2', '5-6', '90071992547409.91+0.01']) {
    expect(evaluateAmount(value)).toBeNull()
  }
})

test('keypad supports correction, operator replacement and decimal entry', () => {
  const enter = (...keys: string[]) => keys.reduce(pressKey, '')
  expect(enter('0', '00', '2', '×', '+', '.', '2', '.', '3', '4')).toBe('2+0.23')
  expect(enter('1', '00', '⌫', '÷', '4', '=')).toBe('2.5')
  expect(enter('1', 'AC')).toBe('')
})

export type Paise = number

export interface Member {
  id: string
  name: string
  upiId?: string
}

export type Split =
  | { type: 'equal'; memberIds: string[] }
  | { type: 'exact'; amountsPaise: Record<string, Paise> }
  | { type: 'shares'; shares: Record<string, number> }

export interface Expense {
  paidBy: string
  amountPaise: Paise
  split: Split
}

export interface Transfer {
  from: string
  to: string
  amountPaise: Paise
}

interface Appearance {
  archived?: boolean
  icon?: string | null
  color?: string | null
}

export interface Account extends Appearance {
  id: number
  name: string
  type: 'bank' | 'cash' | 'savings' | 'credit'
  openingBalancePaise: Paise
  balancePaise: Paise
}

export interface Category extends Appearance {
  id: number
  name: string
  type: 'income' | 'expense'
}

type Posting = {
  accountId: number
  amountPaise: Paise
  note: string
} & (
  | { type: 'income' | 'expense'; categoryId: number | null; toAccountId: null }
  | { type: 'transfer'; categoryId: null; toAccountId: number }
)

export type Transaction = Posting & { id: number; date: string }

export interface Budget {
  id: number
  categoryId: number
  month: string
  limitPaise: Paise
}

export type RecurringRule = Posting & {
  id: number
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'
  nextDate: string
  active: boolean
}

export interface Debt {
  id: number
  person: string
  upiId: string | null
  type: 'lent' | 'borrowed'
  amountPaise: Paise
  date: string
  dueDate: string | null
  note: string
}

export interface DebtRepayment {
  id: number
  debtId: number
  amountPaise: Paise
  date: string
}

export interface SplitGroup {
  id: number
  name: string
  members: Member[]
}

export interface SplitExpense extends Expense {
  // A settlement offsets a previous balance and is excluded from spending.
  settled?: boolean
  id: number
  groupId: number
  date: string
  note: string
}

export type Settings = Record<string, string>

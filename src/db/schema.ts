const id = 'id INTEGER PRIMARY KEY AUTOINCREMENT'
const paise = (column: string, min = 1) =>
  `${column} INTEGER NOT NULL CHECK (
    typeof(${column}) = 'integer' AND ${column} BETWEEN ${min} AND ${Number.MAX_SAFE_INTEGER}
  )`

const posting = `
  accountId INTEGER NOT NULL REFERENCES accounts(id),
  toAccountId INTEGER REFERENCES accounts(id),
  categoryId INTEGER,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
  ${paise('amountPaise')},
  note TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (categoryId, type) REFERENCES categories(id, type),
  CHECK (
    (type = 'transfer' AND categoryId IS NULL AND toAccountId IS NOT NULL AND toAccountId <> accountId)
    OR (type <> 'transfer' AND toAccountId IS NULL)
  )`

const delta = (row: 'OLD' | 'NEW') => `CASE
  WHEN id = ${row}.toAccountId THEN ${row}.amountPaise
  WHEN id <> ${row}.accountId THEN 0
  WHEN ${row}.type = 'income' THEN ${row}.amountPaise
  ELSE -${row}.amountPaise END`

function balanceTrigger(event: 'INSERT' | 'UPDATE' | 'DELETE') {
  const old = event !== 'INSERT'
  const next = event !== 'DELETE'
  const rows = [old && 'OLD', next && 'NEW'].filter(Boolean)
  return `
    CREATE TRIGGER balance_on_${event} AFTER ${event} ON transactions BEGIN
      UPDATE accounts SET balancePaise = balancePaise
        ${old ? `- ${delta('OLD')}` : ''}
        ${next ? `+ ${delta('NEW')}` : ''}
      WHERE id IN (${rows.map((row) => `${row}.accountId, ${row}.toAccountId`).join(', ')});
    END;`
}

const onWrite = (table: string, sql: string) =>
  ['INSERT', 'UPDATE']
    .map(
      (event) => `
    CREATE TRIGGER check_${table}_${event} AFTER ${event} ON ${table} BEGIN
      ${sql}
    END;`,
    )
    .join('\n')

export const defaults = `
  INSERT INTO accounts (name, type, openingBalancePaise, balancePaise) VALUES
    ('UPI / Bank', 'bank', 0, 0), ('Cash', 'cash', 0, 0),
    ('Savings', 'savings', 0, 0), ('Credit Card', 'credit', 0, 0);
  INSERT INTO categories (name, type) VALUES
    ('Food & Dining', 'expense'), ('Groceries', 'expense'), ('Transport', 'expense'),
    ('Hostel/Rent', 'expense'), ('Utilities', 'expense'), ('Shopping', 'expense'),
    ('Health', 'expense'), ('Entertainment', 'expense'), ('Education', 'expense'),
    ('Subscriptions', 'expense'), ('Salary/Allowance', 'income'), ('Misc', 'expense');
`

export const migrations: string[] = [
  `
  CREATE TABLE accounts (
    ${id},
    name TEXT NOT NULL CHECK (trim(name) <> ''),
    type TEXT NOT NULL CHECK (type IN ('bank', 'cash', 'savings', 'credit')),
    ${paise('openingBalancePaise', Number.MIN_SAFE_INTEGER)},
    ${paise('balancePaise', Number.MIN_SAFE_INTEGER)}
  );

  CREATE TABLE categories (
    ${id},
    name TEXT NOT NULL COLLATE NOCASE CHECK (trim(name) <> ''),
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    UNIQUE (name, type),
    UNIQUE (id, type)
  );

  CREATE TABLE transactions (
    ${id},
    date TEXT NOT NULL CHECK (date <> ''),
    ${posting}
  );
  CREATE INDEX transactions_by_date ON transactions(date);
  CREATE INDEX transactions_by_account ON transactions(accountId, date);
  CREATE INDEX transactions_by_destination ON transactions(toAccountId, date);
  CREATE INDEX transactions_by_category ON transactions(categoryId, date);

  ${balanceTrigger('INSERT')}
  ${balanceTrigger('UPDATE')}
  ${balanceTrigger('DELETE')}
  CREATE TRIGGER opening_balance AFTER UPDATE OF openingBalancePaise ON accounts BEGIN
    UPDATE accounts SET balancePaise = balancePaise - OLD.openingBalancePaise + NEW.openingBalancePaise
    WHERE id = NEW.id;
  END;

  CREATE TABLE budgets (
    ${id},
    categoryId INTEGER NOT NULL REFERENCES categories(id),
    month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]' AND substr(month, 6) BETWEEN '01' AND '12'),
    ${paise('limitPaise')},
    UNIQUE (categoryId, month)
  );
  ${onWrite(
    'budgets',
    `
    SELECT RAISE(ABORT, 'Budget requires an expense category')
    WHERE (SELECT type FROM categories WHERE id = NEW.categoryId) <> 'expense';`,
  )}
  CREATE TRIGGER budget_category BEFORE UPDATE OF type ON categories
    WHEN NEW.type <> 'expense' AND EXISTS (SELECT 1 FROM budgets WHERE categoryId = OLD.id)
  BEGIN
    SELECT RAISE(ABORT, 'Budget requires an expense category');
  END;

  CREATE TABLE recurring_rules (
    ${id},
    frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
    nextDate TEXT NOT NULL CHECK (nextDate <> ''),
    active INTEGER NOT NULL CHECK (active IN (0, 1)),
    ${posting}
  );

  CREATE TABLE debts (
    ${id},
    person TEXT NOT NULL CHECK (trim(person) <> ''),
    upiId TEXT,
    type TEXT NOT NULL CHECK (type IN ('lent', 'borrowed')),
    ${paise('amountPaise')},
    date TEXT NOT NULL CHECK (date <> ''),
    dueDate TEXT,
    note TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE debt_repayments (
    ${id},
    debtId INTEGER NOT NULL REFERENCES debts(id) ON DELETE CASCADE,
    ${paise('amountPaise')},
    date TEXT NOT NULL CHECK (date <> '')
  );
  CREATE INDEX repayments_by_debt ON debt_repayments(debtId);
  ${onWrite(
    'debt_repayments',
    `
    SELECT RAISE(ABORT, 'Repayments exceed principal')
    WHERE (SELECT SUM(amountPaise) FROM debt_repayments WHERE debtId = NEW.debtId)
        > (SELECT amountPaise FROM debts WHERE id = NEW.debtId);`,
  )}
  CREATE TRIGGER debt_principal BEFORE UPDATE OF amountPaise ON debts
    WHEN NEW.amountPaise < (SELECT SUM(amountPaise) FROM debt_repayments WHERE debtId = OLD.id)
  BEGIN
    SELECT RAISE(ABORT, 'Repayments exceed principal');
  END;

  CREATE TABLE split_groups (
    ${id},
    name TEXT NOT NULL CHECK (trim(name) <> ''),
    members TEXT NOT NULL CHECK (json_valid(members) AND json_type(members) = 'array')
  );
  CREATE TABLE split_expenses (
    ${id},
    groupId INTEGER NOT NULL REFERENCES split_groups(id) ON DELETE CASCADE,
    paidBy TEXT NOT NULL,
    ${paise('amountPaise')},
    split TEXT NOT NULL CHECK (json_valid(split) AND json_type(split) = 'object'),
    date TEXT NOT NULL CHECK (date <> ''),
    note TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX expenses_by_group ON split_expenses(groupId);

  CREATE TABLE app_settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);

  ${defaults}
`,
  `
  ${['accounts', 'categories'].map(table => `
    ALTER TABLE ${table} ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1));
    ALTER TABLE ${table} ADD COLUMN icon TEXT;
    ALTER TABLE ${table} ADD COLUMN color TEXT;
  `).join('')}
  ALTER TABLE split_expenses ADD COLUMN settled INTEGER NOT NULL DEFAULT 0 CHECK (settled IN (0, 1));

  CREATE TRIGGER archive_account BEFORE UPDATE OF archived ON accounts WHEN NEW.archived = 1 BEGIN
    SELECT RAISE(ABORT, 'Keep at least one active account')
      WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE id <> NEW.id AND archived = 0);
    SELECT RAISE(ABORT, 'Change the account on active bills before archiving')
      WHERE EXISTS (SELECT 1 FROM recurring_rules WHERE active AND (accountId = NEW.id OR toAccountId = NEW.id));
  END;
  CREATE TRIGGER archive_category BEFORE UPDATE OF archived ON categories WHEN NEW.archived = 1 BEGIN
    SELECT RAISE(ABORT, 'Change the category on active bills before archiving')
      WHERE EXISTS (SELECT 1 FROM recurring_rules WHERE active AND categoryId = NEW.id);
  END;
`,
]

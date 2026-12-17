import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

// Exercise the real migrations, constraints and triggers in Jest without the Expo runtime.
export async function openDatabaseAsync() {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  return {
    execAsync: async (sql: string) => db.exec(sql),
    closeAsync: async () => db.close(),
    getAllAsync: async (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args),
    getFirstAsync: async (sql: string, ...args: SQLInputValue[]) => db.prepare(sql).get(...args) ?? null,
    async runAsync(sql: string, ...args: SQLInputValue[]) {
      const { changes, lastInsertRowid } = db.prepare(sql).run(...args.flat())
      return { changes, lastInsertRowId: lastInsertRowid }
    },
    async withTransactionAsync(task: () => Promise<void>) {
      db.exec('BEGIN')
      try {
        await task()
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}

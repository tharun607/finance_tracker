import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite'
import { migrations } from './schema'

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version')
    if (!row || row.user_version > migrations.length) throw new Error('Unsupported database version')
    for (let version = row.user_version; version < migrations.length; version++) {
      await db.execAsync(migrations[version])
      await db.execAsync(`PRAGMA user_version = ${version + 1}`)
    }
  })
}

async function openDatabase() {
  const db = await openDatabaseAsync('finance.db')
  try {
    await migrate(db)
    return db
  } catch (error) {
    await db.closeAsync()
    throw error
  }
}

let connection: Promise<SQLiteDatabase> | undefined

export function getDatabase() {
  return (connection ??= openDatabase().catch((error) => {
    connection = undefined
    throw error
  }))
}

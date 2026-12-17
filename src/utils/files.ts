import { File, Paths } from 'expo-file-system'
import { isAvailableAsync, shareAsync } from 'expo-sharing'
import { localDate } from './dates'

export async function shareFile(contents: string, extension: 'csv' | 'json') {
  if (!(await isAvailableAsync())) throw new Error('Sharing is unavailable on this device.')
  const csv = extension === 'csv'
  const name = csv ? 'transactions' : 'finance-backup'
  const file = new File(Paths.cache, `${name}-${localDate()}.${extension}`)
  file.create({ overwrite: true })
  file.write(contents)
  await shareAsync(file.uri, {
    mimeType: csv ? 'text/csv' : 'application/json',
    UTI: csv ? 'public.comma-separated-values-text' : 'public.json',
    dialogTitle: csv ? 'Export transactions' : 'Save backup',
  })
}

export async function pickBackup() {
  try {
    const result = await File.pickFileAsync(undefined, 'application/json')
    const file = Array.isArray(result) ? result[0] : result
    return file ? await file.text() : null
  } catch (error) {
    if (error instanceof Error && /cancel/i.test(error.message)) return null
    throw error
  }
}

import { useState } from 'react'
import { ActivityIndicator, Alert, View } from 'react-native'
import { useAppStore } from '../../store/useAppStore'
import { spacing, useTheme } from '../../theme'
import { pickBackup, shareFile } from '../../utils/files'
import { Card, Label } from '../ui'
import { SettingRow } from './SettingRow'

export function DataTools() {
  const c = useTheme()
  const data = useAppStore(s => s.actions.data)
  const [busy, setBusy] = useState(false)

  async function run(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try {
      await task()
    } catch (error) {
      Alert.alert('Couldn’t complete this action', error instanceof Error ? error.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function confirm(title: string, message: string, action: string, change: () => Promise<void>, done: string) {
    Alert.alert(title, message + ' Back up your data first if you need to keep it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: action, style: 'destructive', onPress: () => run(async () => {
        await change()
        Alert.alert(done)
      }) },
    ])
  }

  async function restore() {
    const json = await pickBackup()
    if (json === null) return
    confirm('Restore backup?', 'This file will replace all records and settings on this device.',
      'Restore', () => data.restore(json), 'Backup restored')
  }

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Label variant="heading">Export & backup</Label>
        {busy && <ActivityIndicator color={c.primary} accessibilityLabel="Working" />}
      </View>
      <Card style={{ gap: 0, paddingVertical: spacing.xs }}>
        <SettingRow icon="grid-outline" color={c.positive} title="Export transactions" detail="CSV for spreadsheets"
          disabled={busy} onPress={() => run(async () => shareFile(await data.csv(), 'csv'))} />
        <SettingRow icon="download-outline" color={c.blue} title="Create backup" detail="All data and settings · JSON"
          disabled={busy} onPress={() => run(async () => shareFile(await data.backup(), 'json'))} />
        <SettingRow icon="folder-open-outline" color={c.violet} title="Restore backup" detail="Choose a JSON file"
          disabled={busy} onPress={() => run(restore)} />
      </Card>
      <Label variant="small" color={c.muted}>Exported files are unencrypted. Save them somewhere private.</Label>
      <Card style={{ gap: 0, paddingVertical: spacing.xs }}>
        {__DEV__ && (
          <SettingRow icon="flask-outline" color={c.gold} title="Load demo data" detail="6 months of sample activity"
            disabled={busy} onPress={() => confirm('Load demo data?',
              'This replaces all records and settings with six months of sample data.',
              'Load demo', data.seed, 'Demo data loaded')} />
        )}
        <SettingRow icon="trash-outline" title="Reset All Data" destructive disabled={busy}
          onPress={() => confirm('Reset all data?', 'This permanently removes all records and settings on this device.',
            'Reset all data', data.reset, 'Data reset')} />
      </Card>
    </>
  )
}

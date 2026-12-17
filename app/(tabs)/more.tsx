import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import { Alert, ScrollView, Switch, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { DataTools } from '../../src/components/settings/DataTools'
import { Manager } from '../../src/components/settings/Manager'
import { SettingRow } from '../../src/components/settings/SettingRow'
import { Button, Card, Field, Label, Sheet, Touchable } from '../../src/components/ui'
import { useAppStore } from '../../src/store/useAppStore'
import { spacing, useTheme } from '../../src/theme'
import { isUpiId } from '../../src/utils/currency'

function ProfileEditor({ close }: { close: () => void }) {
  const c = useTheme()
  const { settings, actions } = useAppStore()
  const [name, setName] = useState(settings.name ?? '')
  const [upiId, setUpiId] = useState(settings.upiId ?? '')
  const [busy, setBusy] = useState(false)
  const invalidId = !!upiId.trim() && !isUpiId(upiId.trim())
  const missingName = !!upiId.trim() && !name.trim()

  async function save() {
    if (busy) return
    setBusy(true)
    try {
      await actions.settings.setProfile(name.trim(), upiId.trim())
      close()
    } catch {
      setBusy(false)
      Alert.alert('Couldn’t save your profile', 'Check your name and UPI ID and try again.')
    }
  }

  return (
    <Sheet title="Profile & UPI ID" onClose={() => { if (!busy) close() }}>
      <View style={{ gap: spacing.sm }}>
        <Label variant="label">Your name</Label>
        <Field accessibilityLabel="Your name" autoCapitalize="words" value={name} onChangeText={setName}
          placeholder="Name on your UPI account" />
        {missingName && <Label variant="small" color={c.negative}>Add a name for UPI payment requests.</Label>}
      </View>
      <View style={{ gap: spacing.sm }}>
        <Label variant="label">UPI ID (optional)</Label>
        <Field accessibilityLabel="UPI ID" autoCorrect={false} autoCapitalize="none" keyboardType="email-address"
          value={upiId} onChangeText={setUpiId} placeholder="name@bank" />
        {invalidId && <Label variant="small" color={c.negative}>Use the format name@bank.</Label>}
      </View>
      <Label color={c.muted} variant="small">
        Saved on this device. Your name and UPI ID appear in payment links when you share IOU reminders.
      </Label>
      <Button label="Save profile" disabled={busy || invalidId || missingName} onPress={save} />
    </Sheet>
  )
}

export default function More() {
  const c = useTheme()
  const { accounts, categories, settings, actions } = useAppStore()
  const [sheet, setSheet] = useState<'accounts' | 'categories' | 'profile' | null>(null)
  const close = () => setSheet(null)
  const initials = settings.name?.trim().split(/\s+/).slice(0, 2)
    .map(word => Array.from(word)[0]).join('').toUpperCase()

  function changeTheme(dark: boolean) {
    actions.settings.set('theme', dark ? 'dark' : 'light')
      .catch(() => Alert.alert('Couldn’t change the theme', 'Try again in a moment.'))
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{
        paddingHorizontal: spacing.page, paddingTop: spacing.lg, paddingBottom: 72, gap: spacing.lg,
      }}>
        <Label variant="title" accessibilityRole="header">More</Label>
        <Touchable onPress={() => setSheet('profile')} accessibilityHint="Edit profile and UPI ID">
          <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ alignItems: 'center', justifyContent: 'center',
              backgroundColor: c.tint, width: 52, height: 52, borderRadius: 26 }}>
              {initials ? <Label variant="heading" numberOfLines={1} adjustsFontSizeToFit color={c.primary}>{initials}</Label>
                : <Ionicons name="person-outline" color={c.primary} size={24} />}
            </View>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Label variant="heading" numberOfLines={1}>{settings.name || 'Profile & UPI ID'}</Label>
              <Label variant="small" color={c.muted} numberOfLines={1}>{settings.upiId || 'Set up UPI requests'}</Label>
            </View>
            <Ionicons name="create-outline" color={c.primary} size={22} />
          </Card>
        </Touchable>
        <Label variant="heading">Preferences</Label>
        <Card style={{ gap: 0, paddingVertical: spacing.xs }}>
          <SettingRow title="Manage accounts" icon="wallet-outline" color={c.blue}
            detail={accounts.filter(a => !a.archived).length + ' active'} onPress={() => setSheet('accounts')} />
          <SettingRow title="Manage categories" icon="pricetags-outline" color={c.violet}
            detail={categories.filter(cat => !cat.archived).length + ' active'} onPress={() => setSheet('categories')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center',
              justifyContent: 'center', backgroundColor: c.gold + '1A' }}>
              <Ionicons name={c.isDark ? 'moon-outline' : 'sunny-outline'} size={19} color={c.gold} />
            </View>
            <Label variant="label" style={{ flex: 1 }}>Dark mode</Label>
            <Switch accessibilityLabel="Dark mode" value={c.isDark} onValueChange={changeTheme}
              trackColor={{ true: c.primary, false: c.border }} />
          </View>
        </Card>
        <DataTools />
      </ScrollView>
      {sheet === 'profile' && <ProfileEditor close={close} />}
      {sheet && sheet !== 'profile' && <Manager kind={sheet} close={close} />}
    </SafeAreaView>
  )
}

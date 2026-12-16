import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { Button, Label } from '../src/components/ui'
import { useAppStore } from '../src/store/useAppStore'
import { useTheme } from '../src/theme'

export const unstable_settings = { anchor: '(tabs)' }

export default function Layout() {
  const c = useTheme()
  const ready = useAppStore(s => s.ready)
  const load = useAppStore(s => s.load)
  const [failed, setFailed] = useState(false)

  function refresh() {
    setFailed(false)
    load().catch(() => setFailed(true))
  }
  useEffect(refresh, [load])

  return (
    <>
      <StatusBar style={c.isDark ? 'light' : 'dark'} />
      {ready ? (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add-transaction" options={{ presentation: 'modal' }} />
        </Stack>
      ) : (
        <View style={[styles.loading, { backgroundColor: c.background }]}>
          {failed ? (
            <>
              <Label>Couldn’t load your accounts on this device.</Label>
              <Button label="Retry" onPress={refresh} />
            </>
          ) : <ActivityIndicator color={c.primary} />}
        </View>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 24 },
})

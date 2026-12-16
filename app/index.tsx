import Ionicons from '@expo/vector-icons/Ionicons'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Button, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAppStore } from '../src/store/useAppStore'
import { formatINR } from '../src/utils/currency'

const icons = {
  bank: 'business-outline',
  cash: 'cash-outline',
  savings: 'wallet-outline',
  credit: 'card-outline',
} as const

export default function Accounts() {
  const accounts = useAppStore((state) => state.accounts)
  const ready = useAppStore((state) => state.ready)
  const load = useAppStore((state) => state.load)
  const [failed, setFailed] = useState(false)

  function refresh() {
    setFailed(false)
    load().catch(() => setFailed(true))
  }

  useEffect(refresh, [load])

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>FINANCE TRACKER</Text>
        <Text style={styles.title}>Accounts</Text>
        {ready ? (
          <View style={styles.card}>
            {accounts.map((account) => (
              <View key={account.id} style={styles.row}>
                <Ionicons name={icons[account.type]} size={22} color="#11735c" />
                <Text style={styles.name}>{account.name}</Text>
                <Text style={styles.amount}>{formatINR(account.balancePaise)}</Text>
              </View>
            ))}
            {!accounts.length && <Text>No accounts</Text>}
          </View>
        ) : failed ? (
          <View>
            <Text>Couldn’t load accounts from this device.</Text>
            <Button title="Retry" onPress={refresh} />
          </View>
        ) : (
          <ActivityIndicator color="#11735c" />
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f2f6f4' },
  content: { padding: 20, paddingTop: 36 },
  label: { color: '#11735c', fontSize: 12, letterSpacing: 1.6, fontWeight: '700' },
  title: { color: '#122e27', fontSize: 34, fontWeight: '700', marginTop: 6, marginBottom: 22 },
  card: { backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18 },
  name: { flex: 1, color: '#254239', fontSize: 16 },
  amount: { color: '#122e27', fontWeight: '600', fontSize: 16, fontVariant: ['tabular-nums'] },
})

import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { router, Tabs } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Touchable, type IconName } from '../../src/components/ui'
import { typography, useTheme } from '../../src/theme'

const tabs = [
  ['index', 'Home', 'home', 'home-outline'],
  ['stats', 'Stats', 'stats-chart', 'stats-chart-outline'],
  ['debts', 'Debts', 'people', 'people-outline'],
  ['planning', 'Planning', 'calendar', 'calendar-outline'],
  ['more', 'More', 'grid', 'grid-outline'],
] as const satisfies readonly [string, string, IconName, IconName][]

export default function TabLayout() {
  const c = useTheme()
  const bottom = Math.max(8, useSafeAreaInsets().bottom)
  return (
    <View style={styles.layout}>
      <Tabs
        screenListeners={{ tabPress: () => { Haptics.selectionAsync().catch(() => {}) } }}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: c.background },
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.muted,
          tabBarLabelPosition: 'below-icon',
          tabBarLabelStyle: typography.caption,
          tabBarStyle: {
            height: 68 + bottom, paddingTop: 12, paddingBottom: bottom,
            backgroundColor: c.surface, borderTopColor: c.border,
          },
        }}
      >
        {tabs.map(([name, title, active, inactive]) => (
          <Tabs.Screen key={name} name={name} options={{
            title,
            tabBarIcon: ({ focused, color }) => (
              <Ionicons name={focused ? active : inactive} size={22} color={color} />
            ),
          }} />
        ))}
      </Tabs>
      <Touchable accessibilityLabel="Add transaction" onPress={() => router.navigate('/add-transaction')}
        style={[styles.fab, { bottom: bottom + 55, backgroundColor: c.primary, borderColor: c.background }]}>
        <Ionicons name="add" size={32} color={c.onPrimary} />
      </Touchable>
    </View>
  )
}

const styles = StyleSheet.create({
  layout: { flex: 1 },
  fab: {
    position: 'absolute', alignSelf: 'center', justifyContent: 'center', alignItems: 'center',
    width: 62, height: 62, borderRadius: 31, borderWidth: 4, elevation: 6,
    shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.22, shadowRadius: 6,
  },
})

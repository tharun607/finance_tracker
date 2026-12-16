import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import { useTheme } from '../theme'
import { type IconName, Label } from './ui'

export function Placeholder({ title, icon }: { title: string; icon: IconName }) {
  const c = useTheme()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
      <Ionicons name={icon} size={32} color={c.primary} />
      <Label variant="title">{title}</Label>
      <Label color={c.muted}>Coming soon</Label>
    </View>
  )
}

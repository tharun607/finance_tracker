import Ionicons from '@expo/vector-icons/Ionicons'
import { View } from 'react-native'
import { spacing, useTheme } from '../../theme'
import { Label, Touchable, type IconName } from '../ui'

type Props = {
  title: string
  detail?: string
  icon: IconName
  color?: string
  disabled?: boolean
  destructive?: boolean
  onPress: () => void
}

export function SettingRow({ title, detail, icon, color, disabled, destructive, onPress }: Props) {
  const c = useTheme()
  const accent = destructive ? c.negative : color ?? c.primary
  return (
    <Touchable onPress={onPress} disabled={disabled} style={{
      flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm,
    }}>
      <View style={{ alignItems: 'center', justifyContent: 'center', backgroundColor: accent + '1A',
        width: 36, height: 36, borderRadius: 12 }}>
        <Ionicons name={icon} size={19} color={accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Label variant="label" color={destructive ? c.negative : c.text}>{title}</Label>
        {!!detail && <Label variant="small" color={c.muted}>{detail}</Label>}
      </View>
      <Ionicons name="chevron-forward" color={c.muted} size={17} />
    </Touchable>
  )
}

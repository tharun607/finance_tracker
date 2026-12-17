import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import type { ComponentProps, ReactNode } from 'react'
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View,
  ScrollView, type PressableProps, type StyleProp, type TextInputProps, type TextProps,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { numeric, spacing, typography, useTheme } from '../theme'
import { formatINR } from '../utils/currency'

export type IconName = ComponentProps<typeof Ionicons>['name']
type LabelProps = TextProps & { variant?: keyof typeof typography; color?: string }
type Container = { children: ReactNode; style?: StyleProp<ViewStyle> }
type Action = { label: string; onPress: () => void; disabled?: boolean }

export function Label({ variant = 'body', color, style, ...props }: LabelProps) {
  const theme = useTheme()
  return <Text {...props} style={[typography[variant], { color: color ?? theme.text }, style]} />
}

export function Money({ paise, style, ...props }: LabelProps & { paise: number }) {
  return (
    <Label numberOfLines={1} adjustsFontSizeToFit style={[numeric, style]} {...props}>
      {formatINR(paise)}
    </Label>
  )
}

export function Card({ children, style }: Container) {
  const c = useTheme()
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]}>{children}</View>
}

type TouchProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }
export function Touchable({ onPress, style, disabled, ...props }: TouchProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...props}
      onPress={event => {
        Haptics.selectionAsync().catch(() => {})
        onPress?.(event)
      }}
      style={({ pressed }) => [style, { opacity: disabled ? 0.48 : pressed ? 0.72 : 1 }]}
    />
  )
}

export function Button({ label, onPress, disabled, icon }: Action & { icon?: IconName }) {
  const c = useTheme()
  return (
    <Touchable disabled={disabled} onPress={onPress} style={[styles.button, { backgroundColor: c.primary }]}>
      {icon && <Ionicons name={icon} size={20} color={c.onPrimary} />}
      <Label variant="label" color={c.onPrimary} style={{ fontSize: 16 }}>{label}</Label>
    </Touchable>
  )
}

export function IconButton({ name, label, onPress, disabled, color }: Action & { name: IconName; color?: string }) {
  const c = useTheme()
  return (
    <Touchable
      accessibilityLabel={label} onPress={onPress} disabled={disabled}
      hitSlop={4} style={[styles.icon, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <Ionicons name={name} size={20} color={color ?? c.text} />
    </Touchable>
  )
}

export function Chip({ label, selected, onPress, icon, disabled }: Action & { selected: boolean; icon?: IconName }) {
  const c = useTheme()
  const color = selected ? c.primary : c.muted
  return (
    <Touchable
      accessibilityState={{ selected, disabled }} onPress={onPress} disabled={disabled}
      style={[styles.chip, { backgroundColor: selected ? c.tint : c.surface, borderColor: selected ? c.primary : c.border }]}
    >
      {icon && <Ionicons name={icon} size={16} color={color} />}
      <Label variant="small" color={color} style={[numeric, { flexShrink: 1 }]}>{label}</Label>
    </Touchable>
  )
}

export function Field({ style, ...props }: TextInputProps) {
  const c = useTheme()
  return (
    <TextInput
      placeholderTextColor={c.muted} selectionColor={c.primary} keyboardAppearance={c.isDark ? 'dark' : 'light'}
      {...props}
      style={[styles.field, { color: c.text, backgroundColor: c.surface, borderColor: c.border }, style]}
    />
  )
}

export function Sheet({ title, children, onClose, contentKey }: {
  title: string; children: ReactNode; onClose: () => void; contentKey?: string
}) {
  const c = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + 12 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} />
        <View style={[styles.sheet, { backgroundColor: c.background }]}>
          <View style={styles.sheetHeader}>
            <Label variant="heading" style={{ flexShrink: 1 }}>{title}</Label>
            <IconButton label="Close" name="close" onPress={onClose} />
          </View>
          <ScrollView key={contentKey} keyboardShouldPersistTaps="handled" contentContainerStyle={{
            gap: spacing.lg, paddingHorizontal: spacing.page, paddingBottom: insets.bottom + spacing.xl,
          }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 20, padding: spacing.lg, gap: spacing.md },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 16, minHeight: 50, borderRadius: 16,
  },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 1 },
  chip: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 13, minHeight: 38, maxWidth: '100%',
  },
  field: {
    ...typography.body, minHeight: 48, paddingVertical: 10, paddingHorizontal: 14,
    borderRadius: 14, borderWidth: 1,
  },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, flexShrink: 1 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.page },
})

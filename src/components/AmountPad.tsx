import Ionicons from '@expo/vector-icons/Ionicons'
import { StyleSheet, Text, View } from 'react-native'
import { numeric, spacing, typography, useTheme } from '../theme'
import { pressKey } from '../utils/calculator'
import { Touchable } from './ui'

const columns = [
  ['7', '4', '1', '.'],
  ['8', '5', '2', '0'],
  ['9', '6', '3', '00'],
  ['÷', '×', '-', '+'],
  ['⌫', 'AC', '='],
]
const labels: Record<string, string> = {
  '÷': 'Divide', '×': 'Multiply', '-': 'Subtract', '+': 'Add',
  '⌫': 'Backspace', AC: 'Clear amount', '=': 'Equals', '.': 'Decimal point',
}

type Props = { value: string; onChange: (value: string) => void }

export function AmountPad({ value, onChange }: Props) {
  const theme = useTheme()
  return (
    <View style={styles.pad}>
      {columns.map((column) => (
        <View key={column[0]} style={styles.column}>
          {column.map((key) => {
            const equals = key === '='
            const operator = '+-×÷'.includes(key)
            const backgroundColor = equals ? theme.primary : operator ? theme.tint : theme.raised
            const color = equals ? theme.onPrimary : operator ? theme.primary : theme.text
            return (
              <Touchable
                key={key}
                accessibilityLabel={labels[key] ?? key}
                onPress={() => onChange(pressKey(value, key))}
                style={[styles.key, { backgroundColor }, equals && styles.equals]}
              >
                {key === '⌫' ? (
                  <Ionicons name="backspace-outline" size={22} color={color} />
                ) : (
                  <Text style={[styles.text, { color }]}>{key === '-' ? '−' : key}</Text>
                )}
              </Touchable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  pad: { flexDirection: 'row', gap: spacing.sm },
  column: { flex: 1, gap: spacing.sm },
  key: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  equals: { flexGrow: 1 },
  text: { ...typography.heading, ...numeric, fontSize: 20 },
})

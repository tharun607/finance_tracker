import { View } from 'react-native'
import { numeric, spacing, useTheme } from '../../theme'
import { parseAmount } from '../../utils/calculator'
import { Field, Label } from '../ui'

export function AmountField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const c = useTheme()
  return (
    <View style={{ gap: spacing.sm }}>
      <Label variant="label">Amount (₹)</Label>
      <Field value={value} onChangeText={onChange} style={numeric} keyboardType="decimal-pad"
        accessibilityLabel="Amount in rupees" placeholder="0.00" />
      {!!value && !parseAmount(value) && (
        <Label variant="small" color={c.negative}>Enter a positive amount with up to two decimal places.</Label>
      )}
    </View>
  )
}

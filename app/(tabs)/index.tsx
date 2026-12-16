import { useEffect, useMemo, useState } from 'react'
import { AppState, SectionList, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Overview } from '../../src/components/Overview'
import { EmptyFeed, FeedHeader, TransactionRow } from '../../src/components/TransactionFeed'
import { Label, Touchable } from '../../src/components/ui'
import { useAppStore } from '../../src/store/useAppStore'
import { spacing, useTheme } from '../../src/theme'
import { buildFeed, groupFeed, type Filters } from '../../src/utils/dashboard'
import { dateLabel, localDate } from '../../src/utils/dates'

function useToday() {
  const [today, setToday] = useState(localDate)
  useEffect(() => {
    const update = () => setToday(localDate())
    const midnight = new Date().setHours(24, 0, 0, 0)
    const timer = setTimeout(update, midnight - Date.now())
    const listener = AppState.addEventListener('change', update)
    return () => {
      clearTimeout(timer)
      listener.remove()
    }
  }, [today])
  return today
}

export default function Home() {
  const c = useTheme()
  const today = useToday()
  const { transactions, accounts, categories, settings, debts } = useAppStore()
  const [filters, setFilters] = useState<Filters>({})
  const items = useMemo(() => buildFeed(transactions, accounts, categories, settings, debts),
    [transactions, accounts, categories, settings, debts])
  const sections = useMemo(() => groupFeed(items, filters), [items, filters])
  const filtered = Object.values(filters).some(Boolean)
  const clear = () => setFilters({})

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={{ paddingBottom: 70 }}
        ListHeaderComponent={
          <>
            <Overview items={items} month={today.slice(0, 7)} selected={filters.accountId}
              select={accountId => setFilters({ ...filters, accountId })} />
            <FeedHeader items={items} filters={filters} apply={setFilters} />
          </>
        }
        renderSectionHeader={({ section }) => (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between',
            marginHorizontal: spacing.page, marginTop: 12, marginBottom: 10 }}>
            <Label variant="small" color={c.muted}>{dateLabel(section.date, today)}</Label>
            {filtered && section === sections[0] && (
              <Touchable onPress={clear} hitSlop={6}>
                <Label variant="small" color={c.primary}>Clear filters</Label>
              </Touchable>
            )}
          </View>
        )}
        renderItem={({ item }) => <TransactionRow item={item} />}
        ListEmptyComponent={<EmptyFeed clear={clear} filtered={filtered} />}
      />
    </SafeAreaView>
  )
}

import Ionicons from '@expo/vector-icons/Ionicons'
import { router } from 'expo-router'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useAppStore } from '../store/useAppStore'
import { numeric, spacing, useTheme } from '../theme'
import { formatINR } from '../utils/currency'
import { type FeedItem, type Filters } from '../utils/dashboard'
import { normalizeTags } from '../utils/transactionDetails'
import { accountGlyph, CategoryIcon } from './icons'
import { Button, Chip, Field, Label, Sheet, Touchable } from './ui'

export function TransactionRow({ item }: { item: FeedItem }) {
  const c = useTheme()
  const category = useAppStore(s => s.categories.find(cat => cat.id === item.categoryId))
  const sign = item.type === 'expense' ? '−' : item.type === 'income' ? '+' : ''
  const color = item.type === 'income' ? c.positive : item.type === 'expense' ? c.text : c.blue
  const title = item.destination ? item.account + ' → ' + item.destination : item.category
  const subtitle = [item.note, item.person && 'Lent to ' + item.person].filter(Boolean).join(' · ')
  return (
    <Touchable style={[styles.transaction, { backgroundColor: c.surface }]}
      accessibilityHint="Edit transaction"
      onPress={() => router.push({ pathname: '/add-transaction', params: { id: item.id } })}>
      <CategoryIcon name={category ?? item.category} />
      <View style={{ flex: 1, gap: 5 }}>
        <View style={styles.row}>
          <Label variant="label" numberOfLines={1} style={{ flex: 1 }}>{title}</Label>
          <Label variant="label" color={color} numberOfLines={1} adjustsFontSizeToFit
            style={[numeric, { maxWidth: '54%' }]}>{sign}{formatINR(item.amountPaise)}</Label>
        </View>
        {!!subtitle && <Label numberOfLines={2} color={c.muted} variant="small">{subtitle}</Label>}
        <View style={styles.row}>
          <Label variant="caption" color={c.muted} style={[styles.badge, { backgroundColor: c.raised }]}>
            {item.method}
          </Label>
          <Label variant="caption" color={c.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.destination ? 'Transfer' : item.account}
          </Label>
        </View>
        {!!item.tags.length && (
          <Label color={c.primary} variant="caption" numberOfLines={2}>
            {item.tags.map(tag => '#' + tag).join('  ')}
          </Label>
        )}
      </View>
    </Touchable>
  )
}

type FilterProps = { items: FeedItem[]; filters: Filters; apply: (filters: Filters) => void }

function FilterSheet({ items, filters, apply, close }: FilterProps & { close: () => void }) {
  const c = useTheme()
  const { accounts, categories } = useAppStore()
  const [draft, setDraft] = useState(filters)
  const tags = normalizeTags(items.flatMap(item => item.tags).join(' '))
  const available = categories.filter(cat => !draft.type || cat.type === draft.type)

  function submit() {
    apply({ ...draft, query: draft.query?.trim() })
    close()
  }

  function selectType(type: Filters['type']) {
    const category = categories.find(cat => cat.id === draft.categoryId)
    setDraft({ ...draft, type, categoryId: !type || category?.type === type ? category?.id : undefined })
  }

  return (
    <Sheet title="Search & filter" onClose={close}>
      <Field placeholder="Search notes, people, tags…" accessibilityLabel="Search transactions"
        autoCorrect={false} value={draft.query ?? ''} returnKeyType="search" onSubmitEditing={submit}
        onChangeText={query => setDraft({ ...draft, query })} />
      <Label variant="label">Account</Label>
      <View style={styles.wrap}>
        {accounts.map(a => (
          <Chip key={a.id} icon={accountGlyph(a, c).icon} label={a.name} selected={draft.accountId === a.id}
            onPress={() => setDraft({ ...draft, accountId: draft.accountId === a.id ? undefined : a.id })} />
        ))}
      </View>
      <Label variant="label">Type</Label>
      <View style={styles.wrap}>
        {(['expense', 'income', 'transfer'] as const).map(type => (
          <Chip key={type} label={type[0].toUpperCase() + type.slice(1)} selected={type === draft.type}
            onPress={() => selectType(draft.type === type ? undefined : type)} />
        ))}
      </View>
      {!!available.length && (
        <>
          <Label variant="label">Category</Label>
          <View style={styles.wrap}>
            {available.map(cat => (
              <Chip key={cat.id} label={cat.name} selected={draft.categoryId === cat.id}
                onPress={() => setDraft({ ...draft, categoryId: draft.categoryId === cat.id ? undefined : cat.id })} />
            ))}
          </View>
        </>
      )}
      {!!tags.length && (
        <>
          <Label variant="label">Tag</Label>
          <View style={styles.wrap}>
            {tags.map(tag => (
              <Chip key={tag} label={'#' + tag} selected={draft.tag === tag}
                onPress={() => setDraft({ ...draft, tag: draft.tag === tag ? undefined : tag })} />
            ))}
          </View>
        </>
      )}
      <Button label="Apply filters" onPress={submit} />
      <Touchable onPress={() => setDraft({})} style={styles.reset}>
        <Label variant="label" color={c.primary}>Reset all</Label>
      </Touchable>
    </Sheet>
  )
}

export function FeedHeader(props: FilterProps) {
  const c = useTheme()
  const [open, setOpen] = useState(false)
  const count = Object.values(props.filters).filter(Boolean).length
  return (
    <View style={styles.header}>
      <Label variant="heading" style={{ flexShrink: 1 }}>Recent transactions</Label>
      <Touchable accessibilityLabel="Search and filter transactions" onPress={() => setOpen(true)}
        style={[styles.options, { backgroundColor: count ? c.tint : c.surface, borderColor: count ? c.primary : c.border }]}>
        <Ionicons name="search-outline" size={17} color={count ? c.primary : c.text} />
        <Ionicons name="options-outline" size={18} color={count ? c.primary : c.text} />
        {!!count && <Label variant="small" color={c.primary}>{count}</Label>}
      </Touchable>
      {open && <FilterSheet {...props} close={() => setOpen(false)} />}
    </View>
  )
}

export function EmptyFeed({ filtered, clear }: { filtered: boolean; clear: () => void }) {
  const c = useTheme()
  return (
    <View style={styles.empty}>
      <Ionicons name={filtered ? 'search-outline' : 'receipt-outline'} color={c.muted} size={28} />
      <Label variant="label">{filtered ? 'No matching transactions' : 'No transactions yet'}</Label>
      {filtered ? (
        <Touchable onPress={clear} hitSlop={8}>
          <Label variant="small" color={c.primary}>Clear filters</Label>
        </Touchable>
      ) : <Label variant="small" color={c.muted}>Tap + to log your first transaction.</Label>}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8,
    marginHorizontal: spacing.page, marginTop: 20,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  options: {
    flexDirection: 'row', gap: 8, paddingHorizontal: 13, borderRadius: 20, alignItems: 'center',
    minHeight: 40, borderWidth: 1,
  },
  transaction: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, marginHorizontal: spacing.page,
    borderRadius: 16, marginBottom: 8,
  },
  badge: { paddingHorizontal: 7, paddingVertical: 3, overflow: 'hidden', borderRadius: 6 },
  reset: { alignItems: 'center', paddingVertical: 10 },
  empty: { paddingVertical: spacing.xl, gap: 8, alignItems: 'center' },
})

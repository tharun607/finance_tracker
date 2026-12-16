import { useState } from 'react'
import { TabPage } from '../../src/components/TabPage'
import { Budgets } from '../../src/components/planning/Budgets'
import { RecurringBills } from '../../src/components/planning/RecurringBills'

const sections = ['Budgets', 'Recurring Bills'] as const

export default function Planning() {
  const [section, setSection] = useState<typeof sections[number]>('Budgets')
  return (
    <TabPage title="Planning" options={sections} value={section} onChange={setSection}>
      {section === 'Budgets' ? <Budgets /> : <RecurringBills />}
    </TabPage>
  )
}

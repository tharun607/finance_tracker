import { useState } from 'react'
import { TabPage } from '../../src/components/TabPage'
import { GroupSplits } from '../../src/components/debts/GroupSplits'
import { PersonalIOUs } from '../../src/components/debts/PersonalIOUs'

const sections = ['Personal IOUs', 'Group Splits'] as const

export default function Debts() {
  const [section, setSection] = useState<typeof sections[number]>('Personal IOUs')
  return (
    <TabPage title="Debts" options={sections} value={section} onChange={setSection}>
      {section === 'Personal IOUs' ? <PersonalIOUs /> : <GroupSplits />}
    </TabPage>
  )
}

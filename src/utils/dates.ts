export const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

export function localDate(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}-${String(date.getDate()).padStart(2, '0')}`
}

export function dateLabel(iso: string, today: string) {
  if (iso === today) return 'Today'
  // Use a local calendar day so DST and UTC offsets cannot shift the group.
  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  if (iso === localDate(yesterday)) return 'Yesterday'
  const month = months[Number(iso.slice(5, 7)) - 1]
  return month ? `${iso.slice(8, 10)} ${month.slice(0, 3)}` : iso
}

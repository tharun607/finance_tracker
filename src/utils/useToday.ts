import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { localDate } from './dates'

export function useToday() {
  const [today, setToday] = useState(() => localDate())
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

import { useCallback, useState } from 'react'
import { readLocal, writeLocal } from './local'

/** Like useState, but remembered in this browser (where you are, settings). */
export function useStoredState<T>(key: string, initial: T): [T, (next: T | ((was: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => readLocal(key, initial))
  const set = useCallback(
    (next: T | ((was: T) => T)) =>
      setValue((was) => {
        const v = typeof next === 'function' ? (next as (was: T) => T)(was) : next
        writeLocal(key, v)
        return v
      }),
    [key],
  )
  return [value, set]
}

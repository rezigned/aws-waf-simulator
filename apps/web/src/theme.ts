import { useSyncExternalStore } from 'react'

/** `null` follows the system. */
type Choice = 'light' | 'dark' | null

const KEY = 'theme'
const system = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

// Storage can be blocked; the choice then lasts until the page closes.
function saved(): Choice {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

let choice = saved()
const isDark = () => (choice ? choice === 'dark' : system.matches)

function apply() {
  document.documentElement.classList.toggle('dark', isDark())
  // Without it, the graph library falls back to the system theme on a light page.
  document.documentElement.classList.toggle('light', !isDark())
  // Native controls and scrollbars follow this.
  document.documentElement.style.colorScheme = isDark() ? 'dark' : 'light'
  for (const notify of listeners) notify()
}

// Runs on import, before the first render, so a dark page does not flash white.
apply()
system.addEventListener('change', apply)

/** Switches between light and dark. Choosing what the system uses goes back to following it. */
export function toggleDark() {
  const dark = !isDark()
  choice = dark === system.matches ? null : dark ? 'dark' : 'light'
  try {
    if (choice) localStorage.setItem(KEY, choice)
    else localStorage.removeItem(KEY)
  } catch { /* see saved() */ }
  apply()
}

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
export const useDark = () => useSyncExternalStore(subscribe, isDark)

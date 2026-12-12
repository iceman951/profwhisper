/**
 * Potato mode, for slow or low-memory devices: features offer only their lightest options
 * (speech-to-text: small models that run well on CPU). Switched from the top bar; remembered in localStorage.
 */
const KEY = 'profwhisper.potato'

function load(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false // private mode / storage disabled
  }
}

export const potato = $state({ on: load() })

/** The page's look follows the html class (index.html already sets it before the first paint). */
const mark = (on: boolean) => document.documentElement.classList.toggle('potato', on)
mark(potato.on)

export function setPotato(on: boolean) {
  potato.on = on
  mark(on)
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    // Ignore storage errors.
  }
}

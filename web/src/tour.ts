// The guided tour runs once per browser (remembered in localStorage); the header's Tour button replays it.
const DONE_KEY = 'doom-tour-done'

export function tourDone(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === '1'
  } catch {
    return true // no storage: never nag
  }
}

export function markTourDone() {
  try {
    localStorage.setItem(DONE_KEY, '1')
  } catch {
    /* private mode */
  }
}

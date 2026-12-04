// Dark by default; light is a header toggle remembered in localStorage. index.html applies it before first paint.
export type Theme = 'dark' | 'light'
export const THEME_KEY = 'doom-theme'

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
}

export function applyTheme(t: Theme) {
  if (t === 'light') document.documentElement.dataset.theme = 'light'
  else delete document.documentElement.dataset.theme
  try {
    localStorage.setItem(THEME_KEY, t)
  } catch {
    /* private mode: the toggle still works for this visit */
  }
}

// First-time hints: each shown once (remembered per hint in localStorage), never two at once, resettable from Help.
export const HINT_IDS = ['hover', 'map', 'card', 'story'] as const
export type HintId = (typeof HINT_IDS)[number]

const key = (id: HintId) => `doom-hint-${id}`

export function hintSeen(id: HintId): boolean {
  try {
    return localStorage.getItem(key(id)) === '1'
  } catch {
    return true // no storage: never nag
  }
}

export function markHintSeen(id: HintId) {
  try {
    localStorage.setItem(key(id), '1')
  } catch {
    /* private mode */
  }
}

export function resetHints() {
  try {
    for (const id of HINT_IDS) localStorage.removeItem(key(id))
  } catch {
    /* private mode */
  }
}

/** Where a hint points: viewport coordinates of its target's bottom centre (or top centre when `above`). */
export interface HintAt {
  id: HintId
  x: number
  y: number
  above: boolean
}

/** Anchor a hint to an element: under it (`gap` px lower, to clear a tooltip), or above it when it sits low. */
export function anchorHint(id: HintId, el: Element, gap = 0): HintAt {
  const r = el.getBoundingClientRect()
  const h = typeof window === 'undefined' ? 800 : window.innerHeight
  const above = r.bottom + gap + 110 > h // room for a hint of up to three lines
  return { id, x: r.left + r.width / 2, y: above ? r.top - gap : r.bottom + gap, above }
}

/** How far below a hovered mark its hint sits, so it clears the mark's tooltip. */
export const HOVER_HINT_GAP = 16

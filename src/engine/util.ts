// Scroll position for a progress value p inside a section.
// Sticky sections: p runs across the pinned range (top..bottom - viewport).
// Flow sections: p runs from "top enters the bottom" to "bottom leaves the top".
export function sectionY(el: Element, p: number): number {
  const top = el.getBoundingClientRect().top + window.scrollY
  const h = (el as HTMLElement).offsetHeight
  const vh = window.innerHeight
  if (el.hasAttribute('data-sticky')) return top + p * Math.max(0, h - vh)
  return top - vh + p * (h + vh)
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2
// zero velocity and zero acceleration at both ends: motion starts and stops without a jolt
export const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
export const easeInOutQuint = (t: number) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2)

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const isSmall = () => window.matchMedia('(max-width: 760px)').matches

export const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)
export const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)]

export const store = {
  get(k: string) { try { return sessionStorage.getItem(k) } catch { return null } },
  set(k: string, v: string | number) { try { sessionStorage.setItem(k, String(v)) } catch { /* private mode */ } },
  del(k: string) { try { sessionStorage.removeItem(k) } catch { /* private mode */ } },
}

export function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

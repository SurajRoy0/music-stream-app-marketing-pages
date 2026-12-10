import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site, type PageSpec } from './site'
import { heroIntro, initText, primeHero } from '../engine/text'

// playing / track / mood, re-rendering only the components that read it
export function useSite() {
  return useSyncExternalStore(site.subscribe, site.getSnapshot)
}

type Setup = (root: HTMLElement) => void | (() => void)

/* ------------------------------------------------------------------ *
 * A page: registers its story with the stage, wires its scroll effects
 * inside a gsap.context (so every trigger dies with the page), and plays
 * its entrance once the visitor is in.
 * ------------------------------------------------------------------ */
export function usePage(spec: PageSpec, setup?: Setup) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = ref.current!
    let alive = true
    if (!location.hash) site.lenis.scrollTo(0, { immediate: true, force: true })
    primeHero(root)
    let cleanup: void | (() => void)
    const ctx = gsap.context(() => {
      initText(root, { reduced: site.reduced })
      site.video.bind(root)
      cleanup = setup?.(root)
    }, root)
    site.setPage(root, spec)
    requestAnimationFrame(() => ScrollTrigger.refresh())
    site.onReady(() => {
      if (!alive) return
      heroIntro(root, { reduced: site.reduced })
      ScrollTrigger.refresh()
      const hash = location.hash && root.querySelector(location.hash)
      if (hash) setTimeout(() => site.lenis.scrollTo(hash as HTMLElement, { duration: 1.8 }), 300)
    })
    return () => {
      alive = false
      cleanup?.()
      ctx.revert()
      site.video.show(null)
      site.clearPage(root)
      if (site.mood) site.setMood(null)
      document.documentElement.classList.remove('is-green')
    }
    // the spec is a module constant per page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return ref
}

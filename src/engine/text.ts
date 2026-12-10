import gsap from 'gsap'
import { sectionY } from './util'

const GLYPHS = 'abcdefghijklmnopqrstuvwxyz'

type SplitEl = HTMLElement & { _chars?: HTMLElement[]; _busy?: boolean }

// Split an element's text into word + character spans, keeping inner markup
// (the bracketed <em> etc.). Screen readers get the original sentence.
export function splitChars(el: HTMLElement): HTMLElement[] {
  const e = el as SplitEl
  if (e._chars) return e._chars
  const label = el.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  const chars: HTMLElement[] = []
  const walk = (node: Node) => {
    ;[...node.childNodes].forEach((ch) => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment()
        ;(ch.textContent ?? '').split(/(\s+)/).forEach((part) => {
          if (!part) return
          if (/^\s+$/.test(part)) { frag.append(document.createTextNode(' ')); return }
          const w = document.createElement('span')
          w.className = 'w'
          for (const c of part) {
            const s = document.createElement('span')
            s.className = 'c'
            s.textContent = c
            w.append(s)
            chars.push(s)
          }
          frag.append(w)
        })
        node.replaceChild(frag, ch)
      } else if (ch.nodeType === 1 && (ch as Element).tagName !== 'BR') {
        walk(ch)
      }
    })
  }
  walk(el)
  el.setAttribute('aria-label', label)
  ;[...el.children].forEach((c) => c.setAttribute('aria-hidden', 'true'))
  e._chars = chars
  return chars
}

// Letters of a bracketed word shuffle, then lock in from left to right.
export function scramble(em: HTMLElement | null) {
  const e = em as SplitEl | null
  if (!e || e._busy) return
  const chars = e.querySelector('.c') ? [...e.querySelectorAll<HTMLElement>('.c')] : splitChars(e)
  if (!chars.length) return
  e._busy = true
  const orig = chars.map((c) => c.textContent ?? '')
  chars.forEach((c) => { c.style.width = c.getBoundingClientRect().width + 'px' })
  const t0 = performance.now()
  const end = 8 + chars.length * 3
  let last = -1
  const tick = () => {
    const f = Math.floor((performance.now() - t0) / 16.7)
    if (f !== last) {
      last = f
      chars.forEach((c, i) => { c.textContent = f >= 8 + i * 3 ? orig[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0] })
    }
    if (f < end) requestAnimationFrame(tick)
    else { chars.forEach((c) => { c.style.width = '' }); e._busy = false }
  }
  requestAnimationFrame(tick)
}

// data-split, data-in="a,b" (scrubbed blur-in) and data-out="a,b" within root.
// Call inside a gsap.context so the page can revert it on unmount.
export function initText(root: HTMLElement, { reduced }: { reduced: boolean }) {
  root.querySelectorAll<HTMLElement>('[data-split]').forEach(splitChars)
  root.querySelectorAll<HTMLElement>('.br').forEach((br) => {
    br.addEventListener('mouseenter', () => scramble(br.querySelector('em')))
  })
  if (reduced) return

  root.querySelectorAll<HTMLElement>('[data-in]').forEach((el) => {
    const sec = el.closest('section')
    if (!sec) return
    const [a, b] = el.dataset.in!.split(',').map(Number)
    const chars = (el as SplitEl)._chars
    const targets = chars || [el]
    const from = chars ? { opacity: 0, filter: 'blur(14px)', yPercent: 40, scale: 0.96 } : { opacity: 0, filter: 'blur(10px)', y: 26 }
    const to = chars ? { opacity: 1, filter: 'blur(0px)', yPercent: 0, scale: 1 } : { opacity: 1, filter: 'blur(0px)', y: 0 }
    const em = el.querySelector<HTMLElement>('.br em')
    gsap.fromTo(targets, from, {
      ...to,
      ease: 'power2.out',
      stagger: chars ? { each: 0.06 } : 0,
      scrollTrigger: {
        trigger: sec,
        start: () => sectionY(sec, a),
        end: () => sectionY(sec, b),
        scrub: true,
        invalidateOnRefresh: true,
        onLeave: () => scramble(em),
      },
    })
  })

  root.querySelectorAll<HTMLElement>('[data-out]').forEach((el) => {
    const sec = el.closest('section')
    if (!sec) return
    const [a, b] = el.dataset.out!.split(',').map(Number)
    gsap.to(el, {
      opacity: 0, filter: 'blur(12px)', y: -40, ease: 'power1.in', immediateRender: false,
      scrollTrigger: { trigger: sec, start: () => sectionY(sec, a), end: () => sectionY(sec, b), scrub: true, invalidateOnRefresh: true },
    })
  })
}

// Page entrance: hero letters, fades and the bracket scramble.
export function heroIntro(root: HTMLElement, { reduced }: { reduced: boolean }) {
  const title = root.querySelector<HTMLElement>('.hero__title')
  title?.querySelectorAll<HTMLElement>('[data-split]').forEach(splitChars)
  const chars = title ? [...title.querySelectorAll('.c')] : []
  const fades = root.querySelectorAll('.hero__fade')
  const tl = gsap.timeline()
  if (reduced) {
    gsap.set([...chars, ...fades], { opacity: 1, clearProps: 'transform,filter' })
    return tl
  }
  tl.fromTo(chars,
    { opacity: 0, filter: 'blur(16px)', yPercent: 50, rotate: 4 },
    { opacity: 1, filter: 'blur(0px)', yPercent: 0, rotate: 0, duration: 1.3, ease: 'expo.out', stagger: 0.035 }, 0.1)
  tl.fromTo(fades, { opacity: 0, y: 24, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.1, ease: 'expo.out', stagger: 0.1 }, 0.7)
  tl.add(() => scramble(title?.querySelector('.br em') ?? null), 1.1)
  return tl
}

// hide the hero before its entrance plays
export function primeHero(root: HTMLElement) {
  const title = root.querySelector<HTMLElement>('.hero__title')
  title?.querySelectorAll<HTMLElement>('[data-split]').forEach(splitChars)
  gsap.set([...root.querySelectorAll('.hero__title .c'), ...root.querySelectorAll('.hero__fade')], { opacity: 0 })
}

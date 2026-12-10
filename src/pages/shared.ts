import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site } from '../site/site'

const root = document.documentElement

// progress (0..1) across a sticky section's pinned range
export function pinned(page: HTMLElement, sel: string, fn: (p: number, st: ScrollTrigger) => void) {
  const el = page.querySelector(sel)
  if (!el) return null
  return ScrollTrigger.create({ trigger: el, start: 'top top', end: 'bottom bottom', onUpdate: (st) => fn(st.progress, st), onRefresh: (st) => fn(st.progress, st) })
}

// plan cards: spotlight + a gentle 3D tilt toward the pointer
export function planCards(page: HTMLElement) {
  const fine = matchMedia('(pointer: fine)').matches && !site.reduced
  const offs: (() => void)[] = []
  page.querySelectorAll<HTMLElement>('.plan').forEach((p) => {
    const rx = fine ? gsap.quickTo(p, 'rotationX', { duration: 0.8, ease: 'power3.out' }) : null
    const ry = fine ? gsap.quickTo(p, 'rotationY', { duration: 0.8, ease: 'power3.out' }) : null
    if (fine) gsap.set(p, { transformPerspective: 900 })
    const move = (e: PointerEvent) => {
      const r = p.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      p.style.setProperty('--mx', `${x}px`)
      p.style.setProperty('--my', `${y}px`)
      rx?.((0.5 - y / r.height) * 8)
      ry?.((x / r.width - 0.5) * 10)
    }
    const leave = () => { rx?.(0); ry?.(0) }
    p.addEventListener('pointermove', move)
    p.addEventListener('pointerleave', leave)
    offs.push(() => { p.removeEventListener('pointermove', move); p.removeEventListener('pointerleave', leave) })
  })
  return () => offs.forEach((f) => f())
}

// colour wash + green moments per section (pages without the album HUD)
export function sectionThemes(page: HTMLElement) {
  const secs = [...page.querySelectorAll<HTMLElement>('[data-atmos]')]
  const apply = (sec?: HTMLElement) => {
    root.classList.toggle('is-green', sec?.dataset.theme === 'green')
    site.setAtmos(sec?.dataset.atmos)
  }
  secs.forEach((sec) => {
    ScrollTrigger.create({ trigger: sec, start: 'top 55%', end: 'bottom 55%', onToggle: (st) => { if (st.isActive) apply(sec) } })
  })
  const foot = page.querySelector('.foot')
  if (foot) ScrollTrigger.create({ trigger: foot, start: 'top 70%', onToggle: (st) => { if (st.isActive) root.classList.remove('is-green') } })
  apply(secs[0])
}

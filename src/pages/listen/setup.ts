import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Color } from 'three'
import { site } from '../../site/site'
import { scramble } from '../../engine/text'
import { trackInfo } from '../../engine/covers'
import { clamp } from '../../engine/util'
import { INTERACTIVE } from '../../components/Shell'
import { planCards } from '../shared'

// A day in sound: each hour has a formation (Listen.tsx), a colour, a clip and a groove
export const MOODS = [
  { key: 'commute', video: 'commute', name: 'Commute', time: '0740', color: '#1d3b8c', desc: 'Headphones in, doors closing. Something steady to carry you across town.' },
  { key: 'focus', video: 'focus', name: 'Focus', time: '0930', color: '#0e4d4a', desc: 'No vocals, no surprises. Just enough rhythm to keep the cursor moving.' },
  { key: 'workout', video: 'workout', name: 'Workout', time: '1215', color: '#8c1d24', desc: 'A hundred and twenty-eight beats a minute, and not one of them wasted.' },
  { key: 'chill', video: 'unwind', name: 'Unwind', time: '1700', color: '#7a4a12', desc: 'Laptop shut, kettle on. Everything slows down by a few beats.' },
  { key: 'party', video: 'party', name: 'Party', time: '2130', color: '#6b1d8c', desc: 'The accordion opens, the kick drum lands, the room fills up.' },
  { key: 'drive', video: 'drive', name: 'Late drive', time: '2350', color: '#1d2a6b', desc: 'Empty roads and a trail of songs stretching out behind you.' },
  { key: 'sleep', video: 'sleep', name: 'Sleep', time: '0200', color: '#151a38', desc: 'No drums at all. A slow halo of sound to drift off under.' },
]

const ALBUM = 42 * 60 + 18 // the page "plays" like a 42:18 album
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const root = document.documentElement

export function setupListen(page: HTMLElement) {
  const $ = <T extends Element = HTMLElement>(s: string) => page.querySelector<T>(s)!
  const $$ = <T extends Element = HTMLElement>(s: string) => [...page.querySelectorAll<T>(s)]
  const { engine, reduced } = site
  const offs: (() => void)[] = []
  const pinned = (sel: string, fn: (p: number, st: ScrollTrigger) => void) =>
    ScrollTrigger.create({ trigger: $(sel), start: 'top top', end: 'bottom bottom', onUpdate: (st) => fn(st.progress, st), onRefresh: (st) => fn(st.progress, st) })

  /* ---------- album HUD: track, name, time; theme + colour wash ---------- */
  const hud = $('.hud')
  const hudIdx = $('.hud__idx b')
  const hudName = $('.hud__name')
  const hudPct = $('.hud__pct')
  const hudHint = $('.hud__hint')
  const secs = $$('[data-hud]')
  $('.hud__of').textContent = `/ ${String(secs.length).padStart(2, '0')}`
  const state = { active: null as HTMLElement | null, canDrag: false, footer: false }
  const apply = () => {
    const sec = state.active
    root.classList.toggle('is-green', !state.footer && sec?.dataset.theme === 'green')
    state.canDrag = !!sec && sec.hasAttribute('data-drag') && !state.footer
    hud.classList.toggle('can-drag', state.canDrag && matchMedia('(pointer: fine)').matches)
    hud.classList.toggle('is-off', state.footer)
    hudHint.textContent = sec?.classList.contains('ring') ? 'Drag to scratch' : 'Drag to spin'
    site.setAtmos(sec?.dataset.atmos)
  }
  secs.forEach((sec, i) => {
    ScrollTrigger.create({
      trigger: sec, start: 'top 55%', end: 'bottom 55%',
      onToggle: (st) => {
        if (!st.isActive) return
        if (state.active !== sec) {
          const dir = state.active && secs.indexOf(state.active) > i ? -1 : 1
          gsap.fromTo(hudIdx, { yPercent: 100 * dir }, { yPercent: 0, duration: 0.6, ease: 'expo.out' })
          hudIdx.textContent = String(i + 1).padStart(2, '0')
          hudName.textContent = sec.dataset.hud ?? ''
        }
        state.active = sec
        apply()
      },
    })
  })
  ScrollTrigger.create({ trigger: $('.foot'), start: 'top 70%', onToggle: (st) => { state.footer = st.isActive; apply() } })
  offs.push(site.lenis.on('scroll', ({ scroll, limit }: { scroll: number; limit: number }) => {
    const p = clamp(scroll / (limit || 1))
    hudPct.textContent = `${fmt(p * ALBUM)} / ${fmt(ALBUM)}`
    hud.style.setProperty('--sp', p.toFixed(4))
  }))
  site.setAtmos('#0f5a30')

  /* ---------- drag to spin; on the record it scratches the music ---------- */
  if (!reduced) {
    const drag = { on: false, x: 0, vel: 0, moved: 0, frameDx: 0 }
    site.dragState = drag
    const inRing = () => !!state.active?.classList.contains('ring')
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return
      if (!state.canDrag || (e.target as HTMLElement).closest(INTERACTIVE) || root.classList.contains('menu-open')) return
      Object.assign(drag, { on: true, x: e.clientX, moved: 0, vel: 0 })
      root.classList.add('is-dragging')
      site.dragLabel = inRing() ? '← Scratch →' : '← Spin →'
    }
    const move = (e: PointerEvent) => {
      if (!drag.on) return
      const dx = e.clientX - drag.x
      drag.x = e.clientX
      drag.moved += Math.abs(dx)
      drag.frameDx += dx
      const d = dx * 0.0045
      site.ctx.spin += d
      drag.vel = drag.vel * 0.5 + d * 0.5
    }
    const end = () => {
      if (!drag.on) return
      drag.on = false
      root.classList.remove('is-dragging')
      engine.release()
      setTimeout(() => { drag.moved = 0 }, 50)
    }
    const tick = () => {
      if (drag.on) {
        if (inRing()) engine.scratch(drag.frameDx / 22) // pitch follows the hand
        drag.frameDx = 0
        return
      }
      if (Math.abs(drag.vel) < 1e-5) return
      site.ctx.spin += drag.vel
      drag.vel *= 0.95
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    window.addEventListener('blur', end)
    gsap.ticker.add(tick)
    offs.push(() => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('blur', end)
      gsap.ticker.remove(tick)
      site.dragState = null
    })
  }

  /* ---------- interlude: the frame opens, and so does the sound ---------- */
  const inter = $('.interlude')
  const interFrame = $('.interlude__frame')
  let interInside = false
  pinned('.interlude', (p, st) => {
    const x = clamp((p - 0.04) / 0.5)
    const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
    const ix = (31 * (1 - e)).toFixed(2)
    const iy = (27 * (1 - e)).toFixed(2)
    interFrame.style.clipPath = `inset(${iy}% ${ix}% ${iy}% ${ix}% round ${(28 * (1 - e)).toFixed(1)}px)`
    interFrame.style.setProperty('--vs', (1.15 - 0.15 * e).toFixed(4))
    inter.classList.toggle('is-b', p > 0.5)
    const inside = st.isActive && p > 0.001 && p < 0.999
    if (inside) engine.quality(0.12 + 0.88 * e)
    else if (interInside) engine.quality(1)
    interInside = inside
  })

  /* ---------- a day in sound ---------- */
  const items = $$('.layouts__list li')
  const desc = $('.layouts__desc')
  const count = $('.layouts__count b')
  const clock = $('.clock__d')
  const digits = $$('.clock__d b')
  let activeMood = -1
  let inMoods = false
  pinned('.layouts', (p, st) => {
    const idx = clamp(Math.floor(p * 7), 0, 6)
    const inside = st.isActive && p > 0.004 && p < 0.996
    const m = MOODS[idx]
    if (idx !== activeMood) {
      const dir = idx > activeMood ? 1 : -1
      activeMood = idx
      site.moodLock = false
      items.forEach((li, i) => { li.classList.toggle('is-active', i === idx); li.classList.toggle('is-past', i < idx) })
      count.textContent = String(idx + 1).padStart(2, '0')
      gsap.fromTo(desc, { opacity: 0, y: 10, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'power3.out', overwrite: true })
      desc.textContent = m.desc
      clock.setAttribute('aria-label', `${m.time.slice(0, 2)}:${m.time.slice(2)}`)
      digits.forEach((d, i) => {
        if (d.textContent === m.time[i]) return
        d.textContent = m.time[i]
        if (!reduced) gsap.fromTo(d, { yPercent: 100 * dir }, { yPercent: 0, duration: 0.7, ease: 'expo.out', delay: i * 0.05 })
      })
    }
    if (inside) {
      site.setAtmos(m.color)
      site.video.show(m.video)
      // the music follows the hour, unless you just picked a cover yourself
      if (!site.moodLock && engine.presetKey !== m.key) site.setMood(m.key, m.name)
    } else if (inMoods) {
      if (site.mood) site.setMood(null)
      site.video.show(null)
    }
    inMoods = inside
  })

  /* ---------- smart shuffle: the sentence slides through the fan ---------- */
  const marquee = $('.shortcut__marquee > span')
  const shortcutEm = $('.shortcut__marquee .br em')
  let scrambled = false
  pinned('.shortcut', (p) => {
    gsap.set(marquee, { x: window.innerWidth - p * (marquee.offsetWidth + window.innerWidth * 1.1) })
    if (p > 0.35 && !scrambled) { scrambled = true; scramble(shortcutEm) }
    if (p < 0.1) scrambled = false
  })

  /* ---------- your library: search, save, colour, blend ---------- */
  const steps = $$('.step')
  const canvasEl = $('.studio__canvas')
  const label = $('.studio__label')
  const labelT = $('.studio__label-t')
  const labelY = $('.studio__label-y')
  const query = $('.win__q')
  const plNew = $('.pl--new')
  const plBlend = $('.pl--blend')
  const pls = $$('.pl')
  const swatches = $$('.swatches i')
  const toggle = $('.toggle')
  const panelLayout = $('.panel-layout')
  const panelMedia = $('.panel-media')
  const winProg = $('.win__track')
  const Q = 'late bloom'
  const COLORS = ['#2a2a2a', '#1ed760', '#ff6437', '#3d2bff'].map((c) => new Color(c))
  const tmp = new Color()
  let lastStep = -1
  const pop = (el: HTMLElement) => { el.classList.remove('is-new'); void el.offsetWidth; el.classList.add('is-new') }
  pinned('.studio', (p) => {
    const idx = clamp(Math.floor(p * 4), 0, 3)
    query.textContent = Q.slice(0, Math.round(clamp((p - 0.02) / 0.16) * Q.length))
    winProg.style.setProperty('--wp', (0.08 + p * 0.85).toFixed(3))
    if (idx !== lastStep) {
      lastStep = idx
      steps.forEach((s, i) => s.classList.toggle('is-active', i === idx))
      canvasEl.classList.toggle('has-title', idx >= 1)
      toggle.classList.toggle('on', idx >= 2)
      plNew.hidden = idx < 1
      plBlend.hidden = idx < 3
      const on = idx >= 3 ? plBlend : idx >= 1 ? plNew : pls[0]
      pls.forEach((pl) => pl.classList.toggle('is-on', pl === on))
      if (idx === 1) pop(plNew)
      if (idx === 3) pop(plBlend)
      panelLayout.textContent = ['Search results', 'Late Bloom', 'Late Bloom', 'You + Maya'][idx]
      panelMedia.textContent = ['28 results', '28 songs · saved', '28 songs', '56 songs · daily'][idx]
      labelT.textContent = idx >= 3 ? 'You + Maya' : 'Late Bloom'
      labelY.textContent = idx >= 3 ? 'Blend · refreshes every day' : 'Playlist · 28 songs · 1 hr 42 min'
    }
    const q = clamp((p - 0.5) / 0.25) * (COLORS.length - 1)
    const i0 = Math.min(COLORS.length - 2, Math.floor(q))
    tmp.copy(COLORS[i0]).lerp(COLORS[i0 + 1], q - i0)
    site.backdropColors[2]?.copy(tmp)
    swatches.forEach((s, i) => s.classList.toggle('on', i === Math.round(q)))
    label.style.setProperty('--lc', 0.2126 * tmp.r + 0.7152 * tmp.g + 0.0722 * tmp.b > 0.4 ? '#050505' : '#ffffff')
  })

  /* ---------- listen together ---------- */
  const msgs = $$('.msg')
  const avatars = $$('.avatars i')
  pinned('.feedback', (p) => {
    msgs.forEach((m) => m.classList.toggle('is-in', p >= parseFloat(m.dataset.at ?? '0')))
    avatars.forEach((a, i) => a.classList.toggle('is-in', p >= [0.04, 0.2, 0.62, 0.06][i]))
  })

  /* ---------- every speaker: device chips + the phone's mini player ---------- */
  const chips = $$('.devices__list span')
  pinned('.devices', (p) => {
    const idx = clamp(Math.floor(p * chips.length), 0, chips.length - 1)
    chips.forEach((c, i) => c.classList.toggle('on', i === idx))
  })
  const mini = $('.phone__mini')
  const paintMini = () => {
    const t = trackInfo(site.track)
    $('.phone__mini-t').textContent = t.title
    $('.phone__mini small').textContent = t.artist
    mini.style.background = `color-mix(in srgb, ${t.color} 42%, #121212)`
    $('.phone__mini i').style.background = t.color
  }
  offs.push(site.subscribe(paintMini))
  paintMini()

  /* ---------- your year: counters and a countdown to #1 ---------- */
  const counters = $$('[data-count]').map((el) => ({ el, to: Number(el.dataset.count) }))
  const frame = $('.publish__frame')
  const rank = $('.frame__rank')
  // the countdown runs over the covers actually on the ring (read when used: on
  // first load this runs before the stage exists)
  const frameN = $('.frame__n')
  const top = () => site.stage?.base ?? 18
  let lastRank = 0
  pinned('.publish', (p) => {
    const e = 1 - Math.pow(1 - clamp((p - 0.05) / 0.45), 3)
    counters.forEach((c) => { c.el.textContent = Math.round(c.to * e).toLocaleString('en-US') })
    frame.style.setProperty('--fp', p.toFixed(3))
    const TOP = top()
    if (frameN.textContent !== String(TOP)) frameN.textContent = String(TOP)
    const r = Math.max(1, TOP - Math.floor(clamp((p - 0.1) / 0.75) * TOP))
    if (r !== lastRank) {
      lastRank = r
      rank.textContent = `#${r}`
      if (r === 1 && !reduced) gsap.fromTo(rank, { scale: 1.6 }, { scale: 1, duration: 0.8, ease: 'back.out(3)' })
    }
  })

  /* ---------- ticker: speed and direction follow the scroll, nudged by the kick ---------- */
  const rows = $$('.ticker__row')
  const tstate = rows.map((row, i) => {
    const track = row.querySelector('.ticker__track')!
    for (let k = 0; k < 3; k++) row.append(track.cloneNode(true))
    return { row, x: 0, dir: i % 2 ? 1 : -1, w: 0 }
  })
  const measure = () => tstate.forEach((s) => { s.w = (s.row.firstElementChild as HTMLElement).offsetWidth })
  measure()
  document.fonts.ready.then(measure)
  window.addEventListener('resize', measure)
  let boost = 0
  let sign = 1
  let visible = false
  ScrollTrigger.create({ trigger: $('.ticker'), start: 'top bottom', end: 'bottom top', onToggle: (st) => { visible = st.isActive } })
  const tickerTick = (_: number, dt: number) => {
    if (!visible) return
    const v = site.lenis.velocity || 0
    if (Math.abs(v) > 0.5) sign = Math.sign(v)
    boost += (Math.min(Math.abs(v) * 0.6, 24) - boost) * 0.1
    const base = (reduced ? 0.15 : 1.1) + engine.beat * 2.2
    tstate.forEach((s) => {
      s.x += s.dir * sign * (base + boost) * (dt / 16.67)
      if (s.w) s.x = ((s.x % s.w) - s.w) % s.w
      s.row.style.transform = `translate3d(${s.x.toFixed(2)}px,0,0)`
    })
  }
  gsap.ticker.add(tickerTick)
  offs.push(() => { gsap.ticker.remove(tickerTick); window.removeEventListener('resize', measure) })

  offs.push(planCards(page))
  return () => offs.forEach((f) => f())
}

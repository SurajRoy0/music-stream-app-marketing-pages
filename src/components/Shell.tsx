import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import gsap from 'gsap'
import { site } from '../site/site'
import { useSite } from '../site/hooks'
import { trackInfo } from '../engine/covers'
import { Mark, Meter, NextIcon, PauseIcon, PlayIcon, PrevIcon, TLink } from './ui'

export const INTERACTIVE = 'a, button, [data-to], .step, input, label, summary, .plan, .faq__q'
const root = document.documentElement
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/* ---------- nav + menu ---------- */
const LINKS = [
  { to: '/', label: 'Listen' },
  { to: '/premium', label: 'Premium' },
  { to: '/artists', label: 'For Artists' },
]

export function Nav() {
  const { playing } = useSite()
  const loc = useLocation()
  const [hidden, setHidden] = useState(false)
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    let last = 0
    const off = site.lenis?.on('scroll', ({ scroll }: { scroll: number }) => {
      if (Math.abs(scroll - last) > 4) setHidden(scroll > last && scroll > 160)
      last = scroll
    })
    return () => off?.()
  }, [])

  useEffect(() => {
    root.classList.toggle('menu-open', menu)
    site.engine.muffle(menu) // the music goes underwater behind the menu
    if (menu) site.lenis.stop()
    else if (site.ready) site.lenis.start()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [menu])
  useEffect(() => setMenu(false), [loc.pathname])

  const cta = loc.pathname === '/artists'
    ? <TLink to="/artists#start" className="btn btn--green magnetic" concept="Welcome aboard."><span>Claim your profile</span></TLink>
    : <TLink to="/premium#plans" className="btn btn--green magnetic"><span>{loc.pathname === '/premium' ? 'See plans' : 'Get Premium'}</span></TLink>

  return (
    <>
      <header className={`nav${hidden && !menu ? ' is-hidden' : ''}`}>
        <TLink to="/" className="nav__logo" label="Spotify concept, home">
          <Mark /><span>Spotify</span><em>Concept</em>
        </TLink>
        <nav className="nav__links" aria-label="Primary">
          {LINKS.map((l) => (
            <TLink key={l.to} to={l.to} current={loc.pathname === l.to}>{l.label}</TLink>
          ))}
        </nav>
        <div className="nav__actions">
          <button className="sound" type="button" aria-pressed={playing} aria-label="Toggle sound (M)" onClick={() => site.togglePlay()}>
            <Meter /><span className="sound__t">{playing ? 'Sound on' : 'Sound off'}</span>
          </button>
          {cta}
          <button className="nav__menu" type="button" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}><i /><i /></button>
        </div>
      </header>
      <div className="menu" aria-hidden={!menu} inert={!menu}>
        {LINKS.map((l, i) => <TLink key={l.to} to={l.to}><sup>0{i + 1}</sup>{l.label}</TLink>)}
        <TLink to="/premium#faq"><sup>04</sup>Questions</TLink>
      </div>
    </>
  )
}

/* ---------- now-playing bar ---------- */
export function Player() {
  const { track, mood, ready } = useSite()
  const art = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const info = trackInfo(track)

  useEffect(() => {
    const c = art.current
    const src = site.sources[track % (site.sources.length || 1)]
    if (!c || !src) return
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.drawImage(src, 0, 0, c.width, c.height)
    gsap.fromTo(c, { scale: 0.7, rotate: -8 }, { scale: 1, rotate: 0, duration: 0.7, ease: 'back.out(2)' })
  }, [track, ready])

  useEffect(() => {
    const tick = () => {
      const d = site.engine.duration
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, site.pos / d).toFixed(4)})`
      if (time.current) time.current.textContent = `${fmt(site.pos % d)} / ${fmt(d)}`
    }
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [])

  return (
    <div className="player" role="region" aria-label="Now playing" style={{ '--tc': info.color } as React.CSSProperties}>
      <canvas className="player__art" width={88} height={88} ref={art} aria-hidden="true" />
      <div className="player__meta" aria-live="polite"><b className="player__t">{info.title}</b><span className="player__a">{mood ? `${mood} · mood mix` : info.artist}</span></div>
      <div className="player__ctrl">
        <button className="player__btn" type="button" aria-label="Previous track" onClick={() => site.playTrack(site.track - 1)}><PrevIcon /></button>
        <button className="player__btn player__play" type="button" aria-label="Play or pause" onClick={() => site.togglePlay()}><PlayIcon /><PauseIcon /></button>
        <button className="player__btn" type="button" aria-label="Next track" onClick={() => site.playTrack(site.track + 1)}><NextIcon /></button>
      </div>
      <div className="player__side"><Meter bars={5} /><span className="player__time" ref={time}>0:00 / 2:56</span></div>
      <div className="player__bar" aria-hidden="true"><i ref={bar} /></div>
    </div>
  )
}

/* ---------- cursor: a dot, and a play label over covers; click a cover to play ---------- */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const t = useRef<HTMLSpanElement>(null)
  const sub = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    // click (or tap) a cover to play it
    const click = (e: MouseEvent) => {
      const stage = site.stage
      if (!stage || (e.target as HTMLElement).closest(INTERACTIVE) || root.classList.contains('menu-open') || !site.ready) return
      if (site.dragState && site.dragState.moved > 5) return
      stage.setPointer(e.clientX, e.clientY)
      const i = stage.pick(true)
      if (i < 0) return
      const idx = stage.poster(i)
      if (site.engine.playing && idx === site.track && !site.mood) return
      if (site.mood) { site.moodLock = true; site.setMood(null) }
      site.playTrack(idx)
      stage.flash(i)
    }
    window.addEventListener('click', click)

    if (site.reduced || !matchMedia('(pointer: fine)').matches) return () => window.removeEventListener('click', click)
    root.classList.add('has-cursor')
    const qx = gsap.quickTo(dot.current, 'x', { duration: 0.18, ease: 'power3.out' })
    const qy = gsap.quickTo(dot.current, 'y', { duration: 0.18, ease: 'power3.out' })
    const tx = gsap.quickTo(tip.current, 'x', { duration: 0.45, ease: 'power3.out' })
    const ty = gsap.quickTo(tip.current, 'y', { duration: 0.45, ease: 'power3.out' })
    let target: HTMLElement | null = null
    let inside = false
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      qx(e.clientX); qy(e.clientY); tx(e.clientX); ty(e.clientY)
      target = e.target as HTMLElement
      inside = true
    }
    const leave = () => { inside = false }
    const down = () => dot.current?.classList.add('is-down')
    const up = () => dot.current?.classList.remove('is-down')
    window.addEventListener('pointermove', move)
    document.addEventListener('pointerleave', leave)
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)

    let lastKey = ''
    const tick = () => {
      const stage = site.stage
      if (!stage || !dot.current || !tip.current) return
      const overUI = !!target?.closest?.(INTERACTIVE)
      const drag = site.dragState
      const dragging = !!drag?.on && drag.moved > 4
      stage.hoverEnabled = !overUI && !dragging && !root.classList.contains('menu-open')
      const card = stage.hovered
      const onCard = !overUI && !dragging && card >= 0
      dot.current.classList.toggle('is-link', overUI)
      dot.current.classList.toggle('is-card', onCard)
      dot.current.classList.toggle('is-drag', dragging)
      dot.current.classList.toggle('is-hidden', !inside)
      tip.current.classList.toggle('is-card', onCard)
      tip.current.classList.toggle('is-drag', dragging)
      const key = dragging ? 'drag' : onCard ? `c${card}|${site.engine.playing}|${site.track}` : ''
      if (key === lastKey) return
      lastKey = key
      if (!key) return
      if (dragging) { t.current!.textContent = site.dragLabel; sub.current!.textContent = ''; return }
      const info = trackInfo(stage.poster(card))
      const isOn = site.engine.playing && stage.poster(card) === site.track && !site.mood
      tip.current.classList.toggle('is-now', isOn)
      t.current!.textContent = isOn ? `Now playing · ${info.title}` : `▶  ${info.title}`
      sub.current!.textContent = isOn ? info.artist : `${info.artist} · click to play`
    }
    gsap.ticker.add(tick)
    return () => {
      window.removeEventListener('click', click)
      window.removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      gsap.ticker.remove(tick)
      root.classList.remove('has-cursor')
    }
  }, [])

  return (
    <>
      <div className="cursor" aria-hidden="true" ref={dot}><div className="cursor__dot" /></div>
      <div className="cursor-tip" aria-hidden="true" ref={tip}><div className="cursor__label"><span className="cursor__t" ref={t}>Play</span><span className="cursor__s" ref={sub} /></div></div>
    </>
  )
}

/* ---------- this is a concept: purchase buttons say so instead of selling ---------- */
export function ConceptToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const click = (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-concept]')
      if (!b) return
      e.preventDefault()
      setMsg(b.dataset.concept || 'Nice choice.')
      clearTimeout(timer)
      timer = setTimeout(() => setMsg(null), 4200)
    }
    document.addEventListener('click', click)
    return () => document.removeEventListener('click', click)
  }, [])
  return (
    <div className={`toast${msg ? ' is-on' : ''}`} role="status">
      <b>{msg}</b>
      <span>This is a design concept, so there's nothing to buy here. The real plans live on spotify.com.</span>
    </div>
  )
}

/* ---------- magnetic buttons (re-scanned on every route) ---------- */
export function useMagnetic(key: string) {
  useEffect(() => {
    if (site.reduced || !matchMedia('(pointer: fine)').matches) return
    const offs: (() => void)[] = []
    document.querySelectorAll<HTMLElement>('.magnetic').forEach((btn) => {
      const qx = gsap.quickTo(btn, 'x', { duration: 0.6, ease: 'power3.out' })
      const qy = gsap.quickTo(btn, 'y', { duration: 0.6, ease: 'power3.out' })
      const move = (e: PointerEvent) => {
        const r = btn.getBoundingClientRect()
        qx((e.clientX - (r.left + r.width / 2)) * 0.28)
        qy((e.clientY - (r.top + r.height / 2)) * 0.38)
      }
      const leave = () => { qx(0); qy(0) }
      btn.addEventListener('pointermove', move)
      btn.addEventListener('pointerleave', leave)
      offs.push(() => { btn.removeEventListener('pointermove', move); btn.removeEventListener('pointerleave', leave) })
    })
    return () => offs.forEach((f) => f())
  }, [key])
}

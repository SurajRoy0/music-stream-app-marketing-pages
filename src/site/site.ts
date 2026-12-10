import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import type { Color } from 'three'
import { Engine } from '../engine/audio'
import { Stage, type Blend, type StageCtx } from '../engine/stage'
import { Director, type KeyframeDef } from '../engine/director'
import { makePosters, trackInfo, POSTER_ASPECT } from '../engine/covers'
import { VideoLayer, loadMedia } from '../engine/media'
import { clamp, reducedMotion, isSmall, store, sectionY } from '../engine/util'

gsap.registerPlugin(ScrollTrigger)

export interface PageSpec {
  keyframes: KeyframeDef[]
  backdrops?: [selector: string, color: string, order?: number][]
  anchors?: Record<string, number>
}
export interface DragState { on: boolean; x: number; vel: number; moved: number; frameDx: number }
export interface Snapshot { playing: boolean; track: number; mood: string | null; ready: boolean }

const idle = (out: Float32Array, t: number) => {
  for (let i = 0; i < 8; i++) out[i] = clamp(0.34 + 0.22 * Math.sin(t * 1.3 + i * 0.9) + 0.14 * Math.sin(t * 2.9 + i * 2.1) - i * 0.015)
  return out
}

/* ================================================================== *
 * One controller for the whole app. React renders the pages; this owns
 * the things that must survive a route change: smooth scroll, the music,
 * the WebGL covers and the footage layer.
 * ================================================================== */
class Site {
  reduced = reducedMotion()
  small = isSmall()
  lenis!: Lenis
  engine = new Engine()
  video = new VideoLayer()
  stage: Stage | null = null
  director: Director | null = null
  sources: HTMLCanvasElement[] = []
  backdropColors: (Color | null)[] = []
  ctx: StageCtx = { t: 0, scroll: 0, spin: 0, mx: 0, my: 0, A: 1, B: 1, D: 10, aspect: 1, r: [], bands: new Float32Array(8), vel: 0, beat: 0, playing: false }
  track = Number(store.get('sp_track')) || 0
  pos = 0
  mood: string | null = null
  moodLock = false
  dragState: DragState | null = null
  dragLabel = '← Spin →'
  anchorP: Record<string, number> = {}
  ready = false
  listenTotal = Number(store.get('sp_listen')) || 0
  meters = new Set<HTMLElement>()

  private listeners = new Set<() => void>()
  private snap: Snapshot = { playing: false, track: this.track, mood: null, ready: false }
  private readyFns: (() => void)[] = []
  private mouse = { x: 0, y: 0 }
  private lastBlend: Blend | null = null
  private frozen = false
  private pages = 0
  private pageRoot: HTMLElement | null = null
  private pageSpec: PageSpec | null = null
  private idleBands = new Float32Array(8)
  private started = false
  private atmosLast = ''

  init() {
    if (this.started) return
    this.started = true
    history.scrollRestoration = 'manual'
    this.lenis = new Lenis({ lerp: this.reduced ? 1 : 0.095, smoothWheel: !this.reduced, wheelMultiplier: 0.9 })
    this.lenis.stop()
    this.lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((time) => this.lenis.raf(time * 1000))
    gsap.ticker.lagSmoothing(0)
    this.engine.setTrack(trackInfo(this.track))
    this.engine.on(() => this.emit())
    ScrollTrigger.addEventListener('refresh', () => this.director?.measure())

    window.addEventListener('pointermove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1
      this.mouse.y = -((e.clientY / window.innerHeight) * 2 - 1)
      this.stage?.setPointer(e.clientX, e.clientY)
    })
    let rt: ReturnType<typeof setTimeout>
    window.addEventListener('resize', () => {
      this.stage?.resize()
      clearTimeout(rt)
      rt = setTimeout(() => ScrollTrigger.refresh(), 150)
    })
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement).closest?.('input, textarea')) return
      if (e.key === 'm' || e.key === 'M') this.togglePlay()
    })
    gsap.ticker.add((_, deltaMs) => this.frame(deltaMs))
  }

  /* ---------------- React bridge ---------------- */
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  getSnapshot = () => this.snap
  private emit() {
    this.snap = { playing: this.engine.playing, track: this.track, mood: this.mood, ready: this.ready }
    this.listeners.forEach((f) => f())
  }
  onReady(fn: () => void) { if (this.ready) fn(); else this.readyFns.push(fn) }

  /* ---------------- boot: covers, stage, footage ---------------- */
  async boot(canvas: HTMLCanvasElement, layer: HTMLElement, onProgress: (p: number) => void) {
    await this.video.init(layer, { off: this.reduced })
    const media = await loadMedia()
    this.sources = await makePosters(24, onProgress, { photos: media.covers })
    // the full set, then seven sets of five for A day in sound (one per hour),
    // starting with the covers the full set doesn't use
    const base = this.small ? 16 : 18
    const P = this.sources.length
    const posters = [...Array.from({ length: base }, (_, i) => i % P), ...Array.from({ length: 35 }, (_, i) => (18 + i) % P)]
    this.stage = new Stage(canvas, this.sources, { posters, base, reduced: this.reduced, cardAspect: POSTER_ASPECT })
    this.stage.enableDisc()
    if (this.pageSpec) this.applyPage()
  }

  // called by the loader once the visitor is in
  reveal() {
    this.ready = true
    this.lenis.start()
    document.documentElement.classList.remove('is-loading')
    document.documentElement.classList.add('is-ready')
    if (this.stage) gsap.to(this.stage, { intro: 1, duration: 2.4, ease: 'power2.out' })
    this.readyFns.splice(0).forEach((f) => f())
    this.emit()
  }

  /* ---------------- pages ---------------- */
  setPage(root: HTMLElement, spec: PageSpec) {
    this.pageRoot = root
    this.pageSpec = spec
    this.anchorP = spec.anchors ?? {}
    if (this.stage) this.applyPage()
  }

  private applyPage() {
    const stage = this.stage!
    const root = this.pageRoot!
    const spec = this.pageSpec!
    stage.clearBackdrops()
    this.backdropColors = (spec.backdrops ?? []).map(([sel, color, order]) => {
      const el = root.querySelector(sel)
      return el ? stage.addBackdrop(el, color, order) : null
    })
    this.director = new Director(spec.keyframes, root)
    this.director.measure()
    // every page after the first: the covers stream from wherever they are
    if (this.pages++ > 0) stage.beginMorph(2.2)
    this.frozen = false
  }

  clearPage(root: HTMLElement) {
    if (this.pageRoot !== root) return
    this.pageRoot = null
    this.pageSpec = null
    this.director = null
  }

  // route change: content out, covers hold, swap the page, covers stream on
  private going = false
  async go(navigate: (to: string) => void, to: string) {
    if (this.going) return
    this.going = true
    const page = document.querySelector('.page')
    this.engine.muffle(true)
    if (page && !this.reduced) {
      await gsap.to(page, { opacity: 0, y: -24, filter: 'blur(10px)', duration: 0.5, ease: 'power2.in' })
    }
    this.frozen = true
    this.lenis.scrollTo(0, { immediate: true, force: true })
    navigate(to)
    setTimeout(() => this.engine.muffle(false), 350)
    this.going = false
  }

  scrollToSection(sel: string) {
    const el = this.pageRoot?.querySelector(sel) ?? document.querySelector(sel)
    if (!el) return
    const p = this.anchorP[sel] ?? 0
    const y = el.hasAttribute('data-sticky') ? sectionY(el, p) : el.getBoundingClientRect().top + window.scrollY
    this.lenis.scrollTo(y, { duration: 2.2, easing: (t: number) => 1 - Math.pow(1 - t, 4) })
  }

  /* ---------------- music ---------------- */
  playTrack(idx: number) {
    const P = this.sources.length || 24
    idx = ((idx % P) + P) % P
    this.track = idx
    this.pos = 0
    store.set('sp_track', idx)
    store.set('sp_sound', 'on')
    const info = trackInfo(idx)
    this.engine.setTrack(info)
    if (!this.engine.playing) this.engine.play()
    this.setAtmos(info.color)
    this.emit()
  }
  togglePlay() {
    if (this.engine.playing) { this.engine.pause(); store.set('sp_sound', 'off') } else this.playTrack(this.track)
  }
  // a section can take over the groove; null hands it back
  setMood(key: string | null, label?: string) {
    this.mood = key ? label ?? key : null
    this.engine.setOverride(key)
    this.emit()
  }

  setAtmos(c?: string) {
    if (!c || c === this.atmosLast) return
    this.atmosLast = c
    document.documentElement.style.setProperty('--atmos', c)
  }

  /* ---------------- every frame ---------------- */
  private frame(deltaMs: number) {
    const dt = Math.min(deltaMs / 1000, 1 / 20)
    const { engine, ctx } = this
    engine.update(dt)
    const speed = this.reduced ? 0.15 : 1
    ctx.t += dt * speed
    // shapes move with the (smoothed) scroll position itself
    if (!this.frozen) ctx.scroll = window.scrollY / window.innerHeight
    ctx.vel = this.reduced ? 0 : this.lenis?.velocity || 0
    ctx.mx += (this.mouse.x - ctx.mx) * 0.05
    ctx.my += (this.mouse.y - ctx.my) * 0.05
    ctx.playing = engine.playing
    ctx.beat = this.reduced ? 0 : engine.beat
    if (engine.playing) ctx.bands.set(engine.bands)
    else {
      idle(this.idleBands, ctx.t)
      for (let i = 0; i < 8; i++) ctx.bands[i] += (this.idleBands[i] - ctx.bands[i]) * 0.08
    }

    if (this.stage) {
      const blend = !this.frozen && this.director ? this.director.at(window.scrollY) : this.lastBlend
      if (blend) {
        this.lastBlend = blend
        this.stage.update(dt, blend, ctx)
      }
    }

    // the player clock; tracks run their length then hand over, like an album
    if (engine.playing) {
      this.pos += dt
      this.listenTotal += dt
      if (this.pos >= engine.duration && !this.mood) this.playTrack(this.track + 1)
      if (Math.floor(this.listenTotal) % 5 === 0) store.set('sp_listen', this.listenTotal.toFixed(1))
    }

    // every little level meter follows the analyser
    if (engine.playing || engine.level > 0.01) {
      this.meters.forEach((m) => {
        const bars = m.children
        for (let i = 0; i < bars.length; i++) {
          const v = engine.bands[(i * 2 + 1) % 8]
          ;(bars[i] as HTMLElement).style.transform = `scaleY(${(0.18 + v * 0.95).toFixed(3)})`
        }
      })
    }
  }
}

export const site = new Site()

import { ScrollTrigger } from 'gsap/ScrollTrigger'

export interface Media { videos: string[]; covers: string[] }

// a portrait (9:16) clip filling a landscape screen keeps only a third of its
// height: frame it high so faces stay in shot instead of torsos
function framePortrait(v: HTMLVideoElement) {
  v.addEventListener('loadedmetadata', () => {
    if (v.videoHeight > v.videoWidth) v.style.objectPosition = '50% 22%'
  }, { once: true })
}

// public/media.json lists the media that actually exists, so nothing missing is
// ever requested: { "videos": ["party", …], "covers": ["01.jpg", …] }
let mediaPromise: Promise<Media> | undefined
export function loadMedia(): Promise<Media> {
  mediaPromise ??= fetch('/media.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((m: Partial<Media>) => ({ videos: m.videos || [], covers: m.covers || [] }))
  return mediaPromise
}

/* ------------------------------------------------------------------ *
 * Cinematic layer: full-bleed footage between the colour wash and the
 * WebGL covers, so the covers float over it. One clip at a time.
 * ------------------------------------------------------------------ */
export class VideoLayer {
  private layer: HTMLElement | null = null
  private allowed: string[] = []
  private clips: Record<string, HTMLVideoElement> = {}
  private current: HTMLVideoElement | null = null
  // the first page mounts (and its hero asks for footage) before the media list
  // has loaded: hold those requests and replay them, in order, once it has
  private ready = false
  private queued: (() => void)[] = []

  async init(layer: HTMLElement, { off }: { off: boolean }) {
    this.layer = layer
    const { videos } = await loadMedia()
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    this.allowed = off || saveData ? [] : videos
    this.ready = true
    this.queued.splice(0).forEach((fn) => fn())
  }

  private whenReady(fn: () => void) {
    if (this.ready) fn()
    else this.queued.push(fn)
  }

  has(key: string) { return this.allowed.includes(key) }

  private clip(key: string) {
    if (!this.layer || !this.has(key)) return null
    if (this.clips[key]) return this.clips[key]
    const v = document.createElement('video')
    v.muted = true
    v.loop = true
    v.playsInline = true
    v.preload = 'auto'
    framePortrait(v)
    v.src = `/video/${key}.mp4`
    v.addEventListener('error', () => { v.dataset.failed = '1'; v.classList.remove('is-on') })
    this.layer.append(v)
    return (this.clips[key] = v)
  }

  prep(key: string) { this.whenReady(() => this.clip(key)) }

  show(key: string | null, { duo = false } = {}) {
    if (!this.ready) { this.whenReady(() => this.show(key, { duo })); return }
    const next = key ? this.clip(key) : null
    if (next === this.current && (!next || next.classList.contains('is-duo') === duo)) return
    if (this.current) {
      const old = this.current
      old.classList.remove('is-on')
      setTimeout(() => { if (!old.classList.contains('is-on')) old.pause() }, 1300)
    }
    this.current = next
    this.layer?.classList.toggle('is-on', !!next && !duo)
    this.layer?.classList.toggle('is-duo', !!next && duo)
    if (!next || next.dataset.failed) return
    next.classList.toggle('is-duo', duo)
    next.play().catch(() => {})
    next.classList.add('is-on')
  }

  // sections ask declaratively with data-video="key"; inline clips use <video data-key>.
  // Call inside the page's gsap.context so its triggers are reverted with the page.
  bind(root: HTMLElement) {
    root.querySelectorAll<HTMLElement>('[data-video]').forEach((sec) => {
      const key = sec.dataset.video!
      const isMine = () => this.current === this.clips[key]
      ScrollTrigger.create({
        trigger: sec, start: 'top 60%', end: 'bottom 40%',
        onEnter: () => this.show(key), onEnterBack: () => this.show(key),
        onLeave: () => { if (isMine()) this.show(null) }, onLeaveBack: () => { if (isMine()) this.show(null) },
      })
      ScrollTrigger.create({ trigger: sec, start: 'top 250%', once: true, onEnter: () => this.prep(key) })
    })
    root.querySelectorAll<HTMLVideoElement>('video[data-key]').forEach((v) => {
      const key = v.dataset.key!
      const box = v.parentElement!
      v.muted = true
      v.loop = true
      v.playsInline = true
      framePortrait(v)
      // checked once the media list has loaded, never before: on the first page
      // it is still loading when this runs, and every clip would read as missing
      const usable = () => {
        if (this.has(key)) return true
        box.classList.add('no-video')
        v.style.display = 'none'
        return false
      }
      const sec = v.closest('section')!
      ScrollTrigger.create({ trigger: sec, start: 'top 250%', once: true, onEnter: () => this.whenReady(() => { if (usable() && !v.src) v.src = `/video/${key}.mp4` }) })
      ScrollTrigger.create({ trigger: sec, start: 'top bottom', end: 'bottom top', onToggle: (st) => this.whenReady(() => { if (!usable()) return; if (st.isActive) v.play().catch(() => {}); else v.pause() }) })
      v.addEventListener('error', () => box.classList.add('no-video'))
    })
  }
}

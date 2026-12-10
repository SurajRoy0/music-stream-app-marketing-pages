import { Euler, Quaternion, Vector3 } from 'three'

// Every formation places card i (of n) in "local units": the target rect's
// fitted unit, where the rect spans x ∈ [-A, A], y ∈ [-B, B].
// Card scale `s` is the card's height; its width is s * aspect.
//
// Two rules keep the motion clean:
//  · every formation uses every card: spare cards stack behind or fly off-frame,
//    they never fade, so nothing pops between sections;
//  · index order means something: card 0 is the start of the shape, so the stage
//    can stream cards from one shape to the next in sequence;
//  · shapes move with the scroll position (c.scroll), not with time, so nothing
//    assembles or slides by itself and scrolling back reverses everything.

export interface Rand { a: number; b: number; c: number; d: number; e: number; f: number }
export interface FormCtx {
  t: number // seconds, only for tiny ambient float
  scroll: number // page scroll in viewport heights: drives every shape's motion
  spin: number
  A: number
  B: number
  D: number
  aspect: number
  mx: number
  my: number
  r: Rand[]
  bands: Float32Array
}
// cx / cy: how the card curves to sit on its shape, in card heights (+ = bulging
// toward its face): 0 = flat, s/R = wrapped around a cylinder of radius R
// j: how much the card may wobble on its own (1 = free; stacks keep it low so
// neighbouring cards a hair apart can never bend through each other)
// park: the card is waiting off-screen (it is not part of this shape)
export interface CardState { p: Vector3; q: Quaternion; s: number; o: number; mix: number; cx: number; cy: number; j: number; park: boolean }
export type Formation = (out: CardState, i: number, n: number, c: FormCtx) => CardState

const TAU = Math.PI * 2
const _e = new Euler()
const _q = new Quaternion()
const _c = new Vector3()

export const makeState = (): CardState => ({ p: new Vector3(), q: new Quaternion(), s: 1, o: 1, mix: 0, cx: 0, cy: 0, j: 1, park: false })

const mod = (a: number, n: number) => ((a % n) + n) % n
// free-floating shapes (cloud, wreath) were sized for 28 cards: with fewer, each
// card grows so the shape covers the same area
const grow = (n: number) => Math.min(1.9, Math.sqrt(28 / Math.max(5, n)))

function set(out: CardState, x: number, y: number, z: number, rx: number, ry: number, rz: number, s: number, o = 1, mix = 0, order: 'XYZ' | 'ZYX' = 'XYZ') {
  out.p.set(x, y, z)
  _e.set(rx, ry, rz, order)
  out.q.setFromEuler(_e)
  out.s = s
  out.o = o
  out.mix = mix
  out.cx = 0
  out.cy = 0
  out.j = 1
  return out
}

// rotate an already-set state as a group (position + orientation)
function groupRotate(out: CardState, rx: number, ry: number, rz: number, order: 'XYZ' | 'ZYX' = 'XYZ') {
  _e.set(rx, ry, rz, order)
  _q.setFromEuler(_e)
  out.p.applyQuaternion(_q)
  out.q.premultiply(_q)
  return out
}

/* ------------------------------------------------------------------ *
 * Rings that fit
 * Cards stand on a cylinder (around Y) tilted about X. Card width follows
 * from the circumference so every gap matches; the radius is the largest one
 * whose perspective projection still fits inside limX × limY.
 * ------------------------------------------------------------------ */
interface Fit { R: number; h: number; pitch: number }
const fitCache = new Map<string, Fit>()

function ringExtent(R: number, per: number, tiers: number, tilt: number, D: number, gap: number, aspect: number) {
  const w = ((TAU * R) / per) * (1 - gap)
  const h = w / aspect
  const pitch = h + w * gap * 1.4
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  let mx = 0
  let my = 0
  for (let k = 0; k < tiers; k++) {
    const yOff = (k - (tiers - 1) / 2) * pitch
    for (let j = 0; j < 24; j++) {
      const a = (j / 24) * TAU
      const sa = Math.sin(a)
      const ca = Math.cos(a)
      for (let cx = -1; cx <= 1; cx += 2) {
        for (let cy = -1; cy <= 1; cy += 2) {
          const lx = sa * R + (ca * (cx * w)) / 2
          const ly = yOff + (cy * h) / 2
          const lz = ca * R - (sa * (cx * w)) / 2
          const y = ly * ct - lz * st
          const z = ly * st + lz * ct
          const f = D / Math.max(0.2, D - z)
          mx = Math.max(mx, Math.abs(lx * f))
          my = Math.max(my, Math.abs(y * f))
        }
      }
    }
  }
  return { mx, my, w, h, pitch }
}

function ringFit(per: number, tiers: number, tilt: number, D: number, limX: number, limY: number, gap: number, aspect: number): Fit {
  const key = `${per}|${tiers}|${tilt.toFixed(3)}|${D.toFixed(2)}|${limX.toFixed(2)}|${limY.toFixed(2)}|${gap}|${aspect.toFixed(3)}`
  const hit = fitCache.get(key)
  if (hit) return hit
  let lo = 0.05
  let hi = Math.min(D * 0.8, 6)
  for (let it = 0; it < 22; it++) {
    const R = (lo + hi) / 2
    const e = ringExtent(R, per, tiers, tilt, D, gap, aspect)
    if (e.mx <= limX && e.my <= limY) lo = R
    else hi = R
  }
  const e = ringExtent(lo, per, tiers, tilt, D, gap, aspect)
  const f = { R: lo, h: e.h, pitch: e.pitch }
  if (fitCache.size > 400) fitCache.clear()
  fitCache.set(key, f)
  return f
}

function ringAt(out: CardState, a: number, R: number, tilt: number, s: number, yOff = 0) {
  const x = Math.sin(a) * R
  const z = Math.cos(a) * R
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  out.p.set(x, yOff * ct - z * st, yOff * st + z * ct)
  _e.set(tilt, a, 0, 'XYZ')
  out.q.setFromEuler(_e)
  out.s = s
  out.o = 1
  out.mix = 0
  out.cx = s / R
  out.cy = 0
  out.j = 1
  return out
}

interface RingOpts { tilt: number; tiers?: number; limX: number; limY: number; gap?: number; speed?: number; counter?: boolean; y?: number; hang?: boolean }
// with only a few panels, gaps shrink so the bent panels close into one cylinder
const ringGap = (gap: number, per: number) => (per <= 8 ? Math.min(gap, 0.035) : gap)
function ring(out: CardState, i: number, n: number, c: FormCtx, { tilt, tiers = 1, limX, limY, gap = 0.1, speed = 0.1, counter = false, y = 0, hang = false }: RingOpts) {
  const per = Math.ceil(n / tiers)
  const tier = Math.floor(i / per)
  const j = i % per
  const f = ringFit(per, tiers, tilt, c.D, limX, limY, ringGap(gap, per), c.aspect)
  const dir = counter && tier % 2 ? -1 : 1
  const a = ((j + tier * 0.5) / per) * TAU + (c.scroll * speed * 2.4 + c.spin) * dir
  const yOff = (tier - (tiers - 1) / 2) * f.pitch - (hang ? f.h * 0.5 : 0)
  ringAt(out, a, f.R, tilt, f.h, yOff)
  out.p.y += y
  return out
}

/* ------------------------------------------------------------------ */

// a hand of cards: all of them, packed tighter as the fan closes
function fan(out: CardState, i: number, n: number, c: FormCtx, open: number) {
  const k = i / (n - 1) - 0.5
  const ang = k * 1.2 * open
  const s = Math.min(0.95, c.B * 0.9, (c.A * 0.55) / c.aspect)
  const L = s * 1.05
  const x = Math.sin(ang) * L
  const y = -L + Math.cos(ang) * L - s * 0.04
  set(out, x, y, i * 0.024 * s, 0, 0, -ang, s)
  out.j = 0.06
  return out
}

function carousel(out: CardState, i: number, n: number, c: FormCtx, mix: number) {
  const pitch = 0.86
  const slot = mod(i - c.scroll * 1.6 - c.spin * 2, n)
  const d = slot - n / 2
  const x = d * pitch
  const g = Math.exp(-d * d * 0.9)
  const z = -Math.min(Math.abs(d), 3) * 0.1 + g * 0.12
  const ry = -Math.max(-1, Math.min(1, d)) * 0.22
  return set(out, x, 0, z, 0, ry, 0, 0.92 + 0.2 * g, 1, mix)
}

// co-prime stride so neighbouring indices land in far-apart cells
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
const scatter = (i: number, n: number) => {
  let k = 11
  while (gcd(k, n) !== 1) k++
  return (i * k) % n
}

export const FORMS: Record<string, Formation> = {
  // loose orbiting cloud (hero): even sphere, depth kept shallow
  cloud(out, i, n, c) {
    const r = c.r[i]
    const k = (i + 0.5) / n
    const phi = Math.acos(1 - 2 * k)
    const th = i * 2.39996 + c.scroll * 0.5 + c.spin * 0.35
    let x = Math.sin(phi) * Math.cos(th)
    let y = Math.cos(phi)
    let z = Math.sin(phi) * Math.sin(th)
    const ex = Math.min(c.A * 0.9, 2.3)
    const ey = c.B * 0.9
    x *= ex * (0.86 + r.a * 0.22)
    y = y * ey * 0.82 * (0.86 + r.b * 0.2) + c.B * 0.1
    z = z * 1.15 + (r.c - 0.5) * 0.4
    const par = (z + 2.2) * 0.07
    x += c.mx * par
    y += c.my * par + Math.sin(c.t * 0.5 + r.d * TAU) * 0.02
    const tt = c.scroll * 1.2
    set(
      out, x, y, z,
      (r.a - 0.5) * 0.9 + Math.sin(tt + r.e * TAU) * 0.3 - c.my * 0.15,
      (r.b - 0.5) * 1.1 + Math.cos(tt * 1.2 + r.f * TAU) * 0.35 + c.mx * 0.25,
      (r.c - 0.5) * 0.6,
      Math.min(0.34, c.B * 0.3) * (0.9 + r.d * 0.2) * (c.A < c.B ? 1.7 : 1) * grow(n),
    )
    out.cx = (r.c - 0.5) * 0.9
    out.cy = (r.d - 0.5) * 0.6
    return out
  },

  ring(out, i, n, c) {
    return ring(out, i, n, c, { tilt: 0.34 + c.my * 0.04, limX: c.A * 0.9, limY: c.B * 0.62, gap: 0.1, speed: 0.1, y: c.B * 0.06 })
  },

  // covers standing around a spinning record (the record is drawn by the stage)
  vinyl(out, i, n, c) {
    return ring(out, i, n, c, vinylOpts(c))
  },

  // equaliser: columns of covers light up with the music's frequency bands
  eq(out, i, n, c) {
    const rows = n < 12 ? 1 : 4
    const cols = Math.ceil(n / rows)
    const col = i % cols
    const row = Math.floor(i / cols)
    const g = 0.06
    const s = Math.min((c.A * 1.86) / cols - g, (c.B * 1.8) / rows - g)
    const w = s * c.aspect
    const x = (col - (cols - 1) / 2) * (w + g)
    const y = (row - (rows - 1) / 2) * (s + g)
    const lv = c.bands[Math.round((col / Math.max(1, cols - 1)) * 7)]
    const lit = rows === 1 ? Math.min(1, Math.max(0, lv * 1.4 + 0.05)) : Math.min(1, Math.max(0, lv * rows * 1.25 - row + 0.35))
    set(out, x, y, (lit - 1) * 0.35, 0, 0, 0, s * (0.84 + 0.16 * lit), 0.22 + 0.78 * lit)
    out.j = 0.25
    return groupRotate(out, 0.12, -0.18, 0)
  },

  // a deck: the top card flies off-frame, the rest slide up; nothing fades
  deck(out, i, n, c) {
    const r = c.r[i]
    const m = Math.min(n, 9)
    const s = Math.min(c.B * 1.22, (c.A * 1.3) / c.aspect)
    const ord = mod(i - c.scroll * 1.8 - c.spin * 2, n)
    const f = Math.min(1, Math.max(0, 1 - ord)) // 1 → leaving the top
    const depth = Math.min(ord, m)
    const x = (r.a - 0.5) * 0.05 * s + f * f * (c.A * 2.4 + s)
    const y = depth * s * 0.035 + f * s * 0.12
    const z = -depth * 0.07 * s - Math.max(0, ord - m) * 0.004 + f * 0.3
    const rz = (r.b - 0.5) * 0.07 - f * 0.7
    set(out, x, y, z, -0.05, 0.16 - f * 0.4, rz, s * (1 - depth * 0.012))
    out.cy = f * 1.4
    out.j = 0.06 + 0.94 * f
    return out
  },

  // tilted band of rows sliding sideways across the top
  wall(out, i, n, c) {
    if (n < 12) {
      // a curved band, seen slightly from below: each panel bends to the band, so
      // the five read as one continuous surface; it turns with the scroll
      const g = 0.05
      const s = Math.min(c.B * 0.78, (c.A * 2.2 - g * (n - 1)) / (n * c.aspect))
      const w = s * c.aspect
      const Rw = Math.max(c.A * 1.25, 2.2)
      const step = (w + g) / Rw
      const a = (i - (n - 1) / 2) * step + Math.sin(c.scroll * 0.6 + c.spin * 0.5) * step * 0.45
      set(out, Math.sin(a) * Rw, 0, (Math.cos(a) - 1) * Rw, 0, a, 0, s)
      out.cx = s / Rw
      out.j = 0.5
      groupRotate(out, 0.12, 0, -0.04)
      out.p.y += c.B * 0.38
      return out
    }
    // two rows of bigger covers when there are fewer cards: the band stays
    // above the headline instead of hanging down over it
    const rows = n >= 24 ? 3 : 2
    const cols = Math.ceil(n / rows)
    const row = Math.floor(i / cols)
    const col = i % cols
    const s = 0.62
    const gap = 0.09
    const sp = s * c.aspect + gap
    const W = Math.max(cols * sp, c.A * 2 + sp * 1.5)
    const x = mod(col * sp + row * sp * 0.5 + c.scroll * 0.35 + c.spin * 0.5, W) - W / 2
    const y = ((rows - 1) / 2 - row) * (s + gap)
    const Rw = 4.8
    const ang = x / Rw
    set(out, Math.sin(ang) * Rw, y, (Math.cos(ang) - 1) * Rw, 0, ang, 0, s)
    out.cx = s / Rw
    groupRotate(out, -0.95, 0, 0.1, 'ZYX')
    out.p.y += c.B * 0.5
    out.p.z -= 0.4
    return out
  },

  // ---- the seven moods ----
  orbit(out, i, n, c) {
    return ring(out, i, n, c, { tilt: 0.22, tiers: n >= 24 && c.A > 1.1 ? 2 : 1, limX: c.A * 0.86, limY: c.B * 0.74, gap: 0.14, speed: 0.16, counter: true })
  },
  halo(out, i, n, c) {
    return ring(out, i, n, c, { tilt: 1.02, limX: c.A * 0.94, limY: c.B * 0.86, gap: 0.12, speed: 0.14 })
  },
  // a tilted lattice with a wave through it
  grid(out, i, n, c) {
    const rows = n < 8 ? (c.A < c.B ? 2 : 1) : c.A < c.B ? 5 : 4
    const cols = Math.ceil(n / rows)
    const col = i % cols
    const row = Math.floor(i / cols)
    const g = 0.07
    const s = Math.min(((c.A * 1.7) / cols - g) / c.aspect, (c.B * 1.5) / rows - g)
    const w = s * c.aspect
    const lastRow = n - (rows - 1) * cols
    const rowCols = row === rows - 1 ? lastRow : cols
    const x = (col - (rowCols - 1) / 2) * (w + g)
    const y = ((rows - 1) / 2 - row) * (s + g)
    const ph = col * 0.7 + row * 0.5 + c.scroll * 3
    set(out, x, y, Math.sin(ph) * 0.06, 0, 0, 0, s)
    out.cx = -Math.sin(ph) * 0.22
    return groupRotate(out, 0.2, -0.5, 0)
  },
  // two reels turning on their side
  spool(out, i, n, c) {
    // few cards: one reel, its panels nearly touching so it reads as one drum
    const reels = n < 10 ? 1 : 2
    const per = Math.ceil(n / reels)
    const colI = reels === 1 ? 0 : i < per ? 0 : 1
    const j = i % per
    const gap = reels === 1 ? 0.035 : 0.12
    const s = Math.min((c.B * 1.5 * Math.PI) / (per * (1 + gap)), (c.A * (reels === 1 ? 0.95 : 0.56)) / c.aspect)
    const R = (per * s * (1 + gap)) / TAU
    const w = s * c.aspect
    const a = (j / per) * TAU + (c.scroll * 0.9 + c.spin) * (colI ? -1 : 1) + colI * (Math.PI / per)
    const x = reels === 1 ? 0 : (colI ? 1 : -1) * (w / 2 + w * 0.24)
    set(out, x, Math.sin(a) * R, Math.cos(a) * R, -a, 0, 0, s)
    out.cy = s / R
    return groupRotate(out, 0, -0.26, 0)
  },
  // jittered grid: everything floats at its own depth but nothing piles up
  drift(out, i, n, c) {
    const r = c.r[i]
    const cols = Math.max(3, Math.round(Math.sqrt((n * c.A) / c.B)))
    const rows = Math.ceil(n / cols)
    const cell = scatter(i, n)
    const cx = cell % cols
    const cy = Math.floor(cell / cols)
    const cw = (c.A * 1.8) / cols
    const ch = (c.B * 1.7) / rows
    const x = (cx - (cols - 1) / 2) * cw + (r.a - 0.5) * cw * 0.1 + Math.sin(c.scroll * 1.4 + r.c * TAU) * 0.05
    const y = ((rows - 1) / 2 - cy) * ch + (r.b - 0.5) * ch * 0.1 + Math.cos(c.scroll * 1.7 + r.d * TAU) * 0.04
    const z = (r.c - 0.5) * 0.9
    const s = Math.min(ch * 0.8, (cw * 0.8) / c.aspect)
    set(out, x, y, z, (r.d - 0.5) * 0.25, (r.e - 0.5) * 0.4, (r.f - 0.5) * 0.12, s)
    out.cx = (r.e - 0.5) * 0.6
    return out
  },
  // an accordion of thick panels: each panel is a short stack of covers
  unfold(out, i, n, c) {
    const m = Math.min(5, n)
    const panel = i % m
    const layer = Math.floor(i / m)
    const open = 0.5 + 0.5 * Math.sin(c.scroll * 1.6)
    const th = 0.72 - open * 0.36
    const w = Math.min((c.A * 1.86) / (m * Math.cos(0.36)), c.B * 1.15 * c.aspect)
    const s = w / c.aspect
    const step = w * Math.cos(th) * 1.01
    const x = (panel - (m - 1) / 2) * step
    const ry = panel % 2 ? -th : th
    set(out, x, 0, -layer * s * 0.04, 0, ry, 0, s * (1 - layer * 0.015))
    out.j = 0.08
    return groupRotate(out, 0.14, -0.32, 0)
  },
  // a trail winding away into the distance
  wake(out, i, n, c) {
    const u = i / n
    const t = c.scroll * 0.8 + c.spin
    // in a short, wide frame (the session panel) the trail fills its height
    const k = Math.min(1.2, c.B * (c.A > c.B * 2 ? 0.95 : 0.7), c.A * 0.6)
    const z = (0.7 - u * 5.2) * k
    const x = Math.sin(u * 5.2 + t) * 1.05 * k
    const y = Math.cos(u * 3.4 + t * 0.8) * 0.38 * k - 0.15 * k * (1 - u)
    set(out, x, y, z, 0.08, Math.cos(u * 5.2 + t) * 0.32, Math.sin(u * 4 + t) * 0.14, 0.88 * k, 1 - u * 0.3)
    out.cx = Math.sin(u * 5.2 + t) * 0.22
    out.j = 0.35
    return out
  },

  // ---- section-specific ----
  export(out, i, n, c) {
    return ring(out, i, n, c, { tilt: 0.5, limX: c.A * 0.82, limY: c.B * 0.7, gap: 0.12, speed: 0.18 })
  },
  fanClosed(out, i, n, c) { return fan(out, i, n, c, 0.06) },
  fanOpen(out, i, n, c) { return fan(out, i, n, c, 1) },
  carouselA(out, i, n, c) { return carousel(out, i, n, c, 0) },
  carouselB(out, i, n, c) { return carousel(out, i, n, c, 1) },

  // full-bleed staggered columns, equal gaps both ways; every card is in the loop
  fullgrid(out, i, n, c) {
    if (n < 10) {
      const portrait = c.A < c.B
      const g = 0.06
      if (portrait) {
        // phones: a column, big, gliding up with the scroll
        const s = c.A * 1.7 / c.aspect
        const step = s + g
        const Hh = Math.max(n * step, 2 * c.B + step)
        const y = mod(i * step + c.scroll * 0.5 + c.spin * 0.6, Hh) - Hh / 2
        return set(out, (i % 2 ? 1 : -1) * c.A * 0.06, y, 0, 0, 0, 0, s)
      }
      const w = (c.A * 2 - g * (n + 1)) / n
      const s = Math.min(w / c.aspect, c.B * 1.3)
      const x = (i - (n - 1) / 2) * (s * c.aspect + g)
      const y = (i % 2 ? -1 : 1) * s * 0.16 + Math.sin(c.scroll * 0.8 + i * 1.3) * s * 0.04
      set(out, x, y, 0, 0, 0, 0, s)
      return groupRotate(out, 0, 0, -0.04)
    }
    const cols = c.A > c.B ? (n >= 24 ? 5 : 4) : 3
    const col = i % cols
    const row = Math.floor(i / cols)
    const inCol = Math.floor(n / cols) + (col < n % cols ? 1 : 0)
    const pitchX = (2 * c.A + 0.5) / (cols - 0.4)
    const g = pitchX * 0.055
    const w = pitchX - g
    const h = w / c.aspect
    const pitchY = h + g
    // a column wraps on its own length; if it is too short to fill the screen,
    // its cards spread out instead of leaving a hole
    const Hh = Math.max(inCol * pitchY, 2 * c.B + pitchY * 1.15)
    const stepY = Hh / inCol
    const off = (col % 2) * stepY * 0.5
    const y = mod(row * stepY + off + c.scroll * 0.5 + c.spin * 0.6, Hh) - Hh / 2
    const x = (col - (cols - 1) / 2) * pitchX
    set(out, x, y, 0, 0, 0, 0, h)
    return groupRotate(out, 0, 0, -0.06)
  },

  // phone feed: two columns, equal gutters
  feed(out, i, n, c) {
    if (n < 10) {
      const g = c.A * 0.08
      const s = (c.A * 2 - g * 2) / c.aspect
      const step = s + g
      const Hh = Math.max(n * step, 2 * c.B + step)
      const y = mod(i * step + c.scroll * 0.9 + c.spin * 0.8, Hh) - Hh / 2
      return set(out, 0, y, 0, 0, 0, 0, s)
    }
    const per = Math.ceil(n / 2)
    const col = i < per ? 0 : 1
    const j = i % per
    const g = c.A * 0.07
    const w = c.A - g * 1.5
    const s = w / c.aspect
    const step = s + g
    const Hh = per * step
    const y = mod(j * step + col * step * 0.5 + c.scroll * 0.9 + c.spin * 0.8, Hh) - Hh / 2
    return set(out, (col - 0.5) * (w + g), y, 0, 0, 0, 0, s)
  },

  // a loose wreath around centred copy
  wreath(out, i, n, c) {
    const r = c.r[i]
    let a = ((scatter(i, n) + 0.5) / n) * TAU + c.scroll * 0.25 + c.spin * 0.3
    if (c.A < c.B) a += 0.32 * Math.sin(2 * a)
    const band = 0.9 + r.a * 0.16
    const rx = Math.min(c.A * 0.9, c.B * 1.95) * band
    const ry = c.B * 0.86 * (0.9 + r.b * 0.12)
    const x = Math.cos(a) * rx + c.mx * 0.05
    const y = Math.sin(a) * ry + c.my * 0.04 + Math.sin(c.t * 0.5 + r.d * TAU) * 0.015
    const z = (r.c - 0.5) * 0.9 - 0.15
    const tt = c.scroll * 0.9
    set(
      out, x, y, z,
      (r.a - 0.5) * 0.7 + Math.sin(tt + r.e * TAU) * 0.25,
      -Math.cos(a) * 0.5 + (r.b - 0.5) * 0.5,
      (r.c - 0.5) * 0.5,
      Math.min(0.3, c.B * 0.26) * (0.9 + r.d * 0.2) * (c.A < c.B ? 1.6 : 1) * grow(n),
    )
    out.cx = (r.c - 0.5) * 0.9
    out.cy = (r.a - 0.5) * 0.5
    return out
  },

  // fly up and out of frame (footer) — out of sight, never faded
  rise(out, i, n, c) {
    const r = c.r[i]
    return set(out, (r.a * 2 - 1) * c.A * 0.9, c.B + 1.2 + r.b * 1.6 + (i / n) * 0.8, r.c - 0.5, r.d - 0.5, r.e - 0.5, (r.f - 0.5) * 1.4, 0.32)
  },
  // drop below the frame (flow sections like pricing)
  away(out, i, n, c) {
    const r = c.r[i]
    return set(out, (r.a * 2 - 1) * c.A * 0.9, -c.B - 1.2 - r.b * 1.6 - (i / n) * 0.8, r.c - 0.5, r.d - 0.5, r.e - 0.5, (r.f - 0.5) * 2, 0.32)
  },
}

// the record the vinyl ring stands around, in the same local units
function vinylOpts(c: FormCtx): RingOpts {
  return { tilt: 0.5 + c.my * 0.04, limX: c.A * 0.95, limY: c.B * 0.8, gap: 0.18, speed: 0.12, y: -c.B * 0.04 }
}
export function vinylDisc(c: FormCtx, n: number) {
  const o = vinylOpts(c)
  const f = ringFit(n, 1, o.tilt, c.D, o.limX, o.limY, ringGap(o.gap ?? 0.1, n), c.aspect)
  // with few panels the record caps the drum; with many it sits inside the ring
  return { R: f.R * (n <= 8 ? 1.04 : 0.8), tilt: o.tilt, y: o.y ?? 0 }
}

// keeps perspective centred on a DOM frame
export const offAxis = (p: Vector3, frameC: Vector3, unit: number, camZ: number) => {
  p.multiplyScalar(unit)
  _c.copy(frameC).multiplyScalar(1 - p.z / camZ)
  return p.add(_c)
}

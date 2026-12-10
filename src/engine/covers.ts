// Album covers. Two sources, one finish:
//  · your own photos, listed in public/media.json → "covers", graded and typeset here;
//  · otherwise, procedural artwork: light, chrome, silk, long exposures and blooms,
//    painted in canvas with a restrained typographic system and a print finish.
// Each cover is also a "track": it maps to a generative music preset in core/audio.js.

const SANS = 'Figtree, "Helvetica Neue", Arial, sans-serif'
const SERIF = '"Instrument Serif", Georgia, serif'

// colour grades: a = shadow, b = mid, c = light, ink = type
interface Grade { a: string; b: string; c: string; ink: string; light?: boolean }
type Rng = () => number
type Style = (g: CanvasRenderingContext2D, S: number, p: Grade, t: string, a: string, r: Rng, idx: number) => void

const GRADES: Grade[] = [
  { a: '#14182f', b: '#c84b45', c: '#f6c177', ink: '#fff4e6' }, // dusk
  { a: '#03161c', b: '#0f6e78', c: '#bfe7df', ink: '#eafaf6' }, // sea
  { a: '#140806', b: '#a8321c', c: '#ffb36b', ink: '#ffe9d6' }, // ember
  { a: '#150f26', b: '#7b5cd6', c: '#f3c7ff', ink: '#f7efff' }, // lilac
  { a: '#101a15', b: '#5d7f63', c: '#e7e3c8', ink: '#f3f1e4' }, // sage
  { a: '#020921', b: '#1d4ed8', c: '#9ad0ff', ink: '#eef6ff' }, // cobalt
  { a: '#090b08', b: '#2f6b1f', c: '#d7ff5a', ink: '#efffd1' }, // acid
  { a: '#22090f', b: '#c2416b', c: '#ffd0dc', ink: '#fff0f4' }, // rose
  { a: '#2e1b0d', b: '#c98a4b', c: '#f7e2c2', ink: '#fff6ea' }, // sand
  { a: '#0a0a0a', b: '#4a4a4a', c: '#ece8de', ink: '#f2efe8' }, // ink
  { a: '#d9d1c1', b: '#9c8a6c', c: '#2b2620', ink: '#1d1914', light: true }, // bone
  { a: '#ffc2a1', b: '#ff6f61', c: '#fff1e0', ink: '#3a1410', light: true }, // peach
]

const TITLES = [
  'Slow Light', 'Field Notes', 'Low Tide', 'Soft Machines', 'Atlas', 'Kiln',
  'Northern', 'Quiet Forms', 'Echo Park Hours', 'Paper Moon', 'Mono', 'Afterglow',
  'Salt', 'Tender Geometry', 'Orbit', 'Common Ground', 'Undertow', 'Late Bloom',
  'Signal', 'Fold', 'Halcyon', 'Drift', 'Copper', 'Night Shift',
]

// fictional artists, invented for this concept
const ARTISTS = [
  'Mira Vale', 'Ostra Kiln', 'Juniper Arc', 'Teodor Lune', 'Saltwater Hymns', 'Lumen Ash',
  'Northe', 'Kestrel Moon', 'Ada Ferro', 'Glass Orchard', 'Velo Club', 'Wren & the Static',
]

const KINDS = ['Single', 'EP', 'Album', 'Single', 'Album', 'Mixtape']

// the order presets appear in, so neighbouring covers sound different
export const PRESET_ORDER = ['intro', 'commute', 'focus', 'workout', 'chill', 'party', 'drive', 'sleep']

function rng(seed: number): Rng {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const gradeOf = (idx: number) => GRADES[(idx * 5) % GRADES.length]

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}

/* ------------------------------------------------------------------ *
 * Finish: film grain, vignette, sleeve wear
 * ------------------------------------------------------------------ */
let grainTile: HTMLCanvasElement | undefined
function grainCanvas(): HTMLCanvasElement {
  if (grainTile) return grainTile
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const d = g.createImageData(256, 256)
  const r = rng(7)
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 128 + (r() - 0.5) * 255 * 0.9
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v
    d.data[i + 3] = 255
  }
  g.putImageData(d, 0, 0)
  return (grainTile = c)
}

function finish(g: CanvasRenderingContext2D, S: number, gr: Grade, r: Rng) {
  // vignette
  const v = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.75)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, gr.light ? 'rgba(60,40,20,.22)' : 'rgba(0,0,0,.42)')
  g.fillStyle = v
  g.fillRect(0, 0, S, S)
  // grain
  g.save()
  g.globalCompositeOperation = 'overlay'
  g.globalAlpha = 0.22
  g.fillStyle = g.createPattern(grainCanvas(), 'repeat')!
  g.fillRect(0, 0, S, S)
  g.restore()
  // ring wear on some sleeves
  if (r() < 0.35) {
    g.save()
    g.globalCompositeOperation = gr.light ? 'multiply' : 'screen'
    g.strokeStyle = gr.light ? 'rgba(80,60,40,.07)' : 'rgba(255,255,255,.045)'
    g.lineWidth = S * 0.05
    g.beginPath()
    g.arc(S / 2 + (r() - 0.5) * S * 0.04, S / 2 + (r() - 0.5) * S * 0.04, S * 0.43, 0, Math.PI * 2)
    g.stroke()
    g.restore()
  }
  // edge highlight
  g.strokeStyle = gr.light ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.07)'
  g.lineWidth = Math.max(1, S / 400)
  g.strokeRect(0.5, 0.5, S - 1, S - 1)
}

/* ------------------------------------------------------------------ *
 * Type system: small caps for credits, one expressive title
 * ------------------------------------------------------------------ */
function caps(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', spacing = 0.18, alpha = 0.9) {
  g.save()
  g.font = `600 ${size}px ${SANS}`
  g.letterSpacing = `${size * spacing}px`
  g.fillStyle = color
  g.globalAlpha = alpha
  g.textAlign = align
  g.textBaseline = 'top'
  g.fillText(text.toUpperCase(), x, y)
  g.restore()
}

function serifTitle(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', italic = true) {
  g.save()
  g.font = `${italic ? 'italic ' : ''}400 ${size}px ${SERIF}`
  g.letterSpacing = `${-size * 0.01}px`
  g.fillStyle = color
  g.textAlign = align
  g.textBaseline = 'alphabetic'
  g.fillText(text, x, y)
  g.restore()
}

function catalog(idx: number) { return `SP–${String(140 + idx * 7).padStart(4, '0')}` }

/* ------------------------------------------------------------------ *
 * Styles
 * ------------------------------------------------------------------ */
const STYLES: Style[] = [
  // 0 · horizon: a dusk sky over still water
  (g, S, p, t, a, r) => {
    const hz = S * (0.58 + r() * 0.06)
    const sky = g.createLinearGradient(0, 0, 0, hz)
    sky.addColorStop(0, p.a); sky.addColorStop(0.55, p.b); sky.addColorStop(1, p.c)
    g.fillStyle = sky; g.fillRect(0, 0, S, hz)
    const sx = S * (0.35 + r() * 0.3), sr = S * (0.09 + r() * 0.05)
    const glow = g.createRadialGradient(sx, hz, 0, sx, hz, S * 0.55)
    glow.addColorStop(0, hexA(p.c, 0.9)); glow.addColorStop(0.25, hexA(p.c, 0.35)); glow.addColorStop(1, hexA(p.c, 0))
    g.fillStyle = glow; g.fillRect(0, 0, S, hz)
    g.save(); g.beginPath(); g.rect(0, 0, S, hz); g.clip()
    g.fillStyle = '#fff8ec'; g.globalAlpha = 0.92; g.beginPath(); g.arc(sx, hz - sr * 0.35, sr, 0, Math.PI * 2); g.fill()
    g.restore()
    const sea = g.createLinearGradient(0, hz, 0, S)
    sea.addColorStop(0, p.b); sea.addColorStop(0.25, p.a); sea.addColorStop(1, p.a)
    g.fillStyle = sea; g.fillRect(0, hz, S, S - hz)
    // reflection: broken horizontal glints under the sun
    g.save(); g.globalCompositeOperation = 'screen'
    for (let i = 0; i < 90; i++) {
      const y = hz + Math.pow(r(), 1.6) * (S - hz)
      const spread = 0.2 + (y - hz) / (S - hz) * 1.4
      const w = S * (0.02 + r() * 0.12) * spread
      const x = sx + (r() - 0.5) * sr * 2.4 * spread
      g.globalAlpha = 0.5 * (1 - (y - hz) / (S - hz)) * r()
      g.fillStyle = p.c
      g.fillRect(x - w / 2, y, w, Math.max(1, S * 0.003))
    }
    g.restore()
    // haze on the horizon
    const hzG = g.createLinearGradient(0, hz - S * 0.05, 0, hz + S * 0.04)
    hzG.addColorStop(0, 'rgba(255,255,255,0)'); hzG.addColorStop(0.5, 'rgba(255,240,225,.22)'); hzG.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = hzG; g.fillRect(0, hz - S * 0.05, S, S * 0.09)
    caps(g, a, S / 2, S * 0.07, S * 0.026, p.ink, 'center', 0.32)
    serifTitle(g, t, S / 2, S * 0.92, S * 0.085, p.ink, 'center')
  },

  // 1 · chrome: a mirrored sphere floating in a soft studio
  (g, S, p, t, a, r, idx) => {
    const bg = g.createLinearGradient(0, 0, 0, S)
    bg.addColorStop(0, p.b); bg.addColorStop(0.62, p.a); bg.addColorStop(1, p.a)
    g.fillStyle = bg; g.fillRect(0, 0, S, S)
    const cx = S * 0.5, cy = S * (0.45 + r() * 0.05), R = S * (0.24 + r() * 0.04)
    // shadow
    g.save(); g.filter = `blur(${S * 0.03}px)`; g.fillStyle = 'rgba(0,0,0,.55)'
    g.beginPath(); g.ellipse(cx, S * 0.84, R * 0.9, R * 0.16, 0, 0, Math.PI * 2); g.fill(); g.restore()
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip()
    // environment: sky above, ground below, a bright horizon band
    const env = g.createLinearGradient(0, cy - R, 0, cy + R)
    env.addColorStop(0, p.c); env.addColorStop(0.42, p.b); env.addColorStop(0.5, '#fffaf2'); env.addColorStop(0.56, p.a); env.addColorStop(1, '#000')
    g.fillStyle = env; g.fillRect(cx - R, cy - R, R * 2, R * 2)
    // spherical shading
    const sh = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R)
    sh.addColorStop(0, 'rgba(255,255,255,.25)'); sh.addColorStop(0.7, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.65)')
    g.fillStyle = sh; g.fillRect(cx - R, cy - R, R * 2, R * 2)
    // specular highlights
    g.filter = `blur(${S * 0.008}px)`
    g.fillStyle = 'rgba(255,255,255,.9)'
    g.beginPath(); g.ellipse(cx - R * 0.42, cy - R * 0.48, R * 0.16, R * 0.08, -0.6, 0, Math.PI * 2); g.fill()
    g.globalAlpha = 0.5
    g.beginPath(); g.ellipse(cx + R * 0.5, cy + R * 0.55, R * 0.08, R * 0.04, -0.6, 0, Math.PI * 2); g.fill()
    g.restore()
    // rim light
    g.save(); g.globalCompositeOperation = 'screen'
    g.strokeStyle = hexA(p.c, 0.5); g.lineWidth = S * 0.004
    g.beginPath(); g.arc(cx, cy, R - S * 0.002, Math.PI * 1.05, Math.PI * 1.75); g.stroke(); g.restore()
    caps(g, a, S * 0.06, S * 0.06, S * 0.024, p.ink)
    caps(g, catalog(idx), S * 0.94, S * 0.06, S * 0.02, p.ink, 'right', 0.2, 0.6)
    caps(g, t, S / 2, S * 0.9, S * 0.034, p.ink, 'center', 0.42, 1)
  },

  // 2 · silk: satin folds, drawn as hundreds of fine curves
  (g, S, p, t, a, r) => {
    g.fillStyle = p.a; g.fillRect(0, 0, S, S)
    const off = document.createElement('canvas'); off.width = off.height = S
    const o = off.getContext('2d')!
    // light grades fold in shadow, dark grades fold in light
    o.globalCompositeOperation = p.light ? 'multiply' : 'lighter'
    if (!p.light) {
      const base = g.createRadialGradient(S * 0.7, S * 0.3, 0, S * 0.5, S * 0.5, S * 0.8)
      base.addColorStop(0, hexA(p.b, 0.55)); base.addColorStop(1, hexA(p.a, 0))
      g.fillStyle = base; g.fillRect(0, 0, S, S)
    }
    const ph = r() * 6, amp = S * (0.12 + r() * 0.1), tilt = (r() - 0.5) * 0.6
    for (let k = 0; k < 160; k++) {
      const f = k / 160
      const grad = o.createLinearGradient(0, 0, S, S)
      grad.addColorStop(0, hexA(p.b, 0.0)); grad.addColorStop(0.4, hexA(p.c, 0.42)); grad.addColorStop(0.62, hexA(p.b, 0.3)); grad.addColorStop(1, hexA(p.b, 0))
      o.strokeStyle = grad
      o.lineWidth = S * 0.0045
      o.beginPath()
      const y0 = S * (0.1 + f * 0.8)
      o.moveTo(-S * 0.1, y0 + tilt * S * 0.3)
      o.bezierCurveTo(S * 0.3, y0 - amp * Math.sin(ph + f * 3), S * 0.6, y0 + amp * Math.cos(ph + f * 4), S * 1.1, y0 - tilt * S * 0.3 + amp * 0.5 * Math.sin(f * 7))
      o.stroke()
    }
    g.save(); g.filter = `blur(${S * 0.0025}px)`; g.drawImage(off, 0, 0); g.restore()
    g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.6; g.filter = `blur(${S * 0.03}px)`; g.drawImage(off, 0, 0); g.restore()
    caps(g, a, S * 0.06, S * 0.06, S * 0.024, p.ink)
    g.save(); g.font = `800 ${S * 0.07}px ${SANS}`; g.letterSpacing = `${-S * 0.002}px`; g.fillStyle = p.ink; g.textBaseline = 'alphabetic'
    g.fillText(t, S * 0.06, S * 0.93); g.restore()
  },

  // 3 · aura: a soft field of coloured light around a thin ring
  (g, S, p, t, a, r) => {
    g.fillStyle = p.a; g.fillRect(0, 0, S, S)
    g.save(); g.filter = `blur(${S * 0.12}px)`
    const cols = [p.b, p.c, p.b, p.ink, p.c]
    for (let i = 0; i < 6; i++) {
      g.globalCompositeOperation = i % 2 ? 'screen' : 'source-over'
      g.globalAlpha = 0.45 + r() * 0.4
      g.fillStyle = cols[i % cols.length]
      g.beginPath(); g.ellipse(r() * S, r() * S, S * (0.18 + r() * 0.25), S * (0.14 + r() * 0.22), r() * 3, 0, Math.PI * 2); g.fill()
    }
    g.restore()
    g.save(); g.strokeStyle = hexA(p.ink, 0.55); g.lineWidth = S * 0.0025
    g.beginPath(); g.arc(S / 2, S / 2, S * 0.3, 0, Math.PI * 2); g.stroke(); g.restore()
    caps(g, a, S / 2, S * 0.07, S * 0.024, p.ink, 'center', 0.34)
    serifTitle(g, t, S / 2, S * 0.53, S * (t.length > 10 ? 0.09 : 0.12), p.ink, 'center')
  },

  // 4 · long exposure: light trails racing to a vanishing point
  (g, S, p, t, a, r) => {
    const bg = g.createLinearGradient(0, 0, 0, S)
    bg.addColorStop(0, '#050507'); bg.addColorStop(1, p.a)
    g.fillStyle = bg; g.fillRect(0, 0, S, S)
    // bokeh
    g.save(); g.globalCompositeOperation = 'screen'; g.filter = `blur(${S * 0.012}px)`
    for (let i = 0; i < 26; i++) {
      g.globalAlpha = 0.15 + r() * 0.35; g.fillStyle = r() > 0.5 ? p.c : p.b
      g.beginPath(); g.arc(r() * S, r() * S * 0.55, S * (0.01 + r() * 0.035), 0, Math.PI * 2); g.fill()
    }
    g.restore()
    const vx = S * (0.4 + r() * 0.2), vy = S * 0.42
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'
    for (let i = 0; i < 46; i++) {
      const side = i % 2 ? 1 : -1
      const y1 = S * (0.6 + r() * 0.5)
      const x1 = vx + side * S * (0.4 + r() * 0.9)
      const col = side > 0 ? p.c : p.b
      g.strokeStyle = hexA(col, 0.25 + r() * 0.5)
      g.shadowColor = col; g.shadowBlur = S * 0.02
      g.lineWidth = S * (0.002 + r() * 0.006)
      g.beginPath(); g.moveTo(vx + side * S * 0.01, vy + r() * S * 0.02)
      g.quadraticCurveTo(vx + side * S * 0.2, vy + S * 0.1, x1, y1); g.stroke()
    }
    g.restore()
    caps(g, a, S * 0.06, S * 0.84, S * 0.024, p.ink)
    g.save(); g.font = `800 ${S * 0.06}px ${SANS}`; g.fillStyle = p.ink; g.textBaseline = 'top'; g.fillText(t, S * 0.06, S * 0.875); g.restore()
  },

  // 5 · monolith: an arch in raking light, like architectural photography
  (g, S, p, t, a, r) => {
    const wall = g.createLinearGradient(0, 0, S, 0)
    wall.addColorStop(0, p.c); wall.addColorStop(1, p.b)
    g.fillStyle = wall; g.fillRect(0, 0, S, S)
    const floorY = S * 0.74
    const fl = g.createLinearGradient(0, floorY, 0, S)
    fl.addColorStop(0, p.b); fl.addColorStop(1, p.a)
    g.fillStyle = fl; g.fillRect(0, floorY, S, S - floorY)
    const w = S * (0.22 + r() * 0.06), h = S * 0.44, x = S * (0.36 + r() * 0.1)
    const arch = (ctx: CanvasRenderingContext2D) => { ctx.beginPath(); ctx.moveTo(x, floorY); ctx.lineTo(x, floorY - h + w / 2); ctx.arc(x + w / 2, floorY - h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, floorY); ctx.closePath() }
    // long shadow on the floor
    g.save(); g.filter = `blur(${S * 0.012}px)`; g.fillStyle = 'rgba(0,0,0,.35)'
    g.beginPath(); g.moveTo(x, floorY); g.lineTo(x + w, floorY); g.lineTo(x + w + S * 0.5, S); g.lineTo(x + S * 0.3, S); g.closePath(); g.fill(); g.restore()
    // the opening, lit from inside
    const inside = g.createLinearGradient(x, 0, x + w, 0)
    inside.addColorStop(0, p.a); inside.addColorStop(1, p.b)
    g.fillStyle = inside; arch(g); g.fill()
    g.save(); arch(g); g.clip()
    const beam = g.createRadialGradient(x + w * 0.7, floorY, 0, x + w * 0.7, floorY, h)
    beam.addColorStop(0, hexA(p.c, 0.7)); beam.addColorStop(1, hexA(p.c, 0))
    g.fillStyle = beam; g.fillRect(x, floorY - h, w, h); g.restore()
    caps(g, a, S * 0.06, S * 0.06, S * 0.022, p.a, 'left', 0.2, 0.85)
    serifTitle(g, t, S * 0.06, S * 0.2, S * 0.08, p.a, 'left', false)
  },

  // 6 · bloom: petals of light, like a macro photograph
  (g, S, p, t, a, r, idx) => {
    g.fillStyle = p.a; g.fillRect(0, 0, S, S)
    const cx = S * (0.45 + r() * 0.1), cy = S * (0.44 + r() * 0.08)
    const n = 9 + Math.floor(r() * 6)
    g.save(); g.globalCompositeOperation = 'screen'; g.filter = `blur(${S * 0.004}px)`
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + k * 0.3 + r() * 0.1
        const L = S * (k ? 0.2 : 0.32)
        g.save(); g.translate(cx, cy); g.rotate(ang)
        const pg = g.createLinearGradient(0, 0, L, 0)
        pg.addColorStop(0, hexA(p.c, 0.75)); pg.addColorStop(0.5, hexA(p.b, 0.55)); pg.addColorStop(1, hexA(p.b, 0))
        g.fillStyle = pg
        g.beginPath(); g.ellipse(L * 0.55, 0, L * 0.55, L * 0.17, 0, 0, Math.PI * 2); g.fill()
        g.restore()
      }
    }
    g.restore()
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, S * 0.08)
    core.addColorStop(0, '#fffaf0'); core.addColorStop(1, hexA(p.c, 0))
    g.fillStyle = core; g.fillRect(0, 0, S, S)
    caps(g, a, S * 0.06, S * 0.06, S * 0.024, p.ink)
    caps(g, catalog(idx), S * 0.94, S * 0.06, S * 0.02, p.ink, 'right', 0.2, 0.55)
    serifTitle(g, t, S * 0.06, S * 0.93, S * 0.075, p.ink)
  },

  // 7 · type: one word, set large, over a graded field
  (g, S, p, t, a, r) => {
    const bg = g.createLinearGradient(0, 0, S, S)
    bg.addColorStop(0, p.b); bg.addColorStop(1, p.a)
    g.fillStyle = bg; g.fillRect(0, 0, S, S)
    g.save(); g.filter = `blur(${S * 0.1}px)`; g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.7
    g.fillStyle = p.c; g.beginPath(); g.arc(S * (0.2 + r() * 0.6), S * 0.25, S * 0.25, 0, Math.PI * 2); g.fill(); g.restore()
    const word = t.split(' ')[0].toUpperCase()
    g.save()
    g.font = `900 ${S * 0.3}px ${SANS}`
    g.letterSpacing = `${-S * 0.012}px`
    const sc = (S * 0.9) / g.measureText(word).width
    g.translate(S * 0.05, S * 0.97); g.scale(Math.min(sc, 1.6), Math.min(sc, 1.6) * 1.15)
    g.fillStyle = p.ink; g.textBaseline = 'alphabetic'; g.fillText(word, 0, 0)
    g.restore()
    caps(g, a, S * 0.06, S * 0.06, S * 0.024, p.ink)
    caps(g, t.includes(' ') ? t : 'Original recording', S * 0.94, S * 0.06, S * 0.02, p.ink, 'right', 0.2, 0.7)
  },
]

// a photo, graded into the cover's palette and typeset like the rest
function photoCover(g: CanvasRenderingContext2D, S: number, img: HTMLImageElement, p: Grade, t: string, a: string, idx: number) {
  const k = Math.max(S / img.width, S / img.height)
  const w = img.width * k, h = img.height * k
  g.drawImage(img, (S - w) / 2, (S - h) * 0.4, w, h)
  g.save()
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.55; g.fillStyle = p.b; g.fillRect(0, 0, S, S)
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = 1
  const fade = g.createLinearGradient(0, S * 0.45, 0, S)
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, hexA(p.light ? '#3a2a1a' : p.a, 0.85))
  g.fillStyle = fade; g.fillRect(0, 0, S, S)
  g.restore()
  const ink = p.light ? '#fff8ee' : p.ink
  caps(g, a, S * 0.06, S * 0.06, S * 0.024, ink)
  caps(g, catalog(idx), S * 0.94, S * 0.06, S * 0.02, ink, 'right', 0.2, 0.6)
  if (idx % 2) serifTitle(g, t, S * 0.06, S * 0.93, S * 0.085, ink)
  else { g.save(); g.font = `800 ${S * 0.065}px ${SANS}`; g.fillStyle = ink; g.fillText(t, S * 0.06, S * 0.93); g.restore() }
}

function drawCover(idx: number, S: number, photo: HTMLImageElement | null) {
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const r = rng(idx * 977 + 13)
  const p = gradeOf(idx)
  const t = TITLES[idx % TITLES.length]
  const a = ARTISTS[idx % ARTISTS.length]
  if (photo) photoCover(g, S, photo, p, t, a, idx)
  else STYLES[idx % STYLES.length](g, S, p, t, a, r, idx)
  finish(g, S, p, r)
  return c
}

export const POSTER_ASPECT = 1

// everything the site needs to know about cover idx as a track
export interface TrackInfo { idx: number; title: string; artist: string; kind: string; preset: string; transpose: number; color: string }
export function trackInfo(idx: number): TrackInfo {
  const p = gradeOf(idx)
  return {
    idx,
    title: TITLES[idx % TITLES.length],
    artist: ARTISTS[idx % ARTISTS.length],
    kind: KINDS[idx % KINDS.length],
    preset: PRESET_ORDER[idx % PRESET_ORDER.length],
    transpose: ((idx * 7) % 12) - 5,
    color: p.b,
  }
}

// title + meta for the cursor label of cover idx
export const posterLabel = (idx: number) => {
  const t = trackInfo(idx)
  return { title: t.title, meta: t.artist }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => res(null)
    img.src = src
  })
}

// photos: file names from public/media.json → "covers" (e.g. ["01.jpg", …]), served from /covers/
export async function makePosters(count: number, onProgress?: (p: number) => void, { photos = [] as string[] } = {}) {
  await Promise.all([
    document.fonts.load(`600 40px ${SANS}`),
    document.fonts.load(`800 40px ${SANS}`),
    document.fonts.load(`900 40px ${SANS}`),
    document.fonts.load(`400 40px ${SERIF}`),
    document.fonts.load(`italic 400 40px ${SERIF}`),
  ]).catch(() => {})
  const S = window.innerWidth < 760 ? 512 : 768
  const imgs = photos.length ? await Promise.all(photos.map((f) => loadImage(`/covers/${f}`))) : []
  const out = []
  for (let i = 0; i < count; i++) {
    out.push(drawCover(i, S, imgs.length ? imgs[i % imgs.length] : null))
    onProgress?.((i + 1) / count)
    await new Promise(requestAnimationFrame)
  }
  return out
}

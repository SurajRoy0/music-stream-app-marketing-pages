import * as THREE from 'three'
import { FORMS, makeState, offAxis, vinylDisc, type CardState, type FormCtx, type Rand } from './formations'
import { clamp, easeOutCubic, mulberry, smootherstep } from './util'

const FOV = 35
const CAM_Z = 10
const H2 = CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) // half visible height at z = 0

/* ------------------------------------------------------------------ *
 * Motion model
 *  · Shapes are rigid: every card uses the same smoothing, so a ring or a
 *    grid moves as one object and never drifts out of alignment.
 *  · Changes stream: cards leave one shape and arrive in the next in index
 *    order (card 0 first), so the set flows like a ribbon.
 *  · Flights curve: each card swoops toward the camera and to the side on a
 *    Bézier arc, turning as it goes, instead of sliding in a straight line.
 *  · At rest, every card curves to the surface of its shape (a ring's cards wrap
 *    the cylinder), so a shape reads as one smooth band, not flat planks.
 *  · In motion, cards are jelly: air pressure bows them and flutters their edges
 *    against the direction of travel, through damped springs that overshoot and
 *    wobble before settling back into the shape's curve.
 *  · Nothing fades: formations keep every card visible.
 * ------------------------------------------------------------------ */
const STREAM = 0.3 // share of a transition spent staggering card departures
const DAMP = 16 // one smoothing rate for every card (higher = tighter)
const MORPH_STREAM = 0.35 // the same stagger for a page change

// smoothstep from a to b
const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const CARD_VERT = /* glsl */ `
  attribute float aDepth; // 0 on the printed face, 1 on the back plate
  attribute float aKind;  // 0 face, 1 back, 2 milled edge
  attribute vec2 aOut;    // edge only: outward direction in the card's plane
  uniform vec2 uCurve;    // curvature across the width (x) and along the height (y), in card heights
  uniform vec2 uFlutter;  // S-shaped edge flex along x and y
  uniform float uAspect;
  uniform float uThick;   // plate thickness, in card heights
  varying vec2 vUv;
  varying float vShade;
  varying float vKind;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vKind = aKind;
    vec3 pos = vec3(position.xy, 0.0);
    vec3 nrm = vec3(0.0, 0.0, 1.0);
    vec3 tx = vec3(1.0, 0.0, 0.0);
    vec3 ty = vec3(0.0, 1.0, 0.0);
    // wrap the card onto a cylinder around its vertical axis (bend across the width)
    float kx = uCurve.x;
    if (abs(kx) > 1e-4) {
      float th = position.x * kx;
      pos.x = sin(th) / kx;
      pos.z += (cos(th) - 1.0) / kx;
      nrm = vec3(sin(th), 0.0, cos(th));
      tx = vec3(cos(th), 0.0, -sin(th));
    }
    // and onto one around its horizontal axis (bend along the height)
    float ky = uCurve.y;
    if (abs(ky) > 1e-4) {
      float th = position.y * ky;
      pos.y = sin(th) / ky;
      pos.z += (cos(th) - 1.0) / ky;
      nrm = normalize(vec3(nrm.x, sin(th) * nrm.z, cos(th) * nrm.z));
      ty = vec3(0.0, cos(th), -sin(th));
    }
    // flex: one edge pushed back, the other forward
    float hx = uAspect * 0.5;
    float u = clamp(position.x / hx, -1.0, 1.0);
    float w = clamp(position.y / 0.5, -1.0, 1.0);
    pos.z += (uFlutter.x * u * u * u + uFlutter.y * w * w * w) * 0.16;
    nrm = normalize(nrm - vec3(uFlutter.x * 0.48 * u * u / hx, uFlutter.y * 0.96 * w * w, 0.0));
    // the plate has depth: the back sits a thickness behind the printed face
    pos -= nrm * aDepth * uThick;
    vec3 n = aKind > 1.5 ? normalize(aOut.x * tx + aOut.y * ty) : (aKind > 0.5 ? -nrm : nrm);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vN = normalize(normalMatrix * n);
    vV = -mv.xyz;
    vShade = abs(vN.z);
    gl_Position = projectionMatrix * mv;
  }
`

const CARD_FRAG = /* glsl */ `
  uniform sampler2D uMapA;
  uniform sampler2D uMapB;
  uniform float uMix;
  uniform vec2 uVel;
  uniform float uDof;
  uniform float uOpacity;
  uniform float uAspect;
  uniform float uRadius;
  uniform vec4 uClip;
  uniform float uClipR;
  uniform vec2 uLight;
  uniform vec2 uSpotDir;
  uniform float uSpot;
  uniform float uLift;
  uniform float uMetal;
  varying vec2 vUv;
  varying float vShade;
  varying float vKind;
  varying vec3 vN;
  varying vec3 vV;

  float sdBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  vec3 samp(vec2 uv) {
    vec3 a = texture2D(uMapA, uv).rgb;
    if (uMix < 0.001) return a;
    return mix(a, texture2D(uMapB, uv).rgb, uMix);
  }
  float hash(float x) { return fract(sin(x * 91.3458) * 47453.5453); }

  // A dark studio, in view space. Nothing sits straight behind the camera, so a
  // cover facing you reflects almost nothing (no grey wash); tilt it and a
  // softbox or the strip light slides across it. A small key light follows the
  // pointer, so the covers under your hand catch it like foil under a lamp.
  vec3 studio(vec3 r) {
    vec2 m = uLight * 0.22;
    float box = smoothstep(0.905, 0.962, dot(r, normalize(vec3(-0.56 + m.x, 0.6 + m.y, 0.57))));
    vec3 rs = normalize(vec3(r.x, r.y * 0.28, r.z));
    float strip = smoothstep(0.955, 0.985, dot(rs, normalize(vec3(0.86 + m.x, 0.0, 0.5))));
    float key = smoothstep(0.9935, 0.9985, dot(r, normalize(vec3(uSpotDir, 1.0)))) * uSpot;
    float floorB = smoothstep(-0.05, -0.7, r.y) * 0.05;
    return vec3(1.0, 0.97, 0.93) * (box * 1.5 + strip * 1.05 + key * 0.9) + vec3(0.028, 0.03, 0.034) + floorB;
  }

  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float d = sdBox(p, vec2(uAspect * 0.5, 0.5), uRadius);
    float aa = fwidth(d) * 1.2;
    float mask = vKind > 1.5 ? 1.0 : 1.0 - smoothstep(-aa, aa, d);

    vec3 n = normalize(vN);
    vec3 V = normalize(vV);
    float ndv = clamp(dot(n, V), 0.0, 1.0);
    vec3 E = studio(reflect(-V, n));
    float fres = pow(1.0 - ndv, 5.0);

    vec3 col;
    if (vKind > 1.5) {
      // milled aluminium edge: almost all reflection, so it flashes as the plate turns
      vec3 metal = vec3(0.66, 0.65, 0.63);
      col = metal * (0.08 + 0.22 * vShade) + metal * E * 1.25;
    } else if (vKind > 0.5) {
      // printed on both sides: from behind, a card shows its cover the right way
      // round (u flipped, so type never reads mirrored), a touch darker, under the
      // same lacquer. A ring turning past the back never shows a blank board.
      vec3 ink = samp(vec2(1.0 - vUv.x, vUv.y));
      col = ink * mix(0.66, 0.86, vShade);
      float lum = dot(ink, vec3(0.299, 0.587, 0.114));
      col += ink * E * uMetal * (0.3 + 0.7 * lum) * 0.8;
      col += E * mix(0.04, 1.0, fres) * 0.4;
      float edgeB = 1.0 - smoothstep(0.0, 0.0045, -d);
      col = mix(col, vec3(0.08, 0.075, 0.07), edgeB * 0.16);
    } else {
      if (length(uVel) + uDof < 0.0015) {
        col = samp(vUv);
      } else {
        // motion streak + depth disc, with a gentle chromatic split like a fast lens
        vec2 chroma = uVel * 0.25 + vec2(uDof * 0.55, 0.0);
        col = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          float a = fi * 2.39996;
          float rr = sqrt((fi + 0.5) / 8.0) * uDof;
          vec2 o = vec2(cos(a) / uAspect, sin(a)) * rr + uVel * (fi / 7.0 - 0.5);
          vec2 uv = vUv + o;
          col.r += samp(uv + chroma).r;
          col.g += samp(uv).g;
          col.b += samp(uv - chroma).b;
        }
        col /= 8.0;
      }
      vec3 ink = col;
      col *= mix(0.76, 1.0, vShade);
      // a metallic print: the light picks up the ink's own colour, strongest in
      // bright inks, then a clear lacquer reflects the room on top
      float lum = dot(ink, vec3(0.299, 0.587, 0.114));
      col += ink * E * uMetal * (0.3 + 0.7 * lum);
      col += E * mix(0.05, 1.0, fres) * 0.5;
      float edge = 1.0 - smoothstep(0.0, 0.0045, -d);
      col = mix(col, vec3(0.08, 0.075, 0.07), edge * 0.16);
      col = mix(col, vec3(1.0), edge * uLift * 0.7);
    }

    // clip to a screen rect (a DOM frame, or one opened far past the viewport):
    // the rect itself moves, so a card is always fully opaque or cut cleanly,
    // never half-transparent
    vec2 cc = (uClip.xy + uClip.zw) * 0.5;
    vec2 hb = (uClip.zw - uClip.xy) * 0.5;
    float cd = sdBox(gl_FragCoord.xy - cc, hb, min(uClipR, min(hb.x, hb.y)));
    float cm = 1.0 - smoothstep(-0.75, 0.75, cd);

    float alpha = mask * uOpacity * cm;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`

// a soft contact shadow under each card, laid on the cards beneath it
const SHADOW_VERT = /* glsl */ `
  varying vec2 vP;
  void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const SHADOW_FRAG = /* glsl */ `
  uniform vec2 uHalf;
  uniform vec2 uOff;
  uniform float uSoft;
  uniform float uOpacity;
  uniform vec4 uClip;
  uniform float uClipR;
  varying vec2 vP;
  float sdBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    float d = sdBox(vP - uOff, uHalf, 0.02);
    float a = 1.0 - smoothstep(-uSoft, uSoft, d);
    vec2 cc = (uClip.xy + uClip.zw) * 0.5;
    vec2 hb = (uClip.zw - uClip.xy) * 0.5;
    float cd = sdBox(gl_FragCoord.xy - cc, hb, min(uClipR, min(hb.x, hb.y)));
    a *= (1.0 - smoothstep(-0.75, 0.75, cd)) * uOpacity;
    if (a < 0.003) discard;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a * a);
  }
`

const BACK_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`
const BACK_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uAspect;
  uniform float uRadius;
  uniform float uOpacity;
  varying vec2 vUv;
  float sdBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
  void main() {
    vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
    float d = sdBox(p, vec2(uAspect * 0.5, 0.5), uRadius);
    float aa = fwidth(d);
    float m = 1.0 - smoothstep(-aa, aa, d);
    float v = 1.0 - 0.18 * dot(vUv - 0.5, vUv - 0.5) * 2.0;
    gl_FragColor = vec4(uColor * v, m * uOpacity);
    #include <colorspace_fragment>
  }
`

const DISC_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform float uSpin;
  uniform float uSheen;
  uniform sampler2D uLabel;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float aa = fwidth(r) * 1.5;
    float edge = 1.0 - smoothstep(1.0 - aa, 1.0, r);
    if (edge <= 0.0) discard;
    float a = atan(p.y, p.x);
    vec3 col = vec3(0.026);
    float groove = smoothstep(0.34, 0.346, r) * (1.0 - smoothstep(0.952, 0.958, r));
    float g = 0.5 + 0.5 * sin(r * 560.0);
    float gp = abs(fract(r * 6.0 + 0.25) - 0.5);
    groove *= mix(0.25, 1.0, smoothstep(0.0, 0.014, gp));
    float c = abs(cos(a + uSpin - uSheen));
    float lobe = pow(c, 22.0);
    float wide = pow(c, 3.0);
    col += groove * (lobe * 0.34 + wide * 0.05) * (0.5 + 0.5 * g);
    col += groove * g * 0.02;
    col += smoothstep(0.958, 0.99, r) * 0.06;
    float lm = 1.0 - smoothstep(0.334, 0.34, r);
    vec3 L = texture2D(uLabel, p / 0.68 + 0.5).rgb;
    col = mix(col, L + lobe * 0.06, lm);
    col = mix(col, vec3(0.0), 1.0 - smoothstep(0.018, 0.024, r));
    gl_FragColor = vec4(col, edge * uOpacity);
    #include <colorspace_fragment>
  }
`

function makeLabel() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#1ed760'
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = '#0a0a0a'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '800 64px Figtree, Arial, sans-serif'
  g.fillText('SIDE A', 256, 150)
  g.font = '600 24px Figtree, Arial, sans-serif'
  g.fillText('PRESS PLAY ON EVERYTHING', 256, 360)
  g.font = '500 20px Figtree, Arial, sans-serif'
  g.globalAlpha = 0.7
  g.fillText('33⅓ RPM · CONCEPT PRESSING', 256, 396)
  g.globalAlpha = 1
  g.strokeStyle = 'rgba(0,0,0,.35)'
  g.lineWidth = 2
  g.beginPath(); g.arc(256, 256, 236, 0, Math.PI * 2); g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

export interface KF { sec: Element | null; p: number; form: string; el: Element | null; y: number; k: number; set: boolean }
export interface Blend { a: KF; b: KF; t: number }
export interface StageCtx extends FormCtx { vel: number; beat: number; playing: boolean }

interface Frame { c: THREE.Vector3; unit: number; A: number; B: number; clip: THREE.Vector4 | null; radius: number; id: number }

type CardMat = THREE.ShaderMaterial & {
  uniforms: Record<'uMapA' | 'uMapB' | 'uMix' | 'uVel' | 'uDof' | 'uOpacity' | 'uAspect' | 'uRadius' | 'uClip' | 'uClipR' | 'uLift' | 'uCurve' | 'uFlutter' | 'uLight' | 'uSpotDir' | 'uSpot' | 'uThick' | 'uMetal', THREE.IUniform>
}

interface Card {
  mesh: THREE.Mesh
  mat: CardMat
  r: Rand
  order: number
  cur: CardState
  tgt: CardState
  sa: CardState
  sb: CardState
  from: CardState
  prevTgt: THREE.Vector3
  prevPos: THREE.Vector3
  blur: THREE.Vector2
  jel: Float32Array // springs: [curveX, v, curveY, v, flutterX, v, flutterY, v]
  vel: THREE.Vector3 // the mass: position follows its target through a spring
  acc: THREE.Vector3
  tilt: THREE.Vector2 // inertial lean from acceleration (rad, about x and y)
  shadow: THREE.Mesh
  shadowMat: THREE.ShaderMaterial
  lift: number
  flash: number
  first: boolean
  fromHidden: boolean
}

interface Backdrop { el: Element; mesh: THREE.Mesh; mat: THREE.ShaderMaterial; radius: number }

// free motion allowed at flight progress e, landing in a shape with allowance j:
// full mid-flight, fading to j over the last 45% of the flight
const landing = (e: number, j: number) => j + (1 - j) * clamp((1 - e) / 0.45)

/* ------------------------------------------------------------------ *
 * A card is a thin plate, not a sheet: a printed face, a back plate and a
 * milled edge joining them. Depth is applied in the vertex shader (along the
 * bent surface's normal), so the CPU-side geometry stays flat for picking.
 * Faces are wound to face outward and drawn single-sided, so from any angle
 * only the visible surfaces render, in the order back → edge → face.
 * ------------------------------------------------------------------ */
const THICK = 0.014 // plate thickness, in card heights (a few mm on a 30 cm sleeve)
const CORNER = 0.016 // corner radius, in card heights (matches the face mask)
function plateGeometry(aspect: number, seg = 24) {
  const pos: number[] = []
  const uv: number[] = []
  const depth: number[] = []
  const kind: number[] = []
  const out: number[] = []
  const idx: number[] = []
  const hw = aspect / 2
  const add = (x: number, y: number, dp: number, k: number, ox = 0, oy = 0) => {
    pos.push(x, y, 0); uv.push(x / aspect + 0.5, y + 0.5); depth.push(dp); kind.push(k); out.push(ox, oy)
    return pos.length / 3 - 1
  }
  const grid = (dp: number, k: number, flip: boolean) => {
    const base = pos.length / 3
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) add(-hw + (i / seg) * aspect, -0.5 + j / seg, dp, k)
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i
      const b = a + 1
      const c = a + seg + 1
      const d = c + 1
      if (flip) idx.push(a, c, b, b, c, d)
      else idx.push(a, b, c, b, d, c)
    }
  }
  grid(1, 1, true) // back plate, facing -z
  // the edge: a strip around the rounded perimeter, counter-clockwise from +z
  const ring: [number, number, number, number][] = []
  const corners: [number, number, number][] = [[hw - CORNER, -0.5 + CORNER, -Math.PI / 2], [hw - CORNER, 0.5 - CORNER, 0], [-hw + CORNER, 0.5 - CORNER, Math.PI / 2], [-hw + CORNER, -0.5 + CORNER, Math.PI]]
  for (const [cx, cy, a0] of corners) {
    for (let k = 0; k <= 4; k++) {
      const a = a0 + (k / 4) * (Math.PI / 2)
      ring.push([cx + Math.cos(a) * CORNER, cy + Math.sin(a) * CORNER, Math.cos(a), Math.sin(a)])
    }
  }
  const M = ring.length
  const front = ring.map(([x, y, ox, oy]) => add(x, y, 0, 2, ox, oy))
  const back = ring.map(([x, y, ox, oy]) => add(x, y, 1, 2, ox, oy))
  for (let i = 0; i < M; i++) {
    const i2 = (i + 1) % M
    idx.push(front[i], back[i], back[i2], front[i], back[i2], front[i2])
  }
  grid(0, 0, false) // the printed face, facing +z, drawn last
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1))
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 2))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

// the mass: a spring that every card shares (so shapes stay rigid), settling in
// ~0.4 s with one barely-there overshoot, like something with weight
const GROUP = 5 // cards per shape
const MASS_W = 11
const MASS_Z = 0.82
const FOLLOW = MASS_W / (2 * MASS_Z) // rotation and scale follow at the same pace as position

const _v = new THREE.Vector3()
const _a = new THREE.Vector3()
const _n = new THREE.Vector3()
const _d = new THREE.Vector3()
const _m = new THREE.Vector3()
const _s = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _qa = new THREE.Quaternion()
const _qb = new THREE.Quaternion()
const _qc = new THREE.Quaternion()
const _clip = new THREE.Vector4()
const _w = new THREE.Vector3()
const _euler = new THREE.Euler()
const _T = new Float32Array(4)
const AX = new THREE.Vector3(1, 0, 0)
const AY = new THREE.Vector3(0, 1, 0)

export class Stage {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100)
  cards: Card[] = []
  rands: Rand[]
  intro = 0
  hovered = -1
  hoverEnabled = true
  reduced: boolean
  cardAspect: number
  private textures: THREE.Texture[]
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2(9, 9)
  private pointerPx = { x: -1, y: -1 }
  private backdrops: Backdrop[] = []
  private backGeo = new THREE.PlaneGeometry(1, 1)
  private frameCache = new Map<Element, Frame>()
  private radiusCache = new Map<Element, number>()
  private frameId = 0
  private vpFrame: Frame = { c: new THREE.Vector3(), unit: 1, A: 1, B: 1, clip: null, radius: 0, id: 0 }
  private vw = 1
  private vh = 1
  private pxToWorld = 1
  private morph: { t: number; dur: number } | null = null
  // a clip rect a full viewport past every edge: "no clip", in device pixels
  private openClip = new THREE.Vector4()
  private disc: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; w: number; angle: number; omega: number; lastSpin: number; lastScroll: number } | null = null
  private globalBend = 0

  constructor(canvas: HTMLCanvasElement, sources: (HTMLCanvasElement | HTMLImageElement)[], opts: { posters: number[]; base: number; reduced: boolean; cardAspect: number }) {
    this.reduced = opts.reduced
    this.cardAspect = opts.cardAspect
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setClearColor(0x000000, 0)
    this.camera.position.set(0, 0, CAM_Z)

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy()
    this.textures = sources.map((src) => {
      const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = Math.min(8, maxAniso)
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
      return t
    })

    const geo = plateGeometry(opts.cardAspect)
    const shadowGeo = new THREE.PlaneGeometry(opts.cardAspect * 1.5, 1.5)
    const light = { value: new THREE.Vector2() }
    const spotDir = { value: new THREE.Vector2() }
    const spot = { value: 0 }
    const P = this.textures.length
    const rand = mulberry(41)
    const n = opts.posters.length
    this.posters = opts.posters.map((p) => p % P)
    this.base = opts.base
    for (let i = 0; i < n; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: CARD_VERT,
        fragmentShader: CARD_FRAG,
        transparent: true,
        // cards are layered back to front, not depth-tested against each other:
        // flying cards slide over and under, never slice through one another
        depthWrite: false,
        side: THREE.FrontSide,
        uniforms: {
          uMapA: { value: this.textures[this.posters[i]] },
          uMapB: { value: this.textures[(this.posters[i] + 3) % P] },
          uMix: { value: 0 },
          uVel: { value: new THREE.Vector2() },
          uDof: { value: 0 },
          uOpacity: { value: 0 },
          uAspect: { value: opts.cardAspect },
          uRadius: { value: 0.016 },
          uClip: { value: new THREE.Vector4(-1e5, -1e5, 1e5, 1e5) },
          uClipR: { value: 0 },
          uLift: { value: 0 },
          uCurve: { value: new THREE.Vector2() },
          uFlutter: { value: new THREE.Vector2() },
          uLight: light,
          uSpotDir: spotDir,
          uSpot: spot,
          uThick: { value: THICK },
          uMetal: { value: 0.42 + rand() * 0.2 },
        },
      }) as CardMat
      const mesh = new THREE.Mesh(geo, mat)
      mesh.frustumCulled = false
      this.scene.add(mesh)
      const shadowMat = new THREE.ShaderMaterial({
        vertexShader: SHADOW_VERT,
        fragmentShader: SHADOW_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uHalf: { value: new THREE.Vector2(opts.cardAspect / 2, 0.5) },
          uOff: { value: new THREE.Vector2() },
          uSoft: { value: 0.08 },
          uOpacity: { value: 0 },
          uClip: mat.uniforms.uClip, // the same rect as its card
          uClipR: mat.uniforms.uClipR,
        },
      })
      const shadow = new THREE.Mesh(shadowGeo, shadowMat)
      shadow.frustumCulled = false
      this.scene.add(shadow)
      this.cards.push({
        mesh, mat,
        r: { a: rand(), b: rand(), c: rand(), d: rand(), e: rand(), f: rand() },
        // streams in order: within the full set, or within its set of five
        order: i < opts.base ? i / Math.max(1, opts.base - 1) : ((i - opts.base) % GROUP) / (GROUP - 1),
        cur: makeState(), tgt: makeState(), sa: makeState(), sb: makeState(), from: makeState(),
        prevTgt: new THREE.Vector3(), prevPos: new THREE.Vector3(), blur: new THREE.Vector2(),
        jel: new Float32Array(8), vel: new THREE.Vector3(), acc: new THREE.Vector3(), tilt: new THREE.Vector2(),
        shadow, shadowMat, lift: 0, flash: 0, first: true, fromHidden: false,
      })
    }
    this.rands = this.cards.map((c) => c.r)
    this.groups = Math.floor((n - this.base) / GROUP)
    this.groupRands = Array.from({ length: this.groups }, (_, h) => this.rands.slice(this.base + h * GROUP, this.base + h * GROUP + GROUP))
    this.lightUniform = light
    this.spotDir = spotDir
    this.spot = spot
    this.resize()
  }

  private lightUniform: { value: THREE.Vector2 }
  private posters: number[] = []
  // the full set (cards 0..base-1) makes most shapes; "set" shapes (A day in
  // sound) are each made by their own five cards. Cards not in a shape wait off-screen.
  base = 0
  private groups = 0
  private groupRands: Rand[][] = []
  // the cover (and track) card i shows
  poster(i: number) { return this.posters[i] ?? 0 }
  private spotDir: { value: THREE.Vector2 }
  private spot: { value: number }
  private spotOn = 0
  // a key light follows a mouse pointer (not touch: there it would sit mid-screen)
  private finePointer = matchMedia('(pointer: fine)').matches
  private pointerSeen = false

  /* ---------------- vinyl record ---------------- */
  enableDisc() {
    if (this.disc) return
    const mat = new THREE.ShaderMaterial({
      vertexShader: BACK_VERT,
      fragmentShader: DISC_FRAG,
      transparent: true,
      // no depth: cards are layered over or under the record as whole plates
      // (see layerOnDisc), so a card can never be sliced by it
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: { uOpacity: { value: 0 }, uSpin: { value: 0 }, uSheen: { value: 0.7 }, uLabel: { value: makeLabel() } },
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    mesh.renderOrder = -2
    mesh.frustumCulled = false
    mesh.visible = false
    this.scene.add(mesh)
    this.disc = { mesh, mat, w: 0, angle: 0, omega: 0, lastSpin: 0, lastScroll: 0 }
  }

  // the record as a plane: centre, upward normal (toward the camera) and radius
  private discPlane = { on: false, c: new THREE.Vector3(), n: new THREE.Vector3(), r: 0 }

  // A card is drawn under the record or over it, whole. Over the record's face,
  // a card above the vinyl is in front and one below it is underneath; beyond the
  // rim, the nearer of card and record is in front (so a ring's back cards stand
  // behind the record and its front cards before it).
  private layerOnDisc(card: Card) {
    let order = 0
    const P = this.discPlane
    if (P.on && card.mesh.visible) {
      _v.subVectors(card.mesh.position, P.c)
      const hgt = _v.dot(P.n)
      _w.copy(_v).addScaledVector(P.n, -hgt)
      const over = _w.length() < P.r * 1.02
      const front = over ? hgt > 0 : card.mesh.position.z > P.c.z
      order = front ? 0 : -3
    }
    card.mesh.renderOrder = order
    card.shadow.renderOrder = order
  }

  private updateDisc(dt: number, a: KF, b: KF, t: number, fa: Frame, fb: Frame, ctx: StageCtx) {
    const d = this.disc!
    // the record leaves in the first half of a change and arrives in the second,
    // so it never lingers under the next scene
    const wT = a.form === 'vinyl' && b.form === 'vinyl' ? 1 : (a.form === 'vinyl' ? 1 - ramp(0, 0.55, t) : 0) + (b.form === 'vinyl' ? ramp(0.35, 1, t) : 0)
    d.w += (wT - d.w) * (1 - Math.exp(-5 * dt))
    const spinDelta = ctx.spin - d.lastSpin
    d.lastSpin = ctx.spin
    const scrollDelta = ctx.scroll - d.lastScroll
    d.lastScroll = ctx.scroll
    d.mesh.visible = d.w > 0.003 && this.intro > 0.5
    this.discPlane.on = d.mesh.visible
    if (!d.mesh.visible) return
    const fr = a.form === 'vinyl' ? fa : fb
    this.fillCtx(ctx, fr)
    const v = vinylDisc(ctx, this.base)
    _v.set(0, v.y, 0)
    offAxis(_v, fr.c, fr.unit, CAM_Z)
    d.mesh.position.copy(_v)
    // it grows out of its spindle, solid, rather than fading in see-through
    const e = easeOutCubic(d.w)
    const radius = Math.max(1e-4, v.R * fr.unit * e * (1 + ctx.beat * 0.012))
    d.mesh.scale.setScalar(radius)
    // turns with your scroll; spins at 33⅓ rpm only while music plays
    const target = ctx.playing ? 3.49 : 0
    d.omega += (target - d.omega) * (1 - Math.exp(-1.6 * dt))
    d.angle += d.omega * dt * (this.reduced ? 0.15 : 1) + scrollDelta * 2.2 + spinDelta * 2.6
    _qa.setFromAxisAngle(AX, v.tilt)
    _qb.setFromAxisAngle(AY, d.angle)
    _qc.setFromAxisAngle(AX, -Math.PI / 2)
    d.mesh.quaternion.copy(_qa).multiply(_qb).multiply(_qc)
    this.discPlane.c.copy(d.mesh.position)
    this.discPlane.n.set(0, 0, 1).applyQuaternion(d.mesh.quaternion)
    if (this.discPlane.n.z < 0) this.discPlane.n.negate()
    this.discPlane.r = radius
    const u = d.mat.uniforms
    u.uOpacity.value = clamp(d.w * 10)
    u.uSpin.value = d.angle
    u.uSheen.value = 0.75 + ctx.mx * 0.5
  }

  /* ---------------- DOM-tracked fills ---------------- */
  addBackdrop(el: Element, color: string, order = -10): THREE.Color {
    const mat = new THREE.ShaderMaterial({
      vertexShader: BACK_VERT,
      fragmentShader: BACK_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(color) }, uAspect: { value: 1 }, uRadius: { value: 0 }, uOpacity: { value: 1 } },
    })
    const mesh = new THREE.Mesh(this.backGeo, mat)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    this.scene.add(mesh)
    const b: Backdrop = { el, mesh, mat, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }
    this.backdrops.push(b)
    return mat.uniforms.uColor.value as THREE.Color
  }

  clearBackdrops() {
    this.backdrops.forEach((b) => { this.scene.remove(b.mesh); b.mat.dispose() })
    this.backdrops = []
    this.frameCache.clear()
    this.radiusCache.clear()
  }

  resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    this.vw = w
    this.vh = h
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.pxToWorld = (2 * H2) / h
    const dpr = this.renderer.getPixelRatio()
    this.openClip.set(-w * dpr, -h * dpr, 2 * w * dpr, 2 * h * dpr)
    const halfW = H2 * (w / h)
    const unit = Math.min(H2, halfW / 1.5)
    Object.assign(this.vpFrame, { unit, A: halfW / unit, B: H2 / unit })
    this.backdrops.forEach((b) => { b.radius = parseFloat(getComputedStyle(b.el).borderTopLeftRadius) || 0 })
    this.radiusCache.clear()
  }

  // fit info for a DOM element (or the viewport), cached per frame
  private frame(el: Element | null): Frame {
    if (!el || !el.isConnected) return this.vpFrame
    let f = this.frameCache.get(el)
    if (f && f.id === this.frameId) return f
    if (!f) { f = { c: new THREE.Vector3(), unit: 1, A: 1, B: 1, clip: new THREE.Vector4(), radius: 0, id: -1 }; this.frameCache.set(el, f) }
    const r = el.getBoundingClientRect()
    const k = this.pxToWorld
    const halfH = (r.height / 2) * k
    const halfW = (r.width / 2) * k
    f.c.set((r.left + r.width / 2 - this.vw / 2) * k, -(r.top + r.height / 2 - this.vh / 2) * k, 0)
    f.unit = Math.max(1e-4, Math.min(halfH, halfW / 1.5))
    f.A = halfW / f.unit
    f.B = halfH / f.unit
    const dpr = this.renderer.getPixelRatio()
    f.clip!.set(r.left * dpr, (this.vh - r.bottom) * dpr, r.right * dpr, (this.vh - r.top) * dpr)
    if (!this.radiusCache.has(el)) this.radiusCache.set(el, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
    f.radius = this.radiusCache.get(el)! * dpr
    f.id = this.frameId
    return f
  }

  private fillCtx(ctx: StageCtx, frame: Frame) {
    ctx.A = frame.A
    ctx.B = frame.B
    ctx.D = CAM_Z / frame.unit
    ctx.aspect = this.cardAspect
  }

  // Card i in keyframe kf. Most shapes are made by the full set; a "set" shape is
  // made by its own five cards. Every other card waits off-screen: sets still to
  // come wait below, sets already shown wait above, so on the way down an old set
  // leaves upward as the next one rises in. Exits (away, rise) are full-set moves.
  private evalInto(out: CardState, kf: KF, frame: Frame, i: number, ctx: StageCtx) {
    const N = this.cards.length
    const exit = kf.form === 'away' || kf.form === 'rise'
    let wait: 'away' | 'rise'
    if (i < this.base) {
      if (!kf.set) {
        ctx.r = this.rands
        this.fillCtx(ctx, frame)
        ;(FORMS[kf.form] || FORMS.cloud)(out, i, this.base, ctx)
        offAxis(out.p, frame.c, frame.unit, CAM_Z)
        out.s *= frame.unit
        out.park = exit
        return out
      }
      // the full set steps aside for the sets: up on the way in, down on the way out
      wait = kf.k < this.groups / 2 ? 'rise' : 'away'
    } else {
      const m = Math.floor((i - this.base) / GROUP)
      if (kf.set && m === kf.k) {
        ctx.r = this.groupRands[m]
        this.fillCtx(ctx, frame)
        ;(FORMS[kf.form] || FORMS.cloud)(out, (i - this.base) % GROUP, GROUP, ctx)
        offAxis(out.p, frame.c, frame.unit, CAM_Z)
        out.s *= frame.unit
        out.park = false
        return out
      }
      wait = m > kf.k ? 'away' : 'rise'
    }
    // waiting off-screen, placed against the viewport (not the frame), so it is
    // out of sight wherever the shape sits
    const f = this.vpFrame
    ctx.r = this.rands
    this.fillCtx(ctx, f)
    FORMS[wait](out, i, N, ctx)
    offAxis(out.p, f.c, f.unit, CAM_Z)
    out.s *= f.unit
    out.park = true
    return out
  }

  // a curved flight from A to B at eased progress e
  private flight(out: CardState, A: CardState, B: CardState, e: number, card: Card) {
    _d.subVectors(B.p, A.p)
    const L = _d.length()
    _m.addVectors(A.p, B.p).multiplyScalar(0.5)
    // a gentle swoop toward the camera and a slight sideways swing; the side
    // alternates smoothly along the index so a stream of cards ripples like a
    // ribbon. Kept shallow: a big swoop balloons cards past their neighbours.
    _s.set(-_d.y, _d.x, 0)
    if (_s.lengthSq() > 1e-6) _s.normalize()
    const side = Math.sin(card.order * Math.PI * 2.4 + 0.6)
    _m.x += _s.x * L * 0.08 * side
    _m.y += _s.y * L * 0.08 * side + L * 0.035
    _m.z = Math.min(_m.z + L * 0.12, Math.max(_m.z, CAM_Z * 0.12))
    const u = 1 - e
    out.p.set(
      u * u * A.p.x + 2 * u * e * _m.x + e * e * B.p.x,
      u * u * A.p.y + 2 * u * e * _m.y + e * e * B.p.y,
      u * u * A.p.z + 2 * u * e * _m.z + e * e * B.p.z,
    )
    // the turn leads the travel a little, so a card faces its new shape as it lands
    const eR = smootherstep(clamp(e * 1.15))
    out.q.slerpQuaternions(A.q, B.q, eR)
    // a light bank mid-flight, scaled by how far the card travels; small enough
    // that a card never turns edge-on, and gone early when landing in a stack
    _q.setFromAxisAngle(AY, Math.sin(Math.PI * e) * Math.min(0.32, L * 0.07) * (side >= 0 ? 1 : -1) * landing(e, B.j))
    out.q.multiply(_q)
    // size changes evenly to the eye (geometric), so small → large never lurches
    out.s = A.s > 1e-4 && B.s > 1e-4 ? A.s * Math.pow(B.s / A.s, e) : A.s + (B.s - A.s) * e
    out.o = A.o + (B.o - A.o) * e
    out.mix = A.mix + (B.mix - A.mix) * e
    out.cx = A.cx + (B.cx - A.cx) * eR
    out.cy = A.cy + (B.cy - A.cy) * eR
    out.j = A.j + (B.j - A.j) * e
  }

  // on a page change: everything streams from where it is now to the new page
  beginMorph(dur = 1.9) {
    this.cards.forEach((c) => {
      c.from.p.copy(c.cur.p); c.from.q.copy(c.cur.q); c.from.s = c.cur.s; c.from.o = c.cur.o; c.from.mix = c.cur.mix
      c.from.cx = c.cur.cx; c.from.cy = c.cur.cy; c.from.j = c.cur.j
      c.fromHidden = !c.mesh.visible
    })
    this.morph = { t: 0, dur }
  }

  setPointer(clientX: number, clientY: number) {
    this.pointerPx.x = clientX
    this.pointerPx.y = clientY
    this.pointer.set((clientX / this.vw) * 2 - 1, -(clientY / this.vh) * 2 + 1)
    this.pointerSeen = true
  }

  flash(i: number) {
    const c = this.cards[i]
    if (c) c.flash = 1
  }

  pick(force = false) {
    if (!force && (!this.hoverEnabled || this.reduced)) return -1
    const { x, y } = this.pointerPx
    if (x < 0) return -1
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const dpr = this.renderer.getPixelRatio()
    let best = -1
    let bestD = Infinity
    for (let i = 0; i < this.cards.length; i++) {
      const c = this.cards[i]
      if (!c.mesh.visible || c.cur.o < 0.6) continue
      // only the part of a card its clip rect lets through can be picked
      const cl = c.mat.uniforms.uClip.value as THREE.Vector4
      const gx = x * dpr
      const gy = (this.vh - y) * dpr
      if (gx < cl.x || gx > cl.z || gy < cl.y || gy > cl.w) continue
      const hit = this.raycaster.intersectObject(c.mesh, false)[0]
      if (hit && hit.distance < bestD) { bestD = hit.distance; best = i }
    }
    return best
  }

  update(dt: number, blend: Blend, ctx: StageCtx) {
    this.frameId++
    ctx.r = this.rands
    this.globalBend += (clamp(ctx.vel * 0.012, -1, 1) - this.globalBend) * 0.12
    this.lightUniform.value.set(ctx.mx, ctx.my)
    // the key light sits where the pointer is: a flat cover at z = 0 reflects it
    // right under the cursor (the visible half-extent at z = 0 is H2·aspect × H2)
    this.spotOn += ((this.finePointer && this.pointerSeen && !this.reduced ? 1 : 0) - this.spotOn) * (1 - Math.exp(-3 * dt))
    this.spot.value = this.spotOn
    this.spotDir.value.set((ctx.mx * H2 * (this.vw / this.vh)) / CAM_Z, (ctx.my * H2) / CAM_Z)
    this.hovered = this.pick()
    const { a, b, t } = blend
    const fa = this.frame(a.el)
    const fb = this.frame(b.el)
    const changing = a.form !== b.form || a.el !== b.el
    if (this.disc) this.updateDisc(dt, a, b, t, fa, fb, ctx)
    else this.discPlane.on = false
    const k = 1 - Math.exp(-DAMP * dt)
    const kf = 1 - Math.exp(-FOLLOW * dt)
    const kLift = 1 - Math.exp(-10 * dt)

    let mt = 1
    if (this.morph) {
      this.morph.t += dt
      mt = clamp(this.morph.t / this.morph.dur)
      if (mt >= 1) this.morph = null
    }

    for (let i = 0; i < this.cards.length; i++) {
      const card = this.cards[i]
      const { tgt, cur, sa, sb, mat } = card
      // ordered stream: card 0 departs first, the last card departs last
      // a gentle ease keeps each card's flight in step with the scroll
      const lt = clamp((t - card.order * STREAM) / (1 - STREAM))
      const e = changing ? smootherstep(lt) : 0
      let fly = changing ? Math.sin(Math.PI * e) * landing(e, sb.j) : 0

      this.evalInto(sa, a, fa, i, ctx)
      if (e > 0) {
        this.evalInto(sb, b, fb, i, ctx)
        this.flight(tgt, sa, sb, e, card)
      } else {
        tgt.p.copy(sa.p); tgt.q.copy(sa.q); tgt.s = sa.s; tgt.o = sa.o; tgt.mix = sa.mix; tgt.cx = sa.cx; tgt.cy = sa.cy; tgt.j = sa.j
      }
      // a card waiting off-screen on both sides of this change stays out of sight:
      // it jumps between waiting spots instead of sweeping across the screen
      let parked = e > 0 ? sa.park && sb.park : sa.park

      // clip to DOM frames by moving the clip rect itself: it opens out past the
      // viewport as a card leaves a frame, and closes onto the next frame only as
      // the card lands inside it
      const clip = mat.uniforms.uClip.value as THREE.Vector4
      let clipR: number
      if (fa.clip && fa === fb) {
        clip.copy(fa.clip)
        clipR = fa.radius
      } else {
        const leave = fa.clip ? ramp(0, 0.3, e) : 1
        const enter = fb.clip ? ramp(0.72, 1, e) : 0
        clip.copy(fa.clip ?? this.openClip).lerp(this.openClip, leave)
        clipR = (fa.clip ? fa.radius : 0) * (1 - leave)
        if (fb.clip && enter > 0) { clip.lerp(fb.clip, enter); clipR += (fb.radius - clipR) * enter }
      }

      // page change: stream from the frozen snapshot into the live target
      if (mt < 1) {
        const me = smootherstep(clamp((mt - card.order * MORPH_STREAM) / (1 - MORPH_STREAM)))
        fly = Math.max(fly, Math.sin(Math.PI * me) * landing(me, tgt.j))
        sb.p.copy(tgt.p); sb.q.copy(tgt.q); sb.s = tgt.s; sb.o = tgt.o; sb.mix = tgt.mix; sb.cx = tgt.cx; sb.cy = tgt.cy; sb.j = tgt.j
        this.flight(tgt, card.from, sb, me, card)
        parked = parked && card.fromHidden
        // the snapshot is unclipped: the target's frame closes in as the card lands
        const k2 = ramp(0.72, 1, me)
        _clip.copy(this.openClip).lerp(clip, k2)
        clip.copy(_clip)
        clipR *= k2
      }
      mat.uniforms.uClipR.value = clipR

      // intro: covers stream out of the centre in order
      if (this.intro < 1) {
        const ie = easeOutCubic(clamp(this.intro * 1.7 - card.order * 0.7))
        _v.set(0, -0.5, -7)
        tgt.p.lerpVectors(_v, tgt.p, ie)
        tgt.s *= 0.2 + 0.8 * ie
        tgt.o *= clamp(ie * 3)
      }

      if (parked) card.first = true
      // endless rows wrap around: teleport the wrap instead of sweeping across
      if (card.first) {
        card.vel.set(0, 0, 0)
        cur.p.copy(tgt.p); cur.q.copy(tgt.q); cur.s = tgt.s; cur.o = tgt.o; cur.mix = tgt.mix; cur.cx = tgt.cx; cur.cy = tgt.cy; cur.j = tgt.j
        card.prevPos.copy(cur.p)
        card.first = false
      } else if (tgt.p.distanceTo(card.prevTgt) > 3) {
        _v.subVectors(tgt.p, card.prevTgt)
        cur.p.add(_v)
        card.prevPos.add(_v)
      }
      card.prevTgt.copy(tgt.p)

      // mass: every card follows its target through the same spring, so shapes
      // stay rigid while the whole set carries weight, easing in and settling
      card.acc.set(0, 0, 0)
      const steps = dt > 1 / 50 ? 2 : 1
      const hs = dt / steps
      for (let st = 0; st < steps; st++) {
        _a.subVectors(tgt.p, cur.p).multiplyScalar(MASS_W * MASS_W).addScaledVector(card.vel, -2 * MASS_Z * MASS_W)
        card.vel.addScaledVector(_a, hs)
        cur.p.addScaledVector(card.vel, hs)
        card.acc.addScaledVector(_a, 1 / steps)
      }
      cur.q.slerp(tgt.q, kf)
      cur.s += (tgt.s - cur.s) * kf
      cur.o += (tgt.o - cur.o) * k
      cur.mix += (tgt.mix - cur.mix) * k
      cur.cx += (tgt.cx - cur.cx) * kf
      cur.cy += (tgt.cy - cur.cy) * kf
      cur.j += (tgt.j - cur.j) * kf
      // inertia: a heavy plate leans against its acceleration and rights itself
      const lean = this.reduced ? 0 : 0.0022
      const tx = clamp(card.acc.y * lean, -0.16, 0.16)
      const ty = clamp(-card.acc.x * lean, -0.16, 0.16)
      card.tilt.x += (tx - card.tilt.x) * kf
      card.tilt.y += (ty - card.tilt.y) * kf

      card.lift += ((i === this.hovered ? 1 : 0) - card.lift) * kLift
      card.flash *= Math.exp(-dt * 3)
      const lift = Math.min(1.6, card.lift + card.flash * 1.4)
      card.mesh.position.copy(cur.p)
      if (lift > 0.001) {
        _v.set(0, 0, 1).applyQuaternion(cur.q)
        if (_v.z < 0) _v.negate()
        card.mesh.position.addScaledVector(_v, lift * cur.s * 0.22)
      }
      _q.setFromEuler(_euler.set(card.tilt.x, card.tilt.y, 0))
      card.mesh.quaternion.copy(_q).multiply(cur.q)
      // heavy plates barely pulse with the kick
      const pulse = 1 + ctx.beat * 0.022 * (0.4 + card.r.a * 0.9)
      const scl = Math.max(cur.s * (1 + lift * 0.06) * pulse, 1e-4)
      card.mesh.scale.setScalar(scl)
      mat.uniforms.uLift.value = lift
      card.mesh.visible = cur.o > 0.003 && !parked
      this.layerOnDisc(card)

      // contact shadow: just behind its own card (so it sorts between the card and
      // whatever lies under it), offset down-screen, softer and wider as the card lifts
      const sh = card.shadow
      _n.set(0, 0, 1).applyQuaternion(card.mesh.quaternion)
      const facing = _n.z
      if (facing < 0) _n.negate()
      sh.visible = card.mesh.visible && Math.abs(facing) > 0.2
      if (sh.visible) {
        sh.position.copy(card.mesh.position).addScaledVector(_n, -0.006 * scl)
        sh.quaternion.copy(card.mesh.quaternion)
        sh.scale.setScalar(scl)
        // "down the screen", expressed in the card's own plane
        _qa.copy(card.mesh.quaternion).invert()
        _v.set(0.15, -1, 0).applyQuaternion(_qa)
        const sm = card.shadowMat.uniforms
        const reach = 0.035 + lift * 0.05
        ;(sm.uOff.value as THREE.Vector2).set(_v.x * reach, _v.y * reach)
        sm.uSoft.value = 0.05 + lift * 0.05
        const flat = 1 - clamp((Math.abs(cur.cx) + Math.abs(cur.cy)) * 4)
        sm.uOpacity.value = cur.o * (0.62 - lift * 0.12) * Math.min(1, Math.abs(facing) * 1.6) * flat
      }

      // velocity → motion blur streak and paper bend
      if (!this.reduced && dt > 0) {
        _v.subVectors(cur.p, card.prevPos).divideScalar(dt)
        _q.copy(cur.q).invert()
        _v.applyQuaternion(_q)
        const size = Math.max(cur.s, 0.05)
        // resting shapes keep a faint streak; flights get the full lens smear
        // capped low: eight taps spread wide read as stepped ghost copies
        const smear = 1.1 * (0.12 + 0.88 * fly)
        let bx = (_v.x / (size * this.cardAspect)) * (1 / 60) * smear
        let by = (_v.y / size) * (1 / 60) * smear
        const len = Math.hypot(bx, by)
        if (len > 0.06) { bx *= 0.06 / len; by *= 0.06 / len }
        const kb = 1 - Math.exp(-18 * dt)
        card.blur.x += (bx - card.blur.x) * kb
        card.blur.y += (by - card.blur.y) * kb
        ;(mat.uniforms.uVel.value as THREE.Vector2).copy(card.blur)
        // depth of field softens only cards well behind the shape, never the front
        mat.uniforms.uDof.value = clamp((-cur.p.z - 1.2) * 0.005, 0, 0.02)
        // jelly: air pushes on the card in proportion to its speed, mostly while it
        // flies between shapes; springs carry it past the target and back
        const air = (0.3 + 0.7 * fly) * Math.max(cur.j, fly)
        const vx = _v.x / size
        const vy = _v.y / size
        const vz = _v.z / size
        const j = card.jel
        const h = Math.min(dt, 1 / 30)
        // metal plates: a slight flex under load, no paper flutter
        _T[0] = clamp(vz * 0.05 * air, -0.45, 0.45) // bow across the width
        _T[1] = clamp(vz * 0.04 * air + this.globalBend * 0.12, -0.45, 0.45) // bow along the height
        _T[2] = clamp(-vx * 0.015 * air, -0.25, 0.25) // edge flex across x
        _T[3] = clamp(-vy * 0.015 * air, -0.25, 0.25) // edge flex across y
        // stiff springs, damped to ζ ≈ 0.8: the flex springs back once, then holds
        for (let m = 0; m < 4; m++) {
          const acc = 180 * (_T[m] - j[m * 2]) - 21 * j[m * 2 + 1]
          j[m * 2 + 1] += acc * h
          j[m * 2] += j[m * 2 + 1] * h
        }
        // a card landing in a stack settles flat with its neighbours: the wobble it
        // carries in from the flight is scaled by what the shape allows
        const allow = Math.max(cur.j, fly)
        ;(mat.uniforms.uCurve.value as THREE.Vector2).set(clamp(cur.cx + j[0] * allow, -2.6, 2.6), clamp(cur.cy + j[2] * allow, -2.6, 2.6))
        ;(mat.uniforms.uFlutter.value as THREE.Vector2).set(j[4] * allow, j[6] * allow)
      } else {
        ;(mat.uniforms.uVel.value as THREE.Vector2).set(0, 0)
        mat.uniforms.uDof.value = 0
        ;(mat.uniforms.uCurve.value as THREE.Vector2).set(cur.cx, cur.cy)
        ;(mat.uniforms.uFlutter.value as THREE.Vector2).set(0, 0)
      }
      card.prevPos.copy(cur.p)

      mat.uniforms.uOpacity.value = cur.o
      mat.uniforms.uMix.value = cur.mix
    }


    // backdrops follow their DOM rects exactly (they sit on the z = 0 plane)
    for (const bd of this.backdrops) {
      if (!bd.el.isConnected) { bd.mesh.visible = false; continue }
      const r = bd.el.getBoundingClientRect()
      const on = r.bottom > 0 && r.top < this.vh && r.width > 0
      bd.mesh.visible = on
      if (!on) continue
      const kk = this.pxToWorld
      bd.mesh.position.set((r.left + r.width / 2 - this.vw / 2) * kk, -(r.top + r.height / 2 - this.vh / 2) * kk, 0)
      bd.mesh.scale.set(r.width * kk, r.height * kk, 1)
      bd.mat.uniforms.uAspect.value = r.width / r.height
      bd.mat.uniforms.uRadius.value = Math.min(0.5, bd.radius / r.height)
    }

    this.renderer.render(this.scene, this.camera)
  }
}

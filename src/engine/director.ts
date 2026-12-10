import type { Blend, KF } from './stage'
import { sectionY } from './util'

// [section selector, progress inside the section, formation, frame selector?, 'set'?]
// 'set': the shape is made by its own set of five covers instead of the full set
export type KeyframeDef = [string, number, string, string?, 'set'?]

/* ------------------------------------------------------------------ *
 * Turns the scroll position into a blend between two keyframes.
 * The single set of covers morphs from one keyframe to the next.
 * ------------------------------------------------------------------ */
export class Director {
  kf: KF[]
  constructor(defs: KeyframeDef[], root: ParentNode = document) {
    this.kf = defs.map(([sec, p, form, frame]) => ({
      sec: root.querySelector(sec),
      p,
      form,
      el: frame ? root.querySelector(frame) : null,
      y: 0,
      k: -1,
      set: false,
    }))
    this.kf.forEach((k, i) => { if (!k.sec) console.warn('[director] section not found', defs[i]) })
    // number the "set" shapes in page order: each new one gets the next set of
    // five covers (variants of one shape, like fanClosed → fanOpen, keep theirs).
    // Other keyframes are -1 before the sets and 999 after them.
    let k = -1
    let prev = ''
    const firstSet = defs.findIndex((d) => d[4] === 'set')
    this.kf.forEach((kf, i) => {
      if (defs[i][4] === 'set') {
        kf.set = true
        const shape = `${kf.form.replace(/(Closed|Open|A|B)$/, '')}|${defs[i][3] ?? ''}`
        if (shape !== prev) { k++; prev = shape }
        kf.k = k
      } else kf.k = firstSet < 0 || i < firstSet ? -1 : 999
    })
  }
  measure() {
    this.kf.forEach((k) => { k.y = k.sec ? sectionY(k.sec, k.p) : 0 })
    // keep strictly increasing so a blend always has a direction
    for (let i = 1; i < this.kf.length; i++) if (this.kf[i].y <= this.kf[i - 1].y) this.kf[i].y = this.kf[i - 1].y + 1
  }
  at(y: number): Blend {
    const k = this.kf
    if (y <= k[0].y) return { a: k[0], b: k[0], t: 0 }
    for (let i = 0; i < k.length - 1; i++) {
      if (y < k[i + 1].y) return { a: k[i], b: k[i + 1], t: (y - k[i].y) / (k[i + 1].y - k[i].y) }
    }
    const last = k[k.length - 1]
    return { a: last, b: last, t: 0 }
  }
}

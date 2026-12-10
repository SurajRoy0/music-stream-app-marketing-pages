// Generative music engine. Every sound on the site is synthesised here, live,
// with the Web Audio API: no audio files, nothing to license. A preset is a
// groove (tempo, scale, chord progression, drum and synth patterns); the
// sequencer schedules notes ~120 ms ahead so timing stays tight while the
// page is busy rendering WebGL.
//
// The visuals listen back: `beat` jumps to 1 on every kick and decays, and
// `bands` holds eight smoothed frequency bands from an analyser.

const SCALES: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
}

export interface Preset {
  bpm: number; root: number; scale: string; prog: number[]
  kick: string; clap: string; hat: string; ohat: string; bass: string; arp: string
  arpOct: number; pad: number; bright: number; swing: number
}
export interface Track { preset: string; transpose?: number }
type Listener = (type: string, e: Engine) => void

// patterns are 16 steps; 'x' = hit, 'X' = accent
export const PRESETS: Record<string, Preset> = {
  intro: {
    bpm: 98, root: 45, scale: 'minor', prog: [0, 5, 2, 6],
    kick: 'x.........x.....', clap: '....x.......x...', hat: '..x...x...x...x.', ohat: '',
    bass: 'x..x......x..x..', arp: 'x..x..x...x..x..', arpOct: 2, pad: 1, bright: 0.45, swing: 0.12,
  },
  commute: {
    bpm: 112, root: 48, scale: 'major', prog: [0, 4, 5, 3],
    kick: 'x...x...x...x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '',
    bass: 'x...x.x.x...x.x.', arp: 'x..x..x.x..x..x.', arpOct: 2, pad: 0.8, bright: 0.65, swing: 0.04,
  },
  focus: {
    bpm: 84, root: 50, scale: 'lydian', prog: [0, 1, 4, 5],
    kick: 'x.........x.....', clap: '', hat: '....x.......x...', ohat: '',
    bass: 'x.......x.......', arp: 'x...x...x...x...', arpOct: 2, pad: 1, bright: 0.32, swing: 0.1,
  },
  workout: {
    bpm: 128, root: 43, scale: 'minor', prog: [0, 0, 5, 6],
    kick: 'X...X...X...X...', clap: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.',
    bass: '..xx..xx..xx..xx', arp: 'xxxxxxxxxxxxxxxx', arpOct: 2, pad: 0.55, bright: 0.85, swing: 0,
  },
  chill: {
    bpm: 86, root: 52, scale: 'dorian', prog: [0, 3, 0, 4],
    kick: 'x......x..x.....', clap: '....x.......x...', hat: '..x...x.x.x...x.', ohat: '',
    bass: 'x......x..x.....', arp: 'x.....x.....x...', arpOct: 2, pad: 1, bright: 0.38, swing: 0.22,
  },
  party: {
    bpm: 122, root: 45, scale: 'minor', prog: [0, 5, 6, 4],
    kick: 'X...X...X...X...', clap: '....x.......x...', hat: '.x.x.x.x.x.x.x.x', ohat: '..x...x...x...x.',
    bass: 'x.xx..x.x.xx..x.', arp: 'x.x.x.xxx.x.x.xx', arpOct: 2, pad: 0.7, bright: 0.78, swing: 0.02,
  },
  drive: {
    bpm: 100, root: 42, scale: 'minor', prog: [0, 5, 6, 4],
    kick: 'x...x...x...x...', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '',
    bass: 'xxxxxxxxxxxxxxxx', arp: 'x..x..x..x..x.x.', arpOct: 2, pad: 0.9, bright: 0.55, swing: 0,
  },
  sleep: {
    bpm: 64, root: 41, scale: 'major', prog: [0, 3, 5, 4],
    kick: '', clap: '', hat: '', ohat: '',
    bass: 'x...............', arp: 'x.......x.......', arpOct: 2, pad: 1, bright: 0.22, swing: 0,
  },
}

const ARP_SEQ = [0, 1, 2, 3, 2, 1, 4, 2, 0, 2, 1, 3, 4, 3, 2, 1]
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

let noiseBuf: AudioBuffer | undefined
function noise(ctx: BaseAudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return (noiseBuf = b)
}

function impulse(ctx: BaseAudioContext, sec = 2.6, decay = 3.2) {
  const len = Math.floor(ctx.sampleRate * sec)
  const b = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
  }
  return b
}

export class Engine {
  ctx!: AudioContext
  playing = false
  track: Track = { preset: 'intro', transpose: 0 }
  override: string | null = null // a scroll section can take over the groove (moods)
  cur: Preset = PRESETS.intro
  curT = 0
  step = 0
  bar = 0
  nextTime = 0
  timer: ReturnType<typeof setInterval> | undefined
  kicks: number[] = []
  beat = 0
  level = 0
  bands = new Float32Array(8)
  elapsed = 0 // seconds of music played on this track
  pending = false
  muffled = false
  chord: number[] | null = null
  private listeners = new Set<Listener>()
  private bus!: GainNode
  private drums!: GainNode
  private tone!: BiquadFilterNode
  private comp!: DynamicsCompressorNode
  private out!: GainNode
  private analyser!: AnalyserNode
  private freq!: Uint8Array<ArrayBuffer>
  private verb!: ConvolverNode
  private delay!: DelayNode
  private bend!: ConstantSourceNode

  on(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  emit(type: string) { this.listeners.forEach((fn) => fn(type, this)) }

  get supported() { return !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext) }

  init() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = (this.ctx = new AC())
    this.bus = ctx.createGain()
    this.bus.gain.value = 0.62
    this.drums = ctx.createGain()
    this.drums.gain.value = 0.9
    this.tone = ctx.createBiquadFilter()
    this.tone.type = 'lowpass'
    this.tone.frequency.value = 18000
    this.tone.Q.value = 0.8
    this.comp = ctx.createDynamicsCompressor()
    this.comp.threshold.value = -16
    this.comp.ratio.value = 4
    this.comp.attack.value = 0.004
    this.comp.release.value = 0.2
    this.out = ctx.createGain()
    this.out.gain.value = 0
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 512
    this.analyser.smoothingTimeConstant = 0.7
    this.freq = new Uint8Array(this.analyser.frequencyBinCount)

    this.bus.connect(this.tone)
    this.drums.connect(this.tone)
    this.tone.connect(this.comp).connect(this.out)
    this.out.connect(this.analyser)
    this.analyser.connect(ctx.destination)

    // reverb send
    this.verb = ctx.createConvolver()
    this.verb.buffer = impulse(ctx)
    const verbOut = ctx.createGain()
    verbOut.gain.value = 0.34
    this.verb.connect(verbOut).connect(this.tone)
    // tempo-synced echo send
    this.delay = ctx.createDelay(1.5)
    const fb = ctx.createGain()
    fb.gain.value = 0.34
    const dl = ctx.createBiquadFilter()
    dl.type = 'lowpass'
    dl.frequency.value = 2600
    const dOut = ctx.createGain()
    dOut.gain.value = 0.45
    this.delay.connect(dl).connect(fb).connect(this.delay)
    dl.connect(dOut).connect(this.tone)

    // one pitch-bend source feeds every pitched voice (record scratching)
    this.bend = ctx.createConstantSource()
    this.bend.offset.value = 0
    this.bend.start()

    document.addEventListener('visibilitychange', () => {
      if (!this.playing) return
      if (document.hidden) this.ctx.suspend()
      else this.ctx.resume().then(() => { this.nextTime = this.ctx.currentTime + 0.06 })
    })
  }

  /* ---------------- transport ---------------- */
  async play() {
    if (!this.supported) return
    if (!this.ctx) this.init()
    try { await this.ctx.resume() } catch { return }
    if (this.playing) return
    this.playing = true
    const now = this.ctx.currentTime
    this.applyPreset(true)
    this.nextTime = now + 0.06
    this.step = 0
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0.95, now, 0.35)
    this.tone.frequency.cancelScheduledValues(now)
    this.tone.frequency.setTargetAtTime(this.muffled ? 700 : 18000, now, 0.3)
    clearInterval(this.timer)
    this.timer = setInterval(() => this.schedule(), 25)
    this.emit('play')
  }

  pause() {
    if (!this.playing) return
    this.playing = false
    clearInterval(this.timer)
    const now = this.ctx.currentTime
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0, now, 0.12)
    this.kicks.length = 0
    this.emit('pause')
  }

  toggle() { return this.playing ? this.pause() : this.play() }

  // a page transition: sweep the filter down and fade
  fadeOut(sec = 0.7) {
    if (!this.ctx || !this.playing) return
    const now = this.ctx.currentTime
    this.tone.frequency.cancelScheduledValues(now)
    this.tone.frequency.setTargetAtTime(380, now, sec / 3)
    this.out.gain.setTargetAtTime(0, now + sec * 0.3, sec / 3)
  }

  // underwater feel while a menu covers the page
  muffle(on: boolean) {
    this.muffled = on
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.tone.frequency.cancelScheduledValues(now)
    this.tone.frequency.setTargetAtTime(on ? 700 : 18000, now, 0.2)
  }

  // audio "quality": 0 = a muffled low-bitrate feel, 1 = wide open
  quality(v: number) {
    if (!this.ctx || this.muffled) return
    const now = this.ctx.currentTime
    const f = 900 * Math.pow(18000 / 900, clamp(v, 0, 1))
    this.tone.frequency.cancelScheduledValues(now)
    this.tone.frequency.setTargetAtTime(f, now, 0.08)
  }

  // record scratch: v in -1..1
  scratch(v: number) {
    if (!this.ctx || !this.playing) return
    const now = this.ctx.currentTime
    this.bend.offset.cancelScheduledValues(now)
    this.bend.offset.setTargetAtTime(clamp(v, -1, 1) * 1400, now, 0.025)
  }
  release() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.bend.offset.cancelScheduledValues(now)
    this.bend.offset.setTargetAtTime(0, now, 0.12)
  }

  setTrack(track: Track) {
    this.track = track
    this.elapsed = 0
    this.pending = true
    this.emit('track')
  }

  // null to hand control back to the current track
  setOverride(key: string | null) {
    if (this.override === key) return
    this.override = key
    this.pending = true
    this.emit('override')
  }

  get presetKey() { return this.override || this.track.preset }

  applyPreset(force = false) {
    if (!this.pending && !force) return
    this.pending = false
    this.cur = PRESETS[this.presetKey] || PRESETS.intro
    this.curT = this.override ? 0 : this.track.transpose || 0
    this.chord = null
  }

  /* ---------------- sequencer ---------------- */
  schedule() {
    const ctx = this.ctx
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.scheduleStep(this.step, this.nextTime)
      const p = this.cur
      this.nextTime += 60 / p.bpm / 4
      this.step++
    }
  }

  chordAt(p: Preset, deg: number) {
    const sc = SCALES[p.scale]
    const notes = []
    for (let k = 0; k < 4; k++) {
      const d = deg + k * 2
      notes.push(p.root + this.curT + sc[d % 7] + 12 * Math.floor(d / 7))
    }
    return notes
  }

  scheduleStep(step: number, t0: number) {
    const s = step % 16
    // switch grooves on the beat so changes feel musical, not abrupt
    if (this.pending && s % 4 === 0) this.applyPreset()
    const p = this.cur
    const stepDur = 60 / p.bpm / 4
    const t = t0 + (s % 2 ? p.swing * stepDur : 0)
    if (s === 0 || !this.chord) {
      if (s === 0) this.bar++
      this.chord = this.chordAt(p, p.prog[this.bar % p.prog.length])
      this.padChord(this.chord, t0, stepDur * (16 - s), p)
    }
    if (s === 0) this.elapsed += stepDur * 16
    this.delay.delayTime.setValueAtTime(stepDur * 3, t0)

    const hit = (pat: string) => pat && pat[s] !== '.' && pat[s] !== undefined
    const acc = (pat: string) => pat[s] === 'X'
    if (hit(p.kick)) this.kick(t0, acc(p.kick) ? 1 : 0.85)
    if (hit(p.clap)) this.clap(t)
    if (hit(p.hat)) this.hat(t, false, 0.07 + (s % 4 === 2 ? 0.05 : 0) + Math.random() * 0.02)
    if (hit(p.ohat)) this.hat(t, true, 0.08)
    if (hit(p.bass)) this.bassNote(this.chord![0] - 12, t, stepDur * 1.7, p)
    if (hit(p.arp)) {
      const ch = this.chord!
      const k = ARP_SEQ[(step + this.bar * 3) % ARP_SEQ.length]
      const m = (k === 4 ? ch[0] + 12 : ch[k]) + 12 * (p.arpOct - 1)
      this.pluck(m, t, stepDur * 0.9, p)
    }
  }

  /* ---------------- instruments ---------------- */
  kick(t: number, v = 1) {
    const { ctx } = this
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(155, t)
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
    o.connect(g).connect(this.drums)
    o.start(t)
    o.stop(t + 0.45)
    this.kicks.push(t)
  }

  noiseHit(t: number, type: BiquadFilterType, f: number, q: number, dur: number, gain: number, send = 0, offset = 0) {
    const { ctx } = this
    const src = ctx.createBufferSource()
    src.buffer = noise(ctx)
    const fl = ctx.createBiquadFilter()
    fl.type = type
    fl.frequency.value = f
    fl.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(gain, t + offset)
    g.gain.exponentialRampToValueAtTime(0.0001, t + offset + dur)
    src.connect(fl).connect(g).connect(this.drums)
    if (send) {
      const sg = ctx.createGain()
      sg.gain.value = send
      g.connect(sg).connect(this.verb)
    }
    src.start(t, Math.random() * 0.5)
    src.stop(t + offset + dur + 0.02)
  }

  clap(t: number) {
    this.noiseHit(t, 'bandpass', 1500, 0.9, 0.03, 0.32)
    this.noiseHit(t, 'bandpass', 1300, 0.8, 0.2, 0.42, 0.35, 0.012)
    // claps nudge the visuals too, but softer: stored negative (see update)
    if (this.playing) this.kicks.push(-t)
  }

  hat(t: number, open: boolean, gain: number) {
    this.noiseHit(t, 'highpass', open ? 6500 : 8000, 0.7, open ? 0.24 : 0.04, gain)
  }

  osc(type: OscillatorType, midi: number, t: number, dur: number, { gain = 0.2, a = 0.005, rel = 0.12, cutoff = 4000, fenv = 0, q = 0.8, detune = 0, verb = 0, echo = 0 }: { gain?: number; a?: number; rel?: number; cutoff?: number; fenv?: number; q?: number; detune?: number; verb?: number; echo?: number }) {
    const { ctx } = this
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = mtof(midi)
    o.detune.value = detune
    this.bend.connect(o.detune)
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.Q.value = q
    if (fenv) {
      f.frequency.setValueAtTime(cutoff + fenv, t)
      f.frequency.exponentialRampToValueAtTime(Math.max(60, cutoff), t + Math.max(0.05, dur))
    } else f.frequency.value = cutoff
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(gain, t + a)
    g.gain.setTargetAtTime(0, t + Math.max(a, dur), rel / 3)
    o.connect(f).connect(g).connect(this.bus)
    if (verb) { const s = ctx.createGain(); s.gain.value = verb; g.connect(s).connect(this.verb) }
    if (echo) { const s = ctx.createGain(); s.gain.value = echo; g.connect(s).connect(this.delay) }
    o.start(t)
    o.stop(t + Math.max(a, dur) + rel * 1.6)
    o.onended = () => { try { this.bend.disconnect(o.detune) } catch { /* already gone */ } }
  }

  padChord(notes: number[], t: number, dur: number, p: Preset) {
    if (!p.pad) return
    const cutoff = 500 + p.bright * 2200
    notes.forEach((m, i) => {
      const opts = { gain: 0.032 * p.pad, a: 0.5, rel: 1.4, cutoff, verb: 0.55 }
      this.osc('sawtooth', m + 12, t, dur, { ...opts, detune: -7 + i })
      this.osc('sawtooth', m + 12, t, dur, { ...opts, detune: 7 - i })
    })
  }

  bassNote(m: number, t: number, dur: number, p: Preset) {
    this.osc('sine', m, t, dur, { gain: 0.3, a: 0.004, rel: 0.1, cutoff: 900 })
    this.osc('sawtooth', m + 12, t, dur, { gain: 0.07, a: 0.004, rel: 0.08, cutoff: 160 + p.bright * 300, fenv: 900 * p.bright + 200, q: 5 })
  }

  pluck(m: number, t: number, dur: number, p: Preset) {
    const cutoff = 900 + p.bright * 3600
    this.osc('triangle', m, t, dur, { gain: 0.075, a: 0.003, rel: 0.35, cutoff, echo: 0.42, verb: 0.2 })
    this.osc('square', m, t, dur * 0.6, { gain: 0.016, a: 0.003, rel: 0.2, cutoff: cutoff * 0.8, fenv: 1800 })
  }

  /* ---------------- analysis, read every frame by the visuals ---------------- */
  update(dt: number) {
    const k = Math.exp(-dt * 7)
    if (!this.ctx || !this.playing) {
      this.beat *= k
      this.level *= k
      for (let i = 0; i < 8; i++) this.bands[i] *= k
      return
    }
    const now = this.ctx.currentTime
    while (this.kicks.length && Math.abs(this.kicks[0]) <= now) {
      const v = this.kicks.shift()!
      this.beat = Math.max(this.beat, v < 0 ? 0.45 : 1)
    }
    this.beat *= k
    this.analyser.getByteFrequencyData(this.freq)
    const N = this.freq.length
    let total = 0
    for (let b = 0; b < 8; b++) {
      // log-spaced bands from ~40 Hz to ~11 kHz
      const lo = Math.floor(Math.pow(N, b / 8)) + 1
      const hi = Math.max(lo + 1, Math.floor(Math.pow(N, (b + 1) / 8)) + 1)
      let s = 0
      for (let i = lo; i < hi && i < N; i++) s += this.freq[i]
      const v = s / (hi - lo) / 255
      const target = Math.min(1, v * (1 + b * 0.18))
      this.bands[b] += (target - this.bands[b]) * 0.35
      total += this.bands[b]
    }
    this.level += (total / 8 - this.level) * 0.2
  }

  // length of the current track in seconds (48 bars)
  get duration() { return (60 / (PRESETS[this.track.preset] || PRESETS.intro).bpm) * 4 * 48 }
}

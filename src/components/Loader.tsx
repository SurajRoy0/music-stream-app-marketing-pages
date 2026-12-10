import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site } from '../site/site'
import { store } from '../engine/util'
import { Mark } from './ui'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Builds the covers and the stage, then asks once about sound: browsers only
// allow audio after a click, and this site makes its own music.
export function Loader({ onDone }: { onDone: () => void }) {
  const el = useRef<HTMLDivElement>(null)
  const count = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const choose = useRef<(sound: boolean) => void>(() => {})
  const [gate, setGate] = useState<'none' | 'ask' | 'keep'>('none')
  const [chosen, setChosen] = useState(false)

  useEffect(() => {
    let shown = 0
    let target = 0
    const tick = () => {
      shown += (target - shown) * 0.12
      if (count.current) count.current.textContent = String(Math.round(shown * 100)).padStart(3, '0')
      bar.current?.style.setProperty('--p', shown.toFixed(3))
    }
    gsap.ticker.add(tick)
    const t0 = performance.now()
    let cancelled = false
    ;(async () => {
      await site.boot(document.querySelector('.gl')!, document.querySelector('.bgv')!, (p) => { target = p * 0.9 })
      await document.fonts.ready
      ScrollTrigger.refresh()
      target = 1
      await wait(Math.max(0, 1300 - (performance.now() - t0)) + 380)
      gsap.ticker.remove(tick)
      if (cancelled) return
      if (count.current) count.current.textContent = '100'
      const pref = store.get('sp_sound')
      if (pref !== 'off' && site.engine.supported) {
        setGate(pref === 'on' ? 'keep' : 'ask')
        const sound = await new Promise<boolean>((res) => { choose.current = res })
        setChosen(true)
        if (sound) site.playTrack(site.track)
        else store.set('sp_sound', 'off')
      }
      const tl = gsap.timeline({ onComplete: onDone })
      tl.to(count.current, { yPercent: -110, duration: 0.6, ease: 'expo.in' }, 0)
      tl.to(el.current, { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut' }, 0.2)
      tl.add(() => site.reveal(), 0.55)
    })()
    return () => { cancelled = true; gsap.ticker.remove(tick) }
  }, [onDone])

  return (
    <div className={`loader${gate !== 'none' ? ' is-gate' : ''}${chosen ? ' is-chosen' : ''}`} ref={el}>
      <div className="loader__top">
        <span className="loader__brand"><Mark />Spotify <em>Concept</em></span>
        <span className="loader__cap">Tuning in</span>
      </div>
      <div className="loader__eq" aria-hidden="true">{Array.from({ length: 21 }, (_, i) => <i key={i} />)}</div>
      <div className="loader__gate" role="group" aria-label="Choose sound">
        <p className="loader__hint">{gate === 'keep' ? 'Welcome back. Pick up where you left off?' : 'This site makes its own music, live. Best with headphones.'}</p>
        <div className="loader__btns">
          <button className="btn btn--green loader__on" type="button" onClick={() => choose.current(true)} autoFocus={gate !== 'none'}>
            <span>{gate === 'keep' ? 'Keep listening' : 'Enter with sound'}</span>
          </button>
          <button className="btn btn--line loader__off" type="button" onClick={() => choose.current(false)}><span>Enter in silence</span></button>
        </div>
      </div>
      <div className="loader__bar" ref={bar}><i /></div>
      <div className="loader__count" aria-hidden="true"><span ref={count}>000</span></div>
    </div>
  )
}

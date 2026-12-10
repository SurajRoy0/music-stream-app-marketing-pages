import { useEffect, useRef, type ReactNode } from 'react'
import gsap from 'gsap'
import { site } from '../site/site'
import { splitChars } from '../engine/text'
import { Jump, TLink } from './ui'

const fmtClock = (s: number) => [s / 3600, (s / 60) % 60, s % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':')

interface Props {
  line: ReactNode
  word: string
  here: { label: string; to: string }[]
  top: string
  legal: string
  tag: string
}

export function Footer({ line, word, here, top, legal, tag }: Props) {
  const clock = useRef<HTMLElement>(null)
  const wordRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let last = -1
    const tick = () => {
      const s = Math.floor(site.listenTotal)
      if (s !== last && clock.current) { last = s; clock.current.textContent = fmtClock(s) }
    }
    gsap.ticker.add(tick)
    // the wordmark rises letter by letter
    const letters = splitChars(wordRef.current!)
    const tw = site.reduced ? null : gsap.fromTo(letters, { yPercent: 105 }, {
      yPercent: 0, ease: 'expo.out', duration: 1.4, stagger: 0.06,
      scrollTrigger: { trigger: wordRef.current!.parentElement!, start: 'top 92%', toggleActions: 'play none none reverse' },
    })
    return () => { gsap.ticker.remove(tick); tw?.scrollTrigger?.kill(); tw?.kill() }
  }, [])

  return (
    <footer className="foot">
      <div className="foot__top">
        <p className="foot__line">{line}</p>
        <div className="foot__cols">
          <div><span>Pages</span><TLink to="/">Listen</TLink><TLink to="/premium">Premium</TLink><TLink to="/artists">For Artists</TLink></div>
          <div><span>On this page</span>{here.map((h) => <Jump key={h.to} to={h.to}>{h.label}</Jump>)}</div>
          <div className="foot__now">
            <span>You've listened for</span><b className="foot__listen" ref={clock}>00:00:00</b><small>Press M to toggle sound</small>
            <Jump to={top} className="foot__top-btn">Back to top <i>↑</i></Jump>
          </div>
        </div>
      </div>
      <div className="foot__mark" aria-hidden="true"><span className="foot__word" ref={wordRef}>{word}<em>.</em></span></div>
      <p className="foot__legal">{legal}</p>
      <div className="foot__bottom"><span>Concept rebuild · 2026</span><span>React · Three.js · GSAP · Lenis · Web Audio</span><span>{tag}</span></div>
    </footer>
  )
}

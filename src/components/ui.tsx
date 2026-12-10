import { useCallback, type MouseEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { site } from '../site/site'

/* ---------- logo mark: a disc with three level bars (original) ---------- */
export function Mark() {
  return <span className="mark" aria-hidden="true"><i><b /><b /><b /></i></span>
}

/* ---------- a live level meter, driven by the analyser ---------- */
export function Meter({ bars = 4 }: { bars?: number }) {
  const ref = useCallback((el: HTMLSpanElement | null) => {
    if (el) site.meters.add(el)
    else site.meters.forEach((m) => { if (!m.isConnected) site.meters.delete(m) })
  }, [])
  return <span className="meter" aria-hidden="true" ref={ref}>{Array.from({ length: bars }, (_, i) => <i key={i} />)}</span>
}

/* ---------- the bracketed serif word: (word) ---------- */
export function Br({ children }: { children: ReactNode }) {
  return <span className="br">(<em>{children}</em>)</span>
}

/* ---------- links: routes morph the covers, hashes scroll ---------- */
export function TLink({ to, className, children, concept, label, current }: { to: string; className?: string; children: ReactNode; concept?: string; label?: string; current?: boolean }) {
  const navigate = useNavigate()
  const loc = useLocation()
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (concept) return // handled by the concept toast
    e.preventDefault()
    const [path, hash] = to.split('#')
    const target = path || loc.pathname
    if (target === loc.pathname) {
      if (hash) site.scrollToSection(`#${hash}`)
      else site.lenis.scrollTo(0, { duration: 1.8 })
      return
    }
    site.go((t) => navigate(t), to)
  }
  return <a href={to} className={className} onClick={onClick} data-concept={concept} aria-label={label} aria-current={current ? 'page' : undefined}>{children}</a>
}

/* ---------- in-page jump to the right moment of a section ---------- */
export function Jump({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <a href={`#${to.replace(/^[.#]/, '')}`} className={className} onClick={(e) => { e.preventDefault(); site.scrollToSection(to) }}>
      {children}
    </a>
  )
}

/* ---------- icons ---------- */
export const PlayIcon = () => <svg className="i-play" viewBox="0 0 16 16"><path d="M4.5 2.5v11l9-5.5z" /></svg>
export const PauseIcon = () => <svg className="i-pause" viewBox="0 0 16 16"><path d="M3.5 2h3v12h-3zM9.5 2h3v12h-3z" /></svg>
export const PrevIcon = () => <svg viewBox="0 0 16 16"><path d="M3 2h2v12H3zM14 2.5v11L6 8z" /></svg>
export const NextIcon = () => <svg viewBox="0 0 16 16"><path d="M11 2h2v12h-2zM2 2.5v11L10 8z" /></svg>

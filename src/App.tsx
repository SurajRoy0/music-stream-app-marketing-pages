import { useCallback, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { useSite } from './site/hooks'
import { Loader } from './components/Loader'
import { ConceptToast, Cursor, Nav, Player, useMagnetic } from './components/Shell'
import { Listen } from './pages/Listen'
import { Premium } from './pages/Premium'
import { Artists } from './pages/Artists'

const TITLES: Record<string, string> = {
  '/': 'Spotify — Press play on everything (concept rebuild)',
  '/premium': 'Premium — Spotify concept rebuild',
  '/artists': 'For Artists — Spotify concept rebuild',
}

// The shell persists across routes: the WebGL covers, the footage layer, the
// music and the player never reload, so a page change is a morph, not a jump.
export function App() {
  const [loading, setLoading] = useState(true)
  const done = useCallback(() => setLoading(false), [])
  const loc = useLocation()
  const { playing } = useSite()
  useMagnetic(loc.pathname)

  useEffect(() => { document.title = TITLES[loc.pathname] ?? TITLES['/'] }, [loc.pathname])
  useEffect(() => { document.documentElement.classList.toggle('is-playing', playing) }, [playing])

  return (
    <>
      {loading && <Loader onDone={done} />}
      <div className="atmos" aria-hidden="true" />
      <div className="bgv" aria-hidden="true" />
      <canvas className="gl" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
      <Cursor />
      <Nav />
      <Player />
      <ConceptToast />
      <Routes>
        <Route path="/" element={<Listen key="listen" />} />
        <Route path="/premium" element={<Premium key="premium" />} />
        <Route path="/artists" element={<Artists key="artists" />} />
        <Route path="*" element={<Listen key="listen" />} />
      </Routes>
    </>
  )
}


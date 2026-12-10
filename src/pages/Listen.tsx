import type { CSSProperties } from 'react'
import { site } from '../site/site'
import { usePage, useSite } from '../site/hooks'
import type { KeyframeDef } from '../engine/director'
import { sectionY } from '../engine/util'
import { Br, PauseIcon, PlayIcon, TLink } from '../components/ui'
import { Footer } from '../components/Footer'
import { setupListen, MOODS } from './listen/setup'

/* ------------------------------------------------------------------ *
 * The home page is an album: twelve tracks and an interlude.
 * Keyframes: [section, progress in section, formation, frame?]
 * ------------------------------------------------------------------ */
const MOOD_FORMS = ['orbit', 'grid', 'spool', 'drift', 'unfold', 'wake', 'halo']
const STUDIO = '.studio__canvas'
const KEYFRAMES: KeyframeDef[] = [
  ['.hero', 0, 'cloud'],
  ['.hero', 0.3, 'cloud'],
  ['.ring', 0.28, 'vinyl'],
  ['.ring', 0.84, 'vinyl'],
  // the record and its covers clear out as the interlude rises (the record
  // fades in the first half of this change, so it is gone before the frame grows)
  ['.interlude', 0, 'away'],
  ['.interlude', 0.9, 'away'],
  // the interlude's video is page content and sits above the covers: they wait
  // until it has scrolled away, then fly in
  ['.library', 0.02, 'away'],
  ['.library', 0.26, 'wall'],
  ['.library', 0.85, 'wall'],
  ...MOOD_FORMS.flatMap((f, j): KeyframeDef[] => [
    // each hour gets its own five covers, big and bent into its shape
    ['.layouts', (j + 0.14) / 7, f, '.layouts__stage', 'set'],
    ['.layouts', (j + 0.7) / 7, f, '.layouts__stage', 'set'],
  ]),
  ['.shortcut', 0.1, 'fanClosed'],
  ['.shortcut', 0.42, 'fanOpen'],
  ['.shortcut', 0.86, 'fanOpen'],
  ['.studio', 0.03, 'carouselA', STUDIO],
  ['.studio', 0.1, 'carouselA', STUDIO],
  ['.studio', 0.22, 'carouselB', STUDIO],
  ['.studio', 0.76, 'carouselB', STUDIO],
  ['.studio', 0.86, 'orbit', STUDIO],
  ['.studio', 0.95, 'orbit', STUDIO],
  // the covers pour out of the window into the grid as the window scrolls away
  ['.closeup', 0, 'fullgrid'],
  ['.closeup', 0.84, 'fullgrid'],
  ['.feedback', 0.06, 'wake', '.feedback__shot'],
  ['.feedback', 0.94, 'wake', '.feedback__shot'],
  ['.devices', 0.06, 'feed', '.phone__screen'],
  ['.devices', 0.94, 'feed', '.phone__screen'],
  ['.publish', 0.06, 'export', '.publish__frame'],
  ['.publish', 0.92, 'export', '.publish__frame'],
  // the ring rides the frame up, then rises out of the top, so the frame never
  // scrolls away empty; the covers drop back in from above for the outro
  ['.ticker', 0.3, 'export', '.publish__frame'],
  ['.pricing', 0.3, 'rise'],
  ['.pricing', 0.78, 'rise'],
  ['.cta', 0.28, 'wreath'],
  ['.cta', 1, 'wreath'],
  ['.foot', 0.32, 'rise'],
]

const SPEC = {
  keyframes: KEYFRAMES,
  backdrops: [
    ['.studio__window', '#121212', -12],
    ['.phone__screen', '#121212', -12],
    ['.studio__canvas', '#2a2a2a'],
    ['.feedback__shot', '#0e0e0e'],
    ['.publish__frame', '#0e0e0e'],
  ] as [string, string, number?][],
  anchors: { '.hero': 0, '.layouts': 0.02, '.studio': 0.03, '.feedback': 0.3, '.cta': 0.6 },
}

const jump = (sel: string, p: number) => {
  const el = document.querySelector(sel)
  if (el) site.lenis.scrollTo(sectionY(el, p), { duration: 1.6, easing: (t: number) => 1 - Math.pow(1 - t, 4) })
}
const sw = (c: string) => ({ '--c': c }) as CSSProperties

export function Listen() {
  const ref = usePage(SPEC, setupListen)
  const { playing } = useSite()
  return (
    <div className="page" ref={ref}>
      <div className="hud" aria-hidden="true">
        <div className="hud__l"><span>Track</span><span className="hud__idx"><b>01</b></span><span className="hud__of">/ 12</span><span className="hud__name">Intro</span></div>
        <div className="hud__r"><span className="hud__hint">Drag to spin</span><span className="hud__pct">0:00 / 42:18</span><span className="hud__bar"><i /></span></div>
      </div>

      <main>
        {/* TRACK 01 · INTRO — covers orbit as a loose cloud */}
        <section className="scene hero" data-sticky data-hud="Intro" data-drag data-atmos="#0f5a30">
          <div className="pin">
            <div className="hero__inner" data-out="0.22,0.5">
              <div className="hero__meta hero__fade" aria-hidden="true">
                <span>Side A · Track 01</span>
                <span>A concept rebuild of Spotify</span>
                <span className="hero__meta-r">Every sound here is generated live</span>
              </div>
              <h1 className="hero__title">
                <span className="hero__l1" data-split>Press play on</span>
                <span className="hero__l2" data-split><Br>everything</Br></span>
              </h1>
              <div className="hero__bottom">
                <p className="hero__sub hero__fade">Songs, podcasts and audiobooks, arranged around the way you actually listen. Every cover here plays. Click one.</p>
                <div className="hero__side hero__fade">
                  <button className="hero__play magnetic" type="button" onClick={() => site.togglePlay()}>
                    <span className="hero__play-i"><PlayIcon /><PauseIcon /></span>
                    <span className="hero__play-t">{playing ? 'Pause the music' : 'Play the intro'}</span>
                  </button>
                  <span className="tag"><i />Unofficial concept · not affiliated with Spotify</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TRACK 02 · NEEDLE DROP — a WebGL record ringed by covers; drag to scratch */}
        <section className="scene ring" data-sticky data-hud="Needle drop" data-drag data-atmos="#3a2412">
          <div className="pin">
            <p className="ring__kicker" data-in="0.2,0.32" data-out="0.82,0.95">Track 02 · Grab the record and drag to scratch</p>
            <p className="ring__caption" data-in="0.25,0.42" data-out="0.78,0.95">Millions of tracks. One <em>needle drop</em> away.</p>
          </div>
        </section>

        {/* INTERLUDE · HEADPHONES ON — the frame opens to full screen, the music opens with it */}
        <section className="scene interlude" data-sticky aria-label="Interlude: headphones on">
          <div className="pin">
            <div className="interlude__frame">
              <video data-key="headphones" muted loop playsInline preload="none" aria-hidden="true" />
            </div>
            <p className="interlude__k">Interlude · headphones on</p>
            <h2 className="interlude__t display"><span className="interlude__a">Headphones on.</span><span className="interlude__b">World <em>off</em>.</span></h2>
            <p className="interlude__note" data-in="0.1,0.2" data-out="0.85,0.95">With sound on, the music opens up as the frame does.</p>
          </div>
        </section>

        {/* TRACK 03 · MADE FOR YOU — tilted wall of covers */}
        <section className="scene library" data-sticky data-hud="Made for you" data-drag data-atmos="#2b1f5c">
          <div className="pin">
            <div className="library__copy">
              <span className="kicker" data-in="0,0.2">Track 03 · Made for you</span>
              <h2 className="display library__title" data-split data-in="0.05,0.4">Start with what you <Br>love</Br></h2>
              <div className="library__notes">
                <p data-in="0.3,0.5">Save one song and the whole app quietly rearranges itself around your taste.</p>
                <p data-in="0.38,0.58">Fresh mixes every morning, built from what you replay, skip and share.</p>
              </div>
            </div>
          </div>
        </section>

        {/* TRACK 04 · A DAY IN SOUND — seven moods, seven formations, seven grooves */}
        <section className="scene layouts" id="moods" data-sticky data-hud="A day in sound" data-drag>
          <div className="pin">
            <div className="layouts__grid">
              <div className="layouts__left">
                <span className="kicker">Track 04 · A day in sound</span>
                <div className="clock" aria-live="polite">
                  <span className="clock__d" aria-label="07:40"><span><b>0</b></span><span><b>7</b></span>:<span><b>4</b></span><span><b>0</b></span></span>
                  <span className="clock__note">With sound on, the music changes with the hour.</span>
                </div>
                <ol className="layouts__list">
                  {MOODS.map((m, i) => (
                    <li key={m.key} className={i === 0 ? 'is-active' : undefined}>
                      <button type="button" onClick={() => jump('.layouts', (i + 0.42) / 7)}><span className="arr">→</span>{m.name}<sup>{m.time.slice(0, 2)}:{m.time.slice(2)}</sup></button>
                    </li>
                  ))}
                </ol>
                <div className="layouts__meta">
                  <span className="layouts__count"><b>01</b> / 07</span>
                  <p className="layouts__desc">{MOODS[0].desc}</p>
                </div>
              </div>
              <div className="layouts__stage" aria-hidden="true" />
            </div>
          </div>
        </section>

        {/* TRACK 05 · SMART SHUFFLE — the page turns green, covers fan out like a hand of cards */}
        <section className="scene shortcut" data-sticky data-hud="Smart shuffle" data-theme="green" data-atmos="#1ed760">
          <div className="pin">
            <p className="shortcut__eyebrow" data-in="0.05,0.2" data-out="0.85,0.98">Smart shuffle</p>
            <h2 className="shortcut__marquee display" aria-label="Your next favourite is in here">
              <span>Your next favourite is <Br>in here</Br></span>
            </h2>
            <p className="shortcut__hint" data-in="0.45,0.6" data-out="0.85,0.98">Pick a card, any card. Each one plays.</p>
          </div>
        </section>

        {/* TRACK 06 · YOUR LIBRARY — the desktop app, four steps */}
        <section className="scene studio" id="library" data-sticky data-hud="Your library" data-atmos="#1d3b5c">
          <div className="pin">
            <div className="studio__grid">
              <div className="studio__left">
                <span className="kicker" data-in="-0.04,0.04">Track 06 · Your library</span>
                <h2 className="display-s studio__title" data-split data-in="-0.02,0.08">Make every playlist <Br>yours</Br></h2>
                <ol className="steps">
                  {[
                    ['Search anything', 'Three letters in, and the song you were humming is already at the top.'],
                    ['Save it', "One tap adds it to a playlist, your liked songs or a friend's queue."],
                    ['Give it a colour', 'Pick a cover colour and the whole playlist tints to match.'],
                    ['Blend it', "Merge your taste with a friend's into one playlist that keeps updating."],
                  ].map(([h, p], i) => (
                    <li key={h} className={`step${i === 0 ? ' is-active' : ''}`} onClick={() => jump('.studio', (i + 0.55) / 4)}>
                      <span className="step__n">0{i + 1}</span><div><h3>{h}</h3><p>{p}</p></div>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="win studio__window" aria-hidden="true">
                <div className="win__bar">
                  <span className="win__dots"><i /><i /><i /></span>
                  <span className="win__search"><svg viewBox="0 0 16 16"><circle cx="7" cy="7" r="5" /><path d="m11 11 3.5 3.5" /></svg><span className="win__q" /><span className="win__caret" /></span>
                  <span className="win__share">Share</span>
                </div>
                <div className="win__body">
                  <aside className="win__side">
                    <b>Your Library</b>
                    <span className="pl is-on"><i style={sw('linear-gradient(135deg,#4b2bff,#b49cff)')} /><span>Liked Songs<small>Playlist · 412 songs</small></span></span>
                    <span className="pl"><i style={sw('#ff6437')} /><span>Run Club<small>Playlist · You</small></span></span>
                    <span className="pl"><i style={sw('#0d3b2e')} /><span>Sunday Slow<small>Playlist · You</small></span></span>
                    <span className="pl pl--new" hidden><i style={sw('#1ed760')} /><span>Late Bloom<small>Playlist · New</small></span></span>
                    <span className="pl pl--blend" hidden><i style={sw('linear-gradient(135deg,#1ed760,#ff6437)')} /><span>You + Maya<small>Blend · 2 people</small></span></span>
                  </aside>
                  <div className="studio__canvas">
                    <div className="studio__label">
                      <span className="studio__label-t">Late Bloom</span>
                      <span className="studio__label-y">Playlist · 28 songs · 1 hr 42 min</span>
                    </div>
                  </div>
                  <aside className="win__panel">
                    <div className="row"><span>Playlist</span><b className="panel-layout">Search results</b></div>
                    <div className="row"><span>Crossfade</span><span className="slider"><i /></span></div>
                    <div className="row"><span>Cover</span><span className="swatches"><i style={sw('#2a2a2a')} className="on" /><i style={sw('#1ed760')} /><i style={sw('#ff6437')} /><i style={sw('#3d2bff')} /></span></div>
                    <div className="row"><span>Smart shuffle</span><span className="toggle"><i /></span></div>
                    <div className="row"><span>Songs</span><b className="panel-media">28 results</b></div>
                  </aside>
                </div>
                <div className="win__timeline">
                  <span className="win__now"><b className="win__now-t">Late Bloom</b><span>Teodor Lune</span></span>
                  <span className="win__prog"><span className="play">▶</span><span className="win__track"><i /></span></span>
                  <span className="tc">1:02 / 3:24</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TRACK 07 · CLOSE-UP — full-bleed grid of covers, pulsing with the beat */}
        <section className="scene closeup" data-sticky data-hud="Close-up" data-drag data-atmos="#5c1d36">
          <div className="pin">
            <p className="closeup__pill" data-in="0.15,0.3" data-out="0.78,0.92">Every cover, front and <Br>center</Br></p>
          </div>
        </section>

        {/* TRACK 08 · LISTEN TOGETHER — a shared session */}
        <section className="scene feedback" id="together" data-sticky data-video="together" data-hud="Listen together" data-atmos="#5c3a12">
          <div className="pin">
            <div className="feedback__grid">
              <div className="feedback__left">
                <span className="kicker" data-in="0,0.12">Track 08 · Listen together</span>
                <h2 className="display-s" data-split data-in="0,0.18">Press play, <Br>together</Br></h2>
                <p className="lead" data-in="0.12,0.28">Start a session from any speaker. Friends add songs from their own phones, and everyone hears the same moment.</p>
              </div>
              <div className="feedback__panel">
                <div className="feedback__shot" aria-hidden="true">
                  <span className="shot__tag">Session · live</span>
                  <span className="avatars"><i style={sw('#ff6437')}>M</i><i style={sw('#b49cff')}>J</i><i style={sw('#ffd24d')}>A</i><i style={sw('#1ed760')}>You</i></span>
                </div>
                <ul className="chat">
                  <li className="msg msg--them" data-at="0.16"><b>Maya</b><p>Queueing the one from the car ride.</p></li>
                  <li className="msg msg--add" data-at="0.32"><i style={sw('#0d3b2e')} /><span><b>Maya added a song</b>Low Tide<small>Juniper Arc · up next</small></span></li>
                  <li className="msg msg--you" data-at="0.48"><b>You</b><p>Good call. Turning it up.</p></li>
                  <li className="msg msg--them" data-at="0.6"><b>Jonah</b><p>Next one's mine.</p></li>
                  <li className="msg msg--sys" data-at="0.72"><span className="ok">✓</span>4 people listening</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* TRACK 09 · EVERY SPEAKER — phone feed */}
        <section className="scene devices" data-sticky data-hud="Every speaker" data-atmos="#123d3a">
          <div className="pin">
            <div className="devices__grid">
              <div className="devices__copy">
                <span className="kicker" data-in="0,0.14">Track 09 · Every speaker</span>
                <h2 className="display-s" data-split data-in="0,0.2">Pick up where you <Br>left off</Br></h2>
                <p className="lead" data-in="0.15,0.32">Start on your phone, carry on at your desk, finish in the car. Your place in the song comes with you.</p>
                <div className="devices__list" data-in="0.22,0.4">{['Phone', 'Desktop', 'TV', 'Car', 'Watch', 'Speaker', 'Console'].map((d, i) => <span key={d} className={i === 0 ? 'on' : undefined}>{d}</span>)}</div>
              </div>
              <div className="phone" aria-hidden="true">
                <div className="phone__screen">
                  <div className="phone__status"><span>9:41</span><span className="island" /><span>●●●</span></div>
                  <div className="phone__head"><b>Made for you</b><span>Premium</span></div>
                  <div className="phone__mini"><i /><span><b className="phone__mini-t">Slow Light</b><small>Mira Vale</small></span></div>
                  <div className="phone__tabs"><span className="on"><i />Home</span><span><i />Search</span><span><i />Library</span><span><i />Premium</span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* TRACK 10 · YOUR YEAR — counters, top covers on a ring */}
        <section className="scene publish" data-sticky data-hud="Your year" data-drag data-atmos="#3d0f5c">
          <div className="pin">
            <div className="publish__grid">
              <div className="publish__top">
                <div className="publish__head">
                  <span className="kicker" data-in="0,0.12">Track 10 · Your year</span>
                  <h2 className="display-s" data-split data-in="0,0.18">Your year, in <Br>sound</Br></h2>
                </div>
                <div className="stats" data-in="0.1,0.28">
                  <div className="stat"><span>Minutes listened</span><b data-count="48213">0</b></div>
                  <div className="stat"><span>New artists</span><b data-count="1204">0</b></div>
                  <div className="stat"><span>Top mood</span><b className="stat__word">Late drive</b></div>
                </div>
              </div>
              <div className="publish__frame" aria-hidden="true">
                <span className="frame__tag">Your top <span className="frame__n">18</span> · drag to spin</span>
                <span className="frame__rank">#18</span>
                <span className="frame__bar"><i /></span>
              </div>
            </div>
          </div>
        </section>

        {/* TICKER — speed follows scroll velocity */}
        <section className="ticker" aria-label="Moods: Commute, Focus, Workout, Unwind, Party, Late drive, Sleep">
          <div className="ticker__row" aria-hidden="true">
            <div className="ticker__track">
              {MOODS.map((m, i) => [<span key={m.key}>{i % 2 ? <em>{m.name}</em> : m.name}</span>, <i key={`${m.key}-i`}>●</i>])}
            </div>
          </div>
          <div className="ticker__row ticker__row--rev" aria-hidden="true">
            <div className="ticker__track">
              {['No ads', 'Any song, any order', 'Offline', 'Lossless on Platinum', 'Listen together'].map((w) => [<span key={w}>{w}</span>, <i key={`${w}-i`}>●</i>])}
            </div>
          </div>
        </section>

        {/* TRACK 11 · PREMIUM */}
        <section className="scene pricing" id="pricing" data-hud="Premium" data-atmos="#0f5a30">
          <div className="pricing__head">
            <div>
              <span className="kicker">Track 11 · Premium</span>
              <h2 className="display-s" data-split data-in="0.05,0.22">All of it, minus the <Br>ads</Br></h2>
            </div>
            <p className="lead">Ad-free listening, downloads for when the signal drops, and any song in any order. Cancel any time.</p>
          </div>
          <div className="plans">
            <article className="plan" style={{ '--pc': '#1ed760' } as CSSProperties}>
              <span className="plan__k">Standard</span>
              <h3>Just for you</h3>
              <p className="price"><span className="cur">₹</span><span className="num">139</span><span className="per">/ month</span></p>
              <span className="plan__offer">₹99 for 3 months</span>
              <ul><li>1 Standard account</li><li>Download to listen offline</li><li>Very high audio quality</li><li>Cancel any time</li></ul>
              <TLink to="/premium#plans" className="btn magnetic"><span>Try Standard</span></TLink>
            </article>
            <article className="plan plan--hl" style={{ '--pc': '#b49cff' } as CSSProperties}>
              <span className="plan__k">Platinum <em>Up to 3 people</em></span>
              <h3>The full studio</h3>
              <p className="price"><span className="cur">₹</span><span className="num">299</span><span className="per">/ month</span></p>
              <span className="plan__offer">Lossless audio</span>
              <ul><li>Up to 3 Platinum accounts</li><li>Lossless audio quality</li><li>Your own AI DJ and playlists</li><li>Mix and connect DJ software</li></ul>
              <TLink to="/premium#plans" className="btn magnetic"><span>Get Platinum</span></TLink>
            </article>
            <article className="plan" style={{ '--pc': '#ffd24d' } as CSSProperties}>
              <span className="plan__k">Student</span>
              <h3>For the library years</h3>
              <p className="price"><span className="cur">₹</span><span className="num">69</span><span className="per">/ month</span></p>
              <span className="plan__offer">₹69 for 2 months</span>
              <ul><li>1 verified Standard account</li><li>Download to listen offline</li><li>Very high audio quality</li><li>Cancel any time</li></ul>
              <TLink to="/premium#plans" className="btn magnetic"><span>Try Student</span></TLink>
            </article>
          </div>
          <p className="pricing__foot">Plans and prices mirror spotify.com/in-en/premium as listed in December 2026, shown here for design purposes only. This concept site sells nothing. <TLink to="/premium">Compare every plan →</TLink></p>
        </section>

        {/* TRACK 12 · OUTRO — the cloud returns as a wreath */}
        <section className="scene cta" id="start" data-sticky data-video="club" data-hud="Outro" data-drag data-atmos="#0f5a30">
          <div className="pin">
            <div className="cta__inner">
              <h2 className="display cta__title" data-split data-in="0.05,0.4">Press play on what's <Br>next</Br></h2>
              <p className="lead" data-in="0.3,0.5">Every cover, groove and record on this page is made in code, live, as you scroll.</p>
              <div className="cta__btns" data-in="0.38,0.58">
                <TLink to="/premium" className="btn btn--green magnetic"><span>Explore Premium</span><i className="arr">→</i></TLink>
                <TLink to="/artists" className="btn btn--line magnetic"><span>For Artists</span><i className="arr">→</i></TLink>
              </div>
            </div>
          </div>
        </section>

        <Footer
          line={<>Your next favourite song is <em>one scroll</em> away.</>}
          word="listen"
          here={[{ label: 'A day in sound', to: '.layouts' }, { label: 'Your library', to: '.studio' }, { label: 'Listen together', to: '.feedback' }]}
          top=".hero"
          legal="An unofficial design concept made for portfolio purposes. Not affiliated with, endorsed by or connected to Spotify AB. “Spotify” is a trademark of Spotify AB. All cover art, artist names and music on this site are invented and generated in code."
          tag="Side A · 12 tracks"
        />
      </main>
    </div>
  )
}


import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site } from '../site/site'
import { usePage, useSite } from '../site/hooks'
import type { KeyframeDef } from '../engine/director'
import { trackInfo } from '../engine/covers'
import { clamp } from '../engine/util'
import { Br, Jump, Meter, TLink } from '../components/ui'
import { Footer } from '../components/Footer'
import { pinned, sectionThemes } from './shared'

const KEYFRAMES: KeyframeDef[] = [
  ['.a-hero', 0, 'eq', '.a-hero__stage'],
  ['.a-hero', 0.5, 'eq', '.a-hero__stage'],
  ['.a-dash', 0.06, 'carouselA', '.a-dash__art'],
  ['.a-dash', 0.94, 'carouselB', '.a-dash__art'],
  ['.a-release', 0.08, 'fanClosed'],
  ['.a-release', 0.52, 'fanClosed'],
  ['.a-release', 0.62, 'fanOpen'],
  ['.a-release', 0.95, 'fanOpen'],
  ['.a-loop', 0.08, 'deck', '.a-loop__screen'],
  ['.a-loop', 0.92, 'deck', '.a-loop__screen'],
  ['.a-steps', 0.15, 'away'],
  ['.a-steps', 0.7, 'away'],
  ['.a-cta', 0.28, 'wreath'],
  ['.a-cta', 1, 'wreath'],
  ['.foot', 0.32, 'rise'],
]
const SPEC = {
  keyframes: KEYFRAMES,
  backdrops: [['.a-dash__win', '#121212', -12], ['.a-loop__screen', '#0b0b0b', -12]] as [string, string, number?][],
  anchors: { '.a-hero': 0, '.a-dash': 0.03, '.a-release': 0.02, '.a-cta': 0.6 },
}

function setup(page: HTMLElement) {
  const $ = (s: string) => page.querySelector<HTMLElement>(s)!
  sectionThemes(page)

  // dashboard: numbers count, the chart draws itself, the side panel changes per step
  const counters = [...page.querySelectorAll<HTMLElement>('.a-dash [data-count]')].map((el) => ({ el, to: Number(el.dataset.count) }))
  const chart = $('.a-dash__chart')
  const steps = [...page.querySelectorAll<HTMLElement>('.a-dash .step')]
  const panes = [...page.querySelectorAll<HTMLElement>('.a-dash__pane')]
  let last = -1
  pinned(page, '.a-dash', (p) => {
    const e = 1 - Math.pow(1 - clamp((p - 0.02) / 0.3), 3)
    counters.forEach((c) => { c.el.textContent = Math.round(c.to * e).toLocaleString('en-US') })
    chart.style.setProperty('--draw', (1 - clamp((p - 0.02) / 0.36)).toFixed(4))
    chart.style.setProperty('--area', clamp((p - 0.3) / 0.1).toFixed(3))
    const idx = clamp(Math.floor(p * 3), 0, 2)
    if (idx !== last) {
      last = idx
      steps.forEach((s, i) => s.classList.toggle('is-active', i === idx))
      panes.forEach((s, i) => s.classList.toggle('is-on', i === idx))
    }
  })

  // release day: countdown → zero → the music drops and a crowd floods in, tinted green
  const sec = $('.a-release')
  const digits = $('.a-release__digits')
  const count = $('.a-release__count')
  let wasOut = false
  let inside = false
  ScrollTrigger.create({ trigger: sec, start: 'top 250%', once: true, onEnter: () => site.video.prep('festival') })
  pinned(page, '.a-release', (p, st) => {
    const left = Math.max(0, 10 - Math.floor(clamp((p - 0.05) / 0.5) * 10))
    digits.textContent = `00:00:${String(left).padStart(2, '0')}`
    const out = p >= 0.56
    sec.classList.toggle('is-out', out)
    if (out && !wasOut) {
      site.moodLock = false
      if (!site.reduced) gsap.fromTo(count, { scale: 0.86 }, { scale: 1, duration: 0.9, ease: 'elastic.out(1, 0.4)' })
    }
    wasOut = out
    const now = st.isActive && p > 0.01 && p < 0.99
    if (now && out) site.video.show('festival', { duo: true })
    else if (inside || now) site.video.show(null)
    if (now && !site.moodLock) {
      const want = out ? 'party' : 'sleep'
      if (site.engine.presetKey !== want) site.setMood(want, out ? 'Release day' : 'Countdown')
    } else if (!now && inside && site.mood) { site.setMood(null); site.moodLock = false }
    inside = now
  })

  // loops: the phone's progress bar
  const screen = $('.a-loop__screen')
  pinned(page, '.a-loop', (p) => screen.style.setProperty('--lp', (0.1 + p * 0.8).toFixed(3)))
}

export function Artists() {
  const ref = usePage(SPEC, setup)
  const { playing, track } = useSite()
  const info = trackInfo(track)
  return (
    <div className="page" ref={ref}>
      <main>
        {/* HERO — the covers become a live equaliser */}
        <section className="scene a-hero" data-sticky data-video="stage" data-atmos="#3d0f5c">
          <div className="pin">
            <div className="a-hero__copy" data-out="0.4,0.75">
              <span className="kicker hero__fade">For Artists</span>
              <h1 className="hero__title a-hero__title">
                <span className="hero__l1" data-split>Your music,</span>
                <span className="hero__l2" data-split><Br>heard</Br></span>
              </h1>
              <div className="a-hero__side hero__fade">
                <p className="lead">Release, pitch and grow, with every listener and every number on one screen.</p>
                <div className="p-hero__btns">
                  <Jump to=".a-dash" className="btn btn--green magnetic"><span>See the dashboard</span><i className="arr">→</i></Jump>
                  <Jump to=".a-release" className="btn btn--line magnetic"><span>Plan a release</span></Jump>
                </div>
              </div>
            </div>
            <div className="a-hero__stage" aria-hidden="true" />
            <p className="a-hero__hint hero__fade" aria-hidden="true">
              <Meter bars={3} />
              <span>{playing ? 'Live: every bar is a frequency band of the mix you hear.' : 'These bars are the mix. Turn sound on and watch them move.'}</span>
            </p>
          </div>
        </section>

        {/* DASHBOARD — numbers count, the chart draws itself */}
        <section className="scene a-dash" id="dashboard" data-sticky data-atmos="#1d3b5c">
          <div className="pin">
            <div className="studio__grid">
              <div className="studio__left">
                <span className="kicker" data-in="-0.04,0.04">Dashboard</span>
                <h2 className="display-s studio__title" data-split data-in="-0.02,0.08">Know who's <Br>listening</Br></h2>
                <ol className="steps">
                  {[
                    ["Who's listening", 'Listeners, streams and saves for every song, refreshed through the day.'],
                    ['How they found you', "Search, a friend's playlist, your profile: see which door they came through."],
                    ['Where they are', 'Top cities, so you know where the next show should be.'],
                  ].map(([h, p], i) => (
                    <li key={h} className={`step${i === 0 ? ' is-active' : ''}`}><span className="step__n">0{i + 1}</span><div><h3>{h}</h3><p>{p}</p></div></li>
                  ))}
                </ol>
              </div>
              <div className="win a-dash__win" aria-hidden="true">
                <div className="win__bar">
                  <span className="win__dots"><i /><i /><i /></span>
                  <span className="a-dash__who"><i />Mira Vale</span>
                  <span className="a-dash__range">Last 28 days</span>
                </div>
                <div className="a-dash__body">
                  <div className="a-dash__stats">
                    <div><span>Listeners</span><b data-count="1284903">0</b><small className="up">+18.4%</small></div>
                    <div><span>Streams</span><b data-count="4810227">0</b><small className="up">+22.1%</small></div>
                    <div><span>Saves</span><b data-count="203611">0</b><small className="up">+9.7%</small></div>
                  </div>
                  <div className="a-dash__chart">
                    <svg viewBox="0 0 600 200" preserveAspectRatio="none">
                      <defs><linearGradient id="fillg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#1ed760" stopOpacity=".35" /><stop offset="1" stopColor="#1ed760" stopOpacity="0" /></linearGradient></defs>
                      <path className="a-dash__area" d="M0,170 C40,160 60,150 90,152 C130,155 150,120 190,118 C230,116 250,135 290,120 C330,104 350,70 390,74 C430,78 450,96 490,60 C530,24 560,30 600,18 L600,200 L0,200Z" fill="url(#fillg)" />
                      <path className="a-dash__line" pathLength={1} d="M0,170 C40,160 60,150 90,152 C130,155 150,120 190,118 C230,116 250,135 290,120 C330,104 350,70 390,74 C430,78 450,96 490,60 C530,24 560,30 600,18" fill="none" stroke="#1ed760" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <span className="a-dash__peak">Release week</span>
                  </div>
                  <div className="a-dash__lower">
                    <div className="a-dash__art"><span className="a-dash__lbl">Top songs</span></div>
                    <div className="a-dash__panel">
                      {[
                        ['Listener mix', [['Active', 0.62, '62%'], ['Programmed', 0.27, '27%'], ['Other', 0.11, '11%']]],
                        ['How they found you', [['Playlists', 0.41, '41%'], ['Search', 0.34, '34%'], ['Your profile', 0.15, '15%'], ['Shared links', 0.1, '10%']]],
                        ['Top cities', [['Mumbai', 0.9, '182k'], ['Bengaluru', 0.74, '149k'], ['Delhi', 0.61, '123k'], ['Pune', 0.42, '84k']]],
                      ].map(([title, rows], i) => (
                        <div className={`a-dash__pane${i === 0 ? ' is-on' : ''}`} key={title as string}>
                          <span className="a-dash__lbl">{title as string}</span>
                          <ul className="bars">
                            {(rows as [string, number, string][]).map(([k, v, s]) => <li key={k} style={{ '--v': v } as React.CSSProperties}><span>{k}</span><b>{s}</b></li>)}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RELEASE DAY — green; the countdown hits zero and the music drops */}
        <section className="scene a-release" id="release" data-sticky data-theme="green" data-atmos="#1ed760">
          <div className="pin">
            <span className="kicker a-release__k" data-in="0.02,0.12">Release day</span>
            <p className="a-release__count" aria-live="polite"><span className="a-release__digits">00:00:10</span><span className="a-release__out">Out now</span></p>
            <p className="a-release__lead lead" data-in="0.08,0.2">Pitch a song weeks before it drops, then watch the first hour come in, minute by minute.</p>
            <p className="a-release__note" data-in="0.6,0.7">With sound on, you'll hear the drop.</p>
          </div>
        </section>

        {/* LOOPS — a phone with a deck of looping visuals */}
        <section className="scene a-loop" data-sticky data-atmos="#5c1d36">
          <div className="pin">
            <div className="devices__grid">
              <div className="devices__copy">
                <span className="kicker" data-in="0,0.14">Loops</span>
                <h2 className="display-s" data-split data-in="0,0.2">Give every song a <Br>loop</Br></h2>
                <p className="lead" data-in="0.15,0.32">A few seconds of looping visual plays behind your song on the Now Playing screen. It's the first thing a new listener sees.</p>
                <p className="small" data-in="0.22,0.4">Upload once. It follows the song to every playlist it lands on.</p>
              </div>
              <div className="phone" aria-hidden="true">
                <div className="phone__screen a-loop__screen">
                  <div className="phone__status"><span>9:41</span><span className="island" /><span>●●●</span></div>
                  <div className="a-loop__ui">
                    <div className="a-loop__now"><b>{info.title}</b><span>{info.artist}</span></div>
                    <span className="a-loop__bar"><i /></span>
                    <span className="a-loop__ctrl"><i>⏮</i><b>▶</b><i>⏭</i></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* THREE STEPS */}
        <section className="a-steps" data-atmos="#123d3a">
          <div className="a-steps__head">
            <span className="kicker">Get started</span>
            <h2 className="display-s" data-split data-in="0.05,0.25">Three steps to your <Br>first fan</Br></h2>
          </div>
          <ol className="a-steps__list">
            <li><span>01</span><h3>Claim your profile</h3><p>Verify that it's you, add a photo and a bio, and pin the song you want people to hear first.</p></li>
            <li><span>02</span><h3>Pitch your next release</h3><p>Tell editors about the song before it's out: the mood, the genre, the story behind it.</p></li>
            <li><span>03</span><h3>Read the room</h3><p>Watch who saves it, who shares it and where it travels, then plan the next one.</p></li>
          </ol>
        </section>

        {/* CTA */}
        <section className="scene a-cta cta" id="start" data-sticky data-atmos="#3d0f5c">
          <div className="pin">
            <div className="cta__inner">
              <h2 className="display cta__title" data-split data-in="0.05,0.4">Make the next release your <Br>loudest</Br></h2>
              <p className="lead" data-in="0.3,0.5">Every cover around this sentence belongs to an invented artist. Click one and give them a listen.</p>
              <div className="cta__btns" data-in="0.38,0.58">
                <TLink to="#start" className="btn btn--green magnetic" concept="Profile claimed (in spirit)."><span>Claim your profile</span><i className="arr">→</i></TLink>
                <TLink to="/" className="btn btn--line magnetic"><span>Back to the album</span><i className="arr">→</i></TLink>
              </div>
            </div>
          </div>
        </section>

        <Footer
          line={<>Somebody out there hasn't <em>heard you</em> yet.</>}
          word="artists"
          here={[{ label: 'Dashboard', to: '.a-dash' }, { label: 'Release day', to: '.a-release' }, { label: 'Get started', to: '.a-steps' }]}
          top=".a-hero"
          legal="An unofficial design concept made for portfolio purposes. Not affiliated with, endorsed by or connected to Spotify AB. “Spotify” is a trademark of Spotify AB. Dashboard figures, artists and songs are invented. All cover art and music on this site are generated in code."
          tag="For Artists"
        />
      </main>
    </div>
  )
}

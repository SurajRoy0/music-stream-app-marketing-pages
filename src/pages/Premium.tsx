import type { CSSProperties } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { site } from '../site/site'
import { usePage } from '../site/hooks'
import type { KeyframeDef } from '../engine/director'
import { clamp, sectionY } from '../engine/util'
import { Br, Jump, TLink } from '../components/ui'
import { Footer } from '../components/Footer'
import { pinned, planCards, sectionThemes } from './shared'

// one formation per perk: calm orbit, a live equaliser, a tidy grid, two reels
const PERK_FORMS = ['orbit', 'eq', 'grid', 'spool']
const KEYFRAMES: KeyframeDef[] = [
  ['.p-hero', 0, 'deck', '.p-hero__stage'],
  ['.p-hero', 0.5, 'deck', '.p-hero__stage'],
  ...PERK_FORMS.flatMap((f, j): KeyframeDef[] => [
    ['.perks', (j + 0.14) / 4, f, '.perks__stage'],
    ['.perks', (j + 0.72) / 4, f, '.perks__stage'],
  ]),
  ['.plans-sec', 0.2, 'away'],
  ['.faq', 0.6, 'away'],
  ['.p-cta', 0.28, 'wreath'],
  ['.p-cta', 1, 'wreath'],
  ['.foot', 0.32, 'rise'],
]
const SPEC = { keyframes: KEYFRAMES, anchors: { '.p-hero': 0, '.perks': 0.03 } }

const PERKS = [
  { name: 'No ads', stat: () => '0 ads', desc: 'All the music, none of the breaks. One song runs straight into the next.' },
  { name: 'Hear more', stat: () => 'Up to ~320 kbps', desc: 'Very high quality on Standard, lossless on Platinum. With sound on, keep scrolling and hear the difference.' },
  { name: 'Offline', stat: (lp: number) => `${Math.round(1240 * clamp(lp * 1.4)).toLocaleString('en-US')} songs saved`, desc: 'Download thousands of songs for flights, tunnels and the last carriage of the train.' },
  { name: 'Your order', stat: () => 'Skip, repeat, replay', desc: 'Play an album front to back, repeat one song all week, skip as often as you like.' },
]

function setup(page: HTMLElement) {
  const $ = (s: string) => page.querySelector<HTMLElement>(s)!
  sectionThemes(page)

  // perks: the "Hear more" perk starts muffled and opens up as you scroll through it
  const items = [...page.querySelectorAll<HTMLElement>('.perks__list li')]
  const stat = $('.perks__stat')
  const desc = $('.perks__desc')
  const badge = $('.perks__q')
  const badgeT = $('.perks__q-t')
  let active = -1
  let lastQ = -1
  pinned(page, '.perks', (p, st) => {
    const idx = clamp(Math.floor(p * 4), 0, 3)
    const lp = p * 4 - idx
    if (idx !== active) {
      active = idx
      items.forEach((li, i) => { li.classList.toggle('is-active', i === idx); li.classList.toggle('is-past', i < idx) })
      desc.textContent = PERKS[idx].desc
      gsap.fromTo([stat, desc], { opacity: 0, y: 10, filter: 'blur(6px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'power3.out', stagger: 0.06, overwrite: true })
    }
    stat.textContent = PERKS[idx].stat(lp)
    const hearing = st.isActive && idx === 1
    const q = hearing ? clamp((lp - 0.15) / 0.6) : 1
    badge.classList.toggle('is-on', hearing)
    badge.style.setProperty('--q', q.toFixed(3))
    badgeT.textContent = q < 0.35 ? 'Low quality' : q < 0.9 ? 'High quality' : 'Very high quality'
    if (Math.abs(q - lastQ) > 0.01) { lastQ = q; site.engine.quality(q) }
  })

  // the comparison rows tick in one after another
  const rows = [...page.querySelectorAll<HTMLElement>('.compare__row:not(.compare__row--head)')]
  if (!site.reduced) {
    rows.forEach((r) => r.classList.add('is-hidden'))
    ScrollTrigger.create({ trigger: $('.compare__table'), start: 'top 75%', onEnter: () => rows.forEach((r, i) => setTimeout(() => r.classList.remove('is-hidden'), i * 110)) })
  }
  const offPlans = planCards(page)
  return () => { offPlans(); site.engine.quality(1) }
}

const pc = (c: string) => ({ '--pc': c }) as CSSProperties

export function Premium() {
  const ref = usePage(SPEC, setup)
  return (
    <div className="page" ref={ref}>
      <main>
        {/* HERO — a deck of covers peels itself, one by one */}
        <section className="scene p-hero" data-sticky data-video="premium" data-atmos="#0f5a30">
          <div className="pin">
            <div className="p-hero__grid">
              <div className="p-hero__copy" data-out="0.45,0.8">
                <span className="kicker hero__fade">Premium</span>
                <h1 className="hero__title p-hero__title">
                  <span className="hero__l1" data-split>Listening, minus</span>
                  <span className="hero__l2" data-split>the <Br>interruptions</Br></span>
                </h1>
                <p className="lead hero__fade">Try 3 months of Standard for ₹99, then ₹139 a month. No ads, no breaks, cancel any time.</p>
                <div className="p-hero__btns hero__fade">
                  <Jump to=".plans-sec" className="btn btn--green magnetic"><span>See the plans</span><i className="arr">→</i></Jump>
                  <Jump to=".perks" className="btn btn--line magnetic"><span>Why Premium</span></Jump>
                </div>
                <p className="small hero__fade">For first-time Premium only. Offer shown as listed on spotify.com/in-en/premium, ending 31 December 2026.</p>
              </div>
              <div className="p-hero__stage" aria-hidden="true">
                <span className="p-hero__chip">Every cover plays · click one</span>
              </div>
            </div>
          </div>
        </section>

        {/* WHY PREMIUM — four perks, four formations; the quality perk is audible */}
        <section className="scene perks" id="why" data-sticky data-atmos="#2b1f5c">
          <div className="pin">
            <div className="perks__grid">
              <div className="perks__left">
                <span className="kicker">Why Premium</span>
                <ol className="perks__list">
                  {PERKS.map((p, i) => (
                    <li key={p.name} className={i === 0 ? 'is-active' : undefined}>
                      <button type="button" onClick={() => site.lenis.scrollTo(sectionY(document.querySelector('.perks')!, (i + 0.45) / 4), { duration: 1.6 })}>{p.name}</button>
                    </li>
                  ))}
                </ol>
                <div className="perks__meta">
                  <b className="perks__stat">0 ads</b>
                  <p className="perks__desc">{PERKS[0].desc}</p>
                </div>
              </div>
              <div className="perks__stage" aria-hidden="true">
                <span className="perks__q"><i /><span className="perks__q-t">Low quality</span></span>
              </div>
            </div>
          </div>
        </section>

        {/* PLANS */}
        <section className="plans-sec" id="plans" data-atmos="#0f5a30">
          <div className="plans-sec__head">
            <div>
              <span className="kicker">Plans</span>
              <h2 className="display-s" data-split data-in="0.02,0.18">Pick your <Br>plan</Br></h2>
            </div>
            <p className="lead">Every plan is ad-free, works offline and can be cancelled whenever you like.</p>
          </div>
          <div className="plans">
            <article className="plan" style={pc('#1ed760')}>
              <span className="plan__k">Standard</span>
              <h3>Just for you</h3>
              <p className="price"><span className="cur">₹</span><span className="num">139</span><span className="per">/ month</span></p>
              <span className="plan__offer">₹99 for your first 3 months</span>
              <ul><li>1 Standard account</li><li>Download to listen offline</li><li>Very high audio quality, up to ~320 kbps</li><li>Subscribe, or pay once for a year</li><li>Cancel any time</li></ul>
              <TLink to="#plans" className="btn magnetic" concept="Standard it is."><span>Try 3 months for ₹99</span></TLink>
              <p className="plan__alt">Or prepay ₹1,390 for a year (about ₹116 a month). It doesn't auto-renew.</p>
            </article>
            <article className="plan plan--hl" style={pc('#b49cff')}>
              <span className="plan__k">Platinum <em>Up to 3 people</em></span>
              <h3>The full studio</h3>
              <p className="price"><span className="cur">₹</span><span className="num">299</span><span className="per">/ month</span></p>
              <span className="plan__offer">Lossless audio</span>
              <ul><li>Up to 3 Platinum accounts at one address</li><li>Lossless audio, up to ~24-bit / 44.1 kHz</li><li>A personal AI DJ and AI-made playlists</li><li>Mix your playlists, connect DJ software</li><li>Cancel any time</li></ul>
              <TLink to="#plans" className="btn magnetic" concept="Platinum, nice."><span>Get Platinum</span></TLink>
            </article>
            <article className="plan" style={pc('#ffd24d')}>
              <span className="plan__k">Student</span>
              <h3>For the library years</h3>
              <p className="price"><span className="cur">₹</span><span className="num">69</span><span className="per">/ month</span></p>
              <span className="plan__offer">₹69 for your first 2 months</span>
              <ul><li>1 verified Standard account</li><li>Download to listen offline</li><li>Very high audio quality, up to ~320 kbps</li><li>Cancel any time</li></ul>
              <TLink to="#plans" className="btn magnetic" concept="Study playlist incoming."><span>Try 2 months for ₹69</span></TLink>
            </article>
          </div>
          <p className="pricing__foot">Plans, prices and offers are shown as listed on spotify.com/in-en/premium in December 2026, for design purposes. Offers are for people who haven't tried Premium before; Student needs an eligible, accredited higher-education institution. This concept site sells nothing.</p>
        </section>

        {/* FREE VS PREMIUM */}
        <section className="compare" data-atmos="#1d3b5c">
          <div className="compare__head">
            <span className="kicker">Side by side</span>
            <h2 className="display-s" data-split data-in="0.05,0.25">Free, or the <Br>whole</Br> thing</h2>
          </div>
          <div className="compare__table" role="table" aria-label="Free compared with Premium">
            <div className="compare__row compare__row--head" role="row"><span role="columnheader">What you get</span><span role="columnheader">Free</span><span role="columnheader">Premium</span></div>
            {[
              ['Millions of songs and podcasts', true],
              ['Ad-free listening', false],
              ['Download to listen offline', false],
              ['Play songs in any order', false],
              ['Skip as often as you like', false],
              ['Very high audio quality', false],
            ].map(([what, free]) => (
              <div className="compare__row" role="row" key={what as string}>
                <span role="cell">{what}</span>
                <span role="cell" className={free ? 'y' : 'n'}>{free ? '✓' : '—'}</span>
                <span role="cell" className="y">✓</span>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="faq" id="faq" data-atmos="#3a2412">
          <div className="faq__head">
            <span className="kicker">Questions</span>
            <h2 className="display-s" data-split data-in="0.05,0.25">Good <Br>questions</Br></h2>
          </div>
          <div className="faq__list">
            {[
              ['How does the ₹99 offer work?', "Standard costs ₹99 for your first 3 months, then ₹139 a month. It's for people who haven't had Premium before, and you can cancel before it renews."],
              ['What does Platinum add over Standard?', 'Platinum covers up to 3 people at the same address, and adds lossless audio, a personal AI DJ, AI-made playlists, playlist mixing and DJ-software support.'],
              ['Can I pay once instead of subscribing?', "Yes, Standard can be prepaid: ₹1,390 covers a year and doesn't renew on its own. Top up whenever you want."],
              ['Who can get Student?', "Students enrolled at an eligible, accredited higher-education institution who haven't had Premium before. It's ₹69 for 2 months, then ₹69 a month."],
              ['Is this the real Spotify?', 'No. This is an unofficial design concept. Plans are shown as listed on spotify.com/in-en/premium in December 2026. To subscribe, go to Spotify directly.'],
            ].map(([q, a]) => (
              <details className="faq__item" key={q}><summary className="faq__q">{q}<i /></summary><p>{a}</p></details>
            ))}
          </div>
        </section>

        {/* CTA — wreath of covers */}
        <section className="scene p-cta cta" data-sticky data-video="club" data-atmos="#0f5a30">
          <div className="pin">
            <div className="cta__inner">
              <h2 className="display cta__title" data-split data-in="0.05,0.4">Hear it without the <Br>breaks</Br></h2>
              <p className="lead" data-in="0.3,0.5">Or keep exploring: the album on the home page plays every cover you see.</p>
              <div className="cta__btns" data-in="0.38,0.58">
                <TLink to="/" className="btn btn--green magnetic"><span>Back to the album</span><i className="arr">→</i></TLink>
                <TLink to="/artists" className="btn btn--line magnetic"><span>For Artists</span><i className="arr">→</i></TLink>
              </div>
            </div>
          </div>
        </section>

        <Footer
          line={<>No ads. No breaks. <em>Just</em> the next song.</>}
          word="premium"
          here={[{ label: 'Why Premium', to: '.perks' }, { label: 'Plans', to: '.plans-sec' }, { label: 'Questions', to: '.faq' }]}
          top=".p-hero"
          legal="An unofficial design concept made for portfolio purposes. Not affiliated with, endorsed by or connected to Spotify AB. “Spotify” is a trademark of Spotify AB. Plan details are reproduced for illustration only. All cover art, artist names and music on this site are invented and generated in code."
          tag="Premium"
        />
      </main>
    </div>
  )
}

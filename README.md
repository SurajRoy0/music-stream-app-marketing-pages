# Spotify — concept rebuild (React + TypeScript)

An unofficial, scroll-driven concept rebuild of Spotify's website, made for a portfolio / Awwwards submission. **Not affiliated with Spotify AB.** All cover art, artist names and music are invented and generated in code.

The website is an album: the home page is twelve "tracks". One set of 18 album covers (16 on phones) streams from shape to shape as you scroll, a generative soundtrack drives the visuals, and every cover is playable.

```bash
pnpm install
pnpm dev         # http://localhost:5177
pnpm typecheck   # strict TypeScript
pnpm build       # typecheck + production build into dist/
```

React 19 · TypeScript (strict) · React Router · Three.js · GSAP ScrollTrigger · Lenis · Web Audio.

It's a single-page app, so the music, the WebGL covers and the player never reload. Changing page is a morph: the content blurs out, the covers hold, then stream into the new page's first shape. For static hosting, deep links (`/premium`, `/artists`) are rewritten to `index.html` by `public/_redirects` (Netlify) and `vercel.json` (Vercel).

## Motion model (src/engine/stage.ts)

- **Rigid shapes:** every card uses the same smoothing rate, so rings and grids move as one object and never drift out of alignment.
- **Ordered streaming:** between two shapes, cards depart in index order (card 0 first), so the set flows like a ribbon and each shape draws itself in sequence.
- **Curved flights:** each card flies a shallow Bézier arc toward the camera and to the side, with a light bank, instead of sliding in a straight line. Each card's progress uses smootherstep, so it starts and stops with no jolt.
- **Paper bend:** each card curls with its own speed through the air, on top of a global bend from scroll velocity. Springs are damped to ζ ≈ 0.7: one soft overshoot, then still.
- **No fades:** every formation uses every card. Spare cards stack behind or fly out of frame.
- **Clean layering:** cards don't write depth. They layer back to front, so flying cards slide over and under each other instead of slicing through.
- **Frames clip with a moving rect, not alpha:** a DOM frame's clip rect opens past the viewport as cards leave it, and closes in only as they land, so a card is never half-transparent.
- **Real card backs:** a card seen from behind shows plain card stock tinted with its cover's average colour, not the artwork mirrored.
- **Glancing sheen:** the specular highlight only appears as a card tilts, so a cover facing you is never washed grey.
- **Metal plates with mass:** each cover is a thin plate (printed face, brushed-metal back, milled edge) lit by a dark studio environment plus a key light that follows the mouse. Cards follow their targets through one shared spring, so they ease in, settle with weight and lean slightly against acceleration. Each card casts a soft contact shadow on the cards beneath it.
- **Graded footage:** every background clip gets one grade (desaturated, then washed with the section's colour), so stock clips read as one film.
- **Page morph:** `beginMorph()` snapshots every card and streams it to the next page's formation.

## Structure

| Path | Role |
|---|---|
| `src/site/site.ts` | The controller that survives route changes: Lenis, audio engine, stage, director, footage layer, player clock, route morph (`go`) |
| `src/site/hooks.ts` | `useSite()` (playing/track/mood) and `usePage(spec, setup)`, which registers a page's keyframes and scopes its scroll effects in a `gsap.context` |
| `src/engine/` | Framework-free TypeScript: `stage` (WebGL covers, record, motion), `formations`, `director`, `audio` (generative music), `covers` (procedural or photo covers), `text`, `media` (video layer), `util` |
| `src/components/` | Shell (Nav, Menu, Player, Cursor, ConceptToast), Loader with the sound gate, Footer, small UI parts (`TLink`, `Jump`, `Br`, `Meter`) |
| `src/pages/` | `Listen` (+ `listen/setup.ts`), `Premium`, `Artists`; each page declares `KEYFRAMES`: `[section, progress, formation, frame?]` |
| `src/styles/` | `style.css` (shell + home), `pages.css` (Premium + Artists) |

## Wow moments

- Sound gate, then live generated music. Covers pulse on the kick, and EQ layouts follow the analyser.
- A WebGL vinyl record you can scratch by dragging, which pitch-bends the music.
- An interlude ("Headphones on. World off.") where the frame and the sound open up together.
- A day in sound: seven moods change the formation, colour, clock, footage and groove.
- Click any cover to play it. Press **M** to toggle sound. The menu muffles the music.
- Premium: you can hear the quality perk. Artists: the countdown drops into a full groove and a crowd.

## Media

Generated covers and music work out of the box. To add footage and cover photos, see [MEDIA.md](MEDIA.md).

## Adding a scene

1. Add a `<section className="scene your-scene" data-sticky data-atmos="#hex"><div className="pin">…</div></section>` to a page, and give it a height in CSS.
2. Add keyframes to that page's `KEYFRAMES`, e.g. `['.your-scene', 0.1, 'orbit', '.some-frame']`.
3. If covers should sit inside a DOM box, keep the box transparent and add `[selector, color]` to the page's `backdrops`.
4. Scroll choreography goes in the page's `setup(root)`. Triggers created there are cleaned up automatically.

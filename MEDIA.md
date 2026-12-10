# Adding videos and cover photos

The site works with no media files: covers are generated, and every video moment has a fallback. To add footage or photos:

1. Download the file and save it under the name shown below.
2. List it in `public/media.json`.

Only files listed there are ever requested.

```json
{
  "videos": ["headphones", "commute", "party", "together", "club"],
  "covers": ["01.jpg", "02.jpg"]
}
```

## Videos → `public/video/<name>.mp4`

All 13 slots are filled. Each clip loops muted (the site makes its own music) and is skipped for visitors with reduced motion or data saver on. Every clip except `headphones` plays in a full-screen layer behind the 3D covers, dimmed so the type stays readable. A portrait (9:16) clip is framed high automatically, so faces stay in shot.

| Name | Where it plays | Source | Size |
|---|---|---|---|
| `headphones` | Home · Interlude: the frame opens to full screen | Pexels 8047354, 1080p (supplied) | 8.0 MB |
| `commute` | Home · A day in sound · Commute | [Mixkit 4855](https://mixkit.co/free-stock-video/young-man-walking-listening-to-music-from-his-headphones-4855/), 720p | 3.8 MB |
| `focus` | Home · A day in sound · Focus | [Mixkit 51134](https://mixkit.co/free-stock-video/woman-takes-her-headphones-to-listen-to-music-51134/), 720p | 5.4 MB |
| `workout` | Home · A day in sound · Workout | [Mixkit 52121](https://mixkit.co/free-stock-video/a-young-runner-woman-puts-on-her-in-ear-headphones-before-52121/), 720p | 2.7 MB |
| `unwind` | Home · A day in sound · Unwind | [Mixkit 26667](https://mixkit.co/free-stock-video/peaceful-man-looking-out-to-sea-26667/), 720p | 6.6 MB |
| `party` | Home · A day in sound · Party | Pexels 9006057, 1080p (supplied) | 12.9 MB |
| `drive` | Home · A day in sound · Late drive | [Mixkit 42039](https://mixkit.co/free-stock-video/view-from-inside-a-car-in-night-traffic-42039/), 720p | 6.4 MB |
| `sleep` | Home · A day in sound · Sleep | [Mixkit 1704](https://mixkit.co/free-stock-video/night-sky-with-stars-at-a-calm-lake-time-lapse-1704/), 720p | 3.7 MB |
| `together` | Home · Listen together | Pexels 7502788, 1080×1920 portrait (supplied) | 16.1 MB |
| `club` | Home + Premium · Outro | [Mixkit 14105](https://mixkit.co/free-stock-video/people-jumping-at-the-night-club-14105/), 720p | 6.4 MB |
| `premium` | Premium · Hero | [Mixkit 4856](https://mixkit.co/free-stock-video/girl-listens-to-music-and-dances-happily-4856/), 720p | 4.8 MB |
| `stage` | For Artists · Hero | [Mixkit 478](https://mixkit.co/free-stock-video/a-long-haired-woman-singing-on-stage-478/), 720p | 3.3 MB |
| `festival` | For Artists · Release day, after "Out now" (tinted green) | [Mixkit 14088](https://mixkit.co/free-stock-video/festival-crowd-jumping-and-dancing-at-night-14088/), 720p | 7.0 MB |

Mixkit clips use the Mixkit Stock Video Free License (free for websites, no attribution needed). Pexels clips use the Pexels License.

`HERO_16x9.mp4` is in the folder but **not listed in `media.json`, so the site never requests it**. It shows a Spotify logo on stage and real performers, and its source and licence are unknown.

Before launch, re-encode the three supplied 1080p clips (38 MB together) to 720p H.264 at about 2–3 Mbps, the same as the Mixkit files.

## Cover photos → `public/covers/<file>`

Square-ish photos around 1000 px work best (Unsplash and Pexels are both fine). List the file names in `media.json`. Each photo is graded into a cover colour and typeset with the artist, title and catalogue number, so the set still looks like one label. With fewer than 24 photos they repeat; with none, the generated covers are used.

Keep a note of photo and video sources for your Awwwards credits.

# The World in One Day — 3 December 2026

[![make.fun · news-image-20261203](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/1WEIpeng1/makefun-news-image-20261203/rank.svg)](https://make.fun/bounty/news-image-20261203/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/1WEIpeng1/makefun-news-image-20261203/reward.svg)](https://make.fun/bounty/news-image-20261203?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261203)

A newspaper front page that sums up Thursday 3 December 2026 in one image,
for the [make.fun "Sum up 3 December's world news in one image" bounty](https://make.fun/bounty/news-image-20261203).
Six stories, as reported that day:

1. **Middle East — War at sea:** a mine blast sets a tanker ablaze in the
   Strait of Hormuz; Iran's Revolutionary Guard says the ship took a
   southern route it calls unauthorised, under US air cover.
2. **Europe — War in Ukraine:** Russian strikes kill at least 25 across
   Ukraine; a Kyiv shopping centre is hit, killing four, and the German
   embassy is damaged.
3. **United States:** Congress passes the Epstein Files Transparency Act II;
   the Senate approves unanimously after the House's 419–4 vote.
4. **Asia — Disaster:** Nepal declares 3,915 people missing since August's
   floods dead; the toll reaches 5,366.
5. **Africa — Migration:** a migrant boat sinks off Mauritania; more than
   100 people are feared drowned.
6. **Israel — Politics:** Eisenkot's bid to oust Netanyahu revives as allied
   lawmakers break ranks over a coalition relying on Arab parties.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png — one 1024x1024 PNG, under 1 MiB
```

`main.ts` (Node 22, standard library only) draws the page procedurally and
offline: a small canvas rasteriser, flat illustrations for each story, and
text set from a font atlas (`atlas.bin`, glyph bitmaps rendered at build
time from system DejaVu fonts). No network, no secrets, no clock or
randomness — two runs write byte-identical output.

## Entry

- Owner: 1WEIpeng1
- Referral: e9tba3gz
- Competition: news-image-20261203
- License: MIT

## Files

- `main.ts` — draws `entry.png` (1024x1024) from code + `atlas.bin`
- `atlas.bin` — zlib-compressed font atlas (DejaVu Serif Bold, DejaVu Sans,
  DejaVu Sans Bold) used by `main.ts` to set the type
- `LICENSE` — MIT
- `.makefun/owner.json` — payout wallet

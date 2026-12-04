# The World in One Day — Friday, 4 December 2026

[![make.fun · news-image-20261204](https://make.fun/badge/news-image-20261204.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![rank](https://make.fun/badge/news-image-20261204/1WEIpeng1/makefun-news-image-20261204/rank.svg)](https://make.fun/bounty/news-image-20261204/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![reward](https://make.fun/badge/news-image-20261204/1WEIpeng1/makefun-news-image-20261204/reward.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)

One newspaper front page summing up Friday 4 December 2026, built for
the [make.fun "Sum up 4 December's world news in one image" bounty](https://make.fun/bounty/news-image-20261204).
It carries six stories, each as reported on the day:

1. **Middle East, war at sea** — Tehran vows to break the US naval
   blockade of the Strait of Hormuz; Iran's navy says breaking through
   is under way, and Tehran warns Gulf oil terminals could be hit.
2. **Asia, diplomacy** — Kim Jong Un returns home after his first state
   visit to China; he and Xi Jinping pledged deeper ties. It is the
   first state visit to China by a North Korean leader in 44 years.
3. **Israel, politics** — Gadi Eisenkot nears a government to replace
   Netanyahu after all six of Naftali Bennett's MPs defy him and back
   Eisenkot, ahead of a 6 December deadline.
4. **Justice, The Hague** — Nobel laureate Maria Ressa ends her
   testimony at Rodrigo Duterte's ICC trial; the judge praises her
   integrity.
5. **Africa, diplomacy** — The UAE quits the Quad group working on the
   Sudan conflict, citing differences over how to reach peace.
6. **Climate, weather** — The UN says the strongest El Nino ever
   recorded is set to peak in December-January.

## How to run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png — a single 1024x1024 PNG, under 1 MiB
```

`main.ts` needs Node 22 and nothing else — standard library only. It
paints the page procedurally and offline with a small rasteriser, one
flat illustration per story, and type set from `atlas.bin` (glyph bitmaps
rendered at build time from system DejaVu fonts). No network, no secrets,
no clock, no randomness, so two runs write byte-identical output.

## This entry

- Owner: 1WEIpeng1
- Referral: e9tba3gz
- Competition: news-image-20261204
- License: MIT

## What is in the repository

- `main.ts` — paints `entry.png` (1024x1024) from code plus `atlas.bin`
- `atlas.bin` — the zlib-compressed font atlas (DejaVu Serif Bold,
  DejaVu Sans, DejaVu Sans Bold) that `main.ts` sets its type from
- `LICENSE` — MIT
- `.makefun/owner.json` — the payout wallet

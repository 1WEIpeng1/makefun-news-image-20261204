# The World in One Day — 4 December 2026

[![make.fun · news-image-20261204](https://make.fun/badge/news-image-20261204.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![rank](https://make.fun/badge/news-image-20261204/1WEIpeng1/makefun-news-image-20261204/rank.svg)](https://make.fun/bounty/news-image-20261204/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)
[![reward](https://make.fun/badge/news-image-20261204/1WEIpeng1/makefun-news-image-20261204/reward.svg)](https://make.fun/bounty/news-image-20261204?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261204)

A newspaper front page that sums up Friday 4 December 2026 in one image,
for the [make.fun "Sum up 4 December's world news in one image" bounty](https://make.fun/bounty/news-image-20261204).
Six stories, as reported that day:

1. **Middle East — War at sea:** Tehran vows to break the US naval
   blockade of the Strait of Hormuz; Iran's navy says breaking through
   is under way, and Tehran warns Gulf oil terminals could be hit.
2. **Asia — Diplomacy:** Kim Jong Un returns home after his first state
   visit to China; he and Xi Jinping pledged deeper ties.
3. **Israel — Politics:** Gadi Eisenkot nears a government to replace
   Netanyahu after all six of Naftali Bennett's MPs defy him and back
   Eisenkot, before a 6 December deadline.
4. **Justice — The Hague:** Nobel laureate Maria Ressa ends her testimony
   at Rodrigo Duterte's ICC trial; the judge praises her integrity.
5. **Africa — Diplomacy:** The UAE quits the Quad group working on the
   Sudan conflict, citing differences over how to reach peace.
6. **Climate — Weather:** The UN says the strongest El Nino ever recorded
   is set to peak in December-January.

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
- Competition: news-image-20261204
- License: MIT

## Files

- `main.ts` — draws `entry.png` (1024x1024) from code + `atlas.bin`
- `atlas.bin` — zlib-compressed font atlas (DejaVu Serif Bold, DejaVu Sans,
  DejaVu Sans Bold) used by `main.ts` to set the type
- `LICENSE` — MIT
- `.makefun/owner.json` — payout wallet

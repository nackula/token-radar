# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/nackula/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/nackula/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Token Ledger — TVL is not value.** A token launch radar built entirely from the sealed 2026-11-14 DefiLlama snapshot. Every number recomputes in-browser from the raw rows.

## The finding, and the ranking

Across 92 clean live-token comparables, log mcap on log TVL has slope
**0.394 ± 0.123** (bootstrap): 50× the TVL buys ~5× the token. The board
ranks by **implied expected value = value if it launches × odds × 0.6
haircut**, with both factors shown per row. #1 Bittensor dTAO: $39.7M if it
launches, odds 0.574, EV $13.7M, rank 1–10 in 200 refits. The $2.75B vault
Steakhouse is #8, rank 3–43, and a SKIP to farm. Not claimed, anywhere:
whether or when a token launches.

## Accounting — 758, once each

178 ranked (40/40 watchlist + 138 early) + 416 token recorded + 128
wrapped/staked/bridge/CEX + 20 parent-linked + 11 version sleeves + 5
wrapped-in-name = 758. The 20 are deduced: `parentProtocol` is the only
hidden house-rule field, so above the $50M floor, passing everything
visible, still off the watchlist can only have failed the invisible test.
Named on the page; below the floor it is impossible, and the page says so.

## Value — every term tested held-out twice

`exp(9.11 + 0.394·ln TVL + group)`, group = median log residual of four
families (yield/credit/trading/other) shrunk n/(n+6). Kept only if log-MAE
falls in BOTH leave-one-out (92 refits) and the listed-cohort walk-forward
(70 dated, fit earliest 35, price the 35 later listings from 2024-07-15
with only what preceded them), no median worse by >10%. Only the group
passed. Fine category, growth, age, P80 cap, chain count all failed and
are tabled on the page with both scores; growth and age enter the odds.

Shipped: LOO median miss **3.14×** (MAE 1.437) vs 4.65× naive; cohort
**2.25×** (1.494, 43% within 2×) vs **4.03×** naive. P25–P75 band
0.25–2.93×, 49% held-out coverage. Same-day TVL/mcap caveat printed:
old curves on new protocols, not foresight. Most of a token's value is
not in this snapshot; the bands and rank ranges say so per row.

## Odds — 442 clean peers, placebos shown

Logistic, 244 live = 1, tokenless = 0; version sleeves excluded (easy
rows that inflate AUC, never ranked). Log TVL, years tokenless + post-2y
hinge, clamped 7d growth, shrunk category/chain live-rates (train-only,
own row out), unlisted-age flag. 10-fold held-out **AUC 0.805, Brier
0.179** vs 0.247 base; label-shuffled placebo 0.502 (mean of 20);
slug-length 0.438 alone, 0.804 added — rejected. "Family already has a
token" leaked across folds and failed family-group CV: a row flag, never
a coefficient. Deciles on the page. Bootstrap: 200 resamples of the 442,
odds and curve refit together; median rank range 47 places — honest width.

## Farm verdicts — costed against T-bills

Pool 5% of value-if-launches (odds once) · eligible 25% of TVL · active
wallet 1.5× · chance 0.6×odds · 0.3% in/out · gas on the cheapest chain
it runs on, transactions and gas allocated per step, summing to the
total. Hurdle 4%/yr T-bills minus assumed protocol yield (vaults ~4.5%,
lending 4.2%, RWA 4%, basis 5%, CDP 1%, DEX LP 2% after IL, 0% margin).
**FARM >$200 and >$20/h: 16. MARGINAL ≥$50 and ≥$5/h: 50** ($50 = 1% of
$5,000; below it model error swallows the signal). SKIP 112. Top farm
Katana DEX $762/yr. Each detail: value × odds arithmetic, comparables
with LOO misses, pool/share/gas/fees/carry/net/$-per-hour, 3×3
sensitivity, six costed steps. Sort, search, filters, CSV/JSON. No network.

**Sandbox, compare, palette.** Sliders for capital ($1,000–$25,000), airdrop
pool (2–10%) and T-bill hurdle (0–8%) re-price every verdict, net and $/hour
live through the same `farmMath` — value, odds and ranks never move, and the
defaults reproduce the board exactly. Dollar bars scale with capital (FARM
>4% of it, MARGINAL ≥1%); the $20/h and $5/h bars do not, because the hours
are the same however much you park. ⇄ compares up to three protocols side by
side (value × odds, rank range, farm net, costed steps) at the current
sandbox; Ctrl-K jumps to any protocol or action; Compact densifies the board.

## Layout

- `dashboard/model.js` — the whole model. `main.ts` imports it to write
  `board.json`; the page runs the same file in the browser on the raw rows
  and prints a checksum proving the screen is `board.json`.
- `dashboard/app.js`, `app.css`, `index.html` — the page: sortable,
  searchable, filterable by category/chain/tier/verdict, a "Farm now"
  view, CSV/JSON export, and a detail view with the full arithmetic,
  nearest comparables, farm economics and a protocol-specific plan.
- `dashboard/features.js` — sandbox sliders, compare tray, Ctrl-K palette,
  compact mode. It re-prices `farmMath` only; the model never re-runs there.
- `screenshots/*.png.b64` — one line of base64 each (this repo's push route
  carries UTF-8 text); `main.ts` decodes them into real PNGs.
- `vendor/makefun-board.ts` — the kit's dossier library, untouched.

Deterministic: seeded bootstrap and placebos, folds by slug hash, sorted
directory reads. Two runs write byte-identical output.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

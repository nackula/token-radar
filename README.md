# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/nackula/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/nackula/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Token Ledger — TVL is not value.** A token launch radar for make.fun's
"Build the best token launch radar" bounty, built entirely from the sealed
2026-11-14 DefiLlama snapshot.

**50× more TVL buys only ~5× more token value (TVL^0.39).** The 92 clean
tokens that already trade say so. The $2.8B vault at #1 is a $49.2M token
and, even after its own vault yield pays the carry, a bad farm (−$1/yr at
$5,000). 178 protocols ranked — **10 FARM · 101 MARGINAL · 67 SKIP** — with
a "Farm now" strip naming the top farms in dollars (Katana DEX $392/yr,
MetalX Swap $380, SyncSwap $339, Nucleus $305, Binaryx $270). That one
measured fact drives the ranking, the honest error bands, and the verdicts.

## What is measured, and what is assumed

Measured, recomputed on every run from the raw snapshot rows:

- **The ledger.** All 758 protocols exactly once: 178 ranked + 416 with a
  token recorded + 128 wrapped/staked/bridge/CEX + 20 parent-linked + 11
  version sleeves + 5 wrapped-in-name. The 20 are deduced, not guessed:
  `parentProtocol` is the only house-rule field the snapshot hides, so a
  protocol above the $50M floor that passes every visible test yet sits off
  the watchlist must have a parent. Watchlist coverage is 40/40.
- **The value model.** Log-log comparable curve (slope 0.394) × shrunk
  category residual (n/(n+12)) × clamped 7-day growth (±12% max) × years
  tokenless, capped at the comparables' P80 mcap/TVL. Leave-one-out with a
  full refit each time: median miss 3.23× against 4.65× for the naive median
  mcap/TVL board; P25–P75 band 0.32–4.0× with 48% held-out coverage. Chain
  count was tested and rejected — it makes leave-one-out worse. Categories
  with fewer than 3 comparables shrink most of the way to the global curve
  (at most 2/14 of the residual). No true walk-forward exists in one frozen
  day; a listed-cohort holdout (fit the earliest 35 dated comparables, price
  the 35 later listings with only what preceded them) misses by 2.40×
  median against 4.03× naive, caveat printed.
- **Token propensity.** A logistic model of who *already* records a token
  (log TVL, years listed, growth, category live-rate), 10-fold AUC 0.753
  against a label-shuffled placebo at 0.436, Brier 0.199 vs 0.247. It is
  labelled propensity, never a launch forecast, because one day of data
  cannot forecast a launch.

Assumed, and labelled wherever used: airdrop pool 5% of implied value,
eligible capital 25% of TVL, active wallet 1.5×, twelve-month chance =
0.6 × propensity, gas by chain tier, and carry = 4%/yr opportunity cost
minus assumed protocol yield by category (curator/allocator/yield vaults
~4.5% so carry ≈ 0, lending 4.2%, RWA 4%, basis 5%, CDP 1%, DEX LP 2% =
fees ~8% minus ~6% impermanent loss, staking ~3–3.5%, 0% where capital is
margin or exposure). Each detail prints that subtraction and the
sensitivity grid, so no verdict rests on believing the base case. FARM
needs >$200 net and >$20/hour at $5,000; MARGINAL only means net > $0
(51 of the 101 net under $50, mostly yield covering its own carry).

## Layout

- `dashboard/model.js` — the whole model. `main.ts` imports it to write
  `board.json`; the page runs the same file in the browser on the raw rows
  and prints a checksum proving the screen is `board.json`.
- `dashboard/app.js`, `app.css`, `index.html` — the page: sortable,
  searchable, filterable by category/chain/tier/verdict, a "Farm now"
  view, CSV/JSON export, and a detail view with the full arithmetic,
  nearest comparables, farm economics and a protocol-specific plan.
- `screenshots/*.png.b64` — one line of base64 each (this repo's push route
  carries UTF-8 text); `main.ts` decodes them into real PNGs.
- `vendor/makefun-board.ts` — the kit's dossier library, untouched.

Deterministic: no clock, no unseeded random, folds by slug hash, sorted
directory reads. Two runs write byte-identical output.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

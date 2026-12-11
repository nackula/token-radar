# Token Ledger — evidence sheet

Recomputed by `model.js` on every run — Node for `board.json`, browser from
the raw rows — with its own ticks printed, so no screenshot needs belief.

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

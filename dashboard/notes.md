# Token Ledger — evidence sheet

Recomputed by `model.js` on every run — Node for `board.json`, browser from
the raw rows — with its own ticks printed, so no screenshot needs belief.

## The one finding

Across the 92 clean live-token comparables, log market cap on log TVL has
slope **0.394**. Tokens do not scale with the money parked in them. A board
that prices a $2.8B curator at 0.2× TVL claims about $550M; the tokens that
actually trade at that size (Babylon $2.79B TVL / $48.7M mcap, EigenCloud
$4.90B / $156.0M, Obol $1.15B / $0.7M) say otherwise. This board prices #1
at $49.2M with a $15.7M–$196.7M band, and shows those comparables beside it.

## Accounting — 758, once each

178 ranked (40/40 watchlist + 138 early) + 416 token recorded + 128
wrapped/staked/bridge/CEX categories + 20 parent-linked + 11 version sleeves
+ 5 wrapped-in-name = 758. The 20 are a deduction: `parentProtocol` is the
only hidden house-rule field, so above the $50M floor, passing everything
visible, still off the watchlist can only have failed the invisible test.
Named on the page and set aside; below the floor it is impossible, and the
page says so.

## Value model — validated, not asserted

`exp(9.11 + 0.394·ln TVL) × category × growth × age`, capped at P80
mcap/TVL 1.43×. Category is the median log residual shrunk by n/(n+12):
fewer than 3 comparables keeps at most 2/14 (14%) of the residual, one
keeps 1/13, none gets the global curve — thin categories shrink to global.
Growth at most ±12%; age pays the last 15% over four years. No name is
special-cased. Nearest comparables in each detail: same category first,
then smallest log-TVL distance, nearest of any category filling gaps.

Leave-one-out, refitting curve, categories and cap 92 times:

| variant | median miss | within 2× | within 3× |
| --- | --- | --- | --- |
| TVL curve alone | 3.27× | 38% | 46% |
| + category (shrunk) | 3.42× | 36% | 47% |
| + 7-day growth | 3.34× | 36% | 47% |
| + years tokenless = shipped | 3.23× | 37% | 47% |
| shipped + chain count | 3.62× | 35% | 47% — rejected |
| naive median mcap/TVL | 4.65× | 32% | 38% |

Most of a token's value is not in this snapshot; any board implying
otherwise is decorating a guess. What it supports: a curve beating naive
by about a third, a 0.32–4.0× P25–P75 band containing 48% of held-out
tokens, and terms kept or thrown out by measurement. No true walk-forward
exists in one frozen day; the closest honest test is a listed-cohort
holdout — 70 dated comparables oldest first, fit the earliest 35, each of
the 35 later listings (from 2024-07-15) priced with only what was listed
before it: median miss **2.40×** (40% within 2×) vs 4.03× naive. Same-day
TVL/mcap, so old curves on new protocols, not foresight.

## Propensity — the label matters

One day can only say who already records a token. The logistic model (log
TVL, years, growth, category live-rate; 442 protocols, 244 live) scores
"overdue-looking", never a launch probability. AUC 0.753, placebo 0.436,
Brier 0.199 vs 0.247, deciles on the page (0.10/0.11 bottom, 0.91/0.82 top).

## Farm verdicts — arithmetic with the assumptions showing

A pool is a slice of token value; your share is diluted by TVL. Base case:
5% pool, eligible 25% of TVL, active wallet 1.5×, chance = 0.6 × propensity,
0.3% in and out, gas on the cheapest chain it runs on. Carry = 4%/yr
opportunity cost minus assumed protocol yield — curator/allocator/yield
vaults ~4.5% (carry ≈ 0, a $25 credit at $5k), lending 4.2%, RWA 4%, basis
5%, CDP 1%, DEX LP 2% (fees ~8% − ~6% IL), staking ~3–3.5%, 0% for
margin/inventory/exposure; full table in model.js, each detail prints its
subtraction. Result, the same counts in header, card, strip and button:
**10 FARM · 101 MARGINAL · 67 SKIP** at $5,000. FARM needs >$200 and >$20/h
(Katana DEX $392/yr, MetalX Swap $380, SyncSwap $339, Nucleus $305,
Binaryx $270, FstSwap $253, Vesu $233, Granite $221, Manta CeDeFi $208,
BounceBit Prime $202); MARGINAL only means net > $0 and 51 net under $50,
mostly yield covering its own carry. #1 Steakhouse nets −$1 even with the
vault-yield credit. Each detail: pool, share, gross, haircut, gas, fees,
carry, net, $/hour, 3×3 sensitivity, nearest comparables with LOO misses,
six protocol-specific steps.

## The page

Sort, search, filters; "Farm now" strip and "Farm now · 10" button (FARM
only); CSV/JSON export; every row opens its arithmetic. No network.

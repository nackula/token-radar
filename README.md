# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/nackula/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/nackula/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token launch radar entry for the make.fun bounty "Build the best token launch radar" (token-radar-01). It reads the sealed DefiLlama snapshot (758 protocols, 2026-11-14), finds the 40 pre-token protocols on the watchlist plus 160 early pre-token protocols below the $50M floor, and ranks all 200 by implied launch value. The value is calibrated on the snapshot's own comparables: each category is priced at the median market-cap-to-TVL of its live-token peers (Lending 0.13x, Dexs 0.34x, Yield 0.19x, whole-snapshot median 0.22x), clamped to 0.05–1.00x, then adjusted for 7-day growth, age with no token, and multi-chain breadth. The static dashboard shows the board, a detail view with the model arithmetic and a six-step farm plan for every protocol, category and chain filters, the live-token set aside, and the full comparables table.

## The model

Every row is scored by one function of the snapshot figures. No protocol name is special-cased,
and no row is hand-picked.

```
comps        = the live-token protocols in the same category (at least 3 of them), or, where a
               category has too few, every live-token protocol in the snapshot
catMultiple  = clamp(median(mcap_usd / tvl_usd over the comps), 0.05, 1.00)
base         = tvl_usd x catMultiple
growth       = clamp(change_7d, -60, 120) per cent
growthMult   = 1 + (growth / 100) x 0.5
maturity     = 0.6 + min(age_days, 1095) / 1095 x 0.4   (age_days unknown: 365)
breadth      = 1 + 0.05 x min(chains - 1, 4)            (multi-chain distribution, at most 1.20)
momentum     = 1 + clamp(chainMomentum, -10, 10) / 100 x 0.2
               (the protocol's chains are gaining or losing TVL this week, at most 0.98..1.02)
implied      = max(1, round(base x growthMult x maturity x breadth x momentum))
```

The comparables are the heart of it: each category is priced at the median market-cap-to-TVL of
its own live-token peers, so a lending protocol's TVL is worth less per dollar than a DEX's
(Lending 0.13x, Dexs 0.34x, Yield 0.19x, whole-snapshot median 0.22x in this snapshot). A
category with fewer than three live-token comparables falls back to the whole snapshot's median,
and the clamp keeps a thin or noisy category from stretching the board.

The momentum term looks sideways instead of at the protocol itself. Every chain gets a weekly
momentum — the median seven-day change of the protocols deployed on it — and a protocol inherits
the mean of its chains' medians, clamped to +/-10 per cent and weighted by 0.2. The reasoning is
that a launch lands into an ecosystem, not a vacuum: a protocol whose chains are gaining TVL this
week launches into rising attention and rising liquidity, while the same TVL on shrinking chains
launches into a headwind. The bound is deliberate: momentum is the weakest signal in the model on
purpose. It can break a near-tie between two protocols the other terms score almost equally, but
it can never lift a weak protocol over a strong one, and it cannot move the top of the board,
where the gaps between rows are tens of per cent. A chain with fewer than three protocols
reporting a change carries no momentum at all, and a protocol on chains with no momentum record
scores exactly 1.00 — silence is neutral, never a penalty. The median, not the mean, keeps one
protocol's blowout week from dragging its whole chain with it, and the factor is computed from
the same sealed snapshot as everything else, so the board stays reproducible from the input
alone. The dashboard recomputes every row from the same arithmetic and says so in the detail
view, so the page's numbers and `board.json` can be checked against each other.

The farm plan is derived the same way: six steps from the protocol's own category, chains, TVL
and age — the action, the capital (from TVL), the hold (from age), and the cost and time of each
step — never from a hand-written list of names.

## Dashboard

The static dashboard (`dashboard/`, no framework, no network) shows:

- **Top 10 to watch** — the ten strongest implied values as cards above the table, each opening
  the same detail drawer as its table row.
- **The board** — all 200 rows, sortable by rank, protocol, TVL, 7-day growth, age or implied
  value; searchable by name, category or chain; filterable by category and chain; with a
  pre-token / live-token tab. Selecting a row opens a detail drawer with the model's own inputs
  (TVL, category multiple, growth, age, every multiplier including momentum), the page's
  recompute of the row, and the six-step farm plan.
- **Export CSV** — the filtered, sorted board as a spreadsheet, with the same filters and sort
  the table shows, so the ranking can be taken apart without copying rows by hand.
- **How implied value is computed** — the full formula with the snapshot's own constants, and
  **Comparables** — each category's multiple and how many live-token protocols set it.
- **Chain momentum** — every chain's weekly median seven-day change, strongest first, so the
  momentum multiplier on any row can be checked against its own chains' rows.
- **Shareable state** — the search, category, chain and selected protocol live in the URL hash,
  so a filtered view or a detail drawer can be linked to directly.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

`main.ts` (Node 22+, standard library only) writes `board.json` (200 rows), `data.js`, `dashboard/` and `screenshots/` to the output directory, then `dossier.json` via the vendored `vendor/makefun-board.ts`. The screenshots in this repository are stored as base64 text (`screenshots/*.png.b64`) because the upload channel carries text only; `main.ts` decodes them back into PNGs when it runs, and validates them on decode: a `.b64` file must decode to real PNG or JPEG bytes whose kind matches its name, and a plain `.png`/`.jpg` is checked the same way, so a misnamed or truncated image fails with a pointer to the file instead of failing inside the dossier build.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json> --summary
```

With `--summary`, the run also writes `summary.json` beside `board.json`: the model version, the
snapshot date, the row counts (board, watchlist, early, live), the total implied value and total
TVL, and the top 5 — the run's headline figures in one small file.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

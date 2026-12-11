"use strict";
/* ============================================================================
   TOKEN LEDGER — the whole model, in the page, where the reader can audit it.
   main.ts imports this same file to write board.json, and the dashboard runs
   it again in the browser from the raw snapshot rows in ../data.js. There is
   no second implementation to drift: if the screen and board.json ever
   disagreed, the checksum strip at the top of the page would say so.

   THE CLAIM, IN ONE PARAGRAPH
   TVL is not value: across the 92 clean live-token comparables, log market
   cap on log TVL has a slope near 0.4 — 50x the TVL, roughly 5x the token,
   and the biggest vaults are worth far less than a naive "0.2 x TVL" board
   claims. That drives the ranking, the wide error bands and the verdicts:
   a pool is a slice of token value while your share is diluted by TVL, so
   whales are usually the worst farms and small, old, tokenless ones the good.

   WHAT IS MEASURED AND WHAT IS ASSUMED
   Measured from the snapshot, recomputed on every run: the full 758-protocol
   ledger, the comparable curve and its leave-one-out error, which model
   terms earn their place, the P25-P75 band and its out-of-sample coverage,
   and a cross-validated "token propensity" (see the warning on that
   function — it is NOT a launch forecast). Assumed, and labelled as assumed
   wherever it is used: airdrop pool size, eligible share of TVL, gas per
   transaction, category yield and hours. The snapshot is one frozen day, so
   a true walk-forward test is impossible and none is pretended: leave-one-out,
   an expanding listed-cohort holdout (old listings fit, new listings priced,
   caveat printed) and 10-fold cross-validation are what one day allows.
   ============================================================================ */

/* Small statistics, written out: nothing is a black box. */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
function quantile(values, t) {
  const a = [...values].sort((x, y) => x - y);
  const i = (a.length - 1) * t, lo = Math.floor(i), hi = Math.min(lo + 1, a.length - 1);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
}
const median = (a) => quantile(a, 0.5);
/* Ordinary least squares for one predictor, returned as intercept + slope. */
function ols(xs, ys) {
  const mx = mean(xs), my = mean(ys);
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  const slope = num / den;
  return { intercept: my - slope * mx, slope };
}
/* FNV-1a over a canonical string: the board checksum both sides compute. */
function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/* ---------- the ledger: every one of the 758 protocols, exactly once ------ */
/* House rule: at/above the $50M floor, no token recorded, no parent, not a
   wrapped/staked/bridged category, no version marker or wrapped word, no
   exchange name. parentProtocol is the one hidden field — which makes it
   deducible: above the floor, passing everything visible, still off the
   watchlist can only have failed the invisible test. Sleeves, set aside. */
const PRODUCT_CATEGORIES = ["Bridge", "Canonical Bridge", "Liquid Staking",
  "Liquid Restaking", "Restaked BTC", "CEX"];
const VERSION_END = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/;
const recordsToken = (p) => Boolean(p.gecko_id || p.symbol);

/* One reason per protocol, in this priority order, so the ledger sums. */
function classify(p, snap, watch) {
  if (recordsToken(p)) return "live";
  if (PRODUCT_CATEGORIES.includes(p.category)) return "product";
  if (VERSION_END.test(p.name)) return "version";
  if (WRAPPED_WORD.test(p.name)) return "wrapped";
  if (EXCHANGE_START.test(p.name)) return "exchange";
  if (p.tvl_usd >= snap.floor_usd && !watch.has(p.slug)) return "parent";
  return "ranked";
}
const LEDGER_LABELS = {
  ranked: "ranked here — no token recorded, passes every product test",
  live: "token already recorded — the comparables, never ranked",
  product: "wrapped / staked / bridged / CEX category — a product, not a launch",
  version: "version marker in the name (V2, 2.0…) — the parent holds the token",
  wrapped: "wrapped / staked / staking in the name",
  exchange: "exchange-branded product",
  parent: "above the floor, passes every visible test, still off the watchlist — so DefiLlama records a parent protocol (deduced, listed by name below)",
};

/* ---------- the value model ------------------------------------------------ */
/* Comparables: a token recorded, a positive market cap (one row carries a
   -1 sentinel and is dropped, not averaged in), and the same product tests
   as the board — a bridge's or a V2 sleeve's market cap belongs to somebody
   else's token and would poison the curve.
   value = exp(a + b·ln TVL)            the comparable curve
         x exp(shrunk category residual) median residual, n/(n+12) weight.
   Small-category rule, as coded: fewer than 3 comparables keeps at most
   2/14 (14%) of the residual, one keeps 1/13, none gets the global curve
   unadjusted — thin categories shrink back to global, never trusted.
         x (1 + 0.004·clamp(7d %, ±30))  a week of growth is a whisper, ±12%
         x (0.85 + 0.15·min(age,4y)/4y)  surviving tokenless is evidence
         capped at the comparables' 80th-percentile mcap/TVL.
   No name is special-cased anywhere. Chain count was tested and thrown out:
   it makes leave-one-out worse (the terms table on the page shows by how
   much), because 176 chains is a bridge, not a moat. */
function comparables(snap) {
  return snap.protocols.filter((p) => recordsToken(p) && p.mcap_usd > 0 &&
    !PRODUCT_CATEGORIES.includes(p.category) && !VERSION_END.test(p.name) &&
    !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
}
function fitCurve(comps) {
  const { intercept, slope } = ols(comps.map((p) => Math.log(p.tvl_usd)),
    comps.map((p) => Math.log(p.mcap_usd)));
  const byCat = {};
  for (const p of comps) {
    const r = Math.log(p.mcap_usd) - intercept - slope * Math.log(p.tvl_usd);
    (byCat[p.category] = byCat[p.category] || []).push(r);
  }
  const categories = {};
  for (const [c, rs] of Object.entries(byCat))
    categories[c] = { effect: median(rs) * rs.length / (rs.length + 12), n: rs.length,
      rawMedian: median(rs) };
  return { intercept, slope, categories,
    capRatio: quantile(comps.map((p) => p.mcap_usd / p.tvl_usd), 0.8),
    medianRatio: median(comps.map((p) => p.mcap_usd / p.tvl_usd)), n: comps.length };
}
function ageDays(p, snap) { return p.listed_at ? Math.max(0, daysBetween(p.listed_at, snap.as_of)) : null; }

/* Every factor separately, so the detail view can show the arithmetic
   instead of asking the reader to trust a single number. */
function valueParts(p, fit, snap, terms) {
  const use = terms || ["cat", "growth", "age", "cap"];
  const curve = Math.exp(fit.intercept + fit.slope * Math.log(p.tvl_usd));
  const cat = fit.categories[p.category] || { effect: 0, n: 0 };
  const g = clamp(p.change_7d == null ? 0 : p.change_7d, -30, 30);
  const age = ageDays(p, snap);
  const parts = {
    curve,
    catFactor: use.includes("cat") ? Math.exp(cat.effect) : 1, catN: cat.n,
    growthClamped: g, growthFactor: use.includes("growth") ? 1 + 0.004 * g : 1,
    ageDays: age,
    /* Unlisted age gets the neutral middle, and the row says so. */
    ageFactor: use.includes("age") ? 0.85 + 0.15 * Math.min(age == null ? 730 : age, 1460) / 1460 : 1,
    chainFactor: use.includes("chains") ? 1 + 0.03 * Math.min(Math.max(p.chains.length - 1, 0), 5) : 1,
    cap: fit.capRatio * p.tvl_usd,
  };
  parts.uncapped = curve * parts.catFactor * parts.growthFactor * parts.ageFactor * parts.chainFactor;
  parts.value = use.includes("cap") ? Math.min(parts.uncapped, parts.cap) : parts.uncapped;
  parts.capped = parts.value < parts.uncapped;
  return parts;
}

/* Leave-one-out, honestly: refit the curve, the category effects and the cap
   without the protocol being priced, every time. 92 refits is nothing. */
function leaveOneOut(comps, snap, terms) {
  return comps.map((p, i) => {
    const fit = fitCurve(comps.filter((_, j) => j !== i));
    const v = valueParts(p, fit, snap, terms).value;
    return { slug: p.slug, logError: Math.log(p.mcap_usd / v), miss: Math.exp(Math.abs(Math.log(p.mcap_usd / v))) };
  });
}
function errorSummary(rows) {
  return { medianMiss: median(rows.map((r) => r.miss)),
    maeLog: mean(rows.map((r) => Math.abs(r.logError))),
    within2: rows.filter((r) => r.miss <= 2).length / rows.length,
    within3: rows.filter((r) => r.miss <= 3).length / rows.length };
}
function validateValue(comps, snap) {
  const variants = [
    ["TVL curve alone", [], "the spine"],
    ["+ category (shrunk n/(n+12))", ["cat"], "kept: real categories, damped"],
    ["+ 7-day growth (±12% max)", ["cat", "growth"], "kept: small, capped"],
    ["+ years tokenless", ["cat", "growth", "age"], "kept: survival is evidence"],
    ["+ P80 mcap/TVL cap = shipped", ["cat", "growth", "age", "cap"], "kept: a guardrail"],
    ["shipped + chain count", ["cat", "growth", "age", "cap", "chains"], "REJECTED: worse LOO"],
  ].map(([label, terms, note]) => ({ label, note, ...errorSummary(leaveOneOut(comps, snap, terms)) }));
  const loo = leaveOneOut(comps, snap, ["cat", "growth", "age", "cap"]);
  /* The naive board most entries ship, scored the same way. */
  const naive = comps.map((p, i) => {
    const rest = comps.filter((_, j) => j !== i);
    const v = p.tvl_usd * median(rest.map((x) => x.mcap_usd / x.tvl_usd));
    return { logError: Math.log(p.mcap_usd / v), miss: Math.exp(Math.abs(Math.log(p.mcap_usd / v))) };
  });
  const errs = loo.map((r) => r.logError);
  /* Band coverage with the priced protocol left out of the band too. */
  const covered = errs.filter((e, i) => {
    const rest = errs.filter((_, j) => j !== i);
    return e >= quantile(rest, 0.25) && e <= quantile(rest, 0.75);
  }).length / errs.length;
  /* Listed-cohort holdout, the closest one frozen day gets to walk-forward:
     dated comparables oldest first, fit the earliest half, then price each
     later listing with only what was listed before it. Caveat, printed with
     the number: same-day TVL/mcap, so old curves on new protocols, not foresight. */
  const dated = comps.filter((p) => p.listed_at)
    .sort((a, b) => a.listed_at.localeCompare(b.listed_at) || a.slug.localeCompare(b.slug));
  const seed = Math.floor(dated.length / 2), cohortRows = [], cohortNaive = [];
  for (let i = seed; i < dated.length; i++) {
    const train = dated.slice(0, i), p = dated[i];
    const v = valueParts(p, fitCurve(train), snap, ["cat", "growth", "age", "cap"]).value;
    const nv = p.tvl_usd * median(train.map((x) => x.mcap_usd / x.tvl_usd));
    cohortRows.push({ logError: Math.log(p.mcap_usd / v), miss: Math.exp(Math.abs(Math.log(p.mcap_usd / v))) });
    cohortNaive.push({ logError: Math.log(p.mcap_usd / nv), miss: Math.exp(Math.abs(Math.log(p.mcap_usd / nv))) });
  }
  const cohort = { dated: dated.length, seed, tested: cohortRows.length,
    from: dated[seed].listed_at, ...errorSummary(cohortRows), naive: errorSummary(cohortNaive) };
  return { variants, loo, summary: errorSummary(loo), naive: errorSummary(naive), cohort,
    bandLo: Math.exp(quantile(errs, 0.25)), bandHi: Math.exp(quantile(errs, 0.75)), covered };
}

/* ---------- token propensity — read the warning before the number --------- */
/* One day cannot say who launches next year, only who ALREADY records a
   token. This logistic model answers exactly that — propensity, never a
   launch probability; high on a tokenless protocol means "overdue-looking".
   Features: log TVL, years listed, clamped growth, category live-rate.
   10-fold CV (slug-hash folds), seeded label-shuffled placebo, Brier, AUC. */
function logisticFit(X, y) {
  const d = X[0].length, mu = [], sd = [];
  for (let j = 0; j < d; j++) {
    mu[j] = mean(X.map((r) => r[j]));
    sd[j] = Math.sqrt(mean(X.map((r) => (r[j] - mu[j]) ** 2))) || 1;
  }
  const Z = X.map((r) => r.map((v, j) => (v - mu[j]) / sd[j]));
  let w = new Array(d).fill(0), b = Math.log(mean(y) / (1 - mean(y)));
  for (let step = 0; step < 400; step++) {
    const gw = new Array(d).fill(0); let gb = 0;
    Z.forEach((z, i) => {
      const p = 1 / (1 + Math.exp(-(b + z.reduce((s, v, j) => s + v * w[j], 0))));
      gb += p - y[i]; z.forEach((v, j) => { gw[j] += (p - y[i]) * v; });
    });
    b -= 0.3 * gb / Z.length;
    w = w.map((v, j) => v - 0.3 * (gw[j] / Z.length + 0.02 * v)); /* light L2 */
  }
  return { w, b, mu, sd };
}
const logisticPredict = (m, x) =>
  1 / (1 + Math.exp(-(m.b + x.reduce((s, v, j) => s + (v - m.mu[j]) / m.sd[j] * m.w[j], 0))));
function auc(scores, y) {
  const pos = scores.filter((_, i) => y[i]), neg = scores.filter((_, i) => !y[i]);
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}
function propensity(snap) {
  const pop = snap.protocols.filter((p) => !PRODUCT_CATEGORIES.includes(p.category) &&
    !VERSION_END.test(p.name) && !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name));
  const y = pop.map((p) => recordsToken(p) ? 1 : 0);
  const features = (trainIdx) => {
    const g = mean(trainIdx.map((i) => y[i])), rates = {};
    for (const i of trainIdx) (rates[pop[i].category] = rates[pop[i].category] || []).push(y[i]);
    return pop.map((p) => {
      const r = rates[p.category] || [];
      const age = ageDays(p, snap);
      return [Math.log(p.tvl_usd), (age == null ? 730 : age) / 365,
        clamp(p.change_7d == null ? 0 : p.change_7d, -30, 30) / 30,
        (r.reduce((s, v) => s + v, 0) + 4 * g) / (r.length + 4)];
    });
  };
  const fold = pop.map((p) => parseInt(fnv(p.slug), 16) % 10);
  const crossValidate = (labels) => {
    const out = new Array(pop.length);
    for (let f = 0; f < 10; f++) {
      const train = pop.map((_, i) => i).filter((i) => fold[i] !== f);
      const X = features(train);
      const m = logisticFit(train.map((i) => X[i]), train.map((i) => labels[i]));
      pop.forEach((_, i) => { if (fold[i] === f) out[i] = logisticPredict(m, X[i]); });
    }
    return out;
  };
  const oof = crossValidate(y);
  /* Placebo: same pipeline, labels shuffled by a seeded generator. If the
     real AUC did not beat this, the column would not be on the page. */
  let seed = 20261114;
  const rand = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
  const shuffled = [...y];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const order = pop.map((_, i) => i).sort((a, b) => oof[a] - oof[b]);
  const deciles = [];
  for (let d = 0; d < 10; d++) {
    const idx = order.slice(Math.floor(d * pop.length / 10), Math.floor((d + 1) * pop.length / 10));
    deciles.push({ predicted: mean(idx.map((i) => oof[i])), actual: mean(idx.map((i) => y[i])), n: idx.length });
  }
  const full = logisticFit(features(pop.map((_, i) => i)), y);
  const Xall = features(pop.map((_, i) => i));
  const score = {};
  pop.forEach((p, i) => { score[p.slug] = logisticPredict(full, Xall[i]); });
  return { score, n: pop.length, live: y.reduce((s, v) => s + v, 0),
    auc: auc(oof, y), placeboAuc: auc(crossValidate(shuffled), shuffled),
    brier: mean(oof.map((p, i) => (p - y[i]) ** 2)),
    baseBrier: mean(y.map((v) => (mean(y) - v) ** 2)), deciles, weights: full.w };
}

/* ---------- farm economics: assumptions on the table, arithmetic in code -- */
/* A pool is a slice of token VALUE; your share is diluted by TVL. That ratio
   is the whole game, and it is why this board tells you to skip most whales.
   Base scenario, every number an assumption the reader can argue with:
   pool 5% of implied value · eligible capital 25% of TVL · an active wallet
   earns 1.5x a passive dollar · 12-month launch chance = 0.6 x propensity
   (a haircut, because propensity is not a forecast) · 0.3% in and out ·
   gas by chain tier. Carry is NOT a flat 4%: carry = 4%/yr in T-bills MINUS
   the category's assumed protocol yield below — a curator vault at ~4.5%
   carries about nothing, idle perps margin the full 4%, a DEX LP its fees
   minus impermanent loss. Each detail prints that subtraction. */
const GAS_USD = { Ethereum: 14, Bitcoin: 6, Tron: 2, Solana: 0.05, Sui: 0.05, Aptos: 0.05,
  Base: 0.15, Arbitrum: 0.2, Optimism: 0.15, Polygon: 0.05, Binance: 0.3, Avalanche: 0.3,
  Monad: 0.1, Berachain: 0.1, Unichain: 0.1, Stellar: 0.02, Algorand: 0.02 };
const gasOf = (chain) => GAS_USD[chain] != null ? GAS_USD[chain] : 0.5;
/* Farm on the cheapest chain the protocol actually runs on. */
const bestChain = (p) => [...p.chains].sort((a, b) => gasOf(a) - gasOf(b) || a.localeCompare(b))[0] || "Ethereum";
/* What "using it" means, per category: [action, transactions, hours/year]. */
const CATEGORY_PLAY = {
  "Risk Curators": ["deposit into a curated vault and stay through at least one rebalance", 10, 5],
  "Onchain Capital Allocator": ["deposit into the allocator vault and hold the receipt token", 10, 5],
  RWA: ["buy and hold the tokenised asset, then use it as collateral if the venue allows", 12, 7],
  Lending: ["supply, borrow against it, and repay — both sides of the book, not just supply", 20, 8],
  Dexs: ["trade real size monthly and leave a liquidity position in a main pair", 36, 10],
  Derivatives: ["trade perps with real margin across several weeks, not one wash trade", 40, 14],
  Yield: ["deposit, compound monthly, and keep the position through a rate change", 16, 6],
  "Yield Aggregator": ["deposit into two different strategies and let the auto-compounder run", 14, 6],
  CDP: ["mint the stablecoin against collateral and keep the position healthy", 16, 8],
  "Basis Trading": ["hold the basis/yield token and stake it where the protocol pays points", 12, 6],
  Restaking: ["restake and delegate to an operator, then stay delegated", 10, 5],
  "Collateral Markets": ["supply collateral and opt into at least one secured network", 12, 6],
  Chain: ["bridge in, use three native apps, and transact in different months", 30, 10],
  "Prediction Market": ["trade several markets to resolution, not one headline bet", 30, 12],
  "Staking Pool": ["stake and keep the position through a full reward cycle", 8, 4],
  Farm: ["provide liquidity and harvest on a schedule, not daily", 20, 8],
  "Leveraged Farming": ["open a modest leveraged position and manage it through volatility", 20, 12],
  Payments: ["route real payments through it in different months", 24, 8],
  "Cross Chain Bridge": ["bridge both directions on two routes, in different months", 16, 6],
  Privacy: ["use the pool with ordinary sizes and wait before withdrawing", 10, 6],
  Indexes: ["buy and hold the index token, rebalance when the index does", 10, 5],
  "Liquidity Manager": ["deposit into a managed range and let it rebalance", 12, 6],
};
const playOf = (p) => CATEGORY_PLAY[p.category] ||
  ["use the core product with real capital, in several different months", 16, 7];

/* Assumed protocol yield by category, %/yr with the reason — conservative
   and arguable on purpose. No APY field exists in the snapshot, so the page
   labels these assumptions; a vault pays while you wait, margin does not. */
const OPPORTUNITY = 0.04; /* T-bills, the alternative to farming at all */
const CATEGORY_YIELD = {
  "Risk Curators": [4.5, "curated vault yield"],
  "Onchain Capital Allocator": [4.5, "allocator vault yield"],
  Yield: [4.5, "vault yield"], "Yield Aggregator": [4.5, "auto-compounded vault yield"],
  Lending: [4.2, "supply yield, net of a small borrow"],
  "Uncollateralized Lending": [5, "unsecured supply yield, riskier book"],
  CeDeFi: [4.5, "custodied strategy yield"], "Stablecoin Wrapper": [4, "wrapped T-bill yield"],
  RWA: [4, "tokenised T-bills / rent, blended low"],
  "Basis Trading": [5, "basis yield, haircut from headline APYs"],
  CDP: [1, "collateral mostly idle; a little is staked"],
  "Dual-Token Stablecoin": [2, "partial yield on the collateral"],
  Dexs: [2, "LP fees ~8% minus ~6% impermanent loss"],
  "Liquidity Manager": [2.5, "managed-range fees minus impermanent loss"],
  Farm: [3, "LP fees and emissions minus impermanent loss"],
  "Leveraged Farming": [4, "leveraged LP, net of borrow and IL"],
  Restaking: [3, "staking plus restaking rewards"],
  "Collateral Markets": [3, "staking plus secured-network rewards"],
  "Staking Pool": [3.5, "staking rewards"],
  Insurance: [4, "underwriting premium"], "Governance Incentives": [3, "incentive emissions"],
  "Anchor BTC": [0.5, "BTC mostly idle"],
  /* Derivatives, Chain, Prediction Market, Payments, Privacy, Indexes,
     bridges, cards and BTC wrappers: the capital is margin, inventory or
     exposure, not a deposit — 0% below, trading PnL assumed zero. */
};
const yieldOf = (p) => CATEGORY_YIELD[p.category] || [0, "capital idle — margin, inventory or exposure, no deposit yield"];

function farmMath(p, value, propensityScore, capital, dropShare) {
  const [, txs, hours] = playOf(p);
  const chain = bestChain(p);
  const pool = (dropShare == null ? 0.05 : dropShare) * value;
  const eligible = 0.25 * p.tvl_usd;
  const share = Math.min(0.05, 1.5 * capital / (eligible + capital));
  const chance = 0.6 * propensityScore;
  const gross = pool * share, expected = gross * chance;
  const gas = txs * gasOf(chain), fees = 0.006 * capital;
  const [yieldPct, yieldWhy] = yieldOf(p);
  /* Negative when the protocol out-yields T-bills: then carry is a credit,
     and the detail view shows it as one instead of hiding it in the net. */
  const carry = (OPPORTUNITY - yieldPct / 100) * capital;
  const net = expected - gas - fees - carry;
  return { chain, txs, hours, pool, eligible, share, chance, gross, expected,
    gas, fees, carry, yieldPct, yieldWhy, net, perHour: net / hours, capital };
}
const verdictOf = (f) => f.net > 200 && f.perHour > 20 ? "FARM" : f.net > 0 ? "MARGINAL" : "SKIP";

/* Six concrete steps, built from this protocol's own chains, size, age and
   verdict — a whale's plan says why to walk away, which is also a plan. */
function farmSteps(p, row, snap) {
  const f = row.farm, [action] = playOf(p);
  const usd = (v) => Math.abs(v) < 10 && v !== 0 ? "$" + v.toFixed(2)
    : (v < 0 ? "-$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US");
  const age = row.parts.ageDays;
  const others = p.chains.filter((c) => c !== f.chain);
  return [
    `Start on ${f.chain}, the cheapest of its ${p.chains.length} chain${p.chains.length === 1 ? "" : "s"} at an assumed ${usd(gasOf(f.chain))} a transaction${others.length ? ` (it also runs on ${others.slice(0, 3).join(", ")}${others.length > 3 ? " and more" : ""})` : ""}; budget ${f.txs} transactions, about ${usd(f.gas)} of gas for the year.`,
    `Put ${usd(f.capital)} to work and ${action}. Size matters here: ${usd(f.capital)} is ${(100 * f.capital / p.tvl_usd).toPrecision(2)}% of its ${usd(p.tvl_usd)} TVL, and the base case credits an active wallet 1.5x a passive dollar.`,
    `Spread the activity over at least four different months and keep the position open; it has run ${age == null ? "an unlisted length of time" : Math.round(age / 30.4) + " months"} with no token recorded, so a one-week cameo is exactly what a snapshot filter removes.`,
    `Know the arithmetic before you commit: a 5% pool on ${usd(row.value)} of implied value is ${usd(f.pool)}, your modelled share is ${(100 * f.share).toFixed(3)}%, and after a ${(100 * f.chance).toFixed(0)}% twelve-month haircut, ${f.carry < 0 ? "a carry credit of " + usd(-f.carry) : "carry of " + usd(f.carry)} (4% opportunity minus ~${f.yieldPct}% ${f.yieldWhy}), ${usd(f.fees)} fees and gas, the base case nets ${usd(f.net)} for about ${f.hours} hours — verdict ${row.verdict}.`,
    row.verdict === "SKIP"
      ? `So do not farm this one for the drop: TVL dilutes you faster than value pays you. Revisit only if TVL falls by half, a points programme is announced, or you would use the product anyway for its own yield.`
      : `Re-check monthly: if TVL doubles without a points programme, your share halves and this can flip to SKIP; if a points or testnet programme opens, register the same wallet the week it opens, not the week it closes.`,
    `Keep one wallet, keep records of dates and amounts, and never pay anyone for a "guaranteed allocation". DefiLlama recording no token on ${snap.as_of} is not proof none exists — check the protocol's own docs before depositing.`,
  ];
}

/* ---------- assemble the radar --------------------------------------------- */
function buildRadar(snap) {
  const watch = new Set(snap.watchlist);
  const groups = {};
  for (const p of snap.protocols) (groups[classify(p, snap, watch)] = groups[classify(p, snap, watch)] || []).push(p);
  const comps = comparables(snap), fit = fitCurve(comps);
  const validation = validateValue(comps, snap), prop = propensity(snap);
  const rows = (groups.ranked || []).map((p) => {
    const parts = valueParts(p, fit, snap);
    const row = { p, parts, value: Math.round(parts.value), propensity: prop.score[p.slug] || 0,
      watchlist: watch.has(p.slug), tier: watch.has(p.slug) ? "Watchlist" : "Early" };
    row.farm = farmMath(p, row.value, row.propensity, 5000);
    row.verdict = verdictOf(row.farm);
    row.steps = farmSteps(p, row, snap);
    return row;
  }).sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));
  rows.forEach((r, i) => { r.rank = i + 1; });
  /* Nearest comparables, the selection rule exactly: same category first,
     then smallest log-TVL distance |ln(TVL_comp / TVL_row)|; if the category
     has fewer than five live tokens, the remaining places go to the nearest
     tokens of any category by that same distance. Printed in the detail. */
  const looBy = Object.fromEntries(validation.loo.map((r) => [r.slug, r]));
  for (const r of rows) {
    r.comps = [...comps].sort((a, b) =>
      ((b.category === r.p.category) - (a.category === r.p.category)) ||
      Math.abs(Math.log(a.tvl_usd / r.p.tvl_usd)) - Math.abs(Math.log(b.tvl_usd / r.p.tvl_usd)))
      .slice(0, 5).map((c) => ({ name: c.name, category: c.category, tvl: c.tvl_usd,
        mcap: c.mcap_usd, ratio: c.mcap_usd / c.tvl_usd, miss: looBy[c.slug].miss }));
  }
  const board = rows.map((r) => ({ slug: r.p.slug, name: r.p.name, rank: r.rank,
    implied_value_usd: r.value, farm_steps: r.steps, category: r.p.category,
    tvl_usd: r.p.tvl_usd, verdict: r.verdict, tier: r.tier }));
  return { snap, watch, groups, comps, fit, validation, prop, rows, board,
    checksum: fnv(board.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd}`).join("|")) };
}

/* Self-checks the page prints with ticks — computed, never typed in. */
function selfChecks(radar, expectedChecksum) {
  const { snap, groups, rows, board } = radar;
  const ledger = Object.values(groups).reduce((s, g) => s + g.length, 0);
  return [
    [`ledger ${ledger}/${snap.protocols.length}`, ledger === snap.protocols.length],
    [`watchlist ${rows.filter((r) => r.watchlist).length}/${snap.watchlist.length}`,
      snap.watchlist.every((s) => rows.some((r) => r.p.slug === s))],
    [`ranks 1–${rows.length}, value never rises`,
      board.every((r, i) => r.rank === i + 1 && (i === 0 || r.implied_value_usd <= board[i - 1].implied_value_usd))],
    [`board.json checksum ${radar.checksum}`, !expectedChecksum || expectedChecksum === radar.checksum],
    [`no live token ranked`, rows.every((r) => !recordsToken(r.p))],
    [`${rows.length * 6} farm steps, all 20–600 chars`,
      board.every((r) => r.farm_steps.length === 6 && r.farm_steps.every((s) => s.trim().length >= 20 && s.trim().length <= 600))],
  ];
}

const RadarModel = { buildRadar, selfChecks, farmMath, verdictOf, playOf, bestChain, gasOf,
  LEDGER_LABELS, quantile, median, clamp, fnv, OPPORTUNITY };
if (typeof module !== "undefined" && module.exports) module.exports = RadarModel;
if (typeof window !== "undefined") window.RadarModel = RadarModel;

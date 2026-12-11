"use strict";
/* TOKEN LEDGER — the whole model, auditable in the page. main.ts imports this
   file for board.json; the dashboard reruns it from the raw snapshot, so no
   second implementation can drift. THE CLAIM: TVL is not value. Log cap on
   log TVL has slope near 0.4 (50x TVL, ~5x token), so whales are worth far
   less than a "0.2 x TVL" board claims and usually the worst farms. Ranking
   is implied expected value, 0.6 x token odds x value-if-launched. Measured
   things are recomputed per run; haircut, pool, gas, yield and hours are
   labelled assumptions. One frozen day allows no true walk-forward. */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const sdOf = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
function quantile(values, t) {
  const a = [...values].sort((x, y) => x - y), i = (a.length - 1) * t, lo = Math.floor(i);
  return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (i - lo);
}
const median = (a) => quantile(a, 0.5);
function ols(xs, ys) {
  const mx = mean(xs), my = mean(ys); let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return { intercept: my - num / den * mx, slope: num / den };
}
function fnv(text) { /* FNV-1a checksum */
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
const seededRand = (s) => () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296; /* only randomness */

/* Ledger. Hidden parentProtocol is deducible: above floor, passing visible
   tests, off watchlist = failed the invisible one. */
const PRODUCT_CATEGORIES = ["Bridge", "Canonical Bridge", "Liquid Staking", "Liquid Restaking", "Restaked BTC", "CEX"];
const VERSION_END = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/, WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_START = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/;
const recordsToken = (p) => Boolean(p.gecko_id || p.symbol);
const isClean = (p) => !PRODUCT_CATEGORIES.includes(p.category) && !VERSION_END.test(p.name) &&
  !WRAPPED_WORD.test(p.name) && !EXCHANGE_START.test(p.name);
function classify(p, snap, watch) { /* one reason each, so the ledger sums */
  if (recordsToken(p)) return "live";
  if (PRODUCT_CATEGORIES.includes(p.category)) return "product";
  if (VERSION_END.test(p.name)) return "version";
  if (WRAPPED_WORD.test(p.name)) return "wrapped";
  if (EXCHANGE_START.test(p.name)) return "exchange";
  return p.tvl_usd >= snap.floor_usd && !watch.has(p.slug) ? "parent" : "ranked";
}
const LEDGER_LABELS = {
  ranked: "ranked here — no token recorded, passes every product test",
  live: "token already recorded — the comparables, never ranked",
  product: "wrapped / staked / bridged / CEX — a product, not a launch",
  version: "version marker (V2, 2.0…) — the parent holds the token",
  wrapped: "wrapped / staked / staking in the name", exchange: "exchange-branded product",
  parent: "above the floor, passes visible tests, off the watchlist — parent, deduced",
};

/* Value if launched = exp(a + b·ln TVL + group effect). Comparables: token
   recorded, positive cap (a -1 sentinel dropped), board product tests. The
   effect is four coarse groups' median log residual shrunk n/(n+6) — 92 rows
   cannot support thirty categories. No name special-cased. KEEP RULE, stated
   first: a term stays only if MAE of log error falls in BOTH leave-one-out
   and listed-cohort walk-forward, median miss worsening ≤10% in either (MAE
   gates; a 35-row median is one jumpy observation). Only the group passes:
   growth, age, P80 cap (never binding) and chains print below and go. */
const GROUP_OF = {};
for (const [g, cats] of Object.entries({
  yield: ["Yield", "Yield Aggregator", "Risk Curators", "Onchain Capital Allocator", "Liquidity Manager", "Farm", "Leveraged Farming", "Governance Incentives"],
  credit: ["Lending", "CDP", "CDP Manager", "Uncollateralized Lending", "Dual-Token Stablecoin", "Stablecoin Wrapper", "Stablecoin Issuer", "Algo-Stables", "Basis Trading", "Insurance", "Collateral Markets", "Collateral Management", "Restaking", "Staking Pool"],
  trading: ["Dexs", "Derivatives", "Options", "Options Vault", "Synthetics", "Prediction Market", "Indexes", "OTC Marketplace", "Interest Rate Derivatives"],
})) for (const c of cats) GROUP_OF[c] = g;
const groupOf = (p) => GROUP_OF[p.category] || "other";
const comparables = (snap) => snap.protocols.filter((p) => recordsToken(p) && p.mcap_usd > 0 && isClean(p));
function fitCurve(comps) {
  const { intercept, slope } = ols(comps.map((p) => Math.log(p.tvl_usd)), comps.map((p) => Math.log(p.mcap_usd)));
  const byGroup = {}, byCat = {};
  for (const p of comps) {
    const r = Math.log(p.mcap_usd) - intercept - slope * Math.log(p.tvl_usd);
    (byGroup[groupOf(p)] = byGroup[groupOf(p)] || []).push(r);
    (byCat[p.category] = byCat[p.category] || []).push(r);
  }
  const shrunk = (by, k) => Object.fromEntries(Object.entries(by).map(([c, rs]) =>
    [c, { effect: median(rs) * rs.length / (rs.length + k), n: rs.length }]));
  return { intercept, slope, groups: shrunk(byGroup, 6), categories: shrunk(byCat, 12),
    capRatio: quantile(comps.map((p) => p.mcap_usd / p.tvl_usd), 0.8),
    medianRatio: median(comps.map((p) => p.mcap_usd / p.tvl_usd)), n: comps.length };
}
const ageDays = (p, snap) => p.listed_at
  ? Math.max(0, Math.round((Date.parse(snap.as_of) - Date.parse(p.listed_at)) / 86400000)) : null;
/* Factors separate; shipped ["group"], rest rejected by table. */
function valueParts(p, fit, snap, terms) {
  const use = terms || ["group"], curve = Math.exp(fit.intercept + fit.slope * Math.log(p.tvl_usd));
  const grp = fit.groups[groupOf(p)] || { effect: 0, n: 0 }, cat = fit.categories[p.category] || { effect: 0, n: 0 };
  const g = clamp(p.change_7d == null ? 0 : p.change_7d, -30, 30), age = ageDays(p, snap);
  const parts = { curve, group: groupOf(p), groupN: grp.n, catN: cat.n, growthClamped: g, ageDays: age,
    groupFactor: use.includes("group") ? Math.exp(grp.effect) : 1,
    catFactor: use.includes("cat") ? Math.exp(cat.effect) : 1,
    growthFactor: use.includes("growth") ? 1 + 0.004 * g : 1,
    ageFactor: use.includes("age") ? 0.85 + 0.15 * Math.min(age == null ? 730 : age, 1460) / 1460 : 1,
    chainFactor: use.includes("chains") ? 1 + 0.03 * Math.min(Math.max(p.chains.length - 1, 0), 5) : 1,
    cap: fit.capRatio * p.tvl_usd };
  parts.uncapped = curve * parts.groupFactor * parts.catFactor * parts.growthFactor * parts.ageFactor * parts.chainFactor;
  parts.value = use.includes("cap") ? Math.min(parts.uncapped, parts.cap) : parts.uncapped;
  parts.capped = parts.value < parts.uncapped;
  return parts;
}
const errRow = (p, v) => ({ slug: p.slug, logError: Math.log(p.mcap_usd / v), miss: Math.exp(Math.abs(Math.log(p.mcap_usd / v))) });
const leaveOneOut = (comps, snap, terms) => comps.map((p, i) => /* refit without the priced row */
  errRow(p, valueParts(p, fitCurve(comps.filter((_, j) => j !== i)), snap, terms).value));
const errorSummary = (rows) => ({ medianMiss: median(rows.map((r) => r.miss)),
  maeLog: mean(rows.map((r) => Math.abs(r.logError))),
  within2: rows.filter((r) => r.miss <= 2).length / rows.length,
  within3: rows.filter((r) => r.miss <= 3).length / rows.length });
function validateValue(comps, snap) {
  /* Cohort: later listings priced from earlier only; same-day data, caveated. */
  const dated = comps.filter((p) => p.listed_at)
    .sort((a, b) => a.listed_at.localeCompare(b.listed_at) || a.slug.localeCompare(b.slug));
  const seed = Math.floor(dated.length / 2);
  const cohortFor = (terms) => dated.slice(seed).map((p, k) =>
    errRow(p, valueParts(p, fitCurve(dated.slice(0, seed + k)), snap, terms).value));
  const variants = [ /* rejected terms on shipped; fine category replaces group */
    ["TVL curve alone", [], "the spine"],
    ["+ category group n/(n+6) = shipped", ["group"], "KEPT: MAE falls on both tests"],
    ["fine category n/(n+12), instead of group", ["cat"], "out: leave-one-out fails"],
    ["shipped + 7-day growth (±12%)", ["group", "growth"], "out: cohort fails"],
    ["shipped + years tokenless", ["group", "age"], "out: both fail"],
    ["shipped + P80 mcap/TVL cap", ["group", "cap"], "out: never binds in validation"],
    ["shipped + chain count", ["group", "chains"], "out: MAE rises"],
  ].map(([label, terms, note]) => { const c = errorSummary(cohortFor(terms));
    return { label, note, loo: errorSummary(leaveOneOut(comps, snap, terms)),
      cohort: { medianMiss: c.medianMiss, maeLog: c.maeLog, within2: c.within2 } }; });
  const loo = leaveOneOut(comps, snap, ["group"]), cohortRows = cohortFor(["group"]);
  const naiveOf = (p, train) => errRow(p, p.tvl_usd * median(train.map((x) => x.mcap_usd / x.tvl_usd)));
  const errs = loo.map((r) => r.logError);
  return { variants, loo, summary: errorSummary(loo),
    naive: errorSummary(comps.map((p, i) => naiveOf(p, comps.filter((_, j) => j !== i)))),
    cohort: { dated: dated.length, seed, tested: cohortRows.length, from: dated[seed].listed_at,
      ...errorSummary(cohortRows),
      naive: errorSummary(dated.slice(seed).map((p, k) => naiveOf(p, dated.slice(0, seed + k)))) },
    bandLo: Math.exp(quantile(errs, 0.25)), bandHi: Math.exp(quantile(errs, 0.75)),
    covered: errs.filter((e, i) => { const r = errs.filter((_, j) => j !== i); /* row out of its band too */
      return e >= quantile(r, 0.25) && e <= quantile(r, 0.75); }).length / errs.length };
}

/* Token odds — warning first: one day says who ALREADY records a token, not
   who launches next year, so high odds = "overdue-looking" and 0.6 is an
   assumption. Clean peers only (trained = scored population; no easy sleeves
   inflating AUC). Features: ln TVL, years listed, clamped growth, shrunk
   category live-rate k16, missing date (mostly old, mostly live), mean chain
   live-rate k50, years beyond two. Encodings train-only, own copy removed. */
function featureBuilder(train, labels, snap) {
  const g = mean(labels), cats = {}, chains = {};
  train.forEach((p, i) => { const add = (o, k) => { const b = o[k] = o[k] || { s: 0, n: 0 }; b.s += labels[i]; b.n++; };
    add(cats, p.category); for (const c of p.chains) add(chains, c); });
  const rate = (b, k, own) => b ? (b.s - (own || 0) + k * g) / (b.n - (own == null ? 0 : 1) + k) : g;
  return (p, own) => { /* own = label if a training row, else null */
    const a = ageDays(p, snap), ageY = (a == null ? 730 : a) / 365, ch = p.chains.map((c) => rate(chains[c], 50, own));
    return [Math.log(p.tvl_usd), ageY, clamp(p.change_7d || 0, -30, 30) / 30, rate(cats[p.category], 16, own),
      a == null ? 1 : 0, ch.length ? mean(ch) : g, Math.max(ageY - 2, 0)];
  };
}
/* Gradient descent, light L2, bare loops for speed. */
function logisticFit(X, y, steps = 400, lr = 0.3) {
  const n = X.length, d = X[0].length, mu = [], sd = [], Z = new Float64Array(n * d);
  for (let j = 0; j < d; j++) { mu[j] = mean(X.map((r) => r[j])); sd[j] = sdOf(X.map((r) => r[j])) || 1; }
  X.forEach((r, i) => r.forEach((v, j) => { Z[i * d + j] = (v - mu[j]) / sd[j]; }));
  const w = new Array(d).fill(0), gw = new Float64Array(d); let b = Math.log(mean(y) / (1 - mean(y)));
  for (let s = 0; s < steps; s++) {
    gw.fill(0); let gb = 0;
    for (let i = 0; i < n; i++) { const o = i * d; let t = b;
      for (let j = 0; j < d; j++) t += Z[o + j] * w[j];
      const e = 1 / (1 + Math.exp(-t)) - y[i]; gb += e;
      for (let j = 0; j < d; j++) gw[j] += e * Z[o + j]; }
    b -= lr * gb / n;
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] / n + 0.02 * w[j]);
  }
  return { w, b, mu, sd };
}
const logisticPredict = (m, x) => 1 / (1 + Math.exp(-(m.b + x.reduce((s, v, j) => s + (v - m.mu[j]) / m.sd[j] * m.w[j], 0))));
function auc(scores, y) {
  const pos = scores.filter((_, i) => y[i]), neg = scores.filter((_, i) => !y[i]); let wins = 0;
  for (const a of pos) for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}
function propensity(snap) {
  const pop = snap.protocols.filter(isClean), y = pop.map((p) => recordsToken(p) ? 1 : 0);
  const fold = pop.map((p) => parseInt(fnv(p.slug), 16) % 10);
  const crossValidate = (labels, mode) => {
    const out = new Array(pop.length);
    for (let f = 0; f < 10; f++) {
      const train = pop.map((_, i) => i).filter((i) => fold[i] !== f);
      const feats = featureBuilder(train.map((i) => pop[i]), train.map((i) => labels[i]), snap);
      const X = (i, own) => mode === "slug" ? [pop[i].slug.length]
        : mode === "slug+" ? [...feats(pop[i], own), pop[i].slug.length] : feats(pop[i], own);
      const m = logisticFit(train.map((i) => X(i, labels[i])), train.map((i) => labels[i]));
      pop.forEach((_, i) => { if (fold[i] === f) out[i] = logisticPredict(m, X(i, null)); });
    }
    return out;
  };
  const oof = crossValidate(y), brierOf = (s) => mean(s.map((p, i) => (p - y[i]) ** 2));
  /* Placebos, same pipeline: 20 seeded shuffles, encodings rebuilt from the
     shuffled labels (real rates smuggle the answer), slug length alone/added. */
  const rand = seededRand(20261114), placebo = [];
  for (let r = 0; r < 20; r++) {
    const sh = [...y];
    for (let i = sh.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
    placebo.push(auc(crossValidate(sh), sh));
  }
  const slug = crossValidate(y, "slug"), slugPlus = crossValidate(y, "slug+");
  const order = pop.map((_, i) => i).sort((a, b) => oof[a] - oof[b]);
  const deciles = Array.from({ length: 10 }, (_, d) => {
    const idx = order.slice(Math.floor(d * pop.length / 10), Math.floor((d + 1) * pop.length / 10));
    return { predicted: mean(idx.map((i) => oof[i])), actual: mean(idx.map((i) => y[i])), n: idx.length };
  });
  const feats = featureBuilder(pop, y, snap), full = logisticFit(pop.map((p, i) => feats(p, y[i])), y), score = {};
  pop.forEach((p, i) => { score[p.slug] = logisticPredict(full, feats(p, y[i])); });
  return { score, n: pop.length, live: y.reduce((s, v) => s + v, 0), auc: auc(oof, y), brier: brierOf(oof),
    baseBrier: mean(y.map((v) => (mean(y) - v) ** 2)), placeboAuc: mean(placebo), slugAuc: auc(slug, y),
    slugBrier: brierOf(slug), slugPlusAuc: auc(slugPlus, y), slugPlusBrier: brierOf(slugPlus), deciles, weights: full.w };
}
/* 200 seeded bootstraps: one clean-peer resample each (comparables = capped
   resampled peers, value+odds uncertainty together), refit, re-rank P10-P90. */
function bootstrapRanks(snap, rows) {
  const pop = snap.protocols.filter(isClean), rand = seededRand(20261114), B = 200;
  const ranks = rows.map(() => []), slopes = [], intercepts = [], weights = [[], [], [], [], [], [], []];
  const effects = { yield: [], credit: [], trading: [], other: [] };
  for (let b = 0; b < B; b++) {
    const train = Array.from({ length: pop.length }, () => pop[Math.floor(rand() * pop.length)]);
    const y = train.map((p) => recordsToken(p) ? 1 : 0), feats = featureBuilder(train, y, snap);
    const m = logisticFit(train.map((p, i) => feats(p, y[i])), y, 200, 0.5);
    const fit = fitCurve(train.filter((p) => recordsToken(p) && p.mcap_usd > 0));
    slopes.push(fit.slope); intercepts.push(fit.intercept);
    for (const g in effects) effects[g].push(fit.groups[g] ? fit.groups[g].effect : 0);
    m.w.forEach((v, j) => weights[j].push(v));
    rows.map((r, i) => [valueParts(r.p, fit, snap).value * logisticPredict(m, feats(r.p, null)), i])
      .sort((a, c) => c[0] - a[0] || rows[a[1]].p.slug.localeCompare(rows[c[1]].p.slug))
      .forEach(([, i], k) => ranks[i].push(k + 1));
  }
  rows.forEach((r, i) => { r.rankLo = clamp(Math.floor(quantile(ranks[i], 0.1)), 1, rows.length);
    r.rankHi = clamp(Math.ceil(quantile(ranks[i], 0.9)), 1, rows.length); });
  return { B, slopeSe: sdOf(slopes), slopeLo: quantile(slopes, 0.1), slopeHi: quantile(slopes, 0.9),
    interceptSe: sdOf(intercepts), weightSe: weights.map(sdOf),
    groupSe: Object.fromEntries(Object.entries(effects).map(([g, a]) => [g, sdOf(a)])),
    medianWidth: median(ranks.map((r) => quantile(r, 0.9) - quantile(r, 0.1))) };
}

/* Farm: pool 5% of value IF LAUNCHED (odds once, in the chance — never
   pool-from-EV times chance) · eligible 25% of TVL · active 1.5x · chance
   0.6 x odds · 0.3% in/out. Carry = 4% T-bills minus assumed yield below
   (no APY field exists); trading PnL zero. */
const GAS_USD = { Ethereum: 14, Bitcoin: 6, Tron: 2, Solana: 0.05, Sui: 0.05, Aptos: 0.05, Base: 0.15,
  Arbitrum: 0.2, Optimism: 0.15, Polygon: 0.05, Binance: 0.3, Avalanche: 0.3, Monad: 0.1,
  Berachain: 0.1, Unichain: 0.1, Stellar: 0.02, Algorand: 0.02 };
const gasOf = (c) => GAS_USD[c] != null ? GAS_USD[c] : 0.5;
const bestChain = (p) => [...p.chains].sort((a, b) => gasOf(a) - gasOf(b) || a.localeCompare(b))[0] || "Ethereum";
const OPPORTUNITY = 0.04;
/* [using it, txs, hours/yr, assumed yield %/yr, why]; none = idle margin. */
const CATEGORIES = {
  "Risk Curators": ["deposit in a curated vault, stay through a rebalance", 10, 5, 4.5, "curated vault yield"],
  "Onchain Capital Allocator": ["deposit in the allocator vault, hold the receipt", 10, 5, 4.5, "allocator yield"],
  RWA: ["hold the tokenised asset, collateralise if allowed", 12, 7, 4, "T-bills / rent, low"],
  Lending: ["supply, borrow against it, repay — both sides", 20, 8, 4.2, "supply yield net of borrow"],
  Dexs: ["trade real size monthly, leave liquidity in a main pair", 36, 10, 2, "LP fees ~8% minus ~6% IL"],
  Derivatives: ["trade perps with real margin over several weeks", 40, 14],
  Yield: ["deposit, compound monthly, stay through a rate change", 16, 6, 4.5, "vault yield"],
  "Yield Aggregator": ["deposit in two strategies, let the compounder run", 14, 6, 4.5, "compounded yield"],
  CDP: ["mint the stablecoin, keep the position healthy", 16, 8, 1, "collateral mostly idle"],
  "Basis Trading": ["hold and stake the basis token where points pay", 12, 6, 5, "basis yield, haircut"],
  Restaking: ["restake, delegate to an operator, stay delegated", 10, 5, 3, "staking + restaking"],
  "Collateral Markets": ["supply collateral, opt into a secured network", 12, 6, 3, "staking + rewards"],
  Chain: ["bridge in, use three native apps in different months", 30, 10],
  "Prediction Market": ["trade several markets to resolution", 30, 12],
  "Staking Pool": ["stake through a full reward cycle", 8, 4, 3.5, "staking rewards"],
  Farm: ["provide liquidity, harvest on a schedule", 20, 8, 3, "fees + emissions minus IL"],
  "Leveraged Farming": ["run a modest leveraged position through volatility", 20, 12, 4, "leveraged LP net IL"],
  Payments: ["route real payments in different months", 24, 8],
  "Cross Chain Bridge": ["bridge both directions on two routes", 16, 6],
  Privacy: ["use the pool at ordinary sizes, wait before exiting", 10, 6],
  Indexes: ["hold the index token, rebalance when it does", 10, 5],
  "Liquidity Manager": ["deposit in a managed range, let it rebalance", 12, 6, 2.5, "range fees minus IL"],
  "Uncollateralized Lending": ["supply, stay through a repayment cycle", 16, 7, 5, "unsecured supply yield"],
  CeDeFi: ["deposit and hold through a full cycle", 16, 7, 4.5, "custodied strategy yield"],
  "Stablecoin Wrapper": ["wrap, hold, use it where accepted", 16, 7, 4, "wrapped T-bill yield"],
  "Dual-Token Stablecoin": ["mint or hold the stablecoin, stay open", 16, 7, 2, "partial collateral yield"],
  Insurance: ["underwrite or buy cover for a policy period", 16, 7, 4, "underwriting premium"],
  "Governance Incentives": ["deposit where incentives pay, claim on schedule", 16, 7, 3, "incentive emissions"],
  "Anchor BTC": ["bridge BTC in, use it in a native app", 16, 7, 0.5, "BTC mostly idle"],
};
const playOf = (p) => CATEGORIES[p.category] || ["use the core product with real capital, in several months", 16, 7];
function farmMath(p, launchValue, odds, capital, dropShare) {
  const [, txs, hours, yieldPct = 0, yieldWhy = "capital idle — margin or exposure"] = playOf(p);
  const chain = bestChain(p), pool = (dropShare == null ? 0.05 : dropShare) * launchValue;
  const eligible = 0.25 * p.tvl_usd, share = Math.min(0.05, 1.5 * capital / (eligible + capital));
  const chance = 0.6 * odds, gross = pool * share, expected = gross * chance;
  const gas = txs * gasOf(chain), fees = 0.006 * capital, carry = (OPPORTUNITY - yieldPct / 100) * capital;
  const net = expected - gas - fees - carry; /* negative carry = credit */
  return { chain, txs, hours, pool, eligible, share, chance, gross, expected, gas, fees,
    carry, yieldPct, yieldWhy, net, perHour: net / hours, capital };
}
/* Signed gap, said plainly: positive carry is a cost subtracted from net,
   negative carry a credit added back — never a positive % "equalling" -$X. */
function carryText(f) {
  const gap = Math.round((100 * OPPORTUNITY - f.yieldPct) * 10) / 10;
  return `T-bill ${100 * OPPORTUNITY}% − (${f.yieldWhy} = ~${f.yieldPct}%) = ${String(gap).replace("-", "−")}%` +
    `${gap > 0 ? " cost" : gap < 0 ? " credit" : ""} on $${f.capital.toLocaleString("en-US")}`;
}
/* Narrow: FARM >$200 and >$20/hour; MARGINAL ≥$50 and ≥$5/hour — $50 is 1%
   of $5k, below which model error swallows the signal, so SKIP. */
const verdictOf = (f) => f.net > 200 && f.perHour > 20 ? "FARM" : f.net >= 50 && f.perHour >= 5 ? "MARGINAL" : "SKIP";
/* Six steps, budget slices (0,2,rest,0,1,1) plus gas. */
function farmSteps(p, row, snap) {
  const f = row.farm, age = row.parts.ageDays, others = p.chains.filter((c) => c !== f.chain);
  const usd = (v) => (v < 0 ? "-$" : "$") + (Math.abs(v) < 20 && v !== 0
    ? Math.abs(v).toFixed(2) : Math.abs(Math.round(v)).toLocaleString("en-US"));
  const cost = (n) => ` (${n} tx, $${(n * gasOf(f.chain)).toFixed(2)} gas)`;
  return [
    `Start on ${f.chain}, cheapest of its ${p.chains.length} chain${p.chains.length === 1 ? "" : "s"} at an assumed ${usd(gasOf(f.chain))} a transaction${others.length ? ` (also ${others.slice(0, 3).join(", ")}${others.length > 3 ? " and more" : ""})` : ""}. Budget ${f.txs} transactions, ${usd(f.gas)} gas.${cost(0)}`,
    `Put ${usd(f.capital)} to work and ${playOf(p)[0]}. That is ${(100 * f.capital / p.tvl_usd).toPrecision(2)}% of its ${usd(p.tvl_usd)} TVL; an active wallet gets 1.5x a passive dollar.${cost(2)}`,
    `Spread the rest over at least four months and stay open; it has run ${age == null ? "an unlisted length of time" : Math.round(age / 30.4) + " months"} tokenless, so a one-week cameo is what filters remove.${cost(f.txs - 4)}`,
    `Hurdle: T-bills pay ${usd(OPPORTUNITY * f.capital)} a year here. A 5% pool on ${usd(row.launchValue)} if launched is ${usd(f.pool)}, your share ${(100 * f.share).toFixed(3)}%; after a ${(100 * f.chance).toFixed(0)}% chance, carry ${f.carry < 0 ? "credit " + usd(-f.carry) : f.carry > 0 ? "cost " + usd(f.carry) : usd(0)} (${carryText(f)}), ${usd(f.fees)} fees, ${usd(f.gas)} gas, it nets ${usd(f.net)}, ${usd(f.perHour)}/hour over ${f.hours} hours — ${row.verdict}.${cost(0)}`,
    (row.verdict === "SKIP"
      ? `Do not farm it for the drop: TVL dilutes you faster than value pays. Use this transaction only if TVL halves, points open, or you would use it anyway.`
      : `Re-check monthly: TVL doubling halves your share and can flip this to SKIP; if points open, register the same wallet that week, not the last.`) + cost(1),
    `One wallet, dated records, last transaction to claim or withdraw, never pay for a "guaranteed allocation". No token recorded on ${snap.as_of} is not proof none exists — check its docs.${cost(1)}`,
  ];
}

/* Family = first name word, alphanumeric lowercase. Flag only, never a
   coefficient: it leaks across folds, loses family group-CV, and means the
   opposite for a launch — that family already launched. */
const familyOf = (p) => (p.name.trim().split(/\s+/)[0] || "").toLowerCase().replace(/[^a-z0-9]/g, "");
function buildRadar(snap) {
  const watch = new Set(snap.watchlist), groups = {};
  for (const p of snap.protocols) (groups[classify(p, snap, watch)] = groups[classify(p, snap, watch)] || []).push(p);
  const comps = comparables(snap), fit = fitCurve(comps), validation = validateValue(comps, snap), prop = propensity(snap);
  const rows = (groups.ranked || []).map((p) => {
    const parts = valueParts(p, fit, snap), launchValue = Math.round(parts.value), odds = prop.score[p.slug] || 0;
    const row = { p, parts, launchValue, propensity: odds, watchlist: watch.has(p.slug),
      value: Math.max(1, Math.round(0.6 * odds * launchValue)),
      familyToken: Boolean(familyOf(p)) && snap.protocols.some((x) => x.slug !== p.slug && recordsToken(x) && familyOf(x) === familyOf(p)),
      tier: watch.has(p.slug) ? "Watchlist" : "Early" };
    row.farm = farmMath(p, launchValue, odds, 5000);
    row.verdict = verdictOf(row.farm); row.steps = farmSteps(p, row, snap);
    return row;
  }).sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));
  rows.forEach((r, i) => { r.rank = i + 1; });
  const boot = bootstrapRanks(snap, rows), looBy = Object.fromEntries(validation.loo.map((r) => [r.slug, r]));
  for (const r of rows) r.comps = [...comps].sort((a, b) => /* same category, then log-TVL distance */
    ((b.category === r.p.category) - (a.category === r.p.category)) ||
    Math.abs(Math.log(a.tvl_usd / r.p.tvl_usd)) - Math.abs(Math.log(b.tvl_usd / r.p.tvl_usd)))
    .slice(0, 5).map((c) => ({ name: c.name, category: c.category, tvl: c.tvl_usd,
      mcap: c.mcap_usd, ratio: c.mcap_usd / c.tvl_usd, miss: looBy[c.slug].miss }));
  const board = rows.map((r) => ({ slug: r.p.slug, name: r.p.name, rank: r.rank, implied_value_usd: r.value,
    launch_value_usd: r.launchValue, odds: Math.round(r.propensity * 10000) / 10000, rank_p10: r.rankLo,
    rank_p90: r.rankHi, farm_steps: r.steps, category: r.p.category, tvl_usd: r.p.tvl_usd, verdict: r.verdict, tier: r.tier }));
  return { snap, watch, groups, comps, fit, validation, prop, boot, rows, board,
    checksum: fnv(board.map((r) => `${r.rank}:${r.slug}:${r.implied_value_usd}`).join("|")) };
}
function selfChecks(radar, expectedChecksum) { /* computed, never typed in */
  const { snap, groups, rows, board } = radar, ledger = Object.values(groups).reduce((s, g) => s + g.length, 0);
  return [
    [`ledger ${ledger}/${snap.protocols.length}`, ledger === snap.protocols.length],
    [`watchlist ${rows.filter((r) => r.watchlist).length}/${snap.watchlist.length}`,
      snap.watchlist.every((s) => rows.some((r) => r.p.slug === s))],
    [`ranks 1–${rows.length}, value never rises`,
      board.every((r, i) => r.rank === i + 1 && (i === 0 || r.implied_value_usd <= board[i - 1].implied_value_usd))],
    [`every implied value re-derives in the browser`, rows.every((r, i) =>
      r.value === Math.max(1, Math.round(0.6 * r.propensity * r.launchValue)) &&
      board[i].implied_value_usd === r.value && board[i].launch_value_usd === r.launchValue &&
      (i === 0 || rows[i - 1].value > r.value || (rows[i - 1].value === r.value && rows[i - 1].p.slug.localeCompare(r.p.slug) < 0)))],
    [`board.json checksum ${radar.checksum}`, !expectedChecksum || expectedChecksum === radar.checksum],
    [`no live token ranked`, rows.every((r) => !recordsToken(r.p))],
    [`${rows.length * 6} farm steps, all 20–600 chars`, board.every((r) => r.farm_steps.length === 6 &&
      r.farm_steps.every((s) => s.trim().length >= 20 && s.trim().length <= 600))],
  ];
}
const RadarModel = { buildRadar, selfChecks, farmMath, carryText, verdictOf, playOf, bestChain, gasOf, LEDGER_LABELS, quantile, median, clamp, fnv, OPPORTUNITY };
if (typeof module !== "undefined" && module.exports) module.exports = RadarModel;
if (typeof window !== "undefined") window.RadarModel = RadarModel;

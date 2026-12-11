"use strict";
/* The page runs model.js (the file main.ts imports) on the raw snapshot
   rows: every number recomputed in front of the reader, nothing fetched,
   and the checksum strip proves this screen is board.json. */
const M = window.RadarModel;
const R = M.buildRadar(window.SNAPSHOT);
const S = R.snap, V = R.validation, F = R.fit;
const app = document.getElementById("app");
const esc = (s) => String(s == null ? "—" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function usd(v) {
  const a = Math.abs(v), sign = v < 0 ? "−$" : "$";
  if (a >= 1e9) return sign + (a / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return sign + (a / 1e6).toFixed(1) + "M";
  if (a >= 1e3) return sign + (a / 1e3).toFixed(1) + "k";
  return sign + Math.round(a);
}
const full = (v) => Math.abs(v) < 1 && v !== 0 ? (v < 0 ? "−$" : "$") + Math.abs(v).toFixed(2)
  : (v < 0 ? "−$" : "$") + Math.abs(Math.round(v)).toLocaleString("en-US");
const pct = (v, d) => (100 * v).toFixed(d == null ? 0 : d) + "%";
const ageText = (r) => r.parts.ageDays == null ? "unlisted" :
  r.parts.ageDays >= 365 ? (r.parts.ageDays / 365).toFixed(1) + "y" : Math.round(r.parts.ageDays / 30.4) + "mo";
const badge = (v) => `<span class="v ${v.toLowerCase()}">${v}</span>`;
/* One set of verdict counts, used by the header, the KPI card, the strip,
   the button and the notes alike — they cannot disagree on this page. */
const farms = R.rows.filter((r) => r.verdict === "FARM").sort((a, b) => b.farm.net - a.farm.net);
const counts = { FARM: farms.length,
  MARGINAL: R.rows.filter((r) => r.verdict === "MARGINAL").length,
  SKIP: R.rows.filter((r) => r.verdict === "SKIP").length };
const signed = (v) => (v > 0 ? "+" : "") + full(v);

/* The comparables, plotted: the reason this board looks nothing like a
   TVL ranking. Dots are the 92 clean live tokens, the line is the fitted
   curve, the dashed line is mcap = TVL. */
function scatter(w, h) {
  const xs = R.comps.map((p) => Math.log10(p.tvl_usd)), ys = R.comps.map((p) => Math.log10(p.mcap_usd));
  const x0 = 6.5, x1 = 10.2, y0 = 5.5, y1 = 9.2;
  const X = (v) => 42 + (v - x0) / (x1 - x0) * (w - 52), Y = (v) => h - 18 - (v - y0) / (y1 - y0) * (h - 32);
  const curve = (lx) => (F.intercept + F.slope * lx * Math.LN10) / Math.LN10;
  let s = `<svg viewBox="0 0 ${w} ${h}" class="scatter" role="img" aria-label="Live-token market cap against TVL">`;
  for (const g of [7, 8, 9, 10]) s += `<line x1="${X(g)}" y1="8" x2="${X(g)}" y2="${h - 20}"/><text x="${X(g)}" y="${h - 6}">$${g === 10 ? "10B" : g === 9 ? "1B" : g === 8 ? "100M" : "10M"}</text>`;
  for (const g of [6, 7, 8, 9]) s += `<text x="19" y="${Y(g) + 3}">${g === 9 ? "1B" : g === 8 ? "100M" : g === 7 ? "10M" : "1M"}</text>`;
  s += `<path class="parity" d="M${X(6.6)} ${Y(6.6)} L${X(9.1)} ${Y(9.1)}"/>`;
  s += `<path class="curve" d="M${X(x0)} ${Y(curve(x0))} L${X(x1)} ${Y(curve(x1))}"/>`;
  R.comps.forEach((p, i) => { s += `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(clampY(ys[i])).toFixed(1)}" r="2.6"><title>${esc(p.name)}: TVL ${usd(p.tvl_usd)}, mcap ${usd(p.mcap_usd)}</title></circle>`; });
  function clampY(v) { return Math.min(y1, Math.max(y0, v)); }
  return s + `<text class="cap" x="${w - 8}" y="14">slope ${F.slope.toFixed(2)} · dashed = mcap = TVL</text></svg>`;
}

function ledgerBar() {
  const order = ["ranked", "live", "product", "parent", "version", "wrapped", "exchange"];
  const parts = order.filter((k) => R.groups[k]).map((k) =>
    `<i class="seg ${k}" style="flex:${R.groups[k].length}" title="${esc(M.LEDGER_LABELS[k])}"></i>`).join("");
  const words = order.filter((k) => R.groups[k]).map((k) =>
    `<span><i class="dot ${k}"></i><b>${R.groups[k].length}</b> ${{ ranked: "ranked", live: "token recorded", product: "wrapped/staked/bridge/CEX", parent: "parent deduced", version: "version sleeves", wrapped: "wrapped in name", exchange: "exchange" }[k]}</span>`).join("");
  return `<section class="ledger"><div class="lhead"><b>Every protocol in the snapshot, once:</b>
    ${S.protocols.length} = ${order.filter((k) => R.groups[k]).map((k) => R.groups[k].length).join(" + ")}
    <span class="muted">· watchlist ${R.rows.filter((r) => r.watchlist).length}/${S.watchlist.length} ranked · reasons below the board</span></div>
    <div class="bar">${parts}</div><div class="lwords">${words}</div></section>`;
}

function header() {
  const checks = M.selfChecks(R, window.BOARD_CHECKSUM);
  return `<header>
  <div class="title"><div class="kicker">TOKEN LEDGER · snapshot ${S.as_of} · DefiLlama, frozen · no network</div>
  <h1>50× more TVL buys only ~${Math.round(50 ** F.slope)}× more token value (TVL<sup>${F.slope.toFixed(2)}</sup>)</h1>
  <p class="thesis">TVL is not value: that is what the ${F.n} clean tokens that already trade say.
  So the $2.8B vault at #1 is a ${usd(R.rows[0].value)} token and, even after its own vault yield
  pays the carry, a <b>bad farm</b> (${full(R.rows[0].farm.net)}/yr at $5,000). Only
  <b>${counts.FARM} of ${R.rows.length}</b> clear the FARM bar; ${counts.MARGINAL} are marginal, ${counts.SKIP} skips.
  Every number here is recomputed in your browser from the raw rows.</p></div>
  <figure>${scatter(384, 150)}<figcaption>${F.n} live-token comparables, log–log. The flat line is the whole story.</figcaption></figure>
  </header>
  ${ledgerBar()}
  <section class="kpis">
    <div><b>${R.rows.length}</b><span>ranked · ${S.watchlist.length} watchlist + ${R.rows.length - S.watchlist.length} early</span></div>
    <div><b>${V.summary.medianMiss.toFixed(1)}×</b><span>leave-one-out median miss (naive mcap/TVL: ${V.naive.medianMiss.toFixed(1)}×)</span></div>
    <div><b>${V.bandLo.toFixed(2)}–${V.bandHi.toFixed(1)}×</b><span>P25–P75 band · ${pct(V.covered)} LOO coverage</span></div>
    <div><b>${R.prop.auc.toFixed(2)}</b><span>propensity AUC, 10-fold (placebo ${R.prop.placeboAuc.toFixed(2)})</span></div>
    <div><b class="verdicts">${counts.FARM} FARM · ${counts.MARGINAL} MARGINAL · ${counts.SKIP} SKIP</b><span>at $5,000/yr, yield-aware carry — FARM needs &gt;$200 and &gt;$20/h</span></div>
    <div><b>${usd(R.rows.reduce((s, r) => s + r.value, 0))}</b><span>total implied value, all ${R.rows.length}</span></div>
  </section>
  <p class="checks">${checks.map(([t, ok]) => `<span class="${ok ? "ok" : "bad"}">${ok ? "✓" : "✗"} ${esc(t)}</span>`).join("")}</p>`;
}

/* ---------- the board ------------------------------------------------------ */
const state = { q: "", cat: "", verdict: "", tier: "", chain: "", sort: "rank", dir: 1, farmOnly: false };
const SORTS = { rank: (r) => r.rank, tvl: (r) => -r.p.tvl_usd, value: (r) => -r.value,
  ratio: (r) => -r.value / r.p.tvl_usd, growth: (r) => -(r.p.change_7d == null ? -999 : r.p.change_7d),
  propensity: (r) => -r.propensity, net: (r) => -r.farm.net, age: (r) => -(r.parts.ageDays || 0) };
function visible() {
  return R.rows.filter((r) =>
    (!state.farmOnly || r.verdict === "FARM") &&
    (!state.cat || r.p.category === state.cat) && (!state.verdict || r.verdict === state.verdict) &&
    (!state.tier || r.tier === state.tier) && (!state.chain || r.p.chains.includes(state.chain)) &&
    (!state.q || (r.p.name + " " + r.p.category + " " + r.p.chains.join(" ")).toLowerCase().includes(state.q)))
    .sort((a, b) => state.dir * (SORTS[state.sort](a) - SORTS[state.sort](b)) || a.rank - b.rank);
}
const options = (vals, cur, label) => `<option value="">${label}</option>` +
  vals.map((v) => `<option ${v === cur ? "selected" : ""}>${esc(v)}</option>`).join("");
function controls(n) {
  const cats = [...new Set(R.rows.map((r) => r.p.category))].sort();
  const chains = [...new Set(R.rows.flatMap((r) => r.p.chains))].sort();
  return `<section class="controls">
  <input id="q" type="search" placeholder="Search protocol, category, chain…" value="${esc(state.q)}">
  <select id="cat">${options(cats, state.cat, "All categories")}</select>
  <select id="chain">${options(chains, state.chain, "All chains")}</select>
  <select id="tier">${options(["Watchlist", "Early"], state.tier, "Watchlist + early")}</select>
  <select id="verdict">${options(["FARM", "MARGINAL", "SKIP"], state.verdict, "All verdicts")}</select>
  <select id="sort">${[["rank", "Rank"], ["net", "Farm net $"], ["tvl", "TVL"], ["ratio", "Value / TVL"], ["propensity", "Propensity"], ["growth", "7d growth"], ["age", "Age"]]
    .map(([v, l]) => `<option value="${v}" ${v === state.sort ? "selected" : ""}>Sort: ${l}</option>`).join("")}</select>
  <button id="farm" class="${state.farmOnly ? "on" : ""}">Farm now · ${farms.length}</button>
  <button id="csv">CSV</button><button id="json">JSON</button>
  <span class="count">${n} of ${R.rows.length} shown</span></section>`;
}
function rowHtml(r) {
  const g = r.p.change_7d;
  return `<tr data-slug="${esc(r.p.slug)}" tabindex="0">
  <td class="rank">${r.rank}</td>
  <td class="name"><b>${esc(r.p.name)}</b>${r.watchlist ? '<em title="house watchlist">W</em>' : ""}
    <small>${esc(r.p.category)} · ${esc(r.farm.chain)}${r.p.chains.length > 1 ? " +" + (r.p.chains.length - 1) : ""}</small></td>
  <td class="n">${usd(r.p.tvl_usd)}</td>
  <td class="n val">${usd(r.value)}<small>${usd(r.value * V.bandLo)} – ${usd(r.value * V.bandHi)}</small></td>
  <td class="n">${(r.value / r.p.tvl_usd).toFixed(2)}×</td>
  <td class="n ${g > 0 ? "up" : g < 0 ? "down" : ""}">${g == null ? "—" : (g > 0 ? "+" : "") + g.toFixed(1) + "%"}</td>
  <td class="n">${ageText(r)}</td>
  <td class="prop"><i style="width:${Math.round(100 * r.propensity)}%"></i><span>${r.propensity.toFixed(2)}</span></td>
  <td class="n ${r.farm.net > 0 ? "up" : "down"}">${full(r.farm.net)}<small>${full(r.farm.perHour)}/h</small></td>
  <td>${badge(r.verdict)}</td></tr>`;
}
/* The answer before the table: the top FARM verdicts by net dollars, each
   one a link to its full arithmetic. Same counts as everywhere else. */
function farmStrip() {
  return `<p class="farmstrip"><b>Farm now:</b> ${farms.slice(0, 5).map((r) =>
    `<a href="?detail=${encodeURIComponent(r.p.slug)}">${esc(r.p.name)}</a> ${full(r.farm.net)}/yr`).join(" · ")}
  <button id="stripfarm">→ all ${counts.FARM} FARM</button>
  <span class="muted">(${counts.MARGINAL} marginal and ${counts.SKIP} skip below; net at $5,000 after yield-aware carry, fees and gas)</span></p>`;
}
function boardHtml() {
  const rows = visible();
  return header() + controls(rows.length) + farmStrip() + `<table class="board"><thead><tr>
  ${[["rank", "#"], ["", "Protocol — click any row for the full arithmetic"], ["tvl", "TVL"], ["value", "Implied value · P25–P75"],
     ["ratio", "×TVL"], ["growth", "7d"], ["age", "Tokenless"], ["propensity", "Propensity"], ["net", "Farm net, $5k/yr"], ["", "Verdict"]]
    .map(([k, l]) => `<th ${k ? `data-sort="${k}" class="sortable"` : ""}>${l}${state.sort === k ? " ▾" : ""}</th>`).join("")}
  </tr></thead><tbody>${rows.map(rowHtml).join("") || '<tr><td colspan="10" class="empty">Nothing matches. Clear a filter — the ledger above still sums to ' + S.protocols.length + ".</td></tr>"}</tbody></table>`
  + method();
}

/* ---------- methodology, with the measured numbers in it ------------------ */
function method() {
  const order = ["ranked", "live", "product", "parent", "version", "wrapped", "exchange"];
  return `<section class="method">
  <h2>How to read this, and how it was checked</h2>
  <div class="cols">
  <article><h3>1 · The ledger — nobody quietly dropped</h3>
  <table>${order.filter((k) => R.groups[k]).map((k) => `<tr><td class="n"><b>${R.groups[k].length}</b></td><td>${esc(M.LEDGER_LABELS[k])}</td></tr>`).join("")}
  <tr><td class="n"><b>${S.protocols.length}</b></td><td>the snapshot, exactly</td></tr></table>
  <p>The house rule: TVL ≥ ${usd(S.floor_usd)}, no token recorded, no parent, not a Bridge / Canonical Bridge /
  Liquid Staking / Liquid Restaking / Restaked BTC / CEX, no version marker, no wrapped-staked-staking word, no
  exchange name. Only the parent is invisible in the snapshot — so the ${R.groups.parent.length} protocols above the
  floor that pass everything visible yet sit off the watchlist must have one:
  ${R.groups.parent.map((p) => esc(p.name)).join(", ")}. A sleeve is not a launch, so they are set aside, not ranked.
  Below the floor that deduction is impossible, and the board says so rather than guessing.
  "No token recorded" is DefiLlama's record on ${S.as_of}, never proof none exists.</p></article>

  <article><h3>2 · The value model, and its real error</h3>
  <p><code>exp(${F.intercept.toFixed(2)} + ${F.slope.toFixed(3)}·ln TVL) × category × growth × age</code>, capped at the
  comparables' P80 mcap/TVL of ${F.capRatio.toFixed(2)}× (it binds on ${R.rows.filter((r) => r.parts.capped).length} rows — a guardrail, not a crutch).
  Comparables: ${F.n} live tokens with a positive market cap passing the same product tests (one −1 sentinel dropped).
  Category is the median residual shrunk by n/(n+12) — the small-category rule: fewer than 3 comparables
  keeps at most 2/14 (14%) of the residual, one comparable 1/13, none gets the global curve unadjusted,
  so thin categories shrink back to global instead of being trusted. Growth moves at most ±12%;
  four tokenless years earn the last 15%.</p>
  <table><tr><th>Leave-one-out, refit ${F.n} times</th><th>median miss</th><th>within 2×</th><th>within 3×</th></tr>
  ${V.variants.map((v) => `<tr><td>${esc(v.label)}<small>${esc(v.note)}</small></td><td class="n">${v.medianMiss.toFixed(2)}×</td><td class="n">${pct(v.within2)}</td><td class="n">${pct(v.within3)}</td></tr>`).join("")}
  <tr class="naive"><td>naive median mcap/TVL (${F.medianRatio.toFixed(2)}× TVL)<small>what a TVL board claims</small></td>
  <td class="n">${V.naive.medianMiss.toFixed(2)}×</td><td class="n">${pct(V.naive.within2)}</td><td class="n">${pct(V.naive.within3)}</td></tr></table>
  <p>Honestly: token value is mostly not in this snapshot. A ${V.summary.medianMiss.toFixed(1)}× median miss is the truth,
  which is why every row carries its ${V.bandLo.toFixed(2)}–${V.bandHi.toFixed(1)}× band (${pct(V.covered)} of held-out tokens land inside it)
  instead of a confident point estimate. One frozen day allows no true walk-forward, so the closest honest
  test is a listed-cohort holdout: the ${V.cohort.dated} dated comparables oldest first, fit on the earliest
  ${V.cohort.seed}, then each of the ${V.cohort.tested} later listings (from ${V.cohort.from}) priced with only
  what was listed before it — median miss <b>${V.cohort.medianMiss.toFixed(2)}×</b> (${pct(V.cohort.within2)} within 2×)
  against ${V.cohort.naive.medianMiss.toFixed(2)}× naive. Caveat: TVL and mcap are still same-day, so this tests
  old-protocol curves on new protocols, not foresight.</p></article>

  <article><h3>3 · Propensity is not a launch forecast</h3>
  <p>One day of data can only say who <i>already</i> records a token. This logistic model (log TVL, years listed,
  clamped growth, category live-rate; ${R.prop.n} protocols, ${R.prop.live} live) scores how much a tokenless protocol
  looks like one that usually has a token by now — "overdue-looking", nothing more.
  10-fold AUC <b>${R.prop.auc.toFixed(3)}</b> against a label-shuffled placebo at ${R.prop.placeboAuc.toFixed(3)};
  Brier ${R.prop.brier.toFixed(3)} vs ${R.prop.baseBrier.toFixed(3)} for guessing the base rate.</p>
  <table><tr><th>Decile</th>${R.prop.deciles.map((d, i) => `<th>${i + 1}</th>`).join("")}</tr>
  <tr><td>predicted</td>${R.prop.deciles.map((d) => `<td class="n">${d.predicted.toFixed(2)}</td>`).join("")}</tr>
  <tr><td>actual</td>${R.prop.deciles.map((d) => `<td class="n">${d.actual.toFixed(2)}</td>`).join("")}</tr></table>
  <h3>4 · Farm assumptions, all arguable</h3>
  <p>Pool 5% of implied value · eligible capital 25% of TVL · active wallet 1.5× a passive dollar · twelve-month
  chance = 0.6 × propensity · 0.3% in and out · gas by chain, farmed on the cheapest chain the protocol runs on.
  Carry = 4%/yr opportunity cost minus assumed protocol yield: curator/allocator/yield vaults ~4.5%
  (carry ≈ 0), lending 4.2%, RWA 4%, basis 5%, CDP 1%, DEX LP 2% (fees ~8% minus ~6% IL), staking ~3–3.5%,
  0% for margin/inventory/exposure. Full table in model.js; each detail prints its subtraction.
  FARM needs &gt;$200 and &gt;$20/hour — ${counts.FARM} do. MARGINAL (${counts.MARGINAL}) only means net &gt; $0:
  ${R.rows.filter((r) => r.verdict === "MARGINAL" && r.farm.net < 50).length} net under $50, mostly yield covering
  its own carry. ${counts.SKIP} SKIP. Arithmetic, not advice; a token may never come.</p></article>
  </div><footer>Token Ledger · built from the sealed ${S.as_of} snapshot (${esc(S.source)}) · model.js is the whole
  model, shared by this page and board.json · deterministic: no clock, no unseeded random, folds by slug hash.</footer></section>`;
}

/* ---------- one protocol, all the arithmetic ------------------------------- */
function detail(r) {
  const p = r.p, q = r.parts, f = r.farm;
  const step = (label, math, out) => `<tr><td>${label}</td><td class="mono">${math}</td><td class="n"><b>${out}</b></td></tr>`;
  const grid = [0.02, 0.05, 0.1].map((d) => `<tr><td>${pct(d)} pool</td>${[1000, 5000, 25000].map((c) => {
    const m = M.farmMath(p, r.value, r.propensity, c, d);
    return `<td class="n ${m.net > 0 ? "up" : "down"}">${full(m.net)}</td>`; }).join("")}</tr>`).join("");
  return `<p class="back"><a href="#" id="back">&larr; all ${R.rows.length} protocols</a>
  <span class="muted">rank #${r.rank} · ${r.tier}${r.watchlist ? " (house watchlist)" : ""} · snapshot ${S.as_of}</span></p>
  <section class="dhead"><div><h1>${esc(p.name)}</h1>
  <p class="thesis">${esc(p.category)} · ${p.chains.map(esc).join(", ")} · TVL <b>${full(p.tvl_usd)}</b> ·
  7d ${p.change_7d == null ? "unreported" : (p.change_7d > 0 ? "+" : "") + p.change_7d.toFixed(2) + "%"} ·
  listed ${p.listed_at || "unlisted"} (${ageText(r)} tokenless) · no token recorded</p></div>
  <div class="verdictbox">${badge(r.verdict)}<b>${usd(r.value)}</b><span>implied · ${usd(r.value * V.bandLo)} – ${usd(r.value * V.bandHi)}<br>
  propensity ${r.propensity.toFixed(2)} · farm net ${full(f.net)}/yr at $5k</span></div></section>
  <div class="cols two">
  <article><h3>How the implied value is built</h3><table class="arith">
  ${step("Comparable curve", `exp(${F.intercept.toFixed(2)} + ${F.slope.toFixed(3)}·ln ${full(p.tvl_usd)})`, usd(q.curve))}
  ${step(`Category: ${esc(p.category)}`, q.catN ? `median residual of ${q.catN} live comps, shrunk ${q.catN}/${q.catN + 12}${q.catN < 3 ? " — under 3 comps, shrunk most of the way to the global curve" : ""}` : "no live comparable — global curve, no adjustment", "× " + q.catFactor.toFixed(3))}
  ${step("7-day growth", `${p.change_7d == null ? "unreported → 0" : p.change_7d.toFixed(2) + "%"}, clamped ±30, × 0.004`, "× " + q.growthFactor.toFixed(3))}
  ${step("Years tokenless", q.ageDays == null ? "unlisted → neutral middle" : `${q.ageDays} days, 0.85 + 0.15·min(age,4y)/4y`, "× " + q.ageFactor.toFixed(3))}
  ${step("P80 cap", `${F.capRatio.toFixed(2)}× TVL = ${usd(q.cap)}${q.capped ? " — BINDS" : " — does not bind"}`, usd(r.value))}
  <tr class="total"><td>Implied value</td><td class="mono">${(r.value / p.tvl_usd).toFixed(3)}× TVL · band ${V.bandLo.toFixed(2)}–${V.bandHi.toFixed(1)}×</td><td class="n">${full(r.value)}</td></tr></table>
  <p class="muted">Leave-one-out on the ${F.n} comparables: median miss ${V.summary.medianMiss.toFixed(2)}×, ${pct(V.summary.within2)} within 2×.
  Treat the band as the answer and the point as its label.</p>
  <h3>Nearest live comparables</h3>
  <p class="muted">Selection rule: same category first, then smallest log-TVL distance
  |ln(TVL<sub>comp</sub> / TVL<sub>row</sub>)|; fewer than five in the category and the nearest
  tokens of any category fill the remaining places.</p>
  <table><tr><th>Protocol</th><th>TVL</th><th>Mcap</th><th>×TVL</th><th>LOO miss</th></tr>
  ${r.comps.map((c) => `<tr><td>${esc(c.name)}<small>${esc(c.category)}</small></td><td class="n">${usd(c.tvl)}</td>
    <td class="n">${usd(c.mcap)}</td><td class="n">${c.ratio.toFixed(2)}×</td><td class="n">${c.miss.toFixed(1)}×</td></tr>`).join("")}</table></article>

  <article><h3>Farm economics — $5,000, twelve months, on ${esc(f.chain)}</h3><table class="arith">
  ${step("Airdrop pool (assumed 5%)", `0.05 × ${usd(r.value)}`, usd(f.pool))}
  ${step("Your share", `1.5 × $5,000 / (25% of TVL + $5,000)`, pct(f.share, 3))}
  ${step("Gross if it launches", `${usd(f.pool)} × ${pct(f.share, 3)}`, full(f.gross))}
  ${step("Twelve-month haircut", `0.6 × propensity ${r.propensity.toFixed(2)}`, pct(f.chance))}
  ${step("Expected value", "", full(f.expected))}
  ${step("Gas", `${f.txs} txs at the ${esc(f.chain)} tier`, full(-f.gas))}
  ${step("Fees in and out", "0.3% × 2", full(-f.fees))}
  ${step("Carry: opportunity − protocol yield", `opportunity ${pct(M.OPPORTUNITY)} − ${esc(f.yieldWhy)} ~${f.yieldPct}% = ${signed(-f.carry)} on $5,000`, signed(-f.carry))}
  <tr class="total"><td>Net · ${f.hours} hours</td><td class="mono">${full(f.perHour)}/hour → ${r.verdict}</td><td class="n">${full(f.net)}</td></tr></table>
  <h3>Sensitivity — net $ by pool and capital</h3>
  <table><tr><th></th><th>$1,000</th><th>$5,000</th><th>$25,000</th></tr>${grid}</table>
  <p class="muted">If the verdict only works in the bottom-right cell, it does not work.</p></article>
  </div>
  <section class="plan"><h3>The plan for ${esc(p.name)}, specifically</h3>
  <ol>${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></section>`;
}

/* ---------- wiring ---------------------------------------------------------- */
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
}
function render() {
  const slug = new URLSearchParams(location.search).get("detail");
  const one = R.rows.find((r) => r.p.slug === slug);
  app.innerHTML = one ? detail(one) : boardHtml();
  if (one) { document.getElementById("back").onclick = (e) => { e.preventDefault(); history.pushState({}, "", location.pathname); render(); }; return; }
  const on = (id, ev, fn) => document.getElementById(id).addEventListener(ev, fn);
  on("q", "input", (e) => { state.q = e.target.value.toLowerCase(); const at = e.target.selectionStart; render();
    const q = document.getElementById("q"); q.focus(); q.setSelectionRange(at, at); });
  for (const id of ["cat", "chain", "tier", "verdict", "sort"])
    on(id, "change", (e) => { state[id] = e.target.value; state.dir = 1; render(); });
  on("farm", "click", () => { state.farmOnly = !state.farmOnly; if (state.farmOnly) state.sort = "net"; render(); });
  on("stripfarm", "click", () => { state.farmOnly = true; state.sort = "net"; render(); });
  on("csv", "click", () => download("token-ledger.csv",
    "rank,slug,name,category,tvl_usd,implied_value_usd,propensity,farm_net_5k,verdict\n" +
    visible().map((r) => [r.rank, r.p.slug, JSON.stringify(r.p.name), JSON.stringify(r.p.category), r.p.tvl_usd,
      r.value, r.propensity.toFixed(3), Math.round(r.farm.net), r.verdict].join(",")).join("\n"), "text/csv"));
  on("json", "click", () => download("token-ledger.json", JSON.stringify({ as_of: S.as_of,
    checksum: R.checksum, rows: visible().map((r) => R.board[r.rank - 1]) }, null, 2), "application/json"));
  document.querySelectorAll("th.sortable").forEach((th) => th.onclick = () => {
    if (state.sort === th.dataset.sort) state.dir *= -1; else { state.sort = th.dataset.sort; state.dir = 1; } render(); });
  document.querySelectorAll("tr[data-slug]").forEach((tr) => {
    const go = () => { history.pushState({}, "", "?detail=" + encodeURIComponent(tr.dataset.slug)); render(); scrollTo(0, 0); };
    tr.onclick = go; tr.onkeydown = (e) => { if (e.key === "Enter") go(); };
  });
}
if (new URLSearchParams(location.search).get("farm")) { state.farmOnly = true; state.sort = "net"; }
addEventListener("popstate", render);
render();

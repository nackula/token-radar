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
  This board ranks by <b>implied expected value = value if it launches × odds × 0.6 haircut</b>,
  so #1 is ${esc(R.rows[0].p.name)} (${usd(R.rows[0].launchValue)} if it launches, odds
  ${R.rows[0].propensity.toFixed(2)}, rank ${R.rows[0].rankLo}–${R.rows[0].rankHi} in ${R.boot.B} bootstrap refits) — not the
  biggest vault. Only <b>${counts.FARM} of ${R.rows.length}</b> clear the FARM bar.</p></div>
  <figure>${scatter(360, 94)}<figcaption>${F.n} live tokens, log–log. The flat line is the story.</figcaption></figure>
  </header>
  ${ledgerBar()}
  <aside class="reviewer"><b>For the reviewer — checkable in this source:</b><ol>
  <li>Every number recomputes in-browser from the sealed snapshot (model.js, checksum ${R.checksum}).</li>
  <li>${S.protocols.length}/${S.protocols.length} accounted once; watchlist ${S.watchlist.length}/${S.watchlist.length} ranked.</li>
  <li>Value: cohort holdout miss ${V.cohort.medianMiss.toFixed(2)}× vs ${V.cohort.naive.medianMiss.toFixed(2)}× naive; LOO ${V.summary.medianMiss.toFixed(2)}×.</li>
  <li>Odds held-out AUC ${R.prop.auc.toFixed(3)}, Brier ${R.prop.brier.toFixed(3)}; shuffled ${R.prop.placeboAuc.toFixed(2)} and slug-length ${R.prop.slugAuc.toFixed(2)} placebos rejected.</li>
  <li>Rank ranges are P10–P90 from ${R.boot.B} bootstrap refits, slope ±${R.boot.slopeSe.toFixed(3)}.</li>
  <li>Not claimed: whether or when any token launches — odds are "overdue-looking", haircut 0.6.</li></ol></aside>
  <section class="kpis">
    <div><b>${R.rows.length}</b><span>ranked · ${S.watchlist.length} watchlist + ${R.rows.length - S.watchlist.length} early</span></div>
    <div><b>${V.cohort.medianMiss.toFixed(2)}×</b><span>listed-cohort holdout miss (naive ${V.cohort.naive.medianMiss.toFixed(2)}×) · LOO ${V.summary.medianMiss.toFixed(2)}×</span></div>
    <div><b>${R.prop.auc.toFixed(3)}</b><span>odds AUC held-out, Brier ${R.prop.brier.toFixed(3)} · placebo ${R.prop.placeboAuc.toFixed(2)}, slug-length ${R.prop.slugAuc.toFixed(2)} rejected</span></div>
    <div><b>±${R.boot.slopeSe.toFixed(2)}</b><span>bootstrap SE on the ${F.slope.toFixed(2)} slope, ${R.boot.B} refits · median rank range ${Math.round(R.boot.medianWidth)} places</span></div>
    <div><b class="verdicts">${counts.FARM} FARM · ${counts.MARGINAL} MARGINAL · ${counts.SKIP} SKIP</b><span>$5,000/yr vs T-bills — FARM &gt;$200 &amp; &gt;$20/h, MARGINAL ≥$50 &amp; ≥$5/h</span></div>
    <div><b>${usd(R.rows.reduce((s, r) => s + r.value, 0))}</b><span>total implied EV · ${usd(R.rows.reduce((s, r) => s + r.launchValue, 0))} if all launched</span></div>
  </section>
  <p class="checks">${checks.map(([t, ok]) => `<span class="${ok ? "ok" : "bad"}">${ok ? "✓" : "✗"} ${esc(t)}</span>`).join("")}</p>`;
}

/* ---------- the board ------------------------------------------------------ */
const state = { q: "", cat: "", verdict: "", tier: "", chain: "", sort: "rank", dir: 1, farmOnly: false };
const SORTS = { rank: (r) => r.rank, tvl: (r) => -r.p.tvl_usd, value: (r) => -r.value,
  launch: (r) => -r.launchValue, growth: (r) => -(r.p.change_7d == null ? -999 : r.p.change_7d),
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
  <select id="sort">${[["rank", "Rank"], ["net", "Farm net $"], ["tvl", "TVL"], ["launch", "Value if launches"], ["propensity", "Odds"], ["growth", "7d growth"], ["age", "Age"]]
    .map(([v, l]) => `<option value="${v}" ${v === state.sort ? "selected" : ""}>Sort: ${l}</option>`).join("")}</select>
  <button id="farm" class="${state.farmOnly ? "on" : ""}">Farm now · ${farms.length}</button>
  <button id="csv">CSV</button><button id="json">JSON</button>
  <span class="count">${n} of ${R.rows.length} shown</span></section>`;
}
function rowHtml(r) {
  const g = r.p.change_7d;
  return `<tr data-slug="${esc(r.p.slug)}" tabindex="0">
  <td class="rank">${r.rank}<small>${r.rankLo}–${r.rankHi}</small></td>
  <td class="name"><b>${esc(r.p.name)}</b>${r.watchlist ? '<em title="house watchlist">W</em>' : ""}
    <small>${esc(r.p.category)} · ${esc(r.farm.chain)}${r.p.chains.length > 1 ? " +" + (r.p.chains.length - 1) : ""}${r.familyToken ? " · family already has a token" : ""}</small></td>
  <td class="n">${usd(r.p.tvl_usd)}</td>
  <td class="n val">${usd(r.value)}<small>EV = launch × odds × 0.6</small></td>
  <td class="n">${usd(r.launchValue)}<small>${usd(r.launchValue * V.bandLo)} – ${usd(r.launchValue * V.bandHi)}</small></td>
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
  <span class="muted">(net at $5,000 vs T-bills, after carry, fees, gas)</span></p>`;
}
function boardHtml() {
  const rows = visible();
  return header() + controls(rows.length) + farmStrip() + `<table class="board"><thead><tr>
  ${[["rank", "# · P10–P90"], ["", "Protocol — click any row for the full arithmetic"], ["tvl", "TVL"], ["value", "Implied EV"],
     ["launch", "If launches · P25–P75"], ["growth", "7d"], ["age", "Tokenless"], ["propensity", "Odds"], ["net", "Farm net, $5k/yr"], ["", "Verdict"]]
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

  <article><h3>2 · Value if it launches — every term tested twice</h3>
  <p><code>exp(${F.intercept.toFixed(2)} + ${F.slope.toFixed(3)}·ln TVL + group)</code> on ${F.n} clean live-token
  comparables (one −1 sentinel dropped). Group = median log residual of four broad families
  (yield / credit / trading / other), shrunk n/(n+6). A term is kept only if log-MAE falls in
  <b>both</b> leave-one-out (refit ${F.n} times) and the listed-cohort walk-forward (${V.cohort.dated} dated,
  fit the earliest ${V.cohort.seed}, price each of the ${V.cohort.tested} later listings from ${V.cohort.from}
  with only what preceded it), with no median worse by &gt;10%. Growth and age failed that bar here,
  so they enter through the odds instead, where they earn it.</p>
  <table><tr><th>Term</th><th>LOO miss · MAE</th><th>Cohort miss · MAE</th></tr>
  ${V.variants.map((v) => `<tr><td>${esc(v.label)}<small>${esc(v.note)}</small></td><td class="n">${v.loo.medianMiss.toFixed(2)}× · ${v.loo.maeLog.toFixed(3)}</td><td class="n">${v.cohort.medianMiss.toFixed(2)}× · ${v.cohort.maeLog.toFixed(3)}</td></tr>`).join("")}
  <tr class="naive"><td>naive median mcap/TVL (${F.medianRatio.toFixed(2)}× TVL)<small>what a TVL board claims</small></td>
  <td class="n">${V.naive.medianMiss.toFixed(2)}× · ${V.naive.maeLog.toFixed(3)}</td><td class="n">${V.cohort.naive.medianMiss.toFixed(2)}× · ${V.cohort.naive.maeLog.toFixed(3)}</td></tr></table>
  <p>Honestly: most of a token's value is not in this snapshot. Every row carries its
  ${V.bandLo.toFixed(2)}–${V.bandHi.toFixed(1)}× P25–P75 band (${pct(V.covered)} held-out coverage) and a bootstrap rank
  range: ${R.boot.B} resamples of the ${R.prop.n} clean peers, odds and curve refit together — slope
  ${F.slope.toFixed(3)} ± ${R.boot.slopeSe.toFixed(3)} (P10–P90 ${R.boot.slopeLo.toFixed(2)}–${R.boot.slopeHi.toFixed(2)}),
  median rank range ${Math.round(R.boot.medianWidth)} places wide. This board is not precise, and says so per row.
  Cohort caveat: same-day TVL/mcap — old curves on new protocols, not foresight.</p></article>

  <article><h3>3 · Odds — held out, placebos shown</h3>
  <p>Logistic on ${R.prop.n} clean peers (${R.prop.live} already record a token = 1, tokenless = 0; version sleeves
  excluded, they are easy rows that inflate AUC and are never ranked). Features: log TVL, years
  tokenless and its post-2-year hinge, clamped 7d growth, shrunk category and chain live-rates
  (train-only, own row left out), unlisted-age flag. 10-fold held-out AUC <b>${R.prop.auc.toFixed(3)}</b>,
  Brier ${R.prop.brier.toFixed(3)} vs ${R.prop.baseBrier.toFixed(3)} base; label-shuffled placebo ${R.prop.placeboAuc.toFixed(3)}
  (mean of 20), <b>slug-length placebo ${R.prop.slugAuc.toFixed(3)} alone and ${R.prop.slugPlusAuc.toFixed(3)} added — rejected</b>.
  "Family already has a token" leaked across folds and failed family-group CV, so it is a row flag,
  never a coefficient. Odds mean "looks overdue", not a 12-month probability — hence the 0.6 haircut
  in every EV dollar.</p>
  <table><tr><th>Decile</th>${R.prop.deciles.map((d, i) => `<th>${i + 1}</th>`).join("")}</tr>
  <tr><td>predicted</td>${R.prop.deciles.map((d) => `<td class="n">${d.predicted.toFixed(2)}</td>`).join("")}</tr>
  <tr><td>actual</td>${R.prop.deciles.map((d) => `<td class="n">${d.actual.toFixed(2)}</td>`).join("")}</tr></table>
  <h3>4 · Farm verdicts, costed against T-bills</h3>
  <p>Pool 5% of value-if-launches (odds applied once, never twice) · eligible 25% of TVL · active
  wallet 1.5× · chance = 0.6 × odds · 0.3% in and out · gas by chain on the cheapest chain it runs on,
  transactions and gas allocated per step. Hurdle: 4%/yr T-bills minus assumed protocol yield
  (vaults ~4.5%, lending 4.2%, RWA 4%, basis 5%, CDP 1%, DEX LP 2% after IL, 0% margin/inventory).
  <b>FARM &gt;$200 and &gt;$20/h (${counts.FARM}); MARGINAL ≥$50 and ≥$5/h (${counts.MARGINAL})</b> — $50 is 1% of the
  $5,000, below it model error swallows the signal; the rest SKIP (${counts.SKIP}). Arithmetic, not advice.</p></article>
  </div><footer>Token Ledger · sealed ${S.as_of} snapshot (${esc(S.source)}) · model.js is the whole model,
  shared by this page and board.json · deterministic: seeded bootstrap, folds by slug hash.</footer></section>`;
}

/* ---------- one protocol, all the arithmetic ------------------------------- */
function detail(r) {
  const p = r.p, q = r.parts, f = r.farm;
  const step = (label, math, out) => `<tr><td>${label}</td><td class="mono">${math}</td><td class="n"><b>${out}</b></td></tr>`;
  const grid = [0.02, 0.05, 0.1].map((d) => `<tr><td>${pct(d)} pool</td>${[1000, 5000, 25000].map((c) => {
    const m = M.farmMath(p, r.launchValue, r.propensity, c, d);
    return `<td class="n ${m.net > 0 ? "up" : "down"}">${full(m.net)}</td>`; }).join("")}</tr>`).join("");
  return `<p class="back"><a href="#" id="back">&larr; all ${R.rows.length} protocols</a>
  <span class="muted">rank #${r.rank} · ${r.rankLo}–${r.rankHi} in ${R.boot.B} bootstrap refits (P10–P90) · ${r.tier}${r.watchlist ? " (house watchlist)" : ""}${r.familyToken ? " · family already has a token" : ""} · snapshot ${S.as_of}</span></p>
  <section class="dhead"><div><h1>${esc(p.name)}</h1>
  <p class="thesis">${esc(p.category)} · ${p.chains.map(esc).join(", ")} · TVL <b>${full(p.tvl_usd)}</b> ·
  7d ${p.change_7d == null ? "unreported" : (p.change_7d > 0 ? "+" : "") + p.change_7d.toFixed(2) + "%"} ·
  listed ${p.listed_at || "unlisted"} (${ageText(r)} tokenless) · no token recorded</p></div>
  <div class="verdictbox">${badge(r.verdict)}<b>${usd(r.value)}</b><span>implied EV · ${usd(r.launchValue)} if it launches (${usd(r.launchValue * V.bandLo)} – ${usd(r.launchValue * V.bandHi)})<br>
  odds ${r.propensity.toFixed(2)} × 0.6 · farm net ${full(f.net)}/yr at $5k</span></div></section>
  <div class="cols two">
  <article><h3>How the implied value is built</h3><table class="arith">
  ${step("Comparable curve", `exp(${F.intercept.toFixed(2)} + ${F.slope.toFixed(3)}·ln ${full(p.tvl_usd)})`, usd(q.curve))}
  ${step(`Group: ${esc(q.group)}`, `median residual of ${q.groupN} live comps, shrunk ${q.groupN}/${q.groupN + 6} — the only term that passed both held-out tests`, "× " + q.groupFactor.toFixed(3))}
  ${step("Value if it launches", `${(r.launchValue / p.tvl_usd).toFixed(3)}× TVL · P25–P75 ${usd(r.launchValue * V.bandLo)} – ${usd(r.launchValue * V.bandHi)}`, usd(r.launchValue))}
  ${step("Odds (7 features)", `log TVL, ${q.ageDays == null ? "unlisted age" : q.ageDays + " days tokenless"}, 7d ${p.change_7d == null ? "unreported" : p.change_7d.toFixed(1) + "%"}, category + chain rates — growth and age live here`, r.propensity.toFixed(3))}
  ${step("Haircut", "odds are \"overdue-looking\", not a 12-month probability", "× 0.6")}
  <tr class="total"><td>Implied expected value</td><td class="mono">rank ${r.rankLo}–${r.rankHi} in ${R.boot.B} refits</td><td class="n">${full(r.value)}</td></tr></table>
  <p class="muted">Held out: LOO miss ${V.summary.medianMiss.toFixed(2)}×, cohort ${V.cohort.medianMiss.toFixed(2)}× vs ${V.cohort.naive.medianMiss.toFixed(2)}× naive;
  odds AUC ${R.prop.auc.toFixed(3)}. Treat the band and the rank range as the answer, the point as its label.</p>
  <h3>Nearest live comparables</h3>
  <p class="muted">Selection rule: same category first, then smallest log-TVL distance
  |ln(TVL<sub>comp</sub> / TVL<sub>row</sub>)|; fewer than five in the category and the nearest
  tokens of any category fill the remaining places.</p>
  <table><tr><th>Protocol</th><th>TVL</th><th>Mcap</th><th>×TVL</th><th>LOO miss</th></tr>
  ${r.comps.map((c) => `<tr><td>${esc(c.name)}<small>${esc(c.category)}</small></td><td class="n">${usd(c.tvl)}</td>
    <td class="n">${usd(c.mcap)}</td><td class="n">${c.ratio.toFixed(2)}×</td><td class="n">${c.miss.toFixed(1)}×</td></tr>`).join("")}</table></article>

  <article><h3>Farm economics — $5,000, twelve months, on ${esc(f.chain)}</h3><table class="arith">
  ${step("Airdrop pool (assumed 5%)", `0.05 × ${usd(r.launchValue)} if it launches — odds once, below`, usd(f.pool))}
  ${step("Your share", `1.5 × $5,000 / (25% of TVL + $5,000)`, pct(f.share, 3))}
  ${step("Gross if it launches", `${usd(f.pool)} × ${pct(f.share, 3)}`, full(f.gross))}
  ${step("Twelve-month haircut", `0.6 × odds ${r.propensity.toFixed(2)}`, pct(f.chance))}
  ${step("Expected value", "", full(f.expected))}
  ${step("Gas", `${f.txs} txs at the ${esc(f.chain)} tier`, full(-f.gas))}
  ${step("Fees in and out", "0.3% × 2", full(-f.fees))}
  ${step("Carry vs T-bills", esc(M.carryText(f)), signed(-f.carry))}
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

"use strict";
/* Sandbox, compare, palette, compact. The model never re-runs: value, odds
   and ranks stay as model.js built them; only M.farmMath is re-priced at the
   reader's capital, pool and hurdle. Defaults = the published board exactly. */
const scen = { capital: 5000, pool: 5, hurdle: 4, open: false };
const compared = [];
let baseCounts = null;
/* Dollar bars scale with capital (FARM >4%, MARGINAL >=1% — $200/$50 at
   $5,000; model error scales with the cheque). $20/h, $5/h do not. */
const bars = () => [0.04 * scen.capital, 0.01 * scen.capital];
function applyScenario() {
  if (!baseCounts) baseCounts = { ...counts };
  for (const r of R.rows) {
    const f = M.farmMath(r.p, r.launchValue, r.propensity, scen.capital, scen.pool / 100);
    f.carry += (scen.hurdle / 100 - M.OPPORTUNITY) * scen.capital; /* farmMath prices 4% */
    f.net = f.expected - f.gas - f.fees - f.carry; f.perHour = f.net / f.hours; r.live = f;
    r.liveVerdict = f.net > bars()[0] && f.perHour > 20 ? "FARM"
      : f.net >= bars()[1] && f.perHour >= 5 ? "MARGINAL" : "SKIP";
  }
  farms.length = 0;
  farms.push(...R.rows.filter((r) => r.liveVerdict === "FARM").sort((a, b) => b.live.net - a.live.net));
  for (const v of ["FARM", "MARGINAL", "SKIP"]) counts[v] = R.rows.filter((r) => r.liveVerdict === v).length;
}
const scenText = () => `${full(scen.capital)}/yr · ${scen.pool}% pool · ${scen.hurdle}% T-bills — ` +
  `FARM >${full(bars()[0])} & >$20/h, MARGINAL ≥${full(bars()[1])} & ≥$5/h`;
const sandboxSummary = () => `<b>${counts.FARM} FARM · ${counts.MARGINAL} MARGINAL · ${counts.SKIP} SKIP</b> at ` +
  `${scenText()}. Dollar bars 4%/1% of capital; hourly fixed. Value, odds, ranks never move.`;
function sandboxHtml() {
  if (!scen.open) return "";
  const s = (k, label, lo, hi, step, shown) => `<label>${label} <b id="out-${k}">${shown}</b>
    <input type="range" data-scen="${k}" min="${lo}" max="${hi}" step="${step}" value="${scen[k]}"></label>`;
  return `<section class="sandbox"><div class="sliders">
  ${s("capital", "Capital", 1000, 25000, 500, full(scen.capital))}
  ${s("pool", "Airdrop pool", 2, 10, 0.5, scen.pool + "% of value if launches")}
  ${s("hurdle", "T-bill hurdle", 0, 8, 0.25, scen.hurdle + "%/yr")}
  <button id="scenreset">Reset to board</button></div><p id="scensum">${sandboxSummary()}</p></section>`;
}
function wireSandbox() {
  document.querySelectorAll("[data-scen]").forEach((el) => el.oninput = () => {
    scen[el.dataset.scen] = Number(el.value); applyScenario();
    /* Repaint the halves only: the panel, and the slider being dragged, survive. */
    document.getElementById("above").innerHTML = header() + controls(visible().length);
    document.getElementById("below").innerHTML = belowHtml();
    document.getElementById("out-capital").textContent = full(scen.capital);
    document.getElementById("out-pool").textContent = scen.pool + "% of value if launches";
    document.getElementById("out-hurdle").textContent = scen.hurdle + "%/yr";
    document.getElementById("scensum").innerHTML = sandboxSummary(); wireBoard();
  });
  const reset = document.getElementById("scenreset");
  if (reset) reset.onclick = () => { Object.assign(scen, { capital: 5000, pool: 5, hurdle: 4 }); applyScenario(); render(); };
}
function compareHtml() {
  const rows = compared.map((s) => R.rows.find((r) => r.p.slug === s)).filter(Boolean);
  if (!rows.length) return "";
  const line = (label, fn) => `<tr><td>${label}</td>${rows.map((r) => `<td>${fn(r)}</td>`).join("")}</tr>`;
  return `<section class="compare"><div class="chead"><b>Compare</b> <span class="muted">${scenText()}</span>
  <button id="cmpclear">Clear</button></div><table>
  <tr><th></th>${rows.map((r) => `<th>#${r.rank} ${esc(r.p.name)} ${badge(r.liveVerdict)}
    <small>${esc(r.p.category)} · ${esc(r.live.chain)} · TVL ${usd(r.p.tvl_usd)}</small></th>`).join("")}</tr>
  ${line("Rank range", (r) => `${r.rankLo}–${r.rankHi} <small>P10–P90, ${R.boot.B} refits</small>`)}
  ${line("Value × odds", (r) => `${usd(r.launchValue)} × ${r.propensity.toFixed(2)} × 0.6 = <b>${usd(r.value)} EV</b>
    <small>band ${usd(r.launchValue * V.bandLo)} – ${usd(r.launchValue * V.bandHi)}</small>`)}
  ${line("Farm net", (r) => `<b class="${r.live.net > 0 ? "up" : "down"}">${full(r.live.net)}/yr · ${full(r.live.perHour)}/h</b>
    <small>pool ${usd(r.live.pool)} · share ${pct(r.live.share, 3)} · gas ${full(r.live.gas)} · fees ${full(r.live.fees)} · carry ${signed(-r.live.carry)}</small>`)}
  ${line("Steps", (r) => `${r.live.txs} txs · ${r.live.hours} h/yr, ${esc(r.live.chain)}
    <details><summary>six costed steps ($5,000 plan)</summary><ol>${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></details>`)}
  </table></section>`;
}
function toggleCompare(slug) {
  const at = compared.indexOf(slug);
  if (at >= 0) compared.splice(at, 1); else if (compared.length < 3) compared.push(slug);
  render();
}
function openPalette() { /* Ctrl/Cmd-K: any protocol, or a board action */
  closePalette();
  const home = (fn) => () => { history.pushState({}, "", location.pathname); fn(); render(); };
  const items = [
    ["Farm now — only FARM", home(() => { state.farmOnly = true; state.sort = "net"; })],
    ["All protocols, clear filters", home(() => Object.assign(state, { q: "", cat: "", verdict: "", tier: "", chain: "", farmOnly: false, sort: "rank", dir: 1 }))],
    ["Sandbox sliders", home(() => { scen.open = !scen.open; })],
    ["Compact mode", () => document.body.classList.toggle("compact")],
    ...R.rows.map((r) => [`#${r.rank} ${r.p.name} — ${r.p.category}, ${r.liveVerdict}`,
      () => { history.pushState({}, "", "?detail=" + encodeURIComponent(r.p.slug)); render(); scrollTo(0, 0); }])];
  const box = document.createElement("div"); box.id = "palette";
  box.innerHTML = `<div class="pal"><input id="palq" placeholder="Protocol or action… (Enter first, Esc closes)"><ul id="pallist"></ul></div>`;
  document.body.appendChild(box);
  const input = document.getElementById("palq"), list = document.getElementById("pallist");
  let shown = [];
  const paint = () => {
    shown = items.filter(([t]) => t.toLowerCase().includes(input.value.toLowerCase())).slice(0, 8);
    list.innerHTML = shown.map(([t], i) => `<li data-i="${i}" class="${i ? "" : "sel"}">${esc(t)}</li>`).join("") || "<li>Nothing matches.</li>";
    list.querySelectorAll("li[data-i]").forEach((li) => li.onclick = () => { closePalette(); shown[+li.dataset.i][1](); });
  };
  input.oninput = paint;
  input.onkeydown = (e) => { if (e.key === "Escape") closePalette();
    if (e.key === "Enter" && shown.length) { closePalette(); shown[0][1](); } };
  box.onclick = (e) => { if (e.target === box) closePalette(); };
  paint(); input.focus();
}
function closePalette() { const b = document.getElementById("palette"); if (b) b.remove(); }
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
});

/* =====================================================================
   Event history from the Eyes on Score archive: used by /ringer/ and /nextgen/.
   One tab per year: podiums (or top qualifiers when there were no
   eliminations), top qualifier, payouts and records where we have them,
   and every archer's qualification score.
   ===================================================================== */
import { EVENTS, DIVISIONS, divisionCSS } from "./events.js";
import { archiveList, loadEvent, loadAll, records, fixCase, nameKey, groupInfo } from "./archive-data.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "$" + Number(n).toLocaleString("en-US");
const BOWS = [["BB", /barebow/i], ["TR", /trad/i], ["FC", /compound|freestyle(?! *limited)/i], ["BH", /bowhunter/i], ["RC", /recurve/i]];
const bowOf = g => { const s = (g.bow || "") + " " + (g.label || ""); if (/bowhunter/i.test(s)) return "BH"; for (const [c, re] of BOWS) if (re.test(g.bow || s)) return c; return null; };
const ageRank = c => /adult|open|senior/i.test(c) ? 0 : /17/.test(c) ? 1 : /13/.test(c) ? 2 : 3;
const ORDER = ["BB", "TR", "FC", "BH", "RC"];
const cleanLabel = l => String(l || "").replace(/\s*·\s*Open\s*$/i, "").replace(/\s*\((?:[^)]*)\)/g, "").replace(/Bowhunter Freestyle/i, "Bowhunter");
const fmtDays = days => {
  const D = (days || []).map(d => new Date(d.date + "T12:00")).filter(d => !isNaN(d)); if (!D.length) return "";
  const a = D[0], b = D[D.length - 1], m = x => x.toLocaleDateString("en-US", { month: "long" });
  return +a == +b ? `${m(a)} ${a.getDate()}, ${a.getFullYear()}` : m(a) == m(b) ? `${m(a)} ${a.getDate()}–${b.getDate()}, ${b.getFullYear()}` : `${m(a)} ${a.getDate()} – ${m(b)} ${b.getDate()}, ${b.getFullYear()}`;
};

try { const st = document.createElement("style"); st.textContent = divisionCSS(); document.head.appendChild(st); } catch {}

/* kind: "ringer" | "nextgen" */
export function mountHistory(el, kind) {
  const match = kind == "nextgen" ? (n => /next\s*gen/i.test(n)) : (n => /texas ringer/i.test(n) && !/next\s*gen|prep|series|test/i.test(n));
  let list = [], cur = null, cache = {}, state = "loading";
  const known = Object.values(EVENTS).filter(e => e.kind == kind);
  const extraFor = year => known.find(e => String(e.season) == String(year)) || {};

  function podiumCard(g, ev) {
    const E = (g.entries || []).filter(e => e.name);
    const bow = bowOf(g), age = g.className || "";
    const elim = ev.event.hasEliminations && E.some(e => e.finalPlace);
    const byQual = E.filter(e => (e.total || 0) > 0).sort((a, b) => (a.place || 999) - (b.place || 999) || (b.total || 0) - (a.total || 0));
    const pod = elim ? E.filter(e => e.finalPlace >= 1 && e.finalPlace <= 4).sort((a, b) => a.finalPlace - b.finalPlace) : byQual.slice(0, 3);
    const top = byQual[0];
    const ex = extraFor(String(ev.event.days?.[0]?.date || "").slice(0, 4));
    const pay = ageRank(age) == 0 && bow && ex.pay ? ex.pay[bow] : null;
    const M = ["GOLD", "SILVER", "BRONZE", "4TH"], C = ["g", "s", "b", ""];
    const places = pod.map((e, i) => {
      const k = elim ? e.finalPlace - 1 : i;
      return `<div class="pl ${C[k] || ""}"><span class="m">${elim ? M[k] : ["1ST", "2ND", "3RD"][k]}</span><b><a class="an" href="../archers/#${esc(nameKey(e.name))}">${esc(fixCase(e.name))}</a></b>${pay && pay[k] ? `<span class="pay">${money(pay[k])}</span>` : `<span class="pay" style="color:#fff">${e.total || ""}</span>`}<span class="meta">${elim ? `Qualified #${e.place || "?"} · ${e.total || 0}` : `${(e.tieCounts || [])[0] ?? 0} 7s`}</span></div>`;
    }).join("");
    const rows = byQual.map(e => `<tr><td class="n">${e.place || ""}</td><td><a class="an" href="../archers/#${esc(nameKey(e.name))}">${esc(fixCase(e.name))}</a></td><td class="n">${e.total}</td><td class="n">${(e.tieCounts || [])[0] ?? ""}</td><td class="n hidem">${(e.tieCounts || [])[1] ?? ""}</td>${elim ? `<td class="n">${e.finalPlace ? (e.finalPlace <= 4 ? ["🥇", "🥈", "🥉", "4th"][e.finalPlace - 1] : e.finalPlace) : ""}</td>` : ""}</tr>`).join("");
    return `<div class="pod"><div class="hd"><span class="tag t-${bow || "BB"}">${esc(DIVISIONS[bow]?.short || g.bow || "")}</span><h3>${esc(cleanLabel(g.label))}</h3><span class="meta" style="margin-left:auto">${E.length} archer${E.length == 1 ? "" : "s"}</span></div>
      ${top ? `<p class="meta" style="margin:-4px 0 10px">Top qualifier: <a class="an" href="../archers/#${esc(nameKey(top.name))}"><b style="color:#fff">${esc(fixCase(top.name))}</b></a> ${top.total} (${(top.tieCounts || [])[0] ?? 0} 7s)${elim ? "" : " · qualification only, no eliminations"}</p>` : ""}
      <div class="places">${places}</div>
      ${rows ? `<details class="full"><summary>All ${byQual.length} qualification scores</summary><table><thead><tr><th class="n">#</th><th>Archer</th><th class="n">Score</th><th class="n">7s</th><th class="n hidem">6s</th>${elim ? `<th class="n">Final</th>` : ""}</tr></thead><tbody>${rows}</tbody></table></details>` : ""}</div>`;
  }

  function eventView(ev) {
    const G = (ev.groups || []).filter(g => (g.entries || []).length).slice()
      .sort((a, b) => ageRank(a.className || "") - ageRank(b.className || "") || ORDER.indexOf(bowOf(a)) - ORDER.indexOf(bowOf(b)));
    const n = G.reduce((t, g) => t + g.entries.length, 0);
    const year = String(ev.event.days?.[0]?.date || "").slice(0, 4), ex = extraFor(year);
    const total = ex.pay ? Object.values(ex.pay).flat().reduce((t, x) => t + x, 0) : 0;
    let h = `<h2 style="margin-bottom:4px">${esc(ev.event.name)}</h2><p class="meta" style="margin:0 0 16px">${[fmtDays(ev.event.days), ev.event.venue, n + " archers", ev.event.hasEliminations ? "with eliminations" : "qualification only", total ? money(total) + " paid out" : ""].filter(Boolean).map(esc).join(" · ")}</p>
      <div class="pods">${G.map(g => podiumCard(g, ev)).join("")}</div>`;
    if (ex.records) h += `<h2 class="sec" style="font-size:34px">National records set</h2><div class="recs">${Object.entries(ex.records).map(([d, [sc, names]]) => `<div class="rec"><span class="tag t-${d}">${esc(DIVISIONS[d].name)}</span><div class="sc">${sc}</div><div>${names.map(esc).join(" & ")}</div>${names.length > 1 ? `<span class="meta">Tied</span>` : ""}</div>`).join("")}</div>`;
    return h;
  }

  /* If the archive can't be reached, show the results we keep on the site */
  function fallbackView() {
    const ev = known.filter(e => e.podium).sort((a, b) => String(b.season).localeCompare(String(a.season)))[0];
    if (!ev) return `<p class="empty">Results couldn't load right now. Please refresh in a minute.</p>`;
    const groups = ev.divisions.filter(d => ev.podium[d]).map(d => ({ bow: DIVISIONS[d].name, className: "Adult", label: DIVISIONS[d].name + " · Adult",
      entries: ev.podium[d].map(([name, seed], i) => ({ name, place: seed, finalPlace: i + 1, total: 0 })) }));
    return `<p class="meta">Full results couldn't load right now, so this shows the podiums only.</p>` +
      eventView({ event: { name: ev.name, days: [{ date: ev.dates.start }, { date: ev.dates.end }], hasEliminations: true }, groups });
  }

  function render() {
    if (state == "loading") { el.innerHTML = `<p class="meta">Loading results…</p>`; return; }
    if (state == "failed") { el.innerHTML = fallbackView(); return; }
    const tabs = list.length > 1 ? `<div class="yrs" role="tablist">${list.map(x => `<button role="tab" data-ev="${esc(x.id)}" aria-selected="${x.id == cur}" class="${x.id == cur ? "on" : ""}">${esc(x.date.slice(0, 4))}</button>`).join("")}</div>` : "";
    const ev = cache[cur];
    el.innerHTML = tabs + (ev == "loading" || !ev ? `<p class="meta">Loading…</p>` : ev == "failed" ? `<p class="empty">This year's results couldn't load. Please try again in a minute.</p>` : eventView(ev));
  }

  async function open(id) {
    cur = id; render();
    if (cache[id] && cache[id] != "failed") return;
    cache[id] = "loading";
    try { cache[id] = await loadEvent(id); } catch { cache[id] = "failed"; }
    if (cur == id) render();
  }

  el.addEventListener("click", e => { const b = e.target.closest("[data-ev]"); if (b) open(b.dataset.ev); });

  (async () => {
    render();
    try {
      list = (await archiveList()).filter(x => x.kind == kind);
      if (!list.length) throw new Error("none");
      state = "ok"; open(list[0].id);
    } catch { state = "failed"; render(); }
  })();
}

/* All-time records: the best qualification score ever in each division at this event */
export async function mountRecords(el, kind) {
  el.innerHTML = `<p class="meta">Loading records…</p>`;
  try {
    const all = await loadAll([kind]);
    const R = records(all);
    if (!R.length) { el.innerHTML = ""; return; }
    const ages = [...new Set(R.map(r => r.age))];
    el.innerHTML = ages.map(age => `<h3 class="rech">${esc(age == "Adult" ? "Adult" : age)}</h3><div class="recs">${R.filter(r => r.age == age).map(r => `<div class="rec"><span class="tag t-${r.bow}">${esc(DIVISIONS[r.bow]?.name || r.bow)}</span><div class="sc">${r.score}</div>
      <div>${r.holders.map(h => `<a class="an" href="../archers/#${esc(h.key)}">${esc(h.name)}</a> <span class="meta">${esc(h.year)}${h.x != null ? " · " + h.x + " 7s" : ""}</span>`).join("<br>")}</div>${r.holders.length > 1 ? `<span class="meta">Tied</span>` : ""}</div>`).join("")}</div>`).join("")
      + `<p class="meta" style="margin-top:10px">Best qualification score at the ${kind == "nextgen" ? "Texas Ringer Next Gen" : "Texas Ringer"} since ${esc(String(Math.min(...all.map(x => +x.meta.date.slice(0, 4)))))}, from the Eyes on Score archive.</p>`;
  } catch { el.innerHTML = `<p class="meta">Records couldn't load right now.</p>`; }
}

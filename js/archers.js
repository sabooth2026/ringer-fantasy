/* =====================================================================
   texasringer.live/archers/: find an archer, see every Texas Ringer and
   Next Gen result they've shot (from the Eyes on Score archive).
   Pages: #  (search) · #<name key> (one archer)
   ===================================================================== */
import { DIVISIONS, divisionCSS } from "./events.js";
import { loadAll, archerIndex, records } from "./archive-data.js";
import { onClubs, clubFor, stateFor, flagHtml } from "./clubs.js";
let CLM = {};

const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KIND = { ringer: "Texas Ringer", nextgen: "Next Gen" };
const MEDAL = ["🥇", "🥈", "🥉"];
try { const st = document.createElement("style"); st.textContent = divisionCSS(); document.head.appendChild(st); } catch {}

let A = null, recs = [], failed = false, q = "";
const tag = r => `<span class="tag t-${r.bow || "BB"}">${esc(DIVISIONS[r.bow]?.short || "")}</span>`;
const fin = r => !r.elim ? "" : r.finalPlace && r.finalPlace <= 3 ? MEDAL[r.finalPlace - 1] : r.finalPlace == 4 ? "4th" : r.finalPlace ? String(r.finalPlace) : "";

function searchView() {
  const L = Object.values(A);
  const qq = q.trim().toLowerCase();
  let list, title;
  if (qq.length >= 2) {
    list = L.filter(a => a.name.toLowerCase().includes(qq)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 60);
    title = list.length ? `${list.length}${list.length == 60 ? "+" : ""} archer${list.length == 1 ? "" : "s"} matching “${esc(q)}”` : `No archers matching “${esc(q)}”`;
  } else {
    list = L.slice().sort((a, b) => b.results.length - a.results.length || a.name.localeCompare(b.name)).slice(0, 15);
    title = "Most appearances";
  }
  const row = a => {
    const best = a.results.reduce((m, r) => r.total > (m ? m.total : -1) ? r : m, null);
    const medals = a.results.filter(r => r.elim && r.finalPlace >= 1 && r.finalPlace <= 3).map(r => MEDAL[r.finalPlace - 1]).join("");
    return `<li><a class="row arow" href="#${esc(a.key)}"><div><h3>${esc(a.name)} <span class="md">${medals}</span></h3>
      <div class="meta">${a.results.length} event${a.results.length == 1 ? "" : "s"} · ${[...new Set(a.results.map(r => r.year))].sort().join(", ")}</div></div>
      <div class="chips">${[...new Map(a.results.map(r => [r.bow + r.age, r])).values()].map(tag).join("")}</div>
      <div class="bst">${best ? `<b>${best.total}</b><span class="meta">best</span>` : ""}</div></a></li>`;
  };
  return `<div class="srch"><input id="q" type="search" placeholder="Search by name" value="${esc(q)}" autocomplete="off" aria-label="Search archers by name"></div>
    <p class="meta" id="qt">${title}</p><ul class="list" id="ql">${list.map(row).join("")}</ul>
    <p class="meta sec">${L.length} archers across every Texas Ringer and Next Gen in the Eyes on Score archive. Archers are matched by name.</p>`;
}

function archerView(key) {
  const a = A[key];
  if (!a) return `<a class="back" href="#">← All archers</a><p class="empty">No archived results for that archer.</p>`;
  const R = a.results;
  const medals = [1, 2, 3].map(p => R.filter(r => r.elim && r.finalPlace == p).length);
  const pb = {}; for (const r of R) { const k = r.bow + "|" + r.age; if (!pb[k] || r.total > pb[k].total) pb[k] = r; }
  const held = recs.filter(x => x.holders.some(h => h.key == key));
  return `<a class="back" href="#">← All archers</a>
    <h2 style="margin-bottom:6px">${esc(a.name)}${flagHtml(stateFor(CLM, a.name), true)}</h2>${clubFor(CLM, a.name) ? `<span class="clubh" style="margin:-2px 0 6px">${esc(clubFor(CLM, a.name))}</span>` : ""}
    <div class="stats" style="margin:14px 0 22px">
      <div class="stat"><span class="meta">Events</span><b>${R.length}</b><span class="meta">${[...new Set(R.map(r => r.year))].sort().join(", ")}</span></div>
      <div class="stat"><span class="meta">Medals</span><b>${medals.some(Boolean) ? medals.map((n, i) => n ? MEDAL[i] + "×" + n : "").filter(Boolean).join(" ") : "–"}</b></div>
      ${Object.values(pb).sort((x, y) => y.total - x.total).map(r => `<div class="stat"><span class="meta">Best · ${esc(r.label)}</span><b>${r.total}</b><span class="meta">${esc(r.year)}${r.x != null ? " · " + r.x + " 7s" : ""}</span></div>`).join("")}
    </div>
    ${held.length ? `<div class="note-r">🏆 Holds the all-time ${held.map(x => `${esc(KIND[x.kind] || "")} ${esc(x.age == "Adult" ? "" : x.age + " ")}${esc(DIVISIONS[x.bow]?.name || "")} record (${x.score})`).join(", ")}.</div>` : ""}
    <table class="rt"><thead><tr><th>Year</th><th>Event</th><th>Division</th><th class="n">Score</th><th class="n hidem">7s</th><th class="n">Qualified</th><th class="n">Final</th></tr></thead><tbody>
    ${R.map(r => `<tr><td>${esc(r.year)}</td><td><a class="an" href="../${r.kind == "nextgen" ? "nextgen" : "ringer"}/">${esc(KIND[r.kind])}</a></td><td>${tag(r)} <span class="hidem">${esc(r.label)}</span></td>
      <td class="n tot">${r.total || "–"}</td><td class="n hidem">${r.x ?? ""}</td><td class="n">${r.place ? `#${r.place}<span class="meta"> of ${r.of}</span>` : ""}</td><td class="n">${fin(r)}</td></tr>`).join("")}</tbody></table>
    <p class="meta" style="margin-top:14px">Results from the Eyes on Score archive. Archers are matched by name, so two people with the same name would show together.</p>`;
}

function render() {
  const key = decodeURIComponent(location.hash.slice(1));
  if (failed) { $("#view").innerHTML = `<p class="empty">Archer results couldn't load right now. Please refresh in a minute.</p>`; return; }
  if (!A) { $("#view").innerHTML = `<p class="meta">Loading every Texas Ringer and Next Gen result…</p>`; return; }
  $("#view").innerHTML = key ? archerView(key) : searchView();
  if (!key) { const i = $("#q"); if (i && document.activeElement !== i && q) { i.focus(); i.setSelectionRange(q.length, q.length); } }
}

document.addEventListener("input", e => {
  if (e.target.id != "q") return;
  q = e.target.value;
  const t = document.createElement("div"); t.innerHTML = searchView();
  $("#qt").innerHTML = t.querySelector("#qt").innerHTML; $("#ql").innerHTML = t.querySelector("#ql").innerHTML;
});
addEventListener("hashchange", () => { render(); scrollTo(0, 0); });

onClubs(m => { CLM = m; if (A && location.hash.length > 1) render(); });
render();
loadAll(["ringer", "nextgen"]).then(all => {
  A = archerIndex(all);
  recs = [...records(all.filter(x => x.meta.kind == "ringer")).map(r => ({ ...r, kind: "ringer" })),
          ...records(all.filter(x => x.meta.kind == "nextgen")).map(r => ({ ...r, kind: "nextgen" }))];
  render();
}).catch(() => { failed = true; render(); });

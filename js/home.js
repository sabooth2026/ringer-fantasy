/* =====================================================================
   texasringer.live: home page
   Shows what's live right now, the next Ringer Series stops and the
   latest Texas Ringer champions. Reads only; never writes.
   ===================================================================== */
import { EVENTS, SERIES, DIVISIONS, divisionCSS } from "./events.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const SID = Object.keys(SERIES)[0];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmt = (d, o) => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", o) : ""; };
const place = s => [s.city, s.state].filter(Boolean).join(", ");
try { const st = document.createElement("style"); st.textContent = divisionCSS(); document.head.appendChild(st); } catch {}

let stops = [], liveAt = 0, liveSeason = "";

function render() {
  /* Live banner: the Ringer's live scores updated in the last 20 minutes, or a series stop set to Live */
  const ringerLive = liveAt && Date.now() - liveAt < 20 * 60e3;
  const liveStops = stops.filter(s => s.status == "live");
  const banners = [];
  if (ringerLive) banners.push(`<a class="livebar" href="live/ringer/"><span class="dot"></span><b>Live now: ${esc(liveSeason ? liveSeason + " Texas Ringer" : "Texas Ringer")}</b><span class="meta">Scores, brackets and bales</span><span class="go">Watch live →</span></a>`);
  liveStops.forEach(s => banners.push(`<a class="livebar" href="live/#stop/${esc(s.id)}"><span class="dot"></span><b>Live now: ${esc(s.name)}</b><span class="meta">${esc(place(s))}</span><span class="go">Follow the scores →</span></a>`));
  $("#live").innerHTML = banners.join("");

  /* Coming up: the next three Ringer Series stops */
  const today = new Date(new Date().toDateString());
  const next = stops.filter(s => s.name && s.date && s.status != "final" && dparts(s.date) >= today)
    .sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 3);
  $("#next").innerHTML = next.length ? `<ul class="list">${next.map(s => `<li><a class="row" href="series/#calendar">
      <div class="dt"><span>${esc(fmt(s.date, { month: "short" }).toUpperCase())}</span><b>${esc(fmt(s.date, { day: "numeric" }))}</b></div>
      <div><h3>${esc(s.name)}</h3><div class="meta">${[s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div></div>
      <span class="st ${esc(s.status || "upcoming")}">${s.status == "live" ? "Live now" : "Upcoming"}</span></a></li>`).join("")}</ul>`
    : `<p class="empty">Ringer Series stops will be announced here as hosts sign up. <a href="series/">See the series →</a></p>`;
}

function champions() {
  const ev = Object.values(EVENTS).filter(e => e.kind == "ringer" && e.podium).sort((a, b) => String(b.season).localeCompare(String(a.season)))[0];
  if (!ev) { $("#champs").closest("section").hidden = true; return; }
  $("#champsT").textContent = ev.name + " champions";
  $("#champs").innerHTML = ev.divisions.filter(d => ev.podium[d]).map(d => {
    const [n, seed] = ev.podium[d][0];
    return `<div class="stat"><span class="tag t-${d}">${esc(DIVISIONS[d].name)}</span><b style="font-size:26px;margin-top:8px">${esc(n)}</b><span class="meta">🥇 Gold · qualified #${seed}</span></div>`;
  }).join("");
}

async function load() {
  const C = window.RINGER_CONFIG || {}, fc = C.firebaseConfig || {};
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) {
    try { stops = (JSON.parse(localStorage.getItem("rfSeriesLocal") || "{}").stops) || []; } catch {}
    render(); return;
  }
  try {
    const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
    const db = fs.getFirestore(app.initializeApp(fc));
    fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => { stops = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => render());
    fs.onSnapshot(fs.doc(db, "league", "live"), d => { const x = d.exists() ? d.data() : {}; liveAt = +x.at || 0; liveSeason = String(x.season || ""); render(); }, () => {});
  } catch { render(); }
}

champions(); render(); load();
setInterval(render, 60e3); /* the live banner turns off on its own when scores stop coming in */

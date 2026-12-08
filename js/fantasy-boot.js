/* =====================================================================
   Ringer Fantasy Games loader (texasringer.live/fantasy/)
   - /fantasy/?league=<id>#...   opens that league
   - /fantasy/#standings etc.     old links: the 2026 league
   - /fantasy/                    the fantasy home page: every league
   Leagues made on the Commissioner screen are read from Firestore
   (leagues/<id>, public); the 2026 league is built into js/leagues.js.
   ===================================================================== */
import { LEAGUES, CURRENT_LEAGUE, leagueFromDoc } from "./leagues.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const params = new URLSearchParams(location.search);
const wanted = params.get("league");
const isCommish = (() => { try { return localStorage.getItem("rfCommish") == "1" } catch { return false } })();

async function firestore() {
  const fc = (window.RINGER_CONFIG || {}).firebaseConfig || {};
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) return null;
  const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
  /* a separate, read-only app instance so the fantasy app can start its own */
  const inst = app.getApps().find(a => a.name == "boot") || app.initializeApp(fc, "boot");
  return { fs, db: fs.getFirestore(inst) };
}
const localLeagues = () => { try { return JSON.parse(localStorage.getItem("rfLeaguesLocal") || "{}") } catch { return {} } };

async function savedLeagues() {
  const F = await firestore().catch(() => null);
  if (!F) return Object.entries(localLeagues()).map(([id, d]) => leagueFromDoc(id, d));
  const s = await F.fs.getDocs(F.fs.collection(F.db, "leagues"));
  return s.docs.map(d => leagueFromDoc(d.id, d.data()));
}
async function savedLeague(id) {
  const F = await firestore().catch(() => null);
  if (!F) { const d = localLeagues()[id]; return d ? leagueFromDoc(id, d) : null; }
  const d = await F.fs.getDoc(F.fs.doc(F.db, "leagues", id));
  return d.exists() ? leagueFromDoc(id, d.data()) : null;
}

/* ---------- open one league ---------- */
async function openLeague(id) {
  if (LEAGUES[id]) window.__LEAGUE = { ...LEAGUES[id], id };
  else {
    const L = await savedLeague(id).catch(() => null);
    if (!L || (L.status == "draft" && !isCommish)) { hub(`That league isn't open yet.`); return; }
    window.__LEAGUE = L;
    document.title = L.name + " · Ringer Fantasy Games";
  }
  await import("./app.js");
}

/* ---------- the fantasy home page ---------- */
function stateOf(L) {
  const now = Date.now(), lock = L.lockAt ? +new Date(L.lockAt) : 0;
  const end = L.eventDef && L.eventDef.dates && L.eventDef.dates.end ? +new Date(L.eventDef.dates.end + "T23:59") : lock + 3 * 864e5;
  if (L.status == "final" || (end && now > end)) return "past";
  if (lock && now < lock) return "open";
  return "live";
}
async function hub(note) {
  document.body.classList.add("fhub");
  $("#lockpill") && ($("#lockpill").hidden = true);
  $("#sub").textContent = "Fantasy archery for the Texas Ringer and Texas Ringer Next Gen";
  $("#nav").innerHTML = "";
  $("#view").innerHTML = `<p class="meta">Loading leagues…</p>`;
  let saved = [];
  try { saved = await savedLeagues(); } catch {}
  const built = Object.entries(LEAGUES).map(([id, L]) => ({ ...L, id, eventDef: { name: "2026 Texas Ringer", dates: { start: "2026-12-04", end: "2026-12-06" } } }));
  const all = [...saved.filter(L => L.status != "draft" || isCommish), ...built];
  const G = { open: [], live: [], past: [] }; all.forEach(L => G[stateOf(L)].push(L));
  G.open.sort((a, b) => String(a.lockAt).localeCompare(String(b.lockAt))); G.past.sort((a, b) => String(b.lockAt).localeCompare(String(a.lockAt)));
  const card = (L, st) => {
    const lock = L.lockAt ? new Date(L.lockAt) : null, href = `?league=${encodeURIComponent(L.id)}#${st == "open" ? "team" : "standings"}`;
    return `<a class="fcard ${st}" href="${esc(href)}">${L.status == "draft" ? `<span class="fst">DRAFT · only you can see this</span>` : st == "open" ? `<span class="fst open">PICKS OPEN</span>` : st == "live" ? `<span class="fst live">IN PROGRESS</span>` : `<span class="fst">FINAL</span>`}
      <h3>${esc(L.name)}</h3><div class="meta">${esc(L.eventDef ? L.eventDef.name : "")}</div>
      ${st == "open" && lock ? `<div class="fl">Lineups lock <b>${esc(lock.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</b></div>` : ""}
      <div class="meta">${L.team.length} picks · captain scores ${L.captain}×${L.prizes && L.prizes[1] ? " · 1st place: " + esc(L.prizes[1]) : ""}</div>
      <span class="go">${st == "open" ? "Make your team →" : st == "live" ? "Standings and live points →" : "Final standings →"}</span></a>`;
  };
  const sec = (t, L, st, empty) => `<section class="sec"><h2>${t}</h2>${L.length ? `<div class="fcards">${L.map(x => card(x, st)).join("")}</div>` : `<p class="empty">${empty}</p>`}</section>`;
  $("#view").innerHTML = (note ? `<p class="note">${esc(note)}</p>` : "")
    + sec("Open for picks", G.open, "open", "No league is open for picks right now. The next one opens before the next Texas Ringer or Next Gen.")
    + (G.live.length ? sec("In progress", G.live, "live", "") : "")
    + sec("Past leagues", G.past, "past", "")
    + `<p class="meta sec">One Google sign-in works for every league. Each league has its own teams, standings and trash talk.</p>`;
}

const css = document.createElement("style");
css.textContent = `body.fhub #acct{display:none}
.fcards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.fcard{display:flex;flex-direction:column;gap:6px;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;text-decoration:none;color:#fff;transition:border-color .15s}
.fcard:hover{border-color:#fff}.fcard.open{border-color:#7a1010;background:linear-gradient(160deg,#1a0606,#111214 55%)}
.fcard h3{font-size:30px;margin-top:4px}.fcard .go{margin-top:auto;padding-top:6px;color:var(--red);font-weight:600;font-size:14px}
.fcard .fl{font-size:15px}.fst{font-size:12px;font-weight:700;letter-spacing:2px;color:var(--mut)}.fst.open{color:#ff6b6b}.fst.live{color:var(--gold)}
.sec{margin-top:clamp(22px,3vw,40px)}.sec:first-child{margin-top:0}.empty{color:var(--mut);background:var(--card);border:1px dashed var(--line);border-radius:14px;padding:18px}`;
document.head.appendChild(css);

if (wanted) openLeague(wanted);
else if (location.hash.length > 1) { window.__LEAGUE = { ...LEAGUES[CURRENT_LEAGUE], id: CURRENT_LEAGUE }; import("./app.js"); }
else hub();

/* =====================================================================
   texasringer.live/commish/: the Ring Leaders page.
   Pick an event at the top (a Texas Ringer or Next Gen tournament, or a
   Ringer Series stop), then manage it below. Site-wide sections: the
   Ringer Series stops and the Ring Leader list.

   Only Ring Leaders can use it: the owner (first email in config.js
   commissionerEmails, or ownerEmail), anyone else listed there, and anyone
   the owner added on the Ring Leaders section. The database rules check
   the same list, so the page itself is only a convenience.
   ===================================================================== */
import { EVENTS, SERIES, divisionCSS } from "./events.js";
const SERIES_ROUND = (SERIES[Object.keys(SERIES)[0]].round || {}).total || 0;
import { EVENT_KINDS, STATUS, LOCAL_EVENTS, LOCAL_UPDATES, MAX_UPDATES, UPDATE_LEN, updateKey, cleanUpdates, localGet, localSet, when, linkify, balesShown } from "./event-registry.js";
import { searchTournaments, eos2RegisterUrl, fetchEvent as eos2Event } from "./scoring/eos2.js";
import { eosPost } from "./scoring/eos.js";
import { createSeriesAdmin } from "./series-admin.js";
import { createCommishAdmin } from "./commish-admin.js";
import { fixCase } from "./archive-data.js";
import { DIVISIONS, baseDiv, stopDivs } from "./events.js";
import { LOCAL_INFO, cleanInfo, lineTimes, scheduleHtml, clock } from "./event-info.js";
import { nameKey } from "./series-core.js";
import { createCheckin } from "./checkin-core.js";
import { createBaleCodes } from "./bale-codes.js";
import { createFantasyAdmin } from "./fantasy-admin.js";
import { scorecardsView, initScorecards } from "./scorecards.js";
import { createHostAdmin } from "./host-admin.js";
import { createPhotoAdmin } from "./photo-admin.js";
import { createTargetsAdmin } from "./targets.js";
import { createMailAdmin } from "./mail-admin.js";
import { createSiteAdmin } from "./site-admin.js";
import { createMeAdmin } from "./me-admin.js";
import { createRulesAdmin } from "./rules.js";
import { createContactAdmin } from "./contact.js";
import { createClubsAdmin } from "./clubs.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const CFG = window.RINGER_CONFIG || {};
const FC = CFG.firebaseConfig || {};
const CONFIG_EMAILS = (Array.isArray(CFG.commissionerEmails) ? CFG.commissionerEmails : []).map(x => String(x).trim().toLowerCase()).filter(Boolean);
const OWNER = String(CFG.ownerEmail || CONFIG_EMAILS[0] || "").trim().toLowerCase();
const SID = Object.keys(SERIES)[0];
const LEGACY = EVENTS["ringer-2026"];
const ROOT = new URL("../", import.meta.url).href;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmtDate = (d, o = { weekday: "short", month: "short", day: "numeric", year: "numeric" }) => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", o) : "Date TBD"; };
const fmtRange = (a, b) => !a ? "Dates TBD" : !b || b == a ? fmtDate(a) : `${fmtDate(a, { month: "short", day: "numeric" })} – ${fmtDate(b, { month: "short", day: "numeric", year: "numeric" })}`;
try { const st = document.createElement("style"); st.textContent = divisionCSS(); document.head.appendChild(st); } catch {}

/* ---------- state ---------- */
let fs = null, fa = null, db = null, auth = null, mode = "loading";   /* loading | local | fb */
let user = null, isAdmin = false, isOwner = false, checking = false, authErr = "";
let evLoaded = false, events = [], stops = [], updates = {}, infos = {}, subs = [];
let infoDraft = null, infoKey = "", lines = {};
let roster = {};                     /* tournament id -> { at, list: [{ k, name, code, time, bale, shot, of, run, x }], err, busy } */
let staff = {};                      /* check-in helper emails by event key */
let aq = "", adiv = "";   /* Event info being edited; shooting times from Eyes on Score by tournament id */
let section = (() => { try { return localStorage.getItem("rfCmSection") || "events" } catch { return "events" } })();
let pick = (() => { try { return localStorage.getItem("rfCmPick") || "" } catch { return "" } })();
let tab = "day", form = null, found = null, busy = {}, msg = {}, arm = null, upDraft = "";

/* Ringer Series tab's own tabs */
const STABS = [["stops", "🏁 Stops"], ["requests", "📬 Host requests"], ["agreements", "🤝 Host agreements"], ["photos", "📷 Archer photos"], ["accounts", "👤 Archer accounts"]];
let stab = (() => { try { const v = localStorage.getItem("rfCmSeriesTab"); return STABS.some(t => t[0] == v) ? v : "stops"; } catch { return "stops" } })();
const remember = () => { try { localStorage.setItem("rfCmSection", section); localStorage.setItem("rfCmPick", pick); localStorage.setItem("rfCmSeriesTab", stab); } catch {} };
function toast(m) { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }

/* ---------- the event list (picker) ---------- */
const byStart = (a, b) => String(b.start || "").localeCompare(String(a.start || ""));
function pickList() {
  const ev = events.slice().sort(byStart).map(e => ({ key: "e:" + e.id, type: "event", label: e.name || EVENT_KINDS[e.kind]?.label, sub: fmtRange(e.start, e.end), status: e.status || "upcoming", e }));
  const legacy = { key: "legacy", type: "legacy", label: LEGACY.name, sub: "Dec 4–6, 2026 · archive", status: "final" };
  /* Ringer Series stops in date order, earliest first (a stop with no date yet goes last) */
  const st = stops.slice().sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")) || String(a.name || "").localeCompare(String(b.name || ""))).map(s => ({ key: "s:" + s.id, type: "stop", label: s.name || "Unnamed stop", sub: fmtDate(s.date), status: s.status || "upcoming", s }));
  return { tournaments: [...ev, legacy], stops: st };
}
/* Texas Ringer tournaments are turned off for now: only Ringer Series stops are picked (tournaments
   only if there are no stops at all) */
const TOURNAMENTS_OFF = true;
function current() {
  const L = pickList(), all = TOURNAMENTS_OFF && L.stops.length ? L.stops : [...L.tournaments, ...L.stops];
  return all.find(x => x.key == pick) || all.find(x => x.status == "live") || all.find(x => x.status != "final") || all[0];
}

/* ---------- Firebase / practice mode ---------- */
async function start() {
  if (!FC.apiKey || /PASTE/.test(FC.apiKey)) { mode = "local"; isAdmin = true; isOwner = true; loadLocal(); render(true); return; }
  try {
    const app = await import(SDK + "firebase-app.js");
    [fs, fa] = await Promise.all([import(SDK + "firebase-firestore.js"), import(SDK + "firebase-auth.js")]);
    const a = app.initializeApp(FC); db = fs.getFirestore(a); auth = fa.getAuth(a); mode = "fb";
    fa.onAuthStateChanged(auth, u => { user = u; checkAdmin(); });
  } catch (e) { mode = "error"; authErr = (e && e.message) || "Couldn't load"; render(true); }
}
async function checkAdmin() {
  const em = user && user.emailVerified && user.email ? user.email.toLowerCase() : "";
  isOwner = !!em && em == OWNER;
  isAdmin = !!em && (isOwner || CONFIG_EMAILS.includes(em));
  if (em && !isAdmin) {
    checking = true; render(true);
    try { const d = await fs.getDoc(fs.doc(db, "commissioners", em)); isAdmin = d.exists(); } catch { isAdmin = false; }
    checking = false;
  }
  try { localStorage.setItem("rfCommish", isAdmin ? "1" : "0"); dispatchEvent(new Event("rfcommish")); } catch {}
  subs.forEach(u => { try { u() } catch {} }); subs = [];
  if (isAdmin) watch();
  render(true);
}
function watch() {
  subs.push(fs.onSnapshot(fs.collection(db, "events"), s => { events = s.docs.map(d => ({ id: d.id, ...d.data() })); evLoaded = true; render(); },
    e => { msg.load = e && e.code == "permission-denied" ? "rules" : (e && e.message); render(); }));
  subs.push(fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => { stops = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {}));
  subs.push(fs.onSnapshot(fs.collection(db, "updates"), s => { updates = {}; s.docs.forEach(d => updates[d.id] = cleanUpdates(d.data())); render(); }, () => {}));
  subs.push(fs.onSnapshot(fs.collection(db, "eventStaff"), s => { staff = {}; s.docs.forEach(d => staff[d.id] = (d.data().emails || []).map(String)); render(); }, () => {}));
  HA.watch(subs);
  PA.watch(subs);
  TA.watch(subs);
  MA.watch(subs);
  SF.watch(subs);
  ME.watch(subs);
  RU.watch(subs);
  CT.watch(subs);
  CL.watch(subs);
  subs.push(fs.onSnapshot(fs.collection(db, "eventInfo"), s => { infos = {}; s.docs.forEach(d => infos[d.id] = cleanInfo(d.data())); render(); }, () => {}));
}
function loadLocal() {
  const E = localGet(LOCAL_EVENTS); events = Object.entries(E).map(([id, v]) => ({ id, ...v }));
  const U = localGet(LOCAL_UPDATES); updates = {}; Object.entries(U).forEach(([k, v]) => updates[k] = cleanUpdates(v));
  stops = (localGet("rfSeriesLocal").stops) || [];
  staff = {}; Object.entries(localGet("rfEventStaffLocal")).forEach(([k, v]) => staff[k] = v.emails || []);
  const I = localGet(LOCAL_INFO); infos = {}; Object.entries(I).forEach(([k, v]) => infos[k] = cleanInfo(v));
}
async function saveInfo(key, data) {
  data = { ...cleanInfo(data), at: Date.now() };
  if (mode == "local") { const I = localGet(LOCAL_INFO); I[key] = data; localSet(LOCAL_INFO, I); loadLocal(); return; }
  await fs.setDoc(fs.doc(db, "eventInfo", key), data);
}

/* ---------- saving ---------- */
async function saveEvent(id, data) {
  if (mode == "local") { const E = localGet(LOCAL_EVENTS); E[id] = { ...(E[id] || {}), ...data }; localSet(LOCAL_EVENTS, E); loadLocal(); return; }
  await fs.setDoc(fs.doc(db, "events", id), data, { merge: true });
}
async function deleteEvent(id) {
  if (mode == "local") { const E = localGet(LOCAL_EVENTS); delete E[id]; localSet(LOCAL_EVENTS, E); const U = localGet(LOCAL_UPDATES); delete U[updateKey("event", id)]; localSet(LOCAL_UPDATES, U); loadLocal(); return; }
  await fs.deleteDoc(fs.doc(db, "events", id));
  await fs.deleteDoc(fs.doc(db, "updates", updateKey("event", id))).catch(() => {});
}
async function setStopStatus(id, status) { return setStopFields(id, { status }); }
async function setStopFields(id, f) {
  if (mode == "local") { const L = localGet("rfSeriesLocal"); L.stops = (L.stops || []).map(s => s.id == id ? { ...s, ...f } : s); localSet("rfSeriesLocal", L); loadLocal(); return; }
  await fs.setDoc(fs.doc(db, "series", SID, "stops", id), f, { merge: true });
}
async function saveUpdates(key, items) {
  items = items.slice().sort((a, b) => b.at - a.at).slice(0, MAX_UPDATES);
  if (mode == "local") { const U = localGet(LOCAL_UPDATES); U[key] = { items }; localSet(LOCAL_UPDATES, U); loadLocal(); return; }
  await fs.setDoc(fs.doc(db, "updates", key), { items, at: Date.now() });
}
const errText = e => e && e.code == "permission-denied" ? "The database refused. Check that the new Ring Leader rules (events and updates) are published in the Firebase console." : "Couldn't save: " + ((e && e.message) || e);

/* ---------- modules shared with the old screen ---------- */
let SA_ = null, CA_ = null;
const shared = () => mode == "fb";
const SA = () => SA_ || (SA_ = createSeriesAdmin({ get: () => ({ fs, db, isAdmin, shared: shared() }), esc, toast, post: p => eosPost(p), cleanName: fixCase, normName: nameKey, rerender: () => { if (section == "series") render(); } }));
const HA = createHostAdmin({ get: () => ({ fs, db, user, mode }), mailUrl: () => MA.get(), esc, toast, root: ROOT, fmtDate: d => fmtDate(d), seriesId: SID, rerender: f => render(f) });
const MA = createMailAdmin({ get: () => ({ fs, db, mode }), esc, toast, root: ROOT, seriesId: SID, rerender: f => render(f) });
const SF = createSiteAdmin({ get: () => ({ fs, db, mode, user }), esc, toast, rerender: f => render(f) });
const ME = createMeAdmin({ get: () => ({ fs, db, user, mode }), esc, toast, rerender: f => render(f) });
const RU = createRulesAdmin({ get: () => ({ fs, db, mode }), esc, toast, rerender: f => render(f) });
const CT = createContactAdmin({ get: () => ({ fs, db, mode }), esc, toast, rerender: f => render(f) });
/* Linked Eyes on Score tournaments, oldest first, so an archer's first club is the one saved */
const clubTids = () => [...stops.filter(s => s.provider == "eos2" && s.tid).map(s => [String(s.date || ""), s.tid]), ...events.filter(e => e.tid).map(e => [String(e.start || ""), e.tid])].sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]);
const CL = createClubsAdmin({ get: () => ({ fs, db, mode }), tids: clubTids, esc, toast, rerender: f => render(f) });
const TA = createTargetsAdmin({ get: () => ({ fs, db, mode }), esc, toast, seriesId: SID, rerender: f => render(f) });
const PA = createPhotoAdmin({ get: () => ({ fs, db, user, mode }), esc, toast, seriesId: SID, rerender: f => render(f) });
const CA = () => CA_ || (CA_ = createCommishAdmin({ get: () => ({ fs, db, shared: shared() }), esc, toast, owner: OWNER, configEmails: CONFIG_EMAILS, rerender: () => { if (section == "admins") render(); } }));

/* ---------- views ---------- */
function signInView() {
  if (mode == "error") return `<div class="cmcard"><h2>Ring Leader</h2><p class="bad">The page couldn't load: ${esc(authErr)}. Check your connection and refresh.</p></div>`;
  if (!user) return `<div class="cmcard narrow"><h2>Ring Leader sign-in</h2><p class="meta">Sign in with the email you were added as a Ring Leader with.</p>
    <div class="row"><button class="btn" data-a="google">Sign in with Google</button></div>
    <details class="emd"><summary>Or sign in with email and password</summary>
      <form class="cmf" onsubmit="return false"><label>Email<input id="siem" type="email" autocomplete="email"></label><label>Password<input id="sipw" type="password" autocomplete="current-password"></label>
      <div class="row"><button class="btn ghost" data-a="emailin">Sign in</button></div></form></details>
    ${authErr ? `<p class="bad">${esc(authErr)}</p>` : ""}</div>`;
  if (checking) return `<div class="cmcard narrow"><p class="meta">Checking your access…</p></div>`;
  return `<div class="cmcard narrow"><h2>Not a Ring Leader</h2><p>You're signed in as <b>${esc(user.email || "")}</b>${user.emailVerified ? "" : " (email not verified yet)"}, but that email isn't on the Ring Leader list.</p>
    <p class="meta">Ask the site owner to add this email on the Ring Leaders page, or sign in with a different account.</p><div class="row"><button class="btn ghost" data-a="signout">Sign out</button></div></div>`;
}

function topNav() {
  return `<div class="cmtop"><div class="cmwho">${mode == "local" ? "Practice mode: saved in this browser only" : esc(user && user.email || "")}${mode == "fb" ? ` · <button class="lnk" data-a="signout">Sign out</button>` : ""}</div></div>`;
}

/* ---------- the menu on the left: pick an event, then its tabs; the whole-site pages below ---------- */
const EVT_BEFORE = cur => [["info", "Event info"], ["archers", "Archers"], ...(cur.type == "stop" ? [["host", "Host agreement"]] : []), ...(cur.type == "event" && cur.e.fantasy ? [["fantasy", "Fantasy"]] : []), ["helpers", "Ring Crew", "Add who helps"]];
const EVT_DAY = [["checkin", "Check-in"], ["bales", "Bales"], ["cards", "Scorecards"], ["day", "Status and updates"]];
/* "Whole site" starts open on a computer, closed on a phone (so the event's pages come first) */
let siteOpen = (() => { try { return innerWidth > 860 || section != "events"; } catch { return true; } })();
document.addEventListener("toggle", e => { if (e.target && e.target.id == "msite") siteOpen = e.target.open; }, true);
function sideNav(cur) {
  const L = pickList(), isEv = section == "events" && !form;
  /* Real links, so Cmd/Ctrl-click (or a middle click) opens the page in a new tab */
  const hrefOf = (s2, k) => s2 == "events" ? (k == "all" ? "#go/all" : !cur ? "#" : cur.type == "legacy" ? "#legacy" : "#" + encodeURIComponent(cur.key) + "/" + k) : s2 == "series" ? "#series/" + k : "#go/" + s2;
  const item = (s2, k, label, note, on) => `<a class="mi${on ? " on" : ""}" href="${hrefOf(s2, k)}" data-a="nav" data-s="${s2}" data-k="${esc(k)}"${on ? ' aria-current="page"' : ""}><span>${esc(label)}</span>${note ? `<span class="mn">${esc(note)}</span>` : ""}</a>`;
  const ev = (k, l, n) => item("events", k, l, n, isEv && tab == k);
  const opt = x => `<option value="${esc(x.key)}"${cur && cur.key == x.key ? " selected" : ""}>${esc(x.label)}${x.sub ? " · " + esc(x.sub) : ""}</option>`;
  const picker = `<div class="mg"><label for="evpick" class="mh">Event</label>
    <select id="evpick">${!cur ? `<option value="">Pick an event</option>` : ""}<optgroup label="Ringer Series stops">${L.stops.map(opt).join("")}</optgroup>${TOURNAMENTS_OFF ? "" : `<optgroup label="Tournaments">${L.tournaments.map(opt).join("")}</optgroup>`}</select>
    <div class="mrow"><button class="lnk" data-a="stabgo" data-k="stops">+ Add stop</button>${TOURNAMENTS_OFF ? "" : `<button class="lnk" data-a="newevent">+ Add tournament</button>`}</div></div>`;
  let evg = "";
  if (cur && cur.type == "legacy") evg = `<div class="mg">${item("events", "archive", "Results and archive", "", isEv && tab != "all")}</div>`;
  else if (cur) evg = `<div class="mg"><div class="mh">1 · Before the event</div>${EVT_BEFORE(cur).map(([k, l, n]) => ev(k, l, n)).join("")}</div>
    <div class="mg day"><div class="mh"><span>2 · Event day</span><span class="mn">Ring Crew sees these</span></div>${EVT_DAY.map(([k, l]) => ev(k, l)).join("")}<a class="mi" href="${ROOT}app/" target="_blank" rel="noopener"><span>App QR codes</span><span class="mn">New tab ↗</span></a></div>`;
  const n = HA.newRequests(), na = ME.newCount(), nc = CT.newCount();
  const st = (k, l, c) => item("series", k, l, c ? String(c) + " new" : "", section == "series" && stab == k);
  const sec = (k, l, c) => item(k, k, l, c ? String(c) + " new" : "", section == k);
  const site = `<details class="msitebox" id="msite"${siteOpen ? " open" : ""}><summary class="msite">Whole site</summary><div class="msitein">
    <div class="mg sm"><div class="mh">Ringer Series</div>${st("stops", "Stops and standings")}${st("requests", "Host requests", n)}${st("agreements", "Host agreements")}</div>
    <div class="mg sm"><div class="mh">Archers</div>${st("accounts", "Archer accounts", na)}${st("photos", "Archer photos")}${sec("clubs", "Clubs")}</div>
    <div class="mg sm"><div class="mh">Website</div>${item("fantasysw", "fantasysw", "Ringer Fantasy", SF.loaded() ? (SF.isOn() ? "On" : "Off") : "", section == "fantasysw")}${sec("rules", "Rules")}${sec("contact", "Contact us messages", nc)}${isOwner ? sec("admins", "Ring Leaders") : ""}</div></div></details>`;
  return `<nav class="cmnav" aria-label="Ring Leaders menu">${picker}${evg}${site}</nav>`;
}

function pickerView(cur) {
  const L = pickList();
  const item = x => `<button class="pk${cur && cur.key == x.key ? " on" : ""}" data-a="pick" data-k="${esc(x.key)}"><b>${esc(x.label)}</b><span>${esc(x.sub)}</span>${pill(x.status)}</button>`;
  return `<div class="picker"><div class="pkg"><div class="pkh">Tournaments <button class="btn sm" data-a="newevent">+ Add tournament</button></div><div class="pkl">${L.tournaments.map(item).join("")}</div></div>
    <div class="pkg"><div class="pkh">Ringer Series stops <button class="btn ghost sm" data-a="stabgo" data-k="stops">+ Add stop</button></div><div class="pkl">${L.stops.length ? L.stops.map(item).join("") : `<p class="meta">No stops yet.</p>`}</div></div></div>`;
}

function eventForm() {
  const d = form, isNew = !d.id;
  const opt = (v, l, c) => `<option value="${v}"${c == v ? " selected" : ""}>${esc(l)}</option>`;
  const inp = (k, l, x = "") => `<label>${l}<input name="${k}" value="${esc(d[k] || "")}" ${x}></label>`;
  const PH = { live: "LIVE", upcoming: "UPCOMING", completed: "FINISHED" };
  const list = found && !found.busy ? (found.err ? `<p class="bad">${esc(found.err)}</p>` : !found.list.length ? `<p class="bad">No public tournaments match “${esc(found.q)}”.</p>` :
    `<ul class="srpick">${found.list.map(t => `<li><button data-a="eospick" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" data-date="${esc(t.date)}"><b>${esc(t.name)}</b><span><span class="ph ${esc(t.phase)}">${PH[t.phase] || ""}</span>${esc(fmtDate(t.date))}${t.club ? " · " + esc(t.club) : ""}</span></button></li>`).join("")}</ul>`) : "";
  return `<form id="evform" class="cmcard cmf" onsubmit="return false"><h2>${isNew ? "Add a tournament" : "Tournament details"}</h2>
    <div class="g2"><label>Event<select name="kind">${Object.entries(EVENT_KINDS).map(([k, v]) => opt(k, v.label, d.kind)).join("")}</select></label>
      ${inp("name", "Name", 'placeholder="e.g. 2027 Texas Ringer" maxlength="80"')}</div>
    <div class="g2"><label>First day<input type="date" name="start" value="${esc(d.start || "")}"></label><label>Last day<input type="date" name="end" value="${esc(d.end || "")}"></label>
      <label>Status<select name="status">${Object.entries(STATUS).map(([k, v]) => opt(k, v, d.status)).join("")}</select></label></div>
    <div class="g2">${inp("venue", "Venue", 'maxlength="80" placeholder="e.g. Texas Archery, College Station"')}${inp("city", "City", 'maxlength="60"')}${inp("state", "State", 'maxlength="2" placeholder="TX" style="text-transform:uppercase"')}</div>
    <fieldset><legend>Eyes on Score</legend>
      <input type="hidden" name="tid" value="${esc(d.tid || "")}">
      <div class="srfind">${inp("tname", "Tournament on Eyes on Score", 'placeholder="Type part of the name, e.g. Ringer" autocomplete="off"')}<button class="btn" data-a="eosfind"${found && found.busy ? " disabled" : ""}>${found && found.busy ? "Searching…" : "🔍 Find"}</button></div>
      ${d.tid ? `<div class="srlinked">✅ Linked to <b>${esc(d.tlinked || d.tname || "tournament")}</b><button class="btn ghost sm" data-a="eosunlink">Change</button></div>` : `<p class="meta">Live scores, the archer list and shooting times come from this tournament. The host must make it public.</p>`}
      ${list}
      <label style="margin-top:10px">Registration link<input name="regUrl" value="${esc(d.regUrl || "")}" placeholder="https://www.eyesonscore.online/register/…" inputmode="url"></label></fieldset>
    <fieldset><legend>Fantasy</legend><label class="ck"><input type="checkbox" name="fantasy"${d.fantasy ? " checked" : ""}> Run a fantasy game for this tournament</label>
      <p class="meta">Adds a Fantasy tab for this event. You'll set up the game (team size, lock time, prizes) there.</p></fieldset>
    ${msg.form ? `<p class="bad">${esc(msg.form)}</p>` : ""}
    <div class="row"><button class="btn" data-a="saveevent"${busy.save ? " disabled" : ""}>${busy.save ? "Saving…" : isNew ? "Add tournament" : "Save changes"}</button><button class="btn ghost" data-a="cancelform">Cancel</button>
      ${!isNew ? `<span style="flex:1"></span>${arm == "del" ? `<button class="btn ghost" data-a="disarm">Keep it</button>` : ""}<button class="btn ${arm == "del" ? "danger" : "ghost"}" data-a="delevent">${arm == "del" ? "Yes, delete this tournament" : "Delete"}</button>` : ""}</div></form>`;
}

function readForm() {
  const f = $("#evform"); if (!f || !form) return;
  ["kind", "name", "start", "end", "status", "venue", "city", "state", "tid", "tname", "regUrl"].forEach(k => { const el = f.querySelector(`[name="${k}"]`); if (el) form[k] = el.value; });
  const fz = f.querySelector('[name="fantasy"]'); if (fz) form.fantasy = fz.checked;
}

function liveLinks(type, id) {
  const live = ROOT + "live/#stop/" + encodeURIComponent(id), tv = ROOT + "live/#tv/" + encodeURIComponent(id), bales = ROOT + "live/#bales/" + encodeURIComponent(id);
  return { live, tv, bales };
}

function dayView(cur) {
  const key = cur.type == "stop" ? updateKey("stop", cur.s.id) : updateKey("event", cur.e.id);
  const x = cur.type == "stop" ? cur.s : cur.e, id = x.id, U = updates[key] || [];
  const L = liveLinks(cur.type, id), status = x.status || "upcoming";
  const scores = x.tid && (x.provider || "eos2") == "eos2"
    ? `<p class="ok">✅ Scores come straight from Eyes on Score${x.tname ? ` (“${esc(x.tname)}”)` : ""}. Every phone and TV updates on its own, so there's nothing to pull.</p>${cur.type == "stop" ? `<p class="meta">Setting it to <b>Final</b> saves its scores to the series standings and locks them. Until then the standings show them as unofficial.</p>` : ""}`
    : x.tid ? `<p class="meta">This stop uses the old Eyes on Score server, so its scores need the auto-pull on the Ringer Series tab.</p>`
    : `<p class="bad">No Eyes on Score tournament linked yet, so there are no live scores. ${cur.type == "stop" ? `Link it on the <button class="lnk" data-a="stabgo" data-k="stops">Ringer Series</button> tab.` : `<button class="lnk" data-a="editevent">Link it in the details</button>.`}</p>`;
  return `<section class="cmcard"><h3>Status</h3><p class="meta">Set it to <b>Live</b> when shooting starts (it also goes live on its own when Eyes on Score shows it live). <b>Final</b> when results are checked.</p>
      <div class="seg">${Object.entries(STATUS).map(([k, v]) => `<button class="${status == k ? "on " + k : ""}" data-a="status" data-k="${k}"${busy.status ? " disabled" : ""}>${v}</button>`).join("")}</div>
      ${scores}${msg.status ? `<p class="bad">${esc(msg.status)}</p>` : ""}</section>
    <section class="cmcard"><h3>🎯 Bale assignments</h3>
      <p class="meta">Everyone can see who signed up as soon as archers are on the Eyes on Score shooting roster. Bale numbers stay off texasringer.live until you show them, so you can set them up in Eyes on Score first. They show on their own once the event is Live.</p>
      <div class="seg"><button class="${x.showBales === true ? "" : "on upcoming"}" data-a="bales" data-k="0"${busy.bales ? " disabled" : ""}>Hidden</button><button class="${x.showBales === true ? "on live" : ""}" data-a="bales" data-k="1"${busy.bales ? " disabled" : ""}>Shown to everyone</button></div>
      <p class="meta">${balesShown(x) ? "✅ Bales are showing on the event page" + (x.showBales === true ? "." : ", because the event is " + esc(STATUS[x.status] || "") + ".") : "🔒 Bales are hidden on texasringer.live. Eyes on Score's own scoreboard may still show them once they're assigned there."}</p>
      ${msg.bales ? `<p class="bad">${esc(msg.bales)}</p>` : ""}</section>
    <section class="cmcard"><h3>📣 Post an update</h3><p class="meta">Shows on the event's live page and at the bottom of the Live scoring and Bale assignments TV screens. Use it for delays, line times, shoot-offs, awards.</p>
      <form class="cmf" onsubmit="return false"><textarea id="uptext" rows="3" maxlength="${UPDATE_LEN}" placeholder="e.g. Line 2 starts 15 minutes late, at 6:15 PM">${esc(upDraft)}</textarea>
      <div class="row"><button class="btn" data-a="post"${busy.post ? " disabled" : ""}>${busy.post ? "Posting…" : "Post update"}</button><span class="meta" id="upcount">${upDraft.length}/${UPDATE_LEN}</span></div></form>
      ${msg.post ? `<p class="bad">${esc(msg.post)}</p>` : ""}
      ${U.length ? `<ul class="ups">${U.map(u => `<li><div><span class="meta">${esc(when(u.at))}</span><p>${linkify(esc(u.text))}</p></div>${arm == "up:" + u.id ? `<button class="btn ghost sm" data-a="disarm">Keep</button>` : ""}<button class="btn ${arm == "up:" + u.id ? "danger" : "ghost"} sm" data-a="delup" data-k="${esc(u.id)}">${arm == "up:" + u.id ? "Yes, delete" : "Delete"}</button></li>`).join("")}</ul>` : `<p class="meta">No updates posted yet.</p>`}</section>
    <section class="cmcard"><h3>📺 TV screens</h3><p class="meta">Two TV screens: <b>Live scoring</b> for the range and <b>Bale assignments</b> for check-in. Open one on the laptop connected to each TV and click Full screen. They update on their own. The same buttons are on the event's public page, so anyone can open them.</p>
      <div class="row"><a class="btn" href="${esc(L.tv)}" target="_blank" rel="noopener">📺 Open Live scoring</a><a class="btn ghost" href="${esc(L.live)}" target="_blank" rel="noopener">Open the live scores page</a><button class="btn ghost" data-a="copy" data-k="${esc(L.tv)}">Copy Live scoring link</button></div>
      <div class="row"><a class="btn" href="${esc(L.bales)}" target="_blank" rel="noopener">🎯 Open Bale assignments</a><button class="btn ghost" data-a="copy" data-k="${esc(L.bales)}">Copy Bale assignments link</button></div>
      <p class="meta"><b>Bale assignments</b> shows every bale with its A/B/C/D archers, two shooting lines at a time, for a TV at check-in. It stays hidden until bale assignments are turned on above.</p></section>`;
}

/* ---------- Event info tab ---------- */
const keyOf = cur => cur.type == "stop" ? updateKey("stop", cur.s.id) : updateKey("event", cur.e.id);
const divsOf = cur => cur.type == "stop" ? stopDivs(cur.s) : (EVENT_KINDS[cur.e.kind] || EVENT_KINDS.ringer).divs;
function daysOf(cur) {
  const a = cur.type == "stop" ? cur.s.date : cur.e.start, b = cur.type == "stop" ? cur.s.date : (cur.e.end || cur.e.start);
  const out = [], A = dparts(a), B = dparts(b) || A; if (!A) return out;
  for (let d = new Date(A); d <= B && out.length < 10; d.setDate(d.getDate() + 1)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  return out;
}
function infoView(cur) {
  const key = keyOf(cur), x = cur.type == "stop" ? cur.s : cur.e;
  if (infoKey != key || !infoDraft) { infoKey = key; infoDraft = JSON.parse(JSON.stringify(infos[key] || cleanInfo({}))); }
  const D = infoDraft, days = daysOf(cur), divs = divsOf(cur), tid = x.provider == "eos2" ? x.tid : "";
  if (tid && !(tid in lines)) { lines[tid] = "loading"; lineTimes(tid).then(L => { lines[tid] = L; render(); }); }
  const L = tid ? lines[tid] : undefined;
  const t = (k, v, ph, extra = "") => `<input data-i="${k}" value="${esc(v ?? "")}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" ${extra}>`;
  const dayOpt = (v) => `<option value="">Day…</option>${days.map(d => `<option value="${d}"${v == d ? " selected" : ""}>${esc(fmtDate(d, { weekday: "short", month: "short", day: "numeric" }))}</option>`).join("")}${v && !days.includes(v) ? `<option value="${esc(v)}" selected>${esc(fmtDate(v))}</option>` : ""}`;
  const eosLines = !tid ? `<p class="meta">Link the Eyes on Score tournament ${cur.type == "stop" ? "on the Ringer Series tab" : "in ⚙️ Details"} to pull its shooting times.</p>`
    : L == "loading" ? `<p class="meta">Loading shooting times from Eyes on Score…</p>` : L === null ? `<p class="bad">Couldn't load the shooting times from Eyes on Score right now.</p>`
    : !L.length ? `<p class="meta">Eyes on Score has no shooting times for this tournament yet.</p>`
    : `<ul class="ltl">${L.map(l => `<li><b>${esc(fmtDate(l.date, { weekday: "short", month: "short", day: "numeric" }))} ${esc(clock(l.time))}</b> ${esc(l.name)}${l.capacity ? ` <span class="meta">${Math.min(l.occupancy, l.capacity)}/${l.capacity} registered</span>` : ""}</li>`).join("")}</ul>`;
  const P = D.pay;
  return `<form id="infoform" class="cmf" onsubmit="return false">
    <section class="cmcard"><h3>📅 Schedule</h3><p class="meta">Shows on the event's page. Shooting times come from Eyes on Score; add everything else yourself (check-in, eliminations, awards).</p>
      <label class="ck"><input type="checkbox" data-i="eosTimes"${D.eosTimes ? " checked" : ""}> Show the shooting times from Eyes on Score</label>${eosLines}
      <h4 class="cmh4">Your schedule items</h4>
      <div class="sitems">${D.items.map((it, i) => `<div class="sitem"><select data-i="items.${i}.date" aria-label="Day">${dayOpt(it.date)}</select>${t(`items.${i}.time`, it.time, "Time, e.g. 9:00 AM")}${t(`items.${i}.what`, it.what, "What's happening, e.g. Eliminations start", 'maxlength="140"')}<button class="btn ghost sm" data-a="irm" data-k="items.${i}" aria-label="Remove">✕</button></div>`).join("")}</div>
      <div class="row"><button class="btn ghost sm" data-a="iadd" data-k="items">+ Add a schedule item</button></div>
      <label style="margin-top:10px">Note above the schedule (optional)${t("note", D.note, "e.g. Times can change. Check back here.", 'maxlength="400"')}</label></section>
    <section class="cmcard"><h3>💰 Payouts</h3>
      <label class="ck"><input type="checkbox" data-i="pay.on"${P.on ? " checked" : ""}> This event has payouts</label>
      ${P.on ? `<div class="row"><label style="display:flex;gap:8px;align-items:center">Places paid <select data-i="pay.places">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option${n == P.places ? " selected" : ""}>${n}</option>`).join("")}</select></label></div>
        <div class="tblw"><table class="pgrid"><thead><tr><th></th>${Array.from({ length: P.places }, (_, i) => `<th>${i + 1}</th>`).join("")}</tr></thead><tbody>
        ${divs.map(c => `<tr><td><span class="tag t-${c}">${esc(DIVISIONS[c]?.short || c)}</span></td>${Array.from({ length: P.places }, (_, i) => `<td>${t(`pay.rows.${c}.${i}`, (P.rows[c] || [])[i] || "", "$", 'inputmode="numeric"')}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
        <p class="meta">Whole dollars. Leave a division blank to hide it.</p>
        <label class="ck"><input type="checkbox" data-i="pay.tent"${P.tent ? " checked" : ""}> Mark as <b>Tentative</b> (uncheck when the numbers are official)</label>
        <label style="margin-top:8px">Payout note (optional)${t("pay.note", P.note, "e.g. Paid at the awards ceremony", 'maxlength="300"')}</label>` : `<p class="meta">Off: nothing about payouts shows for this event.</p>`}</section>
    <section class="cmcard"><h3>🤝 Sponsors</h3><p class="meta">Listed on the event's page, with a link if you add one.</p>
      <div class="sitems">${D.sponsors.map((sp, i) => `<div class="sitem sp">${t(`sponsors.${i}.n`, sp.n, "Sponsor name", 'maxlength="60"')}${t(`sponsors.${i}.url`, sp.url, "Website (optional)", 'inputmode="url"')}<button class="btn ghost sm" data-a="irm" data-k="sponsors.${i}" aria-label="Remove">✕</button></div>`).join("")}</div>
      <div class="row"><button class="btn ghost sm" data-a="iadd" data-k="sponsors">+ Add a sponsor</button></div></section>
    ${msg.info ? `<p class="${msg.info.bad ? "bad" : "ok"}">${esc(msg.info.t)}</p>` : ""}
    <div class="row"><button class="btn" data-a="saveinfo"${busy.info ? " disabled" : ""}>${busy.info ? "Saving…" : "Save event info"}</button><a class="btn ghost" href="${ROOT}live/#stop/${encodeURIComponent(x.id)}" target="_blank" rel="noopener">See the event page</a></div>
  </form>`;
}
function setPath(o, path, v) { const k = path.split("."); let t = o; for (let i = 0; i < k.length - 1; i++) { t = t[k[i]] = t[k[i]] ?? (/^\d+$/.test(k[i + 1]) ? [] : {}); } t[k[k.length - 1]] = v; }

/* ---------- the archer list, from the Eyes on Score scoreboard ---------- */
const ALL_DIVS = Object.keys(DIVISIONS).filter(c => !DIVISIONS[c].gender);
const akey = n => nameKey(n);
async function loadRoster(tid, force) {
  const r = roster[tid];
  if (!tid || (r && r.busy) || (!force && r && r.list && Date.now() - r.at < 60e3)) return;
  roster[tid] = { ...(r || {}), busy: true };
  try {
    const ev = await eos2Event({ tournamentId: tid, allowed: ALL_DIVS, cleanName: fixCase, genders: true });
    const list = ev.divisions.flatMap(d => d.qualification.map(q => ({ k: akey(q.name), name: q.name, code: d.code, time: q.time || "", bale: q.bale || "", shot: q.shot || 0, of: q.of || 0, run: q.run || 0, x: q.x })));
    roster[tid] = { at: Date.now(), list, err: "" };
  } catch (e) { roster[tid] = { ...(r || {}), at: Date.now(), err: (e && e.message) || "Couldn't load", busy: false }; }
  render();
}
const tidOf = cur => { const x = cur.type == "stop" ? cur.s : cur.e; return x.provider == "eos2" || cur.type == "event" ? x.tid : ""; };
function rosterState(cur) {
  const tid = tidOf(cur);
  if (!tid) return { none: `<p class="bad">No Eyes on Score tournament linked yet. ${cur.type == "stop" ? `Link it on the <button class="lnk" data-a="stabgo" data-k="stops">Ringer Series</button> tab.` : `<button class="lnk" data-a="editevent">Link it in ⚙️ Details</button>.`}</p>` };
  const r = roster[tid]; if (!r || (!r.list && !r.err)) { loadRoster(tid); return { none: `<p class="meta">Loading archers from Eyes on Score…</p>` }; }
  if (Date.now() - r.at > 60e3) loadRoster(tid);
  if (!r.list) return { none: `<p class="bad">Couldn't load archers: ${esc(r.err)}</p>` };
  if (!r.list.length) return { none: `<p class="meta">No archers on the Eyes on Score scoreboard yet. They show up once the host moves registrations onto the shooting roster.</p>` };
  return { list: r.list, at: r.at, tid };
}
const lineSort = (a, b) => String(a.time).localeCompare(String(b.time), undefined, { numeric: true }) || String(a.bale).localeCompare(String(b.bale), undefined, { numeric: true }) || a.name.localeCompare(b.name);
const dtag = c => `<span class="tag t-${c}">${esc(DIVISIONS[c]?.short || c)}</span>`;

/* How many have signed up, from Eyes on Score's public registration info (names stay private until the host builds the shooting roster) */
function signupsHtml(cur) {
  const tid = tidOf(cur); if (!tid) return "";
  if (!(tid in lines)) { lines[tid] = "loading"; lineTimes(tid).then(L => { lines[tid] = L; render(); }); }
  const L = lines[tid];
  if (L == "loading") return `<p class="meta">Checking sign-ups on Eyes on Score…</p>`;
  if (!Array.isArray(L) || !L.length) return "";
  const n = L.reduce((t, l) => t + (l.occupancy || 0), 0), cap = L.reduce((t, l) => t + (l.capacity || 0), 0);
  return `<div class="signups"><b>👥 ${n} signed up</b>${cap ? ` <span class="meta">of ${cap} spots</span>` : ""}
    <ul>${L.map(l => `<li>${esc(l.name || clock(l.time))} <span class="meta">${l.occupancy || 0}${l.capacity ? "/" + l.capacity : ""}</span></li>`).join("")}</ul></div>`;
}

function archersView(cur) {
  const R = rosterState(cur); if (R.none) return `<section class="cmcard"><h3>🏹 Archers</h3>${signupsHtml(cur)}${R.none}</section>`;
  const divs = divsOf(cur), L = R.list, inEv = L.filter(a => divs.includes(baseDiv(a.code))), extra = L.filter(a => !divs.includes(baseDiv(a.code)));
  const codes = divs.filter(c => inEv.some(a => a.code == c));
  if (adiv && !codes.includes(adiv)) adiv = "";
  const q = aq.trim().toLowerCase();
  const shown = inEv.filter(a => (!adiv || a.code == adiv) && (!q || a.name.toLowerCase().includes(q) || String(a.bale).toLowerCase() == q)).sort(lineSort);
  const lines = [...new Set(inEv.map(a => a.time).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const done = inEv.filter(a => a.of && a.shot >= a.of).length, started = inEv.filter(a => a.shot > 0).length;
  return `<section class="cmcard"><h3>🏹 Archers</h3><p class="meta">From the Eyes on Score scoreboard${R.at ? `, updated ${esc(when(R.at).toLowerCase())}` : ""}. To add, move or fix an archer, change it in Eyes on Score; it shows here within a minute.</p>
      ${signupsHtml(cur)}
      <div class="cstats"><div><b>${new Set(inEv.map(a => a.k)).size}</b>archers${new Set(inEv.map(a => a.k)).size != inEv.length ? ` · ${inEv.length} entries` : ""}</div><div><b>${codes.length}</b>divisions</div><div><b>${lines.length || "–"}</b>shooting lines</div><div><b>${started ? `${done}/${inEv.length}` : "–"}</b>rounds finished</div></div>
      ${(() => { if (cur.type != "stop" || !SERIES_ROUND) return "";
        const wrong = [...new Set(inEv.filter(a => a.of && a.of != SERIES_ROUND).map(a => a.of))];
        const twice = Object.values(inEv.reduce((m, a) => { const id = a.code + "|" + a.k; (m[id] = m[id] || []).push(a); return m; }, {})).filter(x => x.length > 1).length;
        return (wrong.length ? `<p class="bad">⚠ This tournament is set up for ${wrong.join(" and ")} arrows in Eyes on Score, but every series stop is 12 ends of 5 arrows (${SERIES_ROUND}). Scores from a different round won't count toward the series. Fix the round in Eyes on Score before the shoot.</p>` : "")
          + (twice ? `<p class="meta">${twice} archer${twice == 1 ? " is" : "s are"} shooting this stop more than once. Only their best score here counts toward the series.</p>` : ""); })()}
      ${extra.length ? `<p class="bad">⚠ ${extra.length} archer${extra.length == 1 ? " is" : "s are"} in ${[...new Set(extra.map(a => DIVISIONS[a.code]?.name || a.code))].map(esc).join(", ")}, which ${cur.type == "stop" ? "isn't ticked for this stop" : "this event doesn't have"}, so they don't show on the live page${cur.type == "stop" ? " or count in the series" : ""}.</p>` : ""}
      <div class="row"><input id="aq" class="srch" value="${esc(aq)}" placeholder="Search name or bale" aria-label="Search archers"><button class="btn ghost sm" data-a="rload">↻ Refresh</button></div>
      <div class="dchips2"><button class="${adiv ? "" : "on"}" data-a="adiv" data-k="">All <span>${inEv.length}</span></button>${codes.map(c => `<button class="${adiv == c ? "on" : ""}" data-a="adiv" data-k="${c}">${dtag(c)}<span>${inEv.filter(a => a.code == c).length}</span></button>`).join("")}</div>
      <div class="tblw"><table class="atbl"><thead><tr><th>Archer</th><th>Division</th><th>Line</th><th>Bale</th><th class="n">Arrows</th><th class="n">Score</th></tr></thead><tbody>
      ${shown.map(a => `<tr><td><a href="${ROOT}archers/#${esc(a.k)}" target="_blank" rel="noopener">${esc(a.name)}</a></td><td>${dtag(a.code)}</td><td>${esc(a.time)}</td><td>${esc(a.bale)}</td><td class="n">${a.of ? `${a.shot}/${a.of}` : ""}</td><td class="n">${a.shot ? a.run : ""}</td></tr>`).join("")}</tbody></table></div>
      ${!shown.length ? `<p class="meta">No archers match.</p>` : ""}</section>`;
}

/* ---------- check-in: the shared check-in list, plus this event's check-in helpers ---------- */
const CI = createCheckin({ get: () => ({ fs, db, local: mode == "local" }), esc, toast, errText: e => errText(e), rerender: f => render(f) });
const BC = createBaleCodes({ get: () => ({ fs, db, local: mode == "local" }), esc, toast, errText: e => errText(e), rerender: f => render(f), checkin: CI });
const balesView = cur => BC.view({ key: keyOf(cur), tid: tidOf(cur), divs: divsOf(cur), title: (cur.type == "stop" ? cur.s.name : cur.e.name) || cur.label, canEdit: true });
const LOCAL_STAFF = "rfEventStaffLocal";
const EMAIL_RE = /^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/;
async function saveStaff(key, emails, label) {
  emails = [...new Set(emails.map(x => String(x).trim().toLowerCase()).filter(Boolean))].slice(0, 30);
  const prev = staff[key] || [];
  if (mode == "local") { const S = localGet(LOCAL_STAFF); S[key] = { emails, label }; localSet(LOCAL_STAFF, S); staff[key] = emails; return; }
  await fs.setDoc(fs.doc(db, "eventStaff", key), { emails, label: String(label || "").slice(0, 80), at: Date.now() });
  /* Each helper's own list of events, so the check-in page can find theirs */
  for (const em of emails.filter(e => !prev.includes(e))) await fs.setDoc(fs.doc(db, "staffBy", em), { keys: fs.arrayUnion(key), at: Date.now() }, { merge: true });
  for (const em of prev.filter(e => !emails.includes(e))) await fs.setDoc(fs.doc(db, "staffBy", em), { keys: fs.arrayRemove(key), at: Date.now() }, { merge: true });
}
function checkinView(cur) {
  const key = keyOf(cur), H = staff[key] || [], link = ROOT + "checkin/";
  const R0 = rosterState(cur), list = `<section class="cmcard">${CI.view({ key, tid: tidOf(cur), divs: divsOf(cur), intro: "Private: only Ring Leaders and this event's Ring Crew can see this. ",
    noTid: rosterState(cur).none, deniedHtml: `<p class="bad">The database won't open check-in yet. Publish the new check-in rules (eventCheckin and eventStaff) in the Firebase console, then refresh.</p>` })}${R0.list ? "" : signupsHtml(cur)}</section>`;
  return list;
}
function helpersView(cur) {
  const key = keyOf(cur), H = staff[key] || [], link = ROOT + "checkin/";
  return `<section class="cmcard"><h3>👥 Ring Crew</h3><p class="meta">Let the host or volunteers help run <b>this event only</b>: check archers in (including who owes money and who paid), see the bales and their scoring codes, print scorecards, and post updates. They can't change anything else. Add their email, then send them the link. They sign in with Google using that email.</p>
    <div class="row"><input id="stemail" class="srch" type="email" placeholder="helper@gmail.com" aria-label="Ring Crew email"><button class="btn sm" data-a="staffadd">+ Add to Ring Crew</button>
      <span style="flex:1"></span><button class="btn ghost sm" data-a="copy" data-k="${esc(link)}">Copy Ring Crew link</button></div>
    ${msg.staff ? `<p class="${msg.staff.bad ? "bad" : "ok"}">${esc(msg.staff.t)}</p>` : ""}
    ${H.length ? `<ul class="ups">${H.map(e => `<li><div><p>${esc(e)}</p></div>${arm == "st:" + e ? `<button class="btn ghost sm" data-a="disarm">Keep</button>` : ""}<button class="btn ${arm == "st:" + e ? "danger" : "ghost"} sm" data-a="staffrm" data-k="${esc(e)}">${arm == "st:" + e ? "Yes, remove" : "Remove"}</button></li>`).join("")}</ul>` : `<p class="meta">No Ring Crew yet. Ring Leaders can always use check-in.</p>`}</section>`;
}

/* ---------- Fantasy tab ---------- */
const FZ = createFantasyAdmin({ get: () => ({ fs, db, local: mode == "local" }), esc, toast, errText: e => errText(e), rerender: f => render(f), root: ROOT });
const fzEv = cur => ({ lid: cur.e.id, name: cur.e.name || "", kind: cur.e.kind || "ringer", date: cur.e.start || "", end: cur.e.end || cur.e.start || "", divs: divsOf(cur), tid: cur.e.tid || "", showBales: cur.e.showBales === true, status: cur.e.status || "upcoming" });
function fantasyView(cur) {
  const tid = cur.e.tid; if (tid && !(tid in lines)) { lines[tid] = "loading"; lineTimes(tid).then(L => { lines[tid] = L; render(); }); }
  const L = tid && Array.isArray(lines[tid]) ? lines[tid] : null;
  return FZ.view(fzEv(cur), L && L[0] ? { date: L[0].date, time: L[0].time } : null);
}

/* 🖨 Scorecards: custom cards from the Eyes on Score scorecard PDF (js/scorecards.js) */
function cardsView(cur) {
  const x = cur.type == "stop" ? cur.s : cur.e;
  return scorecardsView({ key: keyOf(cur), tid: tidOf(cur), title: x.name || cur.label,
    date: cur.type == "stop" ? fmtDate(x.date) : fmtRange(x.start, x.end),
    kicker: cur.type == "stop" ? "THE RINGER SERIES" : (EVENT_KINDS[x.kind] || EVENT_KINDS.ringer).label.toUpperCase() });
}
initScorecards(force => render(force));

/* The 2026 Texas Ringer: finished, on the old Eyes on Score server. Read-only: results, standings,
   prizes (winners' emails show on the Prizes page to a signed-in Ring Leader) and every player's email. */
const L26 = { teams: null, err: "", busy: false };
async function loadLegacy() {
  if (L26.busy || L26.teams) return; L26.busy = true;
  try {
    const [T, C] = await Promise.all([fs.getDocs(fs.collection(db, "teams")), fs.getDocs(fs.collection(db, "contacts")).catch(() => null)]);
    const em = {}; if (C) C.docs.forEach(d => { const x = d.data() || {}; em[d.id] = x.email || ""; });
    L26.teams = T.docs.map(d => { const x = d.data() || {}; return { team: x.name || "Unnamed team", owner: x.owner || "", email: em[d.id] || "" }; })
      .filter(t => t.team != "Unnamed team" || t.owner).sort((a, b) => a.team.localeCompare(b.team));
  } catch (e) { L26.err = "Couldn't load the 2026 teams."; }
  L26.busy = false; render();
}
function legacyView() {
  if (mode == "fb") loadLegacy();
  const F = `${ROOT}fantasy/?league=ringer-2026`, T = L26.teams, emails = T ? [...new Set(T.map(t => t.email).filter(Boolean))] : [];
  return `<section class="cmcard"><h3>${esc(LEGACY.name)}</h3>
    <p>Finished Dec 4–6, 2026. This event is an archive: results, fantasy standings and prizes are final and stay as they are.</p>
    <div class="row"><a class="btn" href="${ROOT}ringer/">Results and brackets</a><a class="btn ghost" href="${F}#standings">Fantasy standings</a><a class="btn ghost" href="${F}#awards">Prizes and winners' emails</a></div>
    <p class="meta">The winners' emails show on the Prizes page while you're signed in as a Ring Leader.</p>
    <h4 style="margin:18px 0 4px">Fantasy players${T ? ` <span class="meta">${T.length}</span>` : ""}</h4>
    ${mode != "fb" ? `<p class="meta">Player emails show here when you're signed in.</p>` : L26.err ? `<p class="bad">${esc(L26.err)}</p>` : !T ? `<p class="meta">Loading…</p>` : `
      ${emails.length ? `<div class="row"><button class="btn ghost" data-a="copy" data-k="${esc(emails.join(", "))}">Copy all ${emails.length} emails</button></div>` : ""}
      <table class="sctab" style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr><th style="text-align:left">Team</th><th style="text-align:left">Player</th><th style="text-align:left">Email</th></tr></thead>
      <tbody>${T.map(t => `<tr><td>${esc(t.team)}</td><td>${esc(t.owner)}</td><td>${t.email ? esc(t.email) : `<span class="meta">—</span>`}</td></tr>`).join("")}</tbody></table>`}
  </section>`;
}

function soonView(what) {
  const T = { info: ["📅 Event info", "Schedule (shooting times from Eyes on Score plus your own items), payouts if the event has any, and sponsors."],
    archers: ["🏹 Archers", "The archer list and results from Eyes on Score, with hand-entry tools as a backup."],
    checkin: ["✅ Check-in", "Check archers in and track who still owes money, for this event only."],
    fantasy: ["🎯 Fantasy", "Teams, player emails, fantasy prizes, lineup lock and scoring for this event's fantasy game."] }[what];
  return `<section class="cmcard"><h3>${T[0]}</h3><p>${T[1]}</p><p class="meta">Coming soon.</p></section>`;
}

function eventsView() {
  if (form) return eventForm();
  if (mode == "fb" && !evLoaded && /^e:/.test(pick)) return `<p class="meta">Loading tournaments…</p>`;
  const cur = current();
  if (!cur) return SF.view() + pickerView(null) + `<p class="meta">Add your first tournament.</p>`;
  if (tab == "all") return SF.view() + pickerView(cur);
  let body;
  if (cur.type == "legacy") body = legacyView();
  else {
    const x = cur.type == "stop" ? cur.s : cur.e;
    const tabs = [...EVT_BEFORE(cur), ...EVT_DAY];
    if (!tabs.some(t => t[0] == tab)) tab = "info";
    const head = `<div class="evh"><div><div class="k">${cur.type == "stop" ? "RINGER SERIES STOP" : esc((EVENT_KINDS[x.kind] || EVENT_KINDS.ringer).label.toUpperCase())}</div><h2>${esc(cur.label)}</h2>
      <div class="meta">${esc(cur.type == "stop" ? [fmtDate(x.date), x.club, [x.city, x.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") : [fmtRange(x.start, x.end), x.venue, [x.city, x.state].filter(Boolean).join(", ")].filter(Boolean).join(" · "))}</div></div>
      ${cur.type == "event" ? `<button class="btn ghost" data-a="editevent">⚙️ Details</button>` : `<button class="btn ghost" data-a="stabgo" data-k="stops">⚙️ Stop details</button>`}</div>`;
    body = head + (tab == "helpers" ? helpersView(cur) : tab == "day" ? dayView(cur) : tab == "info" ? infoView(cur) : tab == "archers" ? archersView(cur) : tab == "checkin" ? checkinView(cur) : tab == "bales" ? balesView(cur) : tab == "fantasy" ? fantasyView(cur) : tab == "cards" ? cardsView(cur) : tab == "host" ? HA.stopView(cur.s) : soonView(tab));
  }
  return `<div class="evbody">${body}</div>`;
}

function rulesNote() {
  return msg.load == "rules" ? `<p class="bad">The database won't show tournaments yet. Publish the new Ring Leader rules (events and updates) in the Firebase console, then refresh.</p>` : "";
}

let pending = false;
function seriesTabs() {
  try { SA().ensure(); } catch {}   /* keeps the series data loaded on every tab (and fills in archer codes) */
  const n = HA.newRequests();
  const bar = `<div class="cmtabs" role="tablist">${STABS.map(([k, l]) => `<button role="tab" class="${stab == k ? "on" : ""}" aria-selected="${stab == k}" data-a="stab" data-k="${k}">${l}${k == "requests" && n ? ` · ${n}` : ""}${k == "accounts" && ME.newCount() ? ` · ${ME.newCount()}` : ""}</button>`).join("")}</div>`;
  const body = stab == "requests" ? HA.requestsView() : stab == "agreements" ? HA.seriesView(stops) : stab == "photos" ? PA.view() : stab == "accounts" ? ME.view() : `<section class="cmcard">${SA().view()}</section>${TA.view()}${MA.view()}`;
  return bar + (body || `<section class="cmcard"><p class="meta">This needs the live database, so it doesn't work in practice mode.</p></section>`);
}
function render(force) {
  const el = $("#cm"); if (!el) return;
  const a = document.activeElement;
  if (!force && a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { pending = true; return; }
  pending = false;
  if (mode == "loading") { el.innerHTML = `<p class="meta">Loading…</p>`; return; }
  if (!isAdmin) { el.innerHTML = signInView(); return; }
  const body = section == "series" ? seriesTabs() : section == "rules" ? RU.viewAll() : section == "contact" ? CT.view() : section == "clubs" ? CL.view() : section == "fantasysw" ? (SF.view() || `<section class="cmcard"><p class="meta">The Ringer Fantasy switch needs the live database, so it doesn't work in practice mode.</p></section>`) : section == "admins" && isOwner ? `<section class="cmcard">${CA().view()}</section>` : eventsView();
  /* Keep the cursor in a search box that's being typed in */
  const keep = a && a.id && el.contains(a) && /^(aq|cq|stemail|clq)$/.test(a.id) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
  el.innerHTML = topNav() + `<div class="cmlay">${sideNav(current())}<div class="cmmain">${rulesNote()}${body}</div></div>`;
  if (keep) { const n = document.getElementById(keep.id); if (n) { n.focus(); try { n.setSelectionRange(keep.s, keep.e); } catch {} } }
}
/* Archers and check-in: refresh from Eyes on Score every minute while open */
setInterval(() => { if (section == "events" && (tab == "archers" || tab == "checkin" || tab == "bales") && document.visibilityState == "visible") render(); }, 60e3);

document.addEventListener("focusout", () => setTimeout(() => { if (pending) render(); }, 0));

/* ---------- actions ---------- */
function slugFor(kind, start) {
  const base = kind + "-" + (String(start || "").slice(0, 4) || new Date().getFullYear());
  let id = base, n = 2; while (events.some(e => e.id == id) && (!form || form.id != id)) id = base + "-" + n++;
  return id;
}
async function eosFind() {
  readForm(); const q = String(form.tname || "").trim();
  if (!q) { found = { q, list: [], err: "Type part of the tournament name first." }; render(true); return; }
  found = { q, list: [], busy: true }; render(true);
  try { found = { q, list: await searchTournaments(q) }; } catch (e) { found = { q, list: [], err: ((e && e.message) || "Search failed") + "." }; }
  render(true);
}
async function save() {
  readForm(); const d = form;
  if (d.tid && d.tlinked) d.tname = d.tlinked;
  if (!String(d.name || "").trim()) { msg.form = "Give the tournament a name."; render(true); return; }
  if (!d.start) { msg.form = "Pick the first day."; render(true); return; }
  if (d.end && d.end < d.start) { msg.form = "The last day is before the first day."; render(true); return; }
  if (d.state && !/^[A-Za-z]{2}$/.test(d.state.trim())) { msg.form = "Use the 2-letter state code, like TX."; render(true); return; }
  let reg = String(d.regUrl || "").trim();
  if (reg) { if (!/^https?:\/\//i.test(reg)) reg = "https://" + reg; try { const u = new URL(reg); if (!u.hostname.includes(".")) throw 0; reg = u.href; } catch { msg.form = "The registration link doesn't look like a web address."; render(true); return; } }
  const id = d.id || slugFor(d.kind, d.start);
  const data = { name: d.name.trim().slice(0, 80), kind: EVENT_KINDS[d.kind] ? d.kind : "ringer", start: d.start, end: d.end || d.start, status: STATUS[d.status] ? d.status : "upcoming",
    venue: String(d.venue || "").trim().slice(0, 80), city: String(d.city || "").trim().slice(0, 60), state: String(d.state || "").trim().toUpperCase(),
    provider: "eos2", tid: String(d.tid || "").trim(), tname: String(d.tname || "").trim().slice(0, 120), regUrl: reg, fantasy: !!d.fantasy, at: Date.now() };
  busy.save = true; msg.form = ""; render(true);
  try { await saveEvent(id, data); if (data.fantasy) FZ.syncEvent(id, { lid: id, name: data.name, kind: data.kind, date: data.start, end: data.end, divs: (EVENT_KINDS[data.kind] || EVENT_KINDS.ringer).divs, tid: data.tid }).catch(() => {});
    toast(d.id ? "Saved" : "Tournament added"); form = null; found = null; pick = "e:" + id; section = "events"; remember(); }
  catch (e) { msg.form = errText(e); }
  busy.save = false; render(true);
}

document.addEventListener("input", e => {
  HA.onInput(e); PA.onEvent(e); ME.onEvent(e); RU.onEvent(e); CT.onEvent(e); CL.onEvent(e);
  if (e.target.id == "aq") { aq = e.target.value; clearTimeout(act.aqT); act.aqT = setTimeout(() => render(true), 250); return; }
  if (e.target.id == "uptext") { upDraft = e.target.value; const c = $("#upcount"); if (c) c.textContent = `${upDraft.length}/${UPDATE_LEN}`; }
  else if (form && e.target.closest && e.target.closest("#evform")) readForm();
  else if (infoDraft && e.target.dataset && e.target.dataset.i && e.target.closest("#infoform")) { setPath(infoDraft, e.target.dataset.i, e.target.type == "checkbox" ? e.target.checked : e.target.value); msg.info = null; }
});
document.addEventListener("change", e => {
  if (e.target.id == "evpick" && e.target.value) { act("pick", { dataset: { k: e.target.value } }); return; }
  HA.onInput(e); PA.onEvent(e); ME.onEvent(e); RU.onEvent(e); CT.onEvent(e); CL.onEvent(e);
  if (form && e.target.closest && e.target.closest("#evform")) readForm();
  if (infoDraft && e.target.dataset && e.target.dataset.i && e.target.closest("#infoform")) {
    setPath(infoDraft, e.target.dataset.i, e.target.type == "checkbox" ? e.target.checked : e.target.value);
    if (e.target.type == "checkbox" || e.target.tagName == "SELECT") { if (e.target.dataset.i == "pay.places") infoDraft.pay.places = +e.target.value; render(true); }
  }
});
document.addEventListener("keydown", e => {
  if (e.key == "Enter" && form && e.target.name == "tname" && e.target.closest("#evform")) { e.preventDefault(); e.target.blur(); eosFind(); }
  if (e.key == "Enter" && (e.target.id == "siem" || e.target.id == "sipw")) { e.preventDefault(); e.target.blur(); act("emailin"); }
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]");
  /* A menu link opened with Cmd/Ctrl/Shift or the middle button: let the browser open it in a new tab */
  if (b && b.tagName == "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.button == 1)) return;
  if (b && b.closest("#cm")) { e.preventDefault(); act(b.dataset.a, b); return; }
  const z = e.target.closest("[data-fz]");
  if (z && z.closest("#cm")) { e.preventDefault(); const cur = current(); if (cur && cur.type == "event") FZ.act(z.dataset.fz, z, fzEv(cur)); return; }
  /* Ringer Series and Ring Leaders sections reuse the old screen's modules, which use data-act */
  const o = e.target.closest("[data-act]");
  if (o && o.closest("#cm")) { const a = o.dataset.act;
    if (section == "series" && a.startsWith("sr") && SA().act(a, o)) e.preventDefault();
    else if (section == "admins" && isOwner && a.startsWith("cmadm") && CA().act(a, o)) e.preventDefault(); }
});

async function act(a, b) {
  const k = b && b.dataset.k, cur = current();
  if (a == "google") { authErr = ""; const gp = new fa.GoogleAuthProvider(); gp.setCustomParameters({ prompt: "select_account" }); try { await fa.signInWithPopup(auth, gp); } catch (x) { if (!/popup-closed|cancelled-popup/.test(x && x.code || "")) { authErr = "Sign-in didn't work: " + ((x && x.code) || x); render(true); } } return; }
  if (a == "emailin") { authErr = ""; try { await fa.signInWithEmailAndPassword(auth, $("#siem").value.trim(), $("#sipw").value); } catch (x) { authErr = "That email and password didn't work."; render(true); } return; }
  if (a == "signout") { await fa.signOut(auth); return; }
  if (a.startsWith("ha") && await HA.act(a, b, cur && cur.type == "stop" ? cur.s : null)) return;
  if (a.startsWith("ph") && await PA.act(a, b)) return;
  if (a.startsWith("tg") && await TA.act(a)) return;
  if (a.startsWith("ml") && await MA.act(a)) return;
  if (a.startsWith("sf") && await SF.act(a)) return;
  if (a.startsWith("me") && await ME.act(a, b)) return;
  if (a.startsWith("ru") && await RU.act(a, b)) return;
  if (a.startsWith("ct") && await CT.act(a, b)) return;
  if (a.startsWith("cl") && await CL.act(a, b)) return;
  if (a == "hostopen") { pick = "s:" + k; section = "events"; tab = "host"; arm = null; msg = {}; HA.reset(); remember(); render(true); scrollTo(0, 0); return; }
  if (a == "stab" || a == "stabgo") { section = "series"; stab = k; arm = null; remember(); render(true); if (a == "stabgo") scrollTo(0, 0); return; }
  if (a == "section") { section = k; form = null; remember(); render(true); scrollTo(0, 0); return; }
  if (a == "pick") { HA.reset(); pick = k; section = "events"; form = null; if (tab == "all" || tab == "archive") tab = "info"; arm = null; msg = {}; upDraft = ""; infoDraft = null; remember(); render(true); return; }
  if (a == "tab") { tab = k; arm = null; HA.reset(); render(true); return; }
  if (a == "nav") { const s2 = b.dataset.s; form = null; arm = null; HA.reset(); if (s2 == "events") { section = "events"; tab = k; } else if (s2 == "series") { section = "series"; stab = k; } else section = s2; remember(); render(true); scrollTo(0, 0); return; }
  if (a == "newevent") { section = "events"; form = { kind: "ringer", status: "upcoming", fantasy: false }; found = null; msg.form = ""; arm = null; render(true); scrollTo(0, 0); return; }
  if (a == "editevent" && cur && cur.type == "event") { form = { ...cur.e, tlinked: cur.e.tid ? cur.e.tname : "" }; found = null; msg.form = ""; arm = null; render(true); scrollTo(0, 0); return; }
  if (a == "cancelform") { form = null; found = null; arm = null; render(true); return; }
  if (a == "saveevent") { save(); return; }
  if (a == "delevent") { if (arm != "del") { arm = "del"; render(true); return; } try { await deleteEvent(form.id); toast("Tournament deleted"); form = null; pick = ""; remember(); } catch (e) { msg.form = errText(e); } arm = null; render(true); return; }
  if (a == "disarm") { arm = null; render(true); return; }
  if (a == "eosfind") { eosFind(); return; }
  if (a == "eosunlink") { readForm(); form.tid = ""; form.tlinked = ""; found = null; render(true); return; }
  if (a == "eospick") {
    readForm(); const tid = b.dataset.tid, tname = b.dataset.tname, prevAuto = form.tid && form.regUrl == eos2RegisterUrl(form.tid);
    form.tid = tid; form.tname = tname; form.tlinked = tname;
    if (!form.start && b.dataset.date) form.start = b.dataset.date;
    if (!String(form.name || "").trim()) form.name = tname;
    if (!String(form.regUrl || "").trim() || prevAuto) form.regUrl = eos2RegisterUrl(tid);
    found = null; render(true); return;
  }
  if (a == "status" && cur) {
    busy.status = true; msg.status = ""; render(true);
    try {
      if (cur.type == "stop") {
        const was = cur.s.status; await setStopStatus(cur.s.id, k); toast("Status: " + STATUS[k]);
        /* Final saves the stop's scores to the series standings and locks them */
        if (k == "final" && was != "final" && cur.s.tid) { const ok = await SA().finalize({ ...cur.s, status: "final" }); toast(ok ? "Scores saved to the series and locked" : "Status is Final, but the scores couldn't be saved. Use Save scores again on the Ringer Series tab."); }
      } else { await saveEvent(cur.e.id, { status: k, at: Date.now() }); if (cur.e.fantasy) FZ.syncEvent(cur.e.id, { ...fzEv(cur), status: k }).catch(() => {}); toast("Status: " + STATUS[k]); }
    }
    catch (e) { msg.status = errText(e); }
    busy.status = false; render(true); return;
  }
  if (a == "bales" && cur && cur.type != "legacy") {
    const v = k == "1"; busy.bales = true; msg.bales = ""; render(true);
    try {
      if (cur.type == "stop") await setStopFields(cur.s.id, { showBales: v });
      else { await saveEvent(cur.e.id, { showBales: v, at: Date.now() }); if (cur.e.fantasy) FZ.syncEvent(cur.e.id, { ...fzEv(cur), showBales: v, status: cur.e.status }).catch(() => {}); }
      toast(v ? "Bale assignments are now showing" : "Bale assignments are hidden");
    } catch (e) { msg.bales = errText(e); }
    busy.bales = false; render(true); return;
  }
  if (a == "post" && cur) {
    const t = $("#uptext"), text = String((t && t.value) || upDraft).trim().slice(0, UPDATE_LEN);
    if (!text) { msg.post = "Type the update first."; render(true); return; }
    const key = cur.type == "stop" ? updateKey("stop", cur.s.id) : updateKey("event", cur.e.id);
    busy.post = true; msg.post = ""; render(true);
    try { const now = Date.now(); await saveUpdates(key, [{ id: String(now), text, at: now }, ...(updates[key] || [])]); upDraft = ""; toast("Update posted"); }
    catch (e) { msg.post = errText(e); }
    busy.post = false; render(true); return;
  }
  if (a == "delup" && cur) {
    if (arm != "up:" + k) { arm = "up:" + k; render(true); return; }
    const key = cur.type == "stop" ? updateKey("stop", cur.s.id) : updateKey("event", cur.e.id);
    try { await saveUpdates(key, (updates[key] || []).filter(u => u.id != k)); toast("Update deleted"); } catch (e) { msg.post = errText(e); }
    arm = null; render(true); return;
  }
  if (a == "iadd" && infoDraft) { infoDraft[k].push(k == "items" ? { id: String(Date.now()), date: "", time: "", what: "" } : { n: "", url: "" }); render(true);
    const L = document.querySelectorAll(`#infoform [data-i^="${k}."]`); if (L.length) (k == "items" ? L[L.length - 2] : L[L.length - 2] || L[L.length - 1]).focus(); return; }
  if (a == "irm" && infoDraft) { const [arr, i] = k.split("."); infoDraft[arr].splice(+i, 1); render(true); return; }
  if (a == "saveinfo" && cur && infoDraft) {
    const bad = infoDraft.sponsors.find(sp => sp.url && !/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(sp.url.trim()));
    if (bad) { msg.info = { t: `The website for “${bad.n || "a sponsor"}” should start with https://`, bad: 1 }; render(true); return; }
    busy.info = true; msg.info = null; render(true);
    try { await saveInfo(keyOf(cur), infoDraft); infoDraft = JSON.parse(JSON.stringify(infos[keyOf(cur)] || cleanInfo(infoDraft))); msg.info = { t: "Saved. It's on the event's page now." }; toast("Event info saved"); }
    catch (e) { msg.info = { t: errText(e), bad: 1 }; }
    busy.info = false; render(true); return;
  }
  if (a == "rload" && cur) { delete lines[tidOf(cur)]; loadRoster(tidOf(cur), true); toast("Refreshing from Eyes on Score"); return; }
  if (a == "adiv") { adiv = k; render(true); return; }
  if (a == "staffadd" && cur) {
    const em = String(($("#stemail") || {}).value || "").trim().toLowerCase(), key = keyOf(cur);
    if (!EMAIL_RE.test(em)) { msg.staff = { t: "That email doesn't look right.", bad: 1 }; render(true); return; }
    if ((staff[key] || []).includes(em)) { msg.staff = { t: `${em} is already on the Ring Crew.`, bad: 1 }; render(true); return; }
    try { await saveStaff(key, [...(staff[key] || []), em], cur.label); msg.staff = { t: `Added ${em}. Send them the Ring Crew link.` }; } catch (e) { msg.staff = { t: errText(e), bad: 1 }; }
    render(true); return;
  }
  if (a == "staffrm" && cur) {
    if (arm != "st:" + k) { arm = "st:" + k; render(true); return; }
    const key = keyOf(cur);
    try { await saveStaff(key, (staff[key] || []).filter(e => e != k), cur.label); msg.staff = { t: `Removed ${k}.` }; } catch (e) { msg.staff = { t: errText(e), bad: 1 }; }
    arm = null; render(true); return;
  }
  if (a == "copy") { try { await navigator.clipboard.writeText(k); toast("Link copied"); } catch { prompt("Copy this link:", k); } return; }
}

/* Links like /commish/#e:ringer-2027/fantasy open that event's tab */
{ const m = /^#go\/(\w+)$/.exec(location.hash); if (m) { if (m[1] == "all") { section = "events"; tab = "all"; } else if (["rules", "contact", "clubs", "admins", "events", "fantasysw"].includes(m[1])) section = m[1]; remember(); history.replaceState(null, "", location.pathname); } }
if (location.hash == "#legacy") { pick = "legacy"; section = "events"; history.replaceState(null, "", location.pathname); }
{ const m = /^#series(?:\/(\w+))?$/.exec(location.hash); if (m) { section = "series"; if (STABS.some(t => t[0] == m[1])) stab = m[1]; remember(); history.replaceState(null, "", location.pathname); } }
{ const m = /^#(e|s):([^/]+)(?:\/(\w+))?$/.exec(decodeURIComponent(location.hash)); if (m) { pick = m[1] + ":" + m[2]; section = "events"; if (m[3]) tab = m[3]; remember(); history.replaceState(null, "", location.pathname); } }
addEventListener("storage", e => { if (mode == "local" && e.key && /^rf(Events|Updates|Series)Local$/.test(e.key)) { loadLocal(); render(); } });
start();

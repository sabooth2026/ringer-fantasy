/* =====================================================================
   texasringer.live/checkin/: the page for event helpers.
   A helper signs in with Google using the email a Ring Leader added on the
   event's Check-in tab, and sees only those events. For each one they can
   check archers in, see bales, print scorecards and post updates.
   Ring Leaders see every event here too.
   ===================================================================== */
import { SERIES, divisionCSS } from "./events.js";
import { EVENT_KINDS, LOCAL_EVENTS, LOCAL_UPDATES, MAX_UPDATES, UPDATE_LEN, cleanUpdates, when, linkify, localGet } from "./event-registry.js";
import { LOCAL_INFO, cleanInfo, lineTimes, scheduleHtml } from "./event-info.js";
import { createCheckin } from "./checkin-core.js";
import { createBaleCodes } from "./bale-codes.js";
import { scorecardsView, initScorecards } from "./scorecards.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const CFG = window.RINGER_CONFIG || {}, FC = CFG.firebaseConfig || {};
const CONFIG_EMAILS = (Array.isArray(CFG.commissionerEmails) ? CFG.commissionerEmails : []).map(x => String(x).trim().toLowerCase()).filter(Boolean);
const OWNER = String(CFG.ownerEmail || CONFIG_EMAILS[0] || "").trim().toLowerCase();
const SID = Object.keys(SERIES)[0];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmtDate = d => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "Date TBD"; };
try { const st = document.createElement("style"); st.textContent = divisionCSS(); document.head.appendChild(st); } catch {}

let fs = null, fa = null, db = null, auth = null, mode = "loading";
let user = null, isCommish = false, keys = null, events = [], stops = [], checking = false, authErr = "";
let updates = {}, infos = {}, lines = {}, ptab = "checkin", upDraft = "", item = { date: "", time: "", what: "" }, busy = {}, msg = {}, arm = null;
/* The helper's menu: event-day pages only (the schedule is set by Ring Leaders) */
const PT = [["checkin", "Check-in"], ["bales", "Bales"], ["cards", "Scorecards"], ["updates", "Post updates"]];
let pick = (() => { try { return localStorage.getItem("rfCheckinPick") || "" } catch { return "" } })();
/* A menu link opened in a new tab: #<event key>/<tab> */
{ const m = /^#([^/]+)\/(\w+)$/.exec(location.hash); if (m) { pick = decodeURIComponent(m[1]); if (PT.some(t => t[0] == m[2])) ptab = m[2]; history.replaceState(null, "", location.pathname); } }

function toast(m) { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
const errText = e => e && e.code == "permission-denied" ? "You don't have access to change this event's check-in. Ask a Ring Leader to add your email to the Ring Crew." : "Couldn't save: " + ((e && e.message) || e);
const CI = createCheckin({ get: () => ({ fs, db, local: mode == "local" }), esc, toast, errText, rerender: f => render(f) });
const BC = createBaleCodes({ get: () => ({ fs, db, local: mode == "local" }), esc, toast, errText, rerender: f => render(f), checkin: CI });

/* Events this person can check in for */
function mine() {
  const all = [
    ...events.map(e => ({ key: "e-" + e.id, label: e.name || (EVENT_KINDS[e.kind] || EVENT_KINDS.ringer).label, date: e.start, end: e.end || e.start, status: e.status || "upcoming", tid: e.tid || "", divs: (EVENT_KINDS[e.kind] || EVENT_KINDS.ringer).divs, kind: "Tournament" })),
    ...stops.map(s => ({ key: "s-" + s.id, label: s.name || "Ringer Series stop", date: s.date, end: s.date, status: s.status || "upcoming", tid: s.provider == "eos2" ? s.tid || "" : "", divs: s.divs || [], kind: "Ringer Series stop" })),
  ];
  const L = isCommish || mode == "local" ? all : all.filter(x => (keys || []).includes(x.key));
  const rank = { live: 0, upcoming: 1, final: 2 };
  return L.sort((a, b) => rank[a.status] - rank[b.status] || (a.status == "final" ? String(b.date).localeCompare(String(a.date)) : String(a.date).localeCompare(String(b.date))));
}

async function start() {
  if (!FC.apiKey || /PASTE/.test(FC.apiKey)) {
    mode = "local"; isCommish = true;
    events = Object.entries(localGet(LOCAL_EVENTS)).map(([id, v]) => ({ id, ...v })); stops = (localGet("rfSeriesLocal").stops) || [];
    Object.entries(localGet(LOCAL_UPDATES)).forEach(([k, v]) => updates[k] = cleanUpdates(v));
    Object.entries(localGet(LOCAL_INFO)).forEach(([k, v]) => infos[k] = cleanInfo(v));
    render(true); return;
  }
  try {
    const app = await import(SDK + "firebase-app.js");
    [fs, fa] = await Promise.all([import(SDK + "firebase-firestore.js"), import(SDK + "firebase-auth.js")]);
    const a = app.initializeApp(FC); db = fs.getFirestore(a); auth = fa.getAuth(a); mode = "fb";
    fs.onSnapshot(fs.collection(db, "events"), s => { events = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {});
    fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => { stops = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {});
    fs.onSnapshot(fs.collection(db, "updates"), s => { updates = {}; s.docs.forEach(d => updates[d.id] = cleanUpdates(d.data())); render(); }, () => {});
    fs.onSnapshot(fs.collection(db, "eventInfo"), s => { infos = {}; s.docs.forEach(d => infos[d.id] = cleanInfo(d.data())); render(); }, () => {});
    fa.onAuthStateChanged(auth, u => { user = u; access(); });
  } catch (e) { mode = "error"; authErr = (e && e.message) || "Couldn't load"; render(true); }
}
let keySub = null;
async function access() {
  if (keySub) { try { keySub() } catch {} keySub = null; }
  keys = null; isCommish = false;
  const em = user && user.emailVerified && user.email ? user.email.toLowerCase() : "";
  if (!em) { render(true); return; }
  checking = true; render(true);
  isCommish = em == OWNER || CONFIG_EMAILS.includes(em);
  if (!isCommish) { try { isCommish = (await fs.getDoc(fs.doc(db, "commissioners", em))).exists(); } catch {} }
  keySub = fs.onSnapshot(fs.doc(db, "staffBy", em), d => { keys = (d.exists() && d.data().keys) || []; checking = false; render(); }, () => { keys = []; checking = false; render(); });
  if (isCommish) checking = false;
  render(true);
}

let pending = false;
/* 🖨 Scorecards: the same tool as the Ring Leaders page (js/scorecards.js) */
initScorecards(force => render(force));

function render(force) {
  const el = $("#ck"); if (!el) return;
  const a = document.activeElement;
  if (!force && a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { pending = true; return; }
  pending = false;
  const keep = a && a.id == "cq" && el.contains(a) ? { s: a.selectionStart, e: a.selectionEnd } : null;
  el.innerHTML = view();
  if (keep) { const n = $("#cq"); if (n) { n.focus(); try { n.setSelectionRange(keep.s, keep.e); } catch {} } }
}
document.addEventListener("input", e => {
  if (e.target.id == "uptext") { upDraft = e.target.value; const c = $("#upcount"); if (c) c.textContent = `${upDraft.length}/${UPDATE_LEN}`; }
  if (e.target.id == "ittime") item.time = e.target.value; if (e.target.id == "itwhat") item.what = e.target.value;
});
document.addEventListener("change", e => { if (e.target.id == "itday") item.date = e.target.value; });
document.addEventListener("change", e => { if (e.target.id == "ckpick" && e.target.value) { pick = e.target.value; arm = null; msg = {}; try { localStorage.setItem("rfCheckinPick", pick); } catch {} render(true); } });
document.addEventListener("keydown", e => { if (e.key == "Enter" && (e.target.id == "ittime" || e.target.id == "itwhat")) { e.preventDefault(); e.target.blur(); const b = document.querySelector('[data-a="additem"]'); if (b) b.click(); } });
document.addEventListener("focusout", () => setTimeout(() => { if (pending) render(); }, 0));
setInterval(() => { if (document.visibilityState == "visible") render(); }, 60e3);

function view() {
  if (mode == "loading") return `<p class="meta">Loading…</p>`;
  if (mode == "error") return `<div class="cmcard narrow"><p class="bad">The page couldn't load: ${esc(authErr)}. Check your connection and refresh.</p></div>`;
  if (mode == "fb" && !user) return `<div class="cmcard narrow"><h2>Check-in</h2><p>Sign in with Google using the email the event organizer added you with.</p><div class="row"><button class="btn" data-a="google">Sign in with Google</button></div>${authErr ? `<p class="bad">${esc(authErr)}</p>` : ""}</div>`;
  if (mode == "fb" && !user.emailVerified) return `<div class="cmcard narrow"><p>Your email (${esc(user.email || "")}) isn't verified yet. Sign in with Google instead.</p><div class="row"><button class="btn ghost" data-a="signout">Sign out</button></div></div>`;
  if (checking && keys == null && !isCommish) return `<div class="cmcard narrow"><p class="meta">Finding your events…</p></div>`;
  const L = mine();
  const who = mode == "local" ? "Practice mode: saved in this browser only" : `${esc(user.email)} · <button class="lnk" data-a="signout">Sign out</button>`;
  if (!L.length) return `<div class="cmcard narrow"><h2>No events yet</h2><p>You're signed in as <b>${esc(user ? user.email : "")}</b>, but you haven't been added to the Ring Crew for any event.</p><p class="meta">Ask the event organizer to add this email on the event's Check-in tab, then refresh this page.</p><div class="row"><button class="btn ghost" data-a="signout">Sign out</button></div></div>`;
  const cur = L.find(x => x.key == pick) || L[0];
  const pills = { live: "Live", upcoming: "Upcoming", final: "Final" };
  const opt = x => `<option value="${esc(x.key)}"${x.key == cur.key ? " selected" : ""}>${esc(x.label)} · ${esc(fmtDate(x.date))}</option>`;
  if (!PT.some(t => t[0] == ptab)) ptab = "checkin";
  const nav = `<nav class="cmnav" aria-label="Ring Crew menu"><div class="mg"><label for="ckpick" class="mh">${L.length > 1 ? "Your events" : "Your event"}</label><select id="ckpick">${L.map(opt).join("")}</select></div>
    <div class="mg day"><div class="mh"><span>Event day</span></div>${PT.map(([k, l]) => `<a class="mi${ptab == k ? " on" : ""}" href="#${encodeURIComponent(cur.key)}/${k}" data-a="ptab" data-k="${k}"${ptab == k ? ' aria-current="page"' : ""}><span>${l}</span></a>`).join("")}<a class="mi" href="../app/" target="_blank" rel="noopener"><span>App QR codes</span><span class="mn">New tab ↗</span></a></div>
    <p class="meta" style="margin:0;padding:0 6px">You only see the events you were added to.</p></nav>`;
  return `<div class="cmtop"><div class="cmwho">${who}</div></div>
    <div class="cmlay">${nav}<div class="cmmain"><div class="evh"><div><div class="k">${esc(cur.kind == "Ringer Series stop" ? "THE RINGER SERIES" : String(cur.kind || "").toUpperCase())}</div><h2>${esc(cur.label)}</h2><div class="meta">${esc(fmtDate(cur.date) + (cur.end && cur.end != cur.date ? " – " + fmtDate(cur.end) : ""))}</div></div></div>
    ${ptab == "bales" ? BC.view({ key: cur.key, tid: cur.tid, divs: cur.divs, title: cur.label, canEdit: isCommish }) : ptab == "updates" ? updatesView(cur) : ptab == "cards" ? scorecardsView({ key: cur.key, tid: cur.tid, title: cur.label,
      date: fmtDate(cur.date) + (cur.end && cur.end != cur.date ? " – " + fmtDate(cur.end) : ""), kicker: cur.kind == "Ringer Series stop" ? "THE RINGER SERIES" : "TEXAS RINGER" }) : `<section class="cmcard">${CI.view({ key: cur.key, tid: cur.tid, divs: cur.divs, intro: isCommish ? "" : "You're on the Ring Crew for this event. ",
      noTid: `<p class="meta">This event isn't linked to Eyes on Score yet, so there's no archer list. Ask the organizer to link it.</p>`,
      deniedHtml: `<p class="bad">You don't have access to this event's check-in anymore. Ask the organizer to add your email again.</p>` })}</section>`}</div></div>`;
}

/* ---------- updates ---------- */
async function saveUpdates(key, items) {
  items = items.slice().sort((a, b) => b.at - a.at).slice(0, MAX_UPDATES);
  if (mode == "local") { const U = localGet(LOCAL_UPDATES); U[key] = { items }; lset(LOCAL_UPDATES, U); updates[key] = cleanUpdates({ items }); return; }
  await fs.setDoc(fs.doc(db, "updates", key), { items, at: Date.now() });
}
const pageLink = cur => `../live/#stop/${encodeURIComponent(cur.key.slice(2))}`;
function updatesView(cur) {
  const U = updates[cur.key] || [];
  return `<section class="cmcard"><h3>📣 Post an update</h3><p class="meta">Shows on the <a href="${pageLink(cur)}" target="_blank" rel="noopener">event's live page</a> and at the bottom of the Live scoring and Bale assignments TV screens. Use it for delays, line times, shoot-offs and awards.</p>
    <textarea id="uptext" class="cktext" rows="3" maxlength="${UPDATE_LEN}" placeholder="e.g. Line 2 starts 15 minutes late, at 6:15 PM">${esc(upDraft)}</textarea>
    <div class="row"><button class="btn" data-a="post"${busy.post ? " disabled" : ""}>${busy.post ? "Posting…" : "Post update"}</button><span class="meta" id="upcount">${upDraft.length}/${UPDATE_LEN}</span></div>
    ${msg.post ? `<p class="${msg.post.bad ? "bad" : "ok"}">${esc(msg.post.t)}</p>` : ""}
    ${U.length ? `<ul class="ups">${U.map(u => `<li><div><span class="meta">${esc(when(u.at))}</span><p>${linkify(esc(u.text))}</p></div>${arm == "up:" + u.id ? `<button class="btn ghost sm" data-a="disarm">Keep</button>` : ""}<button class="btn ${arm == "up:" + u.id ? "danger" : "ghost"} sm" data-a="delup" data-k="${esc(u.id)}">${arm == "up:" + u.id ? "Yes, delete" : "Delete"}</button></li>`).join("")}</ul>` : `<p class="meta">No updates posted yet.</p>`}</section>`;
}

/* ---------- schedule items ---------- */
function daysOf(cur) {
  const out = [], A = dparts(cur.date), B = dparts(cur.end) || A; if (!A) return out;
  for (let d = new Date(A); d <= B && out.length < 10; d.setDate(d.getDate() + 1)) out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  return out;
}
async function saveItems(key, items) {
  if (mode == "local") { const I = localGet(LOCAL_INFO); I[key] = { ...(I[key] || {}), items, at: Date.now() }; lset(LOCAL_INFO, I); infos[key] = cleanInfo(I[key]); return; }
  /* only the schedule items change; payouts and sponsors stay as the Ring Leader set them */
  await fs.setDoc(fs.doc(db, "eventInfo", key), { items, at: Date.now() }, { merge: true });
}
function scheduleView(cur) {
  const I = infos[cur.key] || cleanInfo({}), days = daysOf(cur);
  if (cur.tid && I.eosTimes && !(cur.tid in lines)) { lines[cur.tid] = null; lineTimes(cur.tid).then(L => { lines[cur.tid] = L || []; render(); }); }
  if (!item.date && days.length) item.date = days[0];
  const sch = scheduleHtml(I, cur.tid ? lines[cur.tid] : []);
  return `<section class="cmcard"><h3>📅 Add to the schedule</h3><p class="meta">Shooting times come from Eyes on Score. Add everything else: check-in, eliminations, awards, lunch.</p>
      <form class="cmf ckadd" onsubmit="return false"><label>Day<select id="itday">${days.map(d => `<option value="${d}"${item.date == d ? " selected" : ""}>${esc(new Date(d + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }))}</option>`).join("")}</select></label>
        <label>Time<input id="ittime" value="${esc(item.time)}" placeholder="e.g. 9:00 AM"></label><label>What's happening<input id="itwhat" value="${esc(item.what)}" maxlength="140" placeholder="e.g. Eliminations start"></label>
        <div class="row" style="margin:0;align-self:end"><button class="btn" data-a="additem"${busy.item ? " disabled" : ""}>Add</button></div></form>
      ${msg.item ? `<p class="${msg.item.bad ? "bad" : "ok"}">${esc(msg.item.t)}</p>` : ""}
      ${I.items.length ? `<h4 class="cmh4">Added items</h4><ul class="ups">${I.items.slice().sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(x => `<li><div><span class="meta">${esc(x.date ? new Date(x.date + "T12:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "")} ${esc(x.time)}</span><p>${esc(x.what)}</p></div>${arm == "it:" + x.id ? `<button class="btn ghost sm" data-a="disarm">Keep</button>` : ""}<button class="btn ${arm == "it:" + x.id ? "danger" : "ghost"} sm" data-a="delitem" data-k="${esc(x.id)}">${arm == "it:" + x.id ? "Yes, remove" : "Remove"}</button></li>`).join("")}</ul>` : ""}</section>
    <section class="cmcard"><h3>The schedule as everyone sees it</h3>${sch || `<p class="meta">Nothing on the schedule yet.</p>`}</section>`;
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b || !b.closest("#ck")) return;
  if (b.tagName == "A" && (e.metaKey || e.ctrlKey || e.shiftKey || e.button == 1)) return;   /* open in a new tab */
  e.preventDefault();
  const a = b.dataset.a;
  if (a == "google") { authErr = ""; const gp = new fa.GoogleAuthProvider(); gp.setCustomParameters({ prompt: "select_account" }); try { await fa.signInWithPopup(auth, gp); } catch (x) { if (!/popup-closed|cancelled-popup/.test(x && x.code || "")) { authErr = "Sign-in didn't work: " + ((x && x.code) || x); render(true); } } return; }
  if (a == "signout") { await fa.signOut(auth); return; }
  if (a == "pick") { pick = b.dataset.k; arm = null; msg = {}; try { localStorage.setItem("rfCheckinPick", pick); } catch {} render(true); scrollTo(0, 0); return; }
  if (a == "ptab") { ptab = b.dataset.k; arm = null; msg = {}; render(true); return; }
  if (a == "disarm") { arm = null; render(true); return; }
  const L = mine(), cur = L.find(x => x.key == pick) || L[0]; if (!cur) return;
  const k = b.dataset.k;
  if (a == "post") {
    const text = String(($("#uptext") || {}).value || upDraft).trim().slice(0, UPDATE_LEN);
    if (!text) { msg.post = { t: "Type the update first.", bad: 1 }; render(true); return; }
    busy.post = true; msg.post = null; render(true);
    try { const now = Date.now(); await saveUpdates(cur.key, [{ id: String(now), text, at: now }, ...(updates[cur.key] || [])]); upDraft = ""; toast("Update posted"); }
    catch (e) { msg.post = { t: e && e.code == "permission-denied" ? "You don't have access to post updates for this event. Ask the organizer." : "Couldn't post: " + ((e && e.message) || e), bad: 1 }; }
    busy.post = false; render(true); return;
  }
  if (a == "delup") {
    if (arm != "up:" + k) { arm = "up:" + k; render(true); return; }
    try { await saveUpdates(cur.key, (updates[cur.key] || []).filter(u => u.id != k)); toast("Update deleted"); } catch (e) { msg.post = { t: "Couldn't delete: " + ((e && e.message) || e), bad: 1 }; }
    arm = null; render(true); return;
  }
  if (a == "additem") {
    const what = String(item.what || "").trim(), time = String(item.time || "").trim();
    if (!what) { msg.item = { t: "Say what's happening.", bad: 1 }; render(true); return; }
    const I = infos[cur.key] || cleanInfo({});
    busy.item = true; msg.item = null; render(true);
    try { await saveItems(cur.key, [...I.items, { id: String(Date.now()), date: item.date, time: time.slice(0, 30), what: what.slice(0, 140) }]); item = { date: item.date, time: "", what: "" }; msg.item = { t: "Added to the schedule." }; }
    catch (e) { msg.item = { t: e && e.code == "permission-denied" ? "You don't have access to change this event's schedule. Ask the organizer." : "Couldn't save: " + ((e && e.message) || e), bad: 1 }; }
    busy.item = false; render(true); return;
  }
  if (a == "delitem") {
    if (arm != "it:" + k) { arm = "it:" + k; render(true); return; }
    const I = infos[cur.key] || cleanInfo({});
    try { await saveItems(cur.key, I.items.filter(x => x.id != k)); msg.item = { t: "Removed." }; } catch (e) { msg.item = { t: "Couldn't remove: " + ((e && e.message) || e), bad: 1 }; }
    arm = null; render(true); return;
  }
});
start();

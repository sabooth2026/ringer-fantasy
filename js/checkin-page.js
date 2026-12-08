/* =====================================================================
   texasringer.live/checkin/: check-in for helpers.
   A helper signs in with Google using the email a commissioner added on the
   event's Check-in tab, and sees only those events' check-in lists.
   Commissioners see every event here too.
   ===================================================================== */
import { SERIES, divisionCSS } from "./events.js";
import { EVENT_KINDS, LOCAL_EVENTS, localGet } from "./event-registry.js";
import { createCheckin } from "./checkin-core.js";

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
let pick = (() => { try { return localStorage.getItem("rfCheckinPick") || "" } catch { return "" } })();

function toast(m) { const t = $("#toast"); if (!t) return; t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2600); }
const errText = e => e && e.code == "permission-denied" ? "You don't have access to change this event's check-in. Ask a commissioner to add your email as a helper." : "Couldn't save: " + ((e && e.message) || e);
const CI = createCheckin({ get: () => ({ fs, db, local: mode == "local" }), esc, toast, errText, rerender: f => render(f) });

/* Events this person can check in for */
function mine() {
  const all = [
    ...events.map(e => ({ key: "e-" + e.id, label: e.name || (EVENT_KINDS[e.kind] || EVENT_KINDS.ringer).label, date: e.start, status: e.status || "upcoming", tid: e.tid || "", divs: (EVENT_KINDS[e.kind] || EVENT_KINDS.ringer).divs, kind: "Tournament" })),
    ...stops.map(s => ({ key: "s-" + s.id, label: s.name || "Ringer Series stop", date: s.date, status: s.status || "upcoming", tid: s.provider == "eos2" ? s.tid || "" : "", divs: s.divs || [], kind: "Ringer Series stop" })),
  ];
  const L = isCommish || mode == "local" ? all : all.filter(x => (keys || []).includes(x.key));
  const rank = { live: 0, upcoming: 1, final: 2 };
  return L.sort((a, b) => rank[a.status] - rank[b.status] || (a.status == "final" ? String(b.date).localeCompare(String(a.date)) : String(a.date).localeCompare(String(b.date))));
}

async function start() {
  if (!FC.apiKey || /PASTE/.test(FC.apiKey)) {
    mode = "local"; isCommish = true;
    events = Object.entries(localGet(LOCAL_EVENTS)).map(([id, v]) => ({ id, ...v })); stops = (localGet("rfSeriesLocal").stops) || [];
    render(true); return;
  }
  try {
    const app = await import(SDK + "firebase-app.js");
    [fs, fa] = await Promise.all([import(SDK + "firebase-firestore.js"), import(SDK + "firebase-auth.js")]);
    const a = app.initializeApp(FC); db = fs.getFirestore(a); auth = fa.getAuth(a); mode = "fb";
    fs.onSnapshot(fs.collection(db, "events"), s => { events = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {});
    fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => { stops = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, () => {});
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
function render(force) {
  const el = $("#ck"); if (!el) return;
  const a = document.activeElement;
  if (!force && a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { pending = true; return; }
  pending = false;
  const keep = a && a.id == "cq" && el.contains(a) ? { s: a.selectionStart, e: a.selectionEnd } : null;
  el.innerHTML = view();
  if (keep) { const n = $("#cq"); if (n) { n.focus(); try { n.setSelectionRange(keep.s, keep.e); } catch {} } }
}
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
  if (!L.length) return `<div class="cmcard narrow"><h2>No events yet</h2><p>You're signed in as <b>${esc(user ? user.email : "")}</b>, but you haven't been added as a check-in helper for any event.</p><p class="meta">Ask the event organizer to add this email on the event's Check-in tab, then refresh this page.</p><div class="row"><button class="btn ghost" data-a="signout">Sign out</button></div></div>`;
  const cur = L.find(x => x.key == pick) || L[0];
  const pills = { live: "Live", upcoming: "Upcoming", final: "Final" };
  const picker = L.length > 1 ? `<div class="pkl ckpick">${L.map(x => `<button class="pk${x.key == cur.key ? " on" : ""}" data-a="pick" data-k="${esc(x.key)}"><b>${esc(x.label)}</b><span>${esc(x.kind)} · ${esc(fmtDate(x.date))}</span><span class="st ${esc(x.status)}">${pills[x.status] || ""}</span></button>`).join("")}</div>` : "";
  return `<div class="cmtop"><h2 style="margin:0">${esc(cur.label)}</h2><div class="cmwho">${who}</div></div>
    ${picker}
    <section class="cmcard">${CI.view({ key: cur.key, tid: cur.tid, divs: cur.divs, intro: isCommish ? "" : "You're a check-in helper for this event. ",
      noTid: `<p class="meta">This event isn't linked to Eyes on Score yet, so there's no archer list. Ask the organizer to link it.</p>`,
      deniedHtml: `<p class="bad">You don't have access to this event's check-in anymore. Ask the organizer to add your email again.</p>` })}</section>`;
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b || !b.closest("#ck")) return;
  e.preventDefault();
  const a = b.dataset.a;
  if (a == "google") { authErr = ""; const gp = new fa.GoogleAuthProvider(); gp.setCustomParameters({ prompt: "select_account" }); try { await fa.signInWithPopup(auth, gp); } catch (x) { if (!/popup-closed|cancelled-popup/.test(x && x.code || "")) { authErr = "Sign-in didn't work: " + ((x && x.code) || x); render(true); } } return; }
  if (a == "signout") { await fa.signOut(auth); return; }
  if (a == "pick") { pick = b.dataset.k; try { localStorage.setItem("rfCheckinPick", pick); } catch {} render(true); scrollTo(0, 0); return; }
});
start();

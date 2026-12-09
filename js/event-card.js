/* =====================================================================
   "Next event" card on /ringer/ and /nextgen/: the live or next
   tournament of that kind added on the Commissioner page, with Register,
   Watch live, the TV big board and the latest update.
   ===================================================================== */
import { asLiveItem, cleanUpdates, updateKey, when, linkify, LOCAL_EVENTS, LOCAL_UPDATES, localGet } from "./event-registry.js";
import { lineTimes, signupHtml } from "./event-info.js";
import { liveTournaments } from "./scoring/eos2.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmt = (d, o) => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", o) : ""; };
const range = (a, b) => {
  const A = dparts(a), B = dparts(b); if (!A) return "Dates TBD";
  if (!B || +A == +B) return fmt(a, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const m = x => x.toLocaleDateString("en-US", { month: "long" });
  return A.getMonth() == B.getMonth() && A.getFullYear() == B.getFullYear() ? `${m(A)} ${A.getDate()}–${B.getDate()}, ${B.getFullYear()}` : `${m(A)} ${A.getDate()} – ${m(B)} ${B.getDate()}, ${B.getFullYear()}`;
};
const regLink = s => { try { const u = new URL(String(s.regUrl || "")); return /^https?:$/.test(u.protocol) ? u.href : ""; } catch { return ""; } };

export function mountNextEvent(el, kind, emptyHtml) {
  let items = [], updates = {}, sgn = {}, eosLive = new Set(), checked = "";
  /* also live when Eyes on Score is scoring it (even if the commissioner hasn't set it Live yet) */
  const checkLive = () => { const t = items.filter(e => e.kind == kind && e.status == "upcoming" && e.tid).sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 4).map(e => e.tid);
    if (!t.length || t.join() == checked) return; checked = t.join(); liveTournaments(t).then(s => { eosLive = s; render(); }).catch(() => {}); };
  setInterval(() => { checked = ""; checkLive(); }, 120e3);
  const today = () => new Date(new Date().toDateString());
  function render() {
    checkLive();
    const L = items.map(e => e.status != "final" && e.tid && eosLive.has(String(e.tid)) ? { ...e, status: "live" } : e).filter(e => e.kind == kind);
    const live = L.find(e => e.status == "live");
    const next = live || L.filter(e => e.status != "final" && (dparts(e.end || e.date) || today()) >= today()).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
    if (!next) { el.innerHTML = emptyHtml; return; }
    const U = updates[updateKey("event", next.id)] || [], u = U[0], reg = next.status == "upcoming" && regLink(next);
    el.innerHTML = `<div class="evcard${next.status == "live" ? " live" : ""}"><div class="evh2"><div>${next.status == "live" ? `<span class="lvb"><i></i>LIVE NOW</span>` : `<span class="k">${esc(range(next.date, next.end))}</span>`}
        <h3>${esc(next.name)}</h3><div class="meta">${[next.status == "live" ? range(next.date, next.end) : "", next.club, [next.city, next.state].filter(Boolean).join(", ")].filter(Boolean).map(esc).join(" · ")}</div></div></div>
      ${next.status == "upcoming" && next.tid ? (() => { if (!(next.tid in sgn)) { sgn[next.tid] = null; lineTimes(next.tid).then(L => { sgn[next.tid] = L || []; render(); }); } return signupHtml(sgn[next.tid], true); })() : ""}
      ${u ? `<div class="evup"><span class="meta">📣 ${esc(when(u.at))}</span><p>${linkify(esc(u.text))}</p></div>` : ""}
      <div class="btns" style="margin-top:12px">${reg ? `<a class="btn reg" href="${esc(reg)}" target="_blank" rel="noopener">📝 Register</a>` : ""}
        <a class="btn${next.status == "live" ? " red" : ""}" href="../live/#stop/${encodeURIComponent(next.id)}">${next.status == "live" ? "🔴 Watch live" : "Who's signed up and schedule"}</a>${next.tid && next.status == "live" ? `<a class="btn" href="../live/#tv/${encodeURIComponent(next.id)}">📺 Live scoring TV</a>` : ""}</div></div>`;
  }
  (async () => {
    const C = window.RINGER_CONFIG || {}, fc = C.firebaseConfig || {};
    if (!fc.apiKey || /PASTE/.test(fc.apiKey)) {
      items = Object.entries(localGet(LOCAL_EVENTS)).map(([id, v]) => asLiveItem({ id, ...v }));
      Object.entries(localGet(LOCAL_UPDATES)).forEach(([k, v]) => updates[k] = cleanUpdates(v));
      render(); return;
    }
    try {
      const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
      const db = fs.getFirestore(app.initializeApp(fc, "eventcard"));
      fs.onSnapshot(fs.collection(db, "events"), s => { items = s.docs.map(d => asLiveItem({ id: d.id, ...d.data() })); render(); }, () => render());
      fs.onSnapshot(fs.collection(db, "updates"), s => { updates = {}; s.docs.forEach(d => updates[d.id] = cleanUpdates(d.data())); render(); }, () => {});
    } catch { render(); }
  })();
}

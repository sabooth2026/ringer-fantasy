/* =====================================================================
   The Ringer Series: Commissioner tools
   Add, edit and remove series stops, and pull each stop's scores.

   Firestore layout (rules: see firestore-series.rules)
     series/{seriesId}/stops/{stopId}    public: event details
     series/{seriesId}/results/{stopId}  public: scores pulled from the scoring system
     seriesPrivate/{stopId}              commissioner only: host contact details
   With no Firebase connection (local preview or test mode) everything is
   kept on this device instead.
   ===================================================================== */
import { SERIES, DIVISIONS, matchDivision, stopDivs } from "./events.js";
import { fetchEvent, findTournamentId } from "./scoring/eos.js";
import { fetchEvent as fetchEvent2, findTournamentId as findTournamentId2, searchTournaments, eos2RegisterUrl, fetchLineTimes } from "./scoring/eos2.js";
const PROVIDERS = { eos2: "Eyes on Score (new server)", eos: "Eyes on Score (old server)" };
import { ALIAS_DOC, nameKey, canonKey, looksSame, withCodes, okCode } from "./series-core.js";

const SID = Object.keys(SERIES)[0];
const CFG = SERIES[SID];
const STATUS = { upcoming: "Upcoming", live: "Live", final: "Final" };
const BLANK = () => ({ name: "", club: "", address: "", city: "", state: "", date: "", provider: "eos2", tid: "", tname: "", regUrl: "",
                       divs: CFG.divisions.filter(c => !DIVISIONS[c].gender), status: "upcoming", hname: "", hemail: "", hphone: "", notes: "" });
const ALL_DIVS = () => CFG.divisions.filter(c => !DIVISIONS[c].gender);
const PUBLIC_KEYS = ["name", "club", "address", "city", "state", "date", "provider", "tid", "tname", "regUrl", "divs", "status", "showBales"];
const PRIVATE_KEYS = ["hname", "hemail", "hphone", "notes"];
const LOCAL_KEY = "rfSeriesLocal";

const css = `
.srlist{list-style:none;margin:8px 0 18px;padding:0;display:grid;gap:10px}
.srstop{border:1px solid #333;border-radius:12px;padding:12px 14px;display:grid;gap:6px}
.srstop .srh{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}
.srstop b{font-size:16px}.srst{font-size:12px;font-weight:800;letter-spacing:1px;border-radius:99px;padding:3px 9px;white-space:nowrap}
.srst.upcoming{background:#2a2a33;color:#ccc}.srst.live{background:#c40000;color:#fff}.srst.final{background:#1f5f3a;color:#fff}
.srdivs{display:flex;flex-wrap:wrap;gap:4px}.srdivs .tag{font-size:11px}
.srform{border:1px solid #444;border-radius:12px;padding:14px;display:grid;gap:12px;margin:8px 0 18px}
.srform .g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
.srform label{display:grid;gap:4px;font-size:13px;color:#bbb}.srform input,.srform select,.srform textarea{font:inherit;font-size:15px;padding:8px 10px;border-radius:8px;border:1px solid #444;background:#111;color:#fff}
.srform fieldset{border:1px solid #333;border-radius:10px;padding:10px;margin:0}.srform legend{font-size:13px;color:#bbb;padding:0 6px}
.srchk{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px}.srchk label{display:flex;gap:6px;align-items:center;color:#ddd;font-size:14px}
.srpriv{background:#15151b}.srmsg{font-size:13px;color:#9ec9ff}.srmsg.bad{color:#ff8a8a}
.srres{font-size:13px;color:#bbb}.srres span{margin-right:10px;white-space:nowrap}
.srauto{display:flex;gap:12px;align-items:center;flex-wrap:wrap;border:1px solid #333;border-radius:12px;padding:10px 14px;margin:6px 0 14px}
.srauto.on{border-color:#2f9e5b;background:#0f1a13}
.srnames{list-style:none;padding:0;margin:8px 0 16px;display:grid;gap:8px}
.srnames li{border:1px solid #333;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
.srnames .who{display:grid;gap:2px}.srnames .who span{font-size:13px;color:#aaa}
.srman{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end}.srman label{display:grid;gap:4px;font-size:13px;color:#bbb}
.srman input{font:inherit;font-size:15px;padding:8px 10px;border-radius:8px;border:1px solid #444;background:#111;color:#fff}
.srfind{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end}
.srpick{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:6px;max-height:340px;overflow:auto}
.srpick button{width:100%;text-align:left;font:inherit;background:#15151b;color:#fff;border:1px solid #3a3a44;border-radius:10px;padding:9px 12px;cursor:pointer;display:grid;gap:2px}
.srpick button:hover,.srpick button:focus{border-color:#e70000;background:#1e1414}.srpick b{font-size:15px}.srpick span{font-size:12px;color:#aaa}
.srpick .ph{font-size:11px;font-weight:800;letter-spacing:1px;border-radius:99px;padding:1px 7px;margin-right:6px}.ph.live{background:#c40000;color:#fff}.ph.upcoming{background:#2a2a33;color:#ccc}.ph.completed{background:#1f5f3a;color:#fff}
.srlinked{display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid #2f9e5b;background:#0f1a13;border-radius:10px;padding:9px 12px;margin-top:10px}
@media(max-width:640px){.srman,.srfind{grid-template-columns:1fr}}`;
const AUTO_MS = 2 * 60e3;

export function createSeriesAdmin(dep) {
  /* dep: { get: () => ({ fs, db, isAdmin, shared }), esc, rerender, toast, post } */
  let stops = [], priv = {}, results = {}, subs = [], started = "", err = "";
  let draft = null, editId = null, armDel = null, busy = {}, msg = {};
  /* Auto-pull is switched off for good (Eyes on Score asked us not to poll). Clears the old "on" setting from this device. */
  let autoOn = false, autoT = null, autoLast = 0, autoErr = "";
  try { localStorage.removeItem("rfSeriesAuto"); } catch {}
  let namesOpen = false, nameMsg = "";
  let found = null; /* tournament search in the stop form: { q, list, busy, err } */
  const esc = dep.esc;

  try { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); } catch {}

  document.addEventListener("toggle", e => { if (e.target && e.target.id == "srnamesd") namesOpen = e.target.open; }, true);
  /* Keep what's typed in the form across screen refreshes */
  document.addEventListener("input", e => { if (draft && e.target.closest && e.target.closest("#srform")) readForm(); });
  document.addEventListener("change", e => { if (draft && e.target.closest && e.target.closest("#srform")) readForm(); });
  document.addEventListener("keydown", e => { if (e.key == "Enter" && draft && e.target && e.target.name == "tname" && e.target.closest("#srform")) { e.preventDefault(); readForm(); e.target.blur(); search(); } });

  const local = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}") } catch { return {} } };
  const saveLocal = o => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(o)) } catch {} };

  function ensure() {
    const { fs, db, isAdmin, shared } = dep.get();
    const want = shared && db ? "fb" : "local";
    if (started == want) { if (want == "local") { const L = local(); stops = L.stops || []; priv = L.priv || {}; results = L.results || {}; } return; }
    if (autoOn) setTimeout(autoTick, 3000);
    subs.forEach(u => { try { u() } catch {} }); subs = []; started = want; err = "";
    if (want == "local") {
      const L = local(); stops = L.stops || []; priv = L.priv || {}; results = L.results || {}; return;
    }
    subs.push(fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => {
      stops = s.docs.map(d => ({ id: d.id, ...d.data() })); dep.rerender(); soonFill();
    }, e => { err = e && e.code == "permission-denied" ? "rules" : (e && e.message) || "error"; dep.rerender(); }));
    subs.push(fs.onSnapshot(fs.collection(db, "series", SID, "results"), s => {
      results = {}; s.docs.forEach(d => { results[d.id] = d.data(); }); dep.rerender();
      soonFill();
    }, () => {}));
    if (isAdmin) subs.push(fs.onSnapshot(fs.collection(db, "seriesPrivate"), s => {
      priv = {}; s.docs.forEach(d => { priv[d.id] = d.data(); }); dep.rerender();
    }, () => {}));
  }

  function readForm() {
    const f = document.getElementById("srform"); if (!f || !draft) return;
    for (const k of [...PUBLIC_KEYS, ...PRIVATE_KEYS]) {
      if (k == "divs") continue;
      const el = f.querySelector(`[name="${k}"]`); if (el) draft[k] = el.value;
    }
    draft.divs = ALL_DIVS();   /* every stop offers every division (covered in the rules) */
  }

  const sorted = () => stops.slice().sort((a, b) => String(a.date || "9").localeCompare(String(b.date || "9")) || String(a.name).localeCompare(String(b.name)));
  const fmtDate = d => { if (!d) return "Date TBD"; const [y, m, day] = d.split("-").map(Number); try { return new Date(y, m - 1, day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) } catch { return d } };
  const where = s => [s.club, [s.city, s.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");

  function resultSummary(id) {
    const r = results[id]; if (!r) return "";
    let D = {}; try { D = typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {} } catch {}
    const parts = Object.entries(D).map(([c, xs]) => `<span><span class="tag t-${c}">${esc(DIVISIONS[c]?.short || c)}</span> ${xs.length}</span>`);
    const when = r.at ? new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
    return `<div class="srres">Scores pulled ${esc(when)}: ${parts.length ? parts.join("") : "no matching divisions"}</div>`;
  }

  function findView() {
    if (!found || found.busy) return "";
    if (found.err) return `<p class="srmsg bad">${esc(found.err)}</p>`;
    if (!found.list.length) return `<p class="srmsg bad">No public tournaments match “${esc(found.q)}”. Try fewer words, or ask the host to make the tournament public.</p>`;
    const PH = { live: "LIVE", upcoming: "UPCOMING", completed: "FINISHED" };
    return `<p class="meta" style="margin:10px 0 0">${found.list.length} match${found.list.length == 1 ? "" : "es"} for “${esc(found.q)}”. Click the right one:</p>
      <ul class="srpick">${found.list.map(t => `<li><button data-act="srpick" data-tid="${esc(t.id)}" data-tname="${esc(t.name)}" data-date="${esc(t.date)}" data-club="${esc(t.club || "")}">
        <b>${esc(t.name)}</b><span><span class="ph ${esc(t.phase)}">${PH[t.phase] || ""}</span>${esc(fmtDate(t.date))}${t.club ? " · " + esc(t.club) : ""} · ID ${esc(t.id)}</span></button></li>`).join("")}</ul>`;
  }

  async function search() {
    readForm();
    const q = String(draft && draft.tname || "").trim();
    if (!q) { found = { q, list: [], err: "Type part of the tournament name first." }; dep.rerender(); return; }
    found = { q, list: [], busy: true }; dep.rerender();
    try {
      if (draft.provider == "eos2") found = { q, list: await searchTournaments(q) };
      else { const tid = await findTournamentId(q, dep.post); found = { q, list: [{ id: String(tid), name: q, date: "", phase: "", club: "" }] }; }
    } catch (e) { found = { q, list: [], err: ((e && e.message) || "Search failed") + "." }; }
    dep.rerender();
  }

  function pick(el) {
    readForm();
    const tid = el.dataset.tid, tname = el.dataset.tname, prevAuto = draft.tid && draft.regUrl == eos2RegisterUrl(draft.tid);
    draft.tid = tid; draft.tname = tname; draft.tlinked = tname;
    const autoDate = !draft.date; if (autoDate && el.dataset.date) draft.date = el.dataset.date;
    /* the tournament's start date can be a day nobody shoots: use the first shooting time's day when there is one */
    if (autoDate && draft.provider == "eos2") fetchLineTimes(tid).then(L => { const d = (L || []).map(x => x.date).filter(Boolean).sort()[0];
      if (d && draft.tid == tid && draft.date == el.dataset.date) { readForm(); if (draft.date == el.dataset.date) { draft.date = d; dep.rerender(); } } }).catch(() => {});
    if (!String(draft.name || "").trim()) draft.name = tname;
    if (!String(draft.club || "").trim() && el.dataset.club) draft.club = el.dataset.club;
    if (draft.provider == "eos2" && (!String(draft.regUrl || "").trim() || prevAuto)) draft.regUrl = eos2RegisterUrl(tid);
    found = null; dep.rerender();
  }

  function formView() {
    const d = draft, isNew = !editId;
    const opt = (v, l, cur) => `<option value="${v}"${cur == v ? " selected" : ""}>${l}</option>`;
    const inp = (k, label, extra = "") => `<label>${label}<input name="${k}" value="${esc(d[k] || "")}" ${extra}></label>`;
    return `<form id="srform" class="srform" onsubmit="return false">
      <h3 class="sec" style="margin:0">${isNew ? "Add a Ringer Series stop" : "Edit stop"}</h3>
      <fieldset><legend>Scoring and registration</legend>
        <label style="max-width:320px">Scoring system<select name="provider">${Object.entries(PROVIDERS).map(([v, l]) => opt(v, l, d.provider)).join("")}</select></label>
        <input type="hidden" name="tid" value="${esc(d.tid || "")}">
        <div class="srfind" style="margin-top:10px">${inp("tname", "Tournament on Eyes on Score", 'placeholder="Type part of the name, e.g. Ringer" autocomplete="off"')}
          <button class="btn" data-act="srsearch"${found && found.busy ? " disabled" : ""}>${found && found.busy ? "Searching…" : "🔍 Find"}</button></div>
        ${d.tid ? `<div class="srlinked">✅ <span>Linked to <b>${esc(d.tlinked || d.tname || "tournament")}</b> <span class="meta">(ID ${esc(d.tid)})</span></span><button class="btn ghost sm" data-act="srunlink">Change</button></div>` : ""}
        ${findView()}
        <label style="margin-top:12px">Registration link<input name="regUrl" value="${esc(d.regUrl || "")}" placeholder="https://www.eyesonscore.online/register/…" inputmode="url" autocomplete="off"></label>
        <p class="meta" style="margin:6px 0 0">Start here: type part of the name and press <b>Find</b>, then click the right tournament. Picking one fills in the event name, date, host club and Eyes on Score registration page below (only where they're blank); paste a different link if the host uses another one. A <b>Register</b> button shows on the series calendar until the stop goes live. The host must make the tournament public.</p></fieldset>
      <div class="g2">${inp("name", "Event name", 'placeholder="e.g. Ringer Series: Austin" maxlength="80"')}${inp("club", "Host club", 'maxlength="80"')}</div>
      <label>Street address<input name="address" value="${esc(d.address || "")}" maxlength="160" placeholder="e.g. 1201 S Main St, College Station, TX 77840" autocomplete="off"></label>
      <p class="meta" style="margin:-4px 0 4px">The full address archers drive to. It shows on the stop's page with a Directions link.</p>
      <div class="g2">${inp("city", "City", 'maxlength="60"')}${inp("state", "State", 'maxlength="2" placeholder="TX" style="text-transform:uppercase"')}
        <label>Date<input type="date" name="date" value="${esc(d.date || "")}"></label>
        <label>Status<select name="status">${Object.entries(STATUS).map(([v, l]) => opt(v, l, d.status)).join("")}</select></label></div>

      <fieldset class="srpriv"><legend>Host contact · only you can see this</legend><div class="g2">
        ${inp("hname", "Name", 'maxlength="80"')}${inp("hemail", "Email", 'type="email" maxlength="120"')}${inp("hphone", "Phone", 'type="tel" maxlength="30"')}</div>
        <label style="margin-top:10px">Notes<textarea name="notes" rows="2" maxlength="500">${esc(d.notes || "")}</textarea></label></fieldset>
      ${msg.form ? `<p class="srmsg bad">${esc(msg.form)}</p>` : ""}
      <div class="row" style="margin:0"><button class="btn" data-act="srsave"${busy.save ? " disabled" : ""}>${busy.save ? "Saving…" : isNew ? "Add stop" : "Save changes"}</button><button class="btn ghost" data-act="srcancel">Cancel</button></div>
    </form>`;
  }

  function stopView(s) {
    const p = priv[s.id] || {}, armed = armDel == s.id, m = msg[s.id];
    const host = [p.hname, p.hemail, p.hphone].filter(Boolean).map(esc).join(" · ");
    const canPull = s.tid && s.status != "final" && s.provider != "eos2";   /* old server only */
    const canResave = s.tid && s.status == "final";
    return `<li class="srstop"><div class="srh"><div><b>${esc(s.name || "Unnamed stop")}</b><div class="meta">${esc(fmtDate(s.date))}${where(s) ? " · " + esc(where(s)) : ""}</div></div>
      <span class="srst ${esc(s.status || "upcoming")}">${esc(STATUS[s.status] || "Upcoming")}${s.status == "final" ? " 🔒" : ""}</span></div>
      <div class="meta">${esc(PROVIDERS[s.provider] || PROVIDERS.eos)}: ${s.tid ? `ID <code>${esc(s.tid)}</code>` : s.tname ? `“${esc(s.tname)}” (no ID yet)` : "not linked yet"}${s.regUrl ? ` · <a href="${esc(s.regUrl)}" target="_blank" rel="noopener">Registration link</a>` : " · no registration link"}${host ? ` · Host: ${host}` : ""}</div>
      ${resultSummary(s.id)}${m ? `<p class="srmsg${m.bad ? " bad" : ""}">${esc(m.t)}</p>` : ""}
      <div class="row" style="margin:0;flex-wrap:wrap">
        ${!s.tid && s.tname ? `<button class="btn ghost sm" data-act="srfind" data-id="${esc(s.id)}">Find tournament</button>` : ""}
        ${canPull ? `<button class="btn ghost sm" data-act="srpull" data-id="${esc(s.id)}"${busy[s.id] ? " disabled" : ""}>${busy[s.id] ? "Pulling…" : "Pull scores now"}</button>` : ""}
        ${canResave ? `<button class="btn ghost sm" data-act="srresave" data-id="${esc(s.id)}"${busy[s.id] ? " disabled" : ""}>${busy[s.id] ? "Saving…" : "Save scores again"}</button>` : ""}
        <a class="btn ghost sm" href="${new URL("../series/#tv/", import.meta.url).href}${esc(s.id)}" target="_blank" rel="noopener">📺 Big board</a>
        <button class="btn ghost sm" data-act="sredit" data-id="${esc(s.id)}">Edit</button>
        ${armed ? `<button class="btn ghost sm" data-act="srdelno">Cancel</button>` : ""}
        <button class="btn ${armed ? "" : "ghost "}sm" data-act="srdel" data-id="${esc(s.id)}">${armed ? "Yes, delete stop and its scores" : "Delete"}</button></div></li>`;
  }

  function view() {
    ensure();
    const L = sorted();
    const rulesNote = err == "rules" ? `<p class="srmsg bad">The database won't let the site read series stops yet. Add the Ringer Series rules in the Firebase console (see the steps Claude gave you), then refresh.</p>` : err ? `<p class="srmsg bad">${esc(err)}</p>` : "";
    return `<p class="cmint">Add each Ringer Series stop as hosts sign up. Stops show on the series calendar. While a stop is Live, everyone sees its scores straight from Eyes on Score, and the series standings show them as unofficial. Set it to <b>Final</b> when the results are checked: that saves its scores to the series and locks them.</p>
      ${rulesNote}
      <p class="meta">${esc(CFG.name)} ${esc(CFG.season)} · best ${CFG.countBest} scores count · ${L.length} stop${L.length == 1 ? "" : "s"}${started == "local" ? " · saved on this device only (not connected to the shared league)" : ""}</p>
      ${hasOldServer() ? autoView() : ""}
      ${draft ? formView() : `<div class="row"><button class="btn" data-act="sradd">+ Add Ringer Series stop</button></div>`}
      ${L.length ? `<ul class="srlist">${L.map(stopView).join("")}</ul>` : draft ? "" : `<p class="meta">No stops yet.</p>`}
      ${L.some(s => results[s.id]) ? namesView() : ""}`;
  }

  function validate(d) {
    if (!String(d.name).trim()) return "Give the stop a name.";
    if (!d.date) return "Pick the date.";
    if (d.state && !/^[A-Za-z]{2}$/.test(d.state.trim())) return "Use the 2-letter state code, like TX.";
    if (String(d.regUrl || "").trim()) {
      let u = String(d.regUrl).trim(); if (!/^https?:\/\//i.test(u)) u = "https://" + u;
      try { const x = new URL(u); if (!/^https?:$/.test(x.protocol) || !x.hostname.includes(".")) throw 0; d.regUrl = x.href; } catch { return "The registration link doesn't look like a web address."; }
    }
    if (d.hemail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.hemail.trim())) return "The host email doesn't look right.";
    return "";
  }

  async function save() {
    readForm();
    if (draft.tid && draft.tlinked) draft.tname = draft.tlinked;
    const v = validate(draft); if (v) { msg.form = v; dep.rerender(); return; }
    msg.form = ""; busy.save = true; dep.rerender();
    const pub = {}; PUBLIC_KEYS.forEach(k => pub[k] = k == "divs" ? ALL_DIVS() : k == "showBales" ? draft.showBales === true : String(draft[k] || "").trim());
    pub.state = pub.state.toUpperCase(); pub.at = Date.now();
    const pv = {}; PRIVATE_KEYS.forEach(k => pv[k] = String(draft[k] || "").trim()); pv.series = SID; pv.at = Date.now();
    const wasFinal = editId && (stops.find(x => x.id == editId) || {}).status == "final";
    let savedId = editId;
    try {
      const { fs, db } = dep.get();
      if (started == "local") {
        const L = local(); L.stops = L.stops || []; L.priv = L.priv || {};
        const id = savedId = editId || "s" + Math.random().toString(36).slice(2, 9);
        L.stops = L.stops.filter(x => x.id != id).concat([{ id, ...pub }]); L.priv[id] = pv; saveLocal(L);
        stops = L.stops; priv = L.priv;
      } else {
        const ref = editId ? fs.doc(db, "series", SID, "stops", editId) : fs.doc(fs.collection(db, "series", SID, "stops"));
        await fs.setDoc(ref, pub);
        await fs.setDoc(fs.doc(db, "seriesPrivate", ref.id), pv); savedId = ref.id;
      }
      dep.toast(editId ? "Stop saved" : "Stop added"); draft = null; editId = null;
      /* Set to Final just now: save its scores to the series and lock them */
      if (pub.status == "final" && !wasFinal && pub.tid) finalize({ id: savedId, ...pub });
    } catch (e) {
      msg.form = e && e.code == "permission-denied" ? "The database refused the save. Check that the Ringer Series rules are published in the Firebase console." : "Couldn't save: " + ((e && e.message) || e);
    }
    busy.save = false; dep.rerender();
  }

  async function del(id) {
    try {
      const { fs, db } = dep.get();
      if (started == "local") {
        const L = local(); L.stops = (L.stops || []).filter(x => x.id != id); if (L.priv) delete L.priv[id]; if (L.results) delete L.results[id]; saveLocal(L);
        stops = L.stops; priv = L.priv || {}; results = L.results || {};
      } else {
        await fs.deleteDoc(fs.doc(db, "series", SID, "stops", id));
        await fs.deleteDoc(fs.doc(db, "series", SID, "results", id)).catch(() => {});
        await fs.deleteDoc(fs.doc(db, "seriesPrivate", id)).catch(() => {});
      }
      dep.toast("Stop deleted");
    } catch (e) { msg[id] = { t: "Couldn't delete: " + ((e && e.message) || e), bad: 1 }; }
    armDel = null; dep.rerender();
  }

  async function setPublic(id, patch) {
    const { fs, db } = dep.get();
    if (started == "local") { const L = local(); L.stops = (L.stops || []).map(x => x.id == id ? { ...x, ...patch } : x); saveLocal(L); stops = L.stops; }
    else await fs.setDoc(fs.doc(db, "series", SID, "stops", id), patch, { merge: true });
  }

  async function find(id) {
    const s = stops.find(x => x.id == id); if (!s) return;
    busy[id] = true; msg[id] = null; dep.rerender();
    try { const tid = s.provider == "eos2" ? await findTournamentId2(s.tname) : await findTournamentId(s.tname, dep.post); await setPublic(id, { tid }); msg[id] = { t: "Found it. Tournament linked." }; }
    catch (e) { msg[id] = { t: ((e && e.message) || "Not found") + ". Check the exact name, or ask the host for the tournament ID.", bad: 1 }; }
    busy[id] = false; dep.rerender();
  }

  /* Saves every archer's qualification score for the stop's divisions (a round counts once every arrow is shot).
     New-server stops: saved once, when the stop is set to Final (and again with "Save scores again").
     Old-server stops: pulled while Live (Pull now / Auto-pull), since that server can't be read by visitors' browsers. */
  async function pull(id, quiet, force, stopObj) {
    const s = stopObj || stops.find(x => x.id == id); if (!s || !s.tid) return false;
    if (quiet && (busy[id] || s.status != "live")) return false;
    if (s.status == "final" && !force) { msg[id] = { t: "This stop is Final, so its scores are locked. Use Save scores again, or set it back to Live.", bad: 1 }; dep.rerender(); return false; }
    busy[id] = true; msg[id] = null; dep.rerender();
    let ok = false;
    try {
      const ev = s.provider == "eos2"
        ? await fetchEvent2({ tournamentId: s.tid, allowed: stopDivs(s), cleanName: dep.cleanName, genders: !!CFG.genders })
        : await fetchEvent({ tournamentId: s.tid, post: dep.post, mapDivision: g => matchDivision(g, stopDivs(s)),
                             cleanName: dep.cleanName, normName: dep.normName });
      const divs = {}; let n = 0, done = 0;
      for (const dv of ev.divisions) {
        const rows = dv.qualification.map(r => okCode(r.athleteKey) ? [r.name, r.run, r.x, r.six, r.shot, r.of, r.athleteKey] : [r.name, r.run, r.x, r.six, r.shot, r.of]);
        divs[dv.code] = (divs[dv.code] || []).concat(rows); n += rows.length; done += dv.qualification.filter(r => r.of && r.shot >= r.of).length;
      }
      const doc = { at: Date.now(), tid: s.tid, divs: JSON.stringify(divs), ...(s.provider == "eos2" ? { codes: true } : {}), ...(force ? { final: true } : {}) };
      const { fs, db } = dep.get();
      const same = results[id] && results[id].divs == doc.divs;
      if (same && quiet) { busy[id] = false; return true; } /* nothing new: no write */
      if (started == "local" || !(dep.get().shared && db)) { const L = local(); L.results = L.results || {}; L.results[id] = doc; saveLocal(L); results = L.results; }
      else await fs.setDoc(fs.doc(db, "series", SID, "results", id), doc);
      const found = Object.keys(divs).length; ok = !!found;
      const R = (SERIES[SID].round || {}).total, off = R ? [...new Set(Object.values(divs).flat().map(r => r[5]).filter(of => of && of != R))] : [];
      msg[id] = found ? { t: `${force ? "Saved and locked" : "Pulled"} ${n} archer${n == 1 ? "" : "s"} in ${found} division${found == 1 ? "" : "s"} (${done} finished their round).` }
                      : { t: "Connected, but none of the tournament's divisions matched this stop's divisions. Check the divisions ticked for this stop.", bad: 1 };
      if (found && off.length) msg[id] = { t: msg[id].t + ` Warning: this tournament is set up for ${off.join(" and ")} arrows; series stops are ${R} (12 ends of 5). Those scores won't count until the round is fixed in Eyes on Score.`, bad: 1 };
    } catch (e) { msg[id] = { t: "Couldn't get scores: " + ((e && e.message) || e), bad: 1 }; if (quiet) autoErr = s.name + ": " + ((e && e.message) || e); }
    busy[id] = false; dep.rerender();
    return ok;
  }
  /* Adds Eyes on Score athlete codes to stops saved before codes existed. Runs once per stop on the
     Commissioner page: reads that stop's scoreboard one time and only adds each archer's code to the
     saved rows (scores are not changed). Marks the stop codes: true so it's never read again. */
  const filling = new Set();
  let fillT = null;
  const soonFill = () => { clearTimeout(fillT); fillT = setTimeout(() => { if (dep.get().isAdmin) fillCodes(); }, 1500); };
  async function fillCodes() {
    const { fs, db } = dep.get(); if (!db || started != "fb") return;
    for (const s of stops) {
      const r = results[s.id];
      if (!r || r.codes || !s.tid || s.provider != "eos2" || filling.has(s.id)) continue;
      filling.add(s.id);
      try {
        const ev = await fetchEvent2({ tournamentId: s.tid, allowed: stopDivs(s), cleanName: dep.cleanName, genders: !!CFG.genders });
        const code = {};   /* "division|name key" and "|name key" -> code, or "" when two archers with that name differ */
        const put = (k, c) => { code[k] = code[k] === undefined || code[k] == c ? c : ""; };
        for (const dv of ev.divisions) for (const q of dv.qualification) {
          if (!okCode(q.athleteKey)) continue;
          put(dv.code + "|" + nameKey(q.name), q.athleteKey); put("|" + nameKey(q.name), q.athleteKey);
        }
        let D = {}; try { D = typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {}; } catch { continue; }
        let n = 0;
        for (const [c, rows] of Object.entries(D)) for (const row of rows) {
          const k = code[c + "|" + nameKey(row[0])] || code["|" + nameKey(row[0])];
          if (okCode(k) && !okCode(row[6])) { row.length = 6; row[6] = k; n++; }
        }
        await fs.updateDoc(fs.doc(db, "series", SID, "results", s.id), n ? { divs: JSON.stringify(D), codes: true } : { codes: true });
      } catch (e) { /* try again next time the page opens */ }
    }
  }

  /* Called when a stop is set to Final (here or on the Commissioner page's Event day) */
  const finalize = (stop) => stop && stop.tid ? pull(stop.id, false, true, { ...stop, status: "final" }) : Promise.resolve(false);

  /* ---- Auto-pull: every 2 minutes, pulls each Live stop that has a tournament ID ----
     Runs while the Commissioner screen is open on this device (like the Ringer's auto-pull). */
  const liveStops = () => stops.filter(s => s.status == "live" && s.tid && s.provider != "eos2");
  const hasOldServer = () => stops.some(s => s.provider == "eos");
  async function autoTick() {
    clearTimeout(autoT); autoT = null;
    if (!autoOn) return;
    autoErr = "";
    for (const s of liveStops()) await pull(s.id, true);
    autoLast = Date.now(); dep.rerender();
    autoT = setTimeout(autoTick, AUTO_MS);
  }
  function setAuto(on) {
    on = false;   /* polling Eyes on Score is off */
    autoOn = on; try { localStorage.setItem("rfSeriesAuto", on ? "1" : "0") } catch {}
    clearTimeout(autoT); autoT = null; if (on) autoTick(); dep.rerender();
  }
  function autoView() { return ""; }   /* auto-pull removed: Eyes on Score asked us not to poll */


  /* ---- Archer names: merge spellings of the same archer ---- */
  const AL = () => results[ALIAS_DOC] || { map: {}, names: {}, no: [] };
  const ALX = () => withCodes(results, results[ALIAS_DOC]);   /* merges plus automatic joins by code */
  function nameIndex() {
    const al = ALX(), byKey = {};
    for (const s of stops) {
      const r = results[s.id]; if (!r) continue;
      let D = {}; try { D = typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {} } catch {}
      for (const [c, rows] of Object.entries(D)) for (const row of rows) {
        const nm = row[0]; if (!nm) continue; const sk = nameKey(nm); if (!sk) continue;
        const e = byKey[sk] = byKey[sk] || { sk, name: nm, bows: new Set(), divs: new Set(), stops: new Set() };
        e.bows.add(DIVISIONS[c]?.bow || c); e.divs.add(c); e.stops.add(s.id);
      }
    }
    /* group spellings under each archer's main key */
    const groups = {};
    for (const e of Object.values(byKey)) {
      const k = canonKey(e.sk, al);
      const g = groups[k] = groups[k] || { k, name: (al.names || {})[k] || (byKey[k] && byKey[k].name) || e.name, bows: new Set(), divs: new Set(), stops: new Set(), spell: [] };
      e.bows.forEach(x => g.bows.add(x)); e.divs.forEach(x => g.divs.add(x)); e.stops.forEach(x => g.stops.add(x)); g.spell.push(e);
    }
    return { byKey, groups };
  }
  function suggestions(groups) {
    const al = ALX(), no = new Set(al.no || []), G = Object.values(groups), out = [];
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
      const a = G[i], b = G[j];
      if (![...a.bows].some(x => b.bows.has(x))) continue;            /* same bow style only */
      if ([...a.stops].some(x => b.stops.has(x))) continue;           /* both shot the same stop: two different people */
      const pk = [a.k, b.k].sort().join("|"); if (no.has(pk)) continue;
      if (looksSame(a.k, b.k)) out.push([a, b, pk]);
    }
    return out.slice(0, 40);
  }
  async function saveAliases(al) {
    al.at = Date.now();
    const { fs, db } = dep.get();
    if (started == "local") { const L = local(); L.results = L.results || {}; L.results[ALIAS_DOC] = al; saveLocal(L); results = L.results; }
    else await fs.setDoc(fs.doc(db, "series", SID, "results", ALIAS_DOC), al);
    results[ALIAS_DOC] = al; dep.rerender();
  }
  async function merge(from, to, show) {
    const al = JSON.parse(JSON.stringify(AL())); al.map = al.map || {}; al.names = al.names || {};
    from = canonKey(from, al); to = canonKey(to, al); if (!from || !to || from == to) return;
    al.map[from] = to; if (show) al.names[to] = show; delete al.names[from];
    try { await saveAliases(al); nameMsg = "Merged. The leaderboard now counts them as one archer."; } catch (e) { nameMsg = "Couldn't save: " + ((e && e.message) || e); }
    dep.rerender();
  }
  function namesView() {
    const { byKey, groups } = nameIndex(), al = ALX(), sug = suggestions(groups);
    const merged = Object.entries(AL().map || {}).filter(([a, b]) => a != b);
    const nm = k => esc((al.names || {})[k] || (byKey[k] && byKey[k].name) || k.replace(/-/g, " "));
    const facts = g => `${[...g.divs].map(c => DIVISIONS[c]?.short || c).join(", ")} · ${g.stops.size} stop${g.stops.size == 1 ? "" : "s"}`;
    const all = Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
    return `<details class="emd"${namesOpen ? " open" : ""} id="srnamesd"><summary>Archer names: ${all.length} archer${all.length == 1 ? "" : "s"}${sug.length ? ` · <b>${sug.length} possible duplicate${sug.length == 1 ? "" : "s"}</b>` : ""}</summary>
      <p class="meta">Hosts type names their own way, so one archer can show up twice ("Jon Starks" and "Jonathan Starks"). Merge them here and the series counts all their scores together. Only names in the same bow style that never shot the same stop are suggested.</p>
      ${nameMsg ? `<p class="srmsg">${esc(nameMsg)}</p>` : ""}
      ${sug.length ? `<h4 style="margin:12px 0 4px">Possible duplicates</h4><ul class="srnames">${sug.map(([a, b, pk]) => `<li><div class="who"><b>${esc(a.name)}</b><span>${esc(facts(a))}</span></div><div class="who"><b>${esc(b.name)}</b><span>${esc(facts(b))}</span></div>
        <div class="row" style="margin:0;flex-wrap:wrap"><button class="btn sm" data-act="srmerge" data-from="${esc(b.k)}" data-to="${esc(a.k)}" data-show="${esc(a.name)}">Same: keep “${esc(a.name)}”</button><button class="btn sm" data-act="srmerge" data-from="${esc(a.k)}" data-to="${esc(b.k)}" data-show="${esc(b.name)}">Same: keep “${esc(b.name)}”</button><button class="btn ghost sm" data-act="srnosame" data-pk="${esc(pk)}">Different people</button></div></li>`).join("")}</ul>`
        : `<p class="meta">No possible duplicates right now.</p>`}
      <h4 style="margin:14px 0 6px">Merge two names yourself</h4>
      <datalist id="srnl">${all.map(g => `<option value="${esc(g.name)}">`).join("")}</datalist>
      <div class="srman"><label>Name as spelled<input id="srmfrom" list="srnl" placeholder="e.g. Jonathan Starks"></label><label>is the same archer as<input id="srmto" list="srnl" placeholder="e.g. Jon Starks"></label><button class="btn sm" data-act="srmanual">Merge</button></div>
      ${(al.auto || []).length ? `<h4 style="margin:16px 0 4px">Joined by Eyes on Score code</h4><p class="meta">Same Eyes on Score code and the same first name, and never at the same stop, so they're counted as one archer automatically. If they're really two people, tap Different people.</p><ul class="srnames">${al.auto.map(([a, b]) => `<li><span><b>${nm(a)}</b> → counted as <b>${nm(canonKey(b, al))}</b></span><button class="btn ghost sm" data-act="srnosame" data-pk="${esc([a, b].sort().join("|"))}">Different people</button></li>`).join("")}</ul>` : ""}
      ${merged.length ? `<h4 style="margin:16px 0 4px">Merged names</h4><ul class="srnames">${merged.map(([a, b]) => `<li><span><b>${nm(a)}</b> → counted as <b>${nm(canonKey(b, al))}</b></span><button class="btn ghost sm" data-act="srunmerge" data-k="${esc(a)}">Undo</button></li>`).join("")}</ul>` : ""}
    </details>`;
  }

  /* Returns true when it handled the click */
  function act(a, el) {
    const id = el && el.dataset ? el.dataset.id : null;
    if (a == "sradd") { found = null; draft = BLANK(); editId = null; msg.form = ""; dep.rerender(); return true; }
    if (a == "srcancel") { found = null; draft = null; editId = null; msg.form = ""; dep.rerender(); return true; }
    if (a == "srsave") { save(); return true; }
    if (a == "sredit") { found = null; const s = stops.find(x => x.id == id); if (!s) return true; draft = { ...BLANK(), ...s, ...(priv[id] || {}) }; draft.divs = [...(s.divs || [])]; draft.tlinked = s.tid ? s.tname : ""; editId = id; msg.form = ""; dep.rerender(); scrollTo(0, 0); return true; }
    if (a == "srdel") { if (armDel == id) del(id); else { armDel = id; dep.rerender(); } return true; }
    if (a == "srdelno") { armDel = null; dep.rerender(); return true; }
    if (a == "srfind") { const s = stops.find(x => x.id == id); if (!s) return true; draft = { ...BLANK(), ...s, ...(priv[id] || {}) }; draft.divs = [...(s.divs || [])]; draft.tlinked = s.tid ? s.tname : ""; editId = id; msg.form = ""; found = null; scrollTo(0, 0); search(); return true; }
    if (a == "srsearch") { search(); return true; }
    if (a == "srpick") { pick(el); return true; }
    if (a == "srunlink") { readForm(); draft.tid = ""; found = null; dep.rerender(); setTimeout(() => { const i = document.querySelector('#srform [name="tname"]'); if (i) { i.focus(); i.select(); } }, 0); return true; }
    if (a == "srpull") { pull(id); return true; }
    if (a == "srresave") { pull(id, false, true); return true; }
    if (a == "srauto") { setAuto(!autoOn); return true; }
    if (a == "srmerge") { namesOpen = true; merge(el.dataset.from, el.dataset.to, el.dataset.show); return true; }
    if (a == "srnosame") { namesOpen = true; const al = JSON.parse(JSON.stringify(AL())); al.no = [...new Set([...(al.no || []), el.dataset.pk])]; saveAliases(al).then(() => { nameMsg = "Got it. They stay separate."; dep.rerender(); }).catch(e => { nameMsg = "Couldn't save: " + ((e && e.message) || e); dep.rerender(); }); return true; }
    if (a == "srunmerge") { namesOpen = true; const al = JSON.parse(JSON.stringify(AL())); if (al.map) delete al.map[el.dataset.k]; saveAliases(al).then(() => { nameMsg = "Unmerged. They count as separate archers again."; dep.rerender(); }); return true; }
    if (a == "srmanual") {
      namesOpen = true; const f = document.getElementById("srmfrom"), t = document.getElementById("srmto");
      const fk = nameKey(f && f.value), tk = nameKey(t && t.value), { byKey } = nameIndex();
      if (!fk || !tk) { nameMsg = "Type both names."; dep.rerender(); return true; }
      if (!byKey[fk] && !Object.values(byKey).some(e => canonKey(e.sk, AL()) == fk)) { nameMsg = `No archer named “${f.value}” in the pulled scores.`; dep.rerender(); return true; }
      if (!byKey[tk] && !Object.values(byKey).some(e => canonKey(e.sk, AL()) == tk)) { nameMsg = `No archer named “${t.value}” in the pulled scores.`; dep.rerender(); return true; }
      merge(fk, tk, t.value.trim()); return true;
    }
    return false;
  }

  return { view, act, ensure, finalize, get stops() { return stops; }, get results() { return results; }, seriesId: SID };
}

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
import { SERIES, DIVISIONS, matchDivision } from "./events.js";
import { fetchEvent, findTournamentId } from "./scoring/eos.js";

const SID = Object.keys(SERIES)[0];
const CFG = SERIES[SID];
const STATUS = { upcoming: "Upcoming", live: "Live", final: "Final" };
const BLANK = () => ({ name: "", club: "", city: "", state: "", date: "", provider: "eos", tid: "", tname: "",
                       divs: [...CFG.divisions], status: "upcoming", hname: "", hemail: "", hphone: "", notes: "" });
const PUBLIC_KEYS = ["name", "club", "city", "state", "date", "provider", "tid", "tname", "divs", "status"];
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
.srres{font-size:13px;color:#bbb}.srres span{margin-right:10px;white-space:nowrap}`;

export function createSeriesAdmin(dep) {
  /* dep: { get: () => ({ fs, db, isAdmin, shared }), esc, rerender, toast, post } */
  let stops = [], priv = {}, results = {}, subs = [], started = "", err = "";
  let draft = null, editId = null, armDel = null, busy = {}, msg = {};
  const esc = dep.esc;

  try { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); } catch {}

  /* Keep what's typed in the form across screen refreshes */
  document.addEventListener("input", e => { if (draft && e.target.closest && e.target.closest("#srform")) readForm(); });
  document.addEventListener("change", e => { if (draft && e.target.closest && e.target.closest("#srform")) readForm(); });

  const local = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}") } catch { return {} } };
  const saveLocal = o => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(o)) } catch {} };

  function ensure() {
    const { fs, db, isAdmin, shared } = dep.get();
    const want = shared && db ? "fb" : "local";
    if (started == want) return;
    subs.forEach(u => { try { u() } catch {} }); subs = []; started = want; err = "";
    if (want == "local") {
      const L = local(); stops = L.stops || []; priv = L.priv || {}; results = L.results || {}; return;
    }
    subs.push(fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => {
      stops = s.docs.map(d => ({ id: d.id, ...d.data() })); dep.rerender();
    }, e => { err = e && e.code == "permission-denied" ? "rules" : (e && e.message) || "error"; dep.rerender(); }));
    subs.push(fs.onSnapshot(fs.collection(db, "series", SID, "results"), s => {
      results = {}; s.docs.forEach(d => { results[d.id] = d.data(); }); dep.rerender();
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
    draft.divs = [...f.querySelectorAll('input[name="div"]:checked')].map(x => x.value);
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

  function formView() {
    const d = draft, isNew = !editId;
    const opt = (v, l, cur) => `<option value="${v}"${cur == v ? " selected" : ""}>${l}</option>`;
    const inp = (k, label, extra = "") => `<label>${label}<input name="${k}" value="${esc(d[k] || "")}" ${extra}></label>`;
    return `<form id="srform" class="srform" onsubmit="return false">
      <h3 class="sec" style="margin:0">${isNew ? "Add a Ringer Series stop" : "Edit stop"}</h3>
      <div class="g2">${inp("name", "Event name", 'placeholder="e.g. Ringer Series: Austin" maxlength="80"')}${inp("club", "Host club", 'maxlength="80"')}</div>
      <div class="g2">${inp("city", "City", 'maxlength="60"')}${inp("state", "State", 'maxlength="2" placeholder="TX" style="text-transform:uppercase"')}
        <label>Date<input type="date" name="date" value="${esc(d.date || "")}"></label>
        <label>Status<select name="status">${Object.entries(STATUS).map(([v, l]) => opt(v, l, d.status)).join("")}</select></label></div>
      <fieldset><legend>Scoring</legend><div class="g2">
        <label>Scoring system<select name="provider">${opt("eos", "Eyes on Score", d.provider)}</select></label>
        ${inp("tid", "Tournament ID", 'placeholder="from the host or Eyes on Score"')}
        ${inp("tname", "…or exact tournament name", 'placeholder="as it appears on Eyes on Score"')}</div>
        <p class="meta" style="margin:8px 0 0">Give the ID if you have it. With only the name, use <b>Find ID</b> after saving.</p></fieldset>
      <fieldset><legend>Divisions at this stop</legend><div class="srchk">${CFG.divisions.map(c => `<label><input type="checkbox" name="div" value="${c}"${d.divs.includes(c) ? " checked" : ""}> ${esc(DIVISIONS[c].name)}</label>`).join("")}</div></fieldset>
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
    const canPull = s.tid && s.status != "final";
    return `<li class="srstop"><div class="srh"><div><b>${esc(s.name || "Unnamed stop")}</b><div class="meta">${esc(fmtDate(s.date))}${where(s) ? " · " + esc(where(s)) : ""}</div></div>
      <span class="srst ${esc(s.status || "upcoming")}">${esc(STATUS[s.status] || "Upcoming")}${s.status == "final" ? " 🔒" : ""}</span></div>
      <div class="srdivs">${(s.divs || []).map(c => `<span class="tag t-${c}">${esc(DIVISIONS[c]?.short || c)}</span>`).join("")}</div>
      <div class="meta">Eyes on Score: ${s.tid ? `ID <code>${esc(s.tid)}</code>` : s.tname ? `“${esc(s.tname)}” (no ID yet)` : "not linked yet"}${host ? ` · Host: ${host}` : ""}</div>
      ${resultSummary(s.id)}${m ? `<p class="srmsg${m.bad ? " bad" : ""}">${esc(m.t)}</p>` : ""}
      <div class="row" style="margin:0;flex-wrap:wrap">
        ${!s.tid && s.tname ? `<button class="btn ghost sm" data-act="srfind" data-id="${esc(s.id)}"${busy[s.id] ? " disabled" : ""}>Find ID</button>` : ""}
        ${canPull ? `<button class="btn ghost sm" data-act="srpull" data-id="${esc(s.id)}"${busy[s.id] ? " disabled" : ""}>${busy[s.id] ? "Pulling…" : "Pull scores now"}</button>` : ""}
        <button class="btn ghost sm" data-act="sredit" data-id="${esc(s.id)}">Edit</button>
        ${armed ? `<button class="btn ghost sm" data-act="srdelno">Cancel</button>` : ""}
        <button class="btn ${armed ? "" : "ghost "}sm" data-act="srdel" data-id="${esc(s.id)}">${armed ? "Yes, delete stop and its scores" : "Delete"}</button></div></li>`;
  }

  function view() {
    ensure();
    const L = sorted();
    const rulesNote = err == "rules" ? `<p class="srmsg bad">The database won't let the site read series stops yet. Add the Ringer Series rules in the Firebase console (see the steps Claude gave you), then refresh.</p>` : err ? `<p class="srmsg bad">${esc(err)}</p>` : "";
    return `<p class="cmint">Add each Ringer Series stop as hosts sign up. Stops show on the series calendar, and scores are pulled from the scoring system. Set a stop to <b>Final</b> when its results are checked: that locks its scores.</p>
      ${rulesNote}
      <p class="meta">${esc(CFG.name)} ${esc(CFG.season)} · best ${CFG.countBest} scores count · ${L.length} stop${L.length == 1 ? "" : "s"}${started == "local" ? " · saved on this device only (not connected to the shared league)" : ""}</p>
      ${draft ? formView() : `<div class="row"><button class="btn" data-act="sradd">+ Add Ringer Series stop</button></div>`}
      ${L.length ? `<ul class="srlist">${L.map(stopView).join("")}</ul>` : draft ? "" : `<p class="meta">No stops yet.</p>`}`;
  }

  function validate(d) {
    if (!String(d.name).trim()) return "Give the stop a name.";
    if (!d.date) return "Pick the date.";
    if (d.state && !/^[A-Za-z]{2}$/.test(d.state.trim())) return "Use the 2-letter state code, like TX.";
    if (!d.divs.length) return "Pick at least one division.";
    if (d.hemail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.hemail.trim())) return "The host email doesn't look right.";
    return "";
  }

  async function save() {
    readForm();
    const v = validate(draft); if (v) { msg.form = v; dep.rerender(); return; }
    msg.form = ""; busy.save = true; dep.rerender();
    const pub = {}; PUBLIC_KEYS.forEach(k => pub[k] = k == "divs" ? draft.divs : String(draft[k] || "").trim());
    pub.state = pub.state.toUpperCase(); pub.at = Date.now();
    const pv = {}; PRIVATE_KEYS.forEach(k => pv[k] = String(draft[k] || "").trim()); pv.series = SID; pv.at = Date.now();
    try {
      const { fs, db } = dep.get();
      if (started == "local") {
        const L = local(); L.stops = L.stops || []; L.priv = L.priv || {};
        const id = editId || "s" + Math.random().toString(36).slice(2, 9);
        L.stops = L.stops.filter(x => x.id != id).concat([{ id, ...pub }]); L.priv[id] = pv; saveLocal(L);
        stops = L.stops; priv = L.priv;
      } else {
        const ref = editId ? fs.doc(db, "series", SID, "stops", editId) : fs.doc(fs.collection(db, "series", SID, "stops"));
        await fs.setDoc(ref, pub);
        await fs.setDoc(fs.doc(db, "seriesPrivate", ref.id), pv);
      }
      dep.toast(editId ? "Stop saved" : "Stop added"); draft = null; editId = null;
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
    try { const tid = await findTournamentId(s.tname, dep.post); await setPublic(id, { tid }); msg[id] = { t: "Found it. Tournament linked." }; }
    catch (e) { msg[id] = { t: ((e && e.message) || "Not found") + ". Check the exact name, or ask the host for the tournament ID.", bad: 1 }; }
    busy[id] = false; dep.rerender();
  }

  /* Pulls every archer's qualification score for the stop's divisions. A round counts once every arrow is shot. */
  async function pull(id) {
    const s = stops.find(x => x.id == id); if (!s || !s.tid) return;
    if (s.status == "final") { msg[id] = { t: "This stop is Final, so its scores are locked. Edit it and set it back to Live to pull again.", bad: 1 }; dep.rerender(); return; }
    busy[id] = true; msg[id] = null; dep.rerender();
    try {
      const ev = await fetchEvent({ tournamentId: s.tid, post: dep.post, mapDivision: g => matchDivision(g, s.divs || []),
                                    cleanName: dep.cleanName, normName: dep.normName });
      const divs = {}; let n = 0, done = 0;
      for (const dv of ev.divisions) {
        const rows = dv.qualification.map(r => [r.name, r.run, r.x, r.six, r.shot, r.of]);
        divs[dv.code] = (divs[dv.code] || []).concat(rows); n += rows.length; done += dv.qualification.filter(r => r.of && r.shot >= r.of).length;
      }
      const doc = { at: Date.now(), tid: s.tid, divs: JSON.stringify(divs) };
      const { fs, db } = dep.get();
      if (started == "local") { const L = local(); L.results = L.results || {}; L.results[id] = doc; saveLocal(L); results = L.results; }
      else await fs.setDoc(fs.doc(db, "series", SID, "results", id), doc);
      const found = Object.keys(divs).length;
      msg[id] = found ? { t: `Pulled ${n} archer${n == 1 ? "" : "s"} in ${found} division${found == 1 ? "" : "s"} (${done} finished their round).` }
                      : { t: "Connected, but none of the tournament's divisions matched this stop's divisions. Check the divisions ticked for this stop.", bad: 1 };
    } catch (e) { msg[id] = { t: "Couldn't pull scores: " + ((e && e.message) || e), bad: 1 }; }
    busy[id] = false; dep.rerender();
  }

  /* Returns true when it handled the click */
  function act(a, el) {
    const id = el && el.dataset ? el.dataset.id : null;
    if (a == "sradd") { draft = BLANK(); editId = null; msg.form = ""; dep.rerender(); return true; }
    if (a == "srcancel") { draft = null; editId = null; msg.form = ""; dep.rerender(); return true; }
    if (a == "srsave") { save(); return true; }
    if (a == "sredit") { const s = stops.find(x => x.id == id); if (!s) return true; draft = { ...BLANK(), ...s, ...(priv[id] || {}) }; draft.divs = [...(s.divs || [])]; editId = id; msg.form = ""; dep.rerender(); scrollTo(0, 0); return true; }
    if (a == "srdel") { if (armDel == id) del(id); else { armDel = id; dep.rerender(); } return true; }
    if (a == "srdelno") { armDel = null; dep.rerender(); return true; }
    if (a == "srfind") { find(id); return true; }
    if (a == "srpull") { pull(id); return true; }
    return false;
  }

  return { view, act, ensure, get stops() { return stops; }, get results() { return results; }, seriesId: SID };
}

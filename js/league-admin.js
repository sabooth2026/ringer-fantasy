/* =====================================================================
   Ringer Fantasy Games: Commissioner tab for fantasy leagues
   Create, edit, open and close leagues. Each league is a Firestore
   document leagues/<id> (public read, commissioner write; rules in
   firestore-leagues.rules) and keeps its own teams and posts under it.
   ===================================================================== */
import { LEAGUES, TEAM_TEMPLATES, KIND_DIVISIONS, leagueFromDoc } from "./leagues.js";
import { DIVISIONS, ADULT_DIVS, YOUTH_DIVS } from "./events.js";
import { findTournamentId, findArchiveId } from "./scoring/eos2.js";

const LOCAL = "rfLeaguesLocal";
const STATUS = { draft: "Draft (hidden)", open: "Open", final: "Final" };
const BOWS = ["FC", "BH", "RC", "BB", "TR"];
const css = `
.lglist{list-style:none;padding:0;margin:8px 0 18px;display:grid;gap:10px}
.lgi{border:1px solid #333;border-radius:12px;padding:12px 14px;display:grid;gap:6px}
.lgi .h{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start}.lgi b{font-size:17px}
.lgst{font-size:12px;font-weight:800;letter-spacing:1px;border-radius:99px;padding:3px 9px;white-space:nowrap}
.lgst.draft{background:#2a2a33;color:#ccc}.lgst.open{background:#c40000;color:#fff}.lgst.final{background:#1f5f3a;color:#fff}.lgst.built{background:#0b2a6b;color:#fff}
.lgf{border:1px solid #444;border-radius:12px;padding:14px;display:grid;gap:12px;margin:8px 0 18px}
.lgf .g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}
.lgf label{display:grid;gap:4px;font-size:13px;color:#bbb}
.lgf input,.lgf select{font:inherit;font-size:15px;padding:8px 10px;border-radius:8px;border:1px solid #444;background:#111;color:#fff}
.lgf fieldset{border:1px solid #333;border-radius:10px;padding:10px;margin:0}.lgf legend{font-size:13px;color:#bbb;padding:0 6px}
.lgchk{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px}.lgchk label{display:flex;gap:6px;align-items:center;color:#ddd;font-size:14px}
.lgslots{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}
.lgmsg{font-size:13px;color:#9ec9ff}.lgmsg.bad{color:#ff8a8a}`;

const slug = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
const pad = n => String(n).padStart(2, "0");
const localParts = iso => { const d = iso ? new Date(iso) : null; if (!d || isNaN(d)) return ["", ""]; return [`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`]; };

export function createLeagueAdmin(dep) {
  /* dep: { get: () => ({ fs, db, isAdmin, shared }), esc, toast, rerender, current } */
  const esc = dep.esc;
  let docs = {}, started = "", err = "", draft = null, editId = null, armDel = null, busy = false, msg = "";
  try { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); } catch {}
  document.addEventListener("input", e => { if (draft && e.target.closest && e.target.closest("#lgform")) readForm(); });
  document.addEventListener("change", e => {
    if (!draft || !e.target.closest || !e.target.closest("#lgform")) return;
    const before = { kind: draft.kind, n: draft.team.length };
    readForm();
    if (e.target.name == "kind" && draft.kind != before.kind && !editId) { draft.divs = [...KIND_DIVISIONS[draft.kind]]; draft.team = [...TEAM_TEMPLATES[draft.kind]]; dep.rerender(true); }
    if (e.target.name == "teamSize") { const n = Math.max(1, Math.min(12, +e.target.value || 7)); while (draft.team.length < n) draft.team.push("FLEX"); draft.team.length = n; dep.rerender(true); }
  });

  const local = () => { try { return JSON.parse(localStorage.getItem(LOCAL) || "{}") } catch { return {} } };
  function ensure() {
    const { fs, db, shared } = dep.get(), want = shared && db ? "fb" : "local";
    if (started == want) return; started = want; err = "";
    if (want == "local") { docs = local(); return; }
    fs.onSnapshot(fs.collection(db, "leagues"), s => { docs = {}; s.docs.forEach(d => docs[d.id] = d.data()); dep.rerender(); },
      e => { err = e && e.code == "permission-denied" ? "rules" : (e && e.message) || "error"; dep.rerender(); });
  }

  const BLANK = () => ({ name: "", id: "", kind: "nextgen", status: "draft", evName: "", start: "", end: "", tid: "", tname: "", aid: "",
    divs: [...KIND_DIVISIONS.nextgen], team: [...TEAM_TEMPLATES.nextgen], captain: 1.5, lockDate: "", lockTime: "09:00",
    p1: "", p2: "", p3: "", photos: false });

  function readForm() {
    const f = document.getElementById("lgform"); if (!f || !draft) return;
    const v = n => { const el = f.querySelector(`[name="${n}"]`); return el ? el.value : undefined; };
    for (const k of ["name", "id", "kind", "status", "evName", "start", "end", "tid", "tname", "aid", "lockDate", "lockTime", "p1", "p2", "p3"]) { const x = v(k); if (x !== undefined) draft[k] = x; }
    const c = v("captain"); if (c !== undefined) draft.captain = +c || 1.5;
    draft.photos = !!(f.querySelector('[name="photos"]') || {}).checked;
    draft.divs = [...f.querySelectorAll('input[name="div"]:checked')].map(x => x.value);
    const slots = [...f.querySelectorAll('select[name="slot"]')].map(x => x.value); if (slots.length) slots.forEach((v, i) => { if (i < draft.team.length) draft.team[i] = v; });
    if (!editId && !draft.idTouched) draft.id = slug(draft.name);
  }

  function slotOptions(cur, divs) {
    const opts = [["FLEX", "Flex (any archer)"]];
    for (const b of BOWS) { const ds = divs.filter(d => DIVISIONS[d] && DIVISIONS[d].bow == b); if (ds.length > 1) opts.push(["BOW:" + b, `${DIVISIONS[b].name}, any age class`]); }
    for (const d of divs) opts.push([d, DIVISIONS[d] ? DIVISIONS[d].name : d]);
    if (!opts.some(o => o[0] == cur)) opts.push([cur, cur + " (not in this league's divisions)"]);
    return opts.map(([v, l]) => `<option value="${esc(v)}"${v == cur ? " selected" : ""}>${esc(l)}</option>`).join("");
  }

  function formView() {
    const d = draft, isNew = !editId;
    const inp = (k, label, extra = "") => `<label>${label}<input name="${k}" value="${esc(d[k] ?? "")}" ${extra}></label>`;
    const opt = (v, l, cur) => `<option value="${v}"${cur == v ? " selected" : ""}>${l}</option>`;
    return `<form id="lgform" class="lgf" onsubmit="return false">
      <h3 class="sec" style="margin:0">${isNew ? "Create a fantasy league" : "Edit league"}</h3>
      <div class="g2">${inp("name", "League name", 'placeholder="e.g. 2027 Next Gen Fantasy" maxlength="60"')}
        <label>Event type<select name="kind"${isNew ? "" : " disabled"}>${opt("ringer", "Texas Ringer", d.kind)}${opt("nextgen", "Texas Ringer Next Gen", d.kind)}</select></label>
        <label>Status<select name="status">${Object.entries(STATUS).map(([v, l]) => opt(v, l, d.status)).join("")}</select></label></div>
      <p class="meta" style="margin:-4px 0 0">Address: <code>texasringer.live/fantasy/?league=${esc(d.id || slug(d.name) || "…")}</code>. Draft leagues are hidden from players; set <b>Open</b> when you're ready for picks.</p>
      <fieldset><legend>Tournament</legend><div class="g2">
        ${inp("evName", "Event name", 'placeholder="e.g. 2027 Texas Ringer Next Gen" maxlength="80"')}
        <label>First day<input type="date" name="start" value="${esc(d.start)}"></label><label>Last day<input type="date" name="end" value="${esc(d.end)}"></label></div>
        <div class="g2" style="margin-top:10px">${inp("tid", "Eyes on Score tournament ID (new server)", 'placeholder="the number in its web address"')}${inp("tname", "…or exact tournament name", "")}
          <div style="display:flex;align-items:end"><button class="btn ghost sm" data-act="lgfind"${busy ? " disabled" : ""}>Find ID by name</button></div></div>
        <p class="meta" style="margin:8px 0 0">The archer list fills from this tournament's registrations (Commissioner → Archers &amp; results → Refresh archer list, inside the league).</p>
        <div class="g2" style="margin-top:10px">${inp("aid", "Archive ID (after the event)", 'placeholder="leave blank until the event is archived"')}
          <div style="display:flex;align-items:end"><button class="btn ghost sm" data-act="lgfinda"${busy ? " disabled" : ""}>Find in the archive by event name</button></div></div>
        <p class="meta" style="margin:8px 0 0">Once Eyes on Score archives the event, add its archive ID: the next pull brings in every final score and elimination match, so elimination points are complete.</p></fieldset>
      <fieldset><legend>Divisions</legend><div class="lgchk">${[...ADULT_DIVS, ...YOUTH_DIVS].map(c => `<label><input type="checkbox" name="div" value="${c}"${d.divs.includes(c) ? " checked" : ""}> ${esc(DIVISIONS[c].name)}</label>`).join("")}</div></fieldset>
      <fieldset><legend>Team</legend><div class="g2"><label>Number of picks<input type="number" name="teamSize" min="1" max="12" value="${d.team.length}"></label>
        <label>Captain multiplier<input type="number" name="captain" min="1" max="3" step="0.25" value="${esc(d.captain)}"></label></div>
        <div class="lgslots" style="margin-top:10px">${d.team.map((s, i) => `<label>Pick ${i + 1}<select name="slot">${slotOptions(s, d.divs)}</select></label>`).join("")}</div>
        ${editId ? `<p class="lgmsg bad" style="margin:8px 0 0">Changing the picks after players have made teams can leave their teams incomplete.</p>` : ""}</fieldset>
      <fieldset><legend>Lineups lock</legend><div class="g2"><label>Date<input type="date" name="lockDate" value="${esc(d.lockDate)}"></label><label>Time (your time zone)<input type="time" name="lockTime" value="${esc(d.lockTime)}"></label></div></fieldset>
      <fieldset><legend>Prizes</legend><div class="g2">${inp("p1", "1st place", 'maxlength="80"')}${inp("p2", "2nd place", 'maxlength="80"')}${inp("p3", "3rd place", 'maxlength="80"')}</div>
        <label style="display:flex;gap:8px;align-items:center;margin-top:10px;color:#ddd"><input type="checkbox" name="photos"${d.photos ? " checked" : ""}> Show player photos${d.kind == "nextgen" ? " (youth event: off by default)" : ""}</label></fieldset>
      ${msg ? `<p class="lgmsg${/couldn|refused|give|pick|need|must|first/i.test(msg) && !/found it/i.test(msg) ? " bad" : ""}">${esc(msg)}</p>` : ""}
      <div class="row" style="margin:0"><button class="btn" data-act="lgsave"${busy ? " disabled" : ""}>${busy ? "Saving…" : isNew ? "Create league" : "Save changes"}</button><button class="btn ghost" data-act="lgcancel">Cancel</button></div></form>`;
  }

  function itemView(id, L, built) {
    const lock = L.lockAt ? new Date(L.lockAt) : null, armed = armDel == id;
    const link = new URL(`../fantasy/?league=${encodeURIComponent(id)}`, import.meta.url).href;
    return `<li class="lgi"><div class="h"><div><b>${esc(L.name)}</b>${id == dep.current ? ` <span class="meta">(this page)</span>` : ""}<div class="meta">${esc(L.eventDef ? L.eventDef.name : "")}${lock ? ` · lineups lock ${esc(lock.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }))}` : ""} · ${L.team.length} picks · captain ${L.captain}×</div></div>
      <span class="lgst ${built ? "built" : esc(L.status)}">${built ? "Built in" : esc(STATUS[L.status] || L.status)}</span></div>
      ${built ? `<div class="meta">The 2026 league is part of the site's code and keeps its original data.</div>` : `<div class="meta">${L.eventDef.scoring.tournamentId ? `Eyes on Score ID ${esc(L.eventDef.scoring.tournamentId)}` : "No tournament linked yet"} · ${L.eventDef.divisions.length} divisions</div>`}
      <div class="row" style="margin:0;flex-wrap:wrap"><a class="btn ghost sm" href="${esc(link)}#${id == dep.current ? "commish" : "team"}">Open league</a>
        ${built ? "" : `<button class="btn ghost sm" data-act="lgedit" data-id="${esc(id)}">Edit</button>${armed ? `<button class="btn ghost sm" data-act="lgdelno">Cancel</button>` : ""}<button class="btn ${armed ? "" : "ghost "}sm" data-act="lgdel" data-id="${esc(id)}">${armed ? "Yes, delete league settings" : "Delete"}</button>`}</div></li>`;
  }

  function view() {
    ensure();
    const saved = Object.entries(docs).map(([id, d]) => [id, leagueFromDoc(id, d)]).sort((a, b) => String(b[1].lockAt).localeCompare(String(a[1].lockAt)));
    const built = Object.entries(LEAGUES).map(([id, L]) => [id, { ...L, eventDef: { name: "2026 Texas Ringer" } }]);
    return `<p class="cmint">Run a fantasy league for each Texas Ringer and Next Gen. Each league follows one tournament on the new Eyes on Score server, has its own teams, standings and trash talk, and locks at its own time.</p>
      ${err == "rules" ? `<p class="lgmsg bad">The database won't let the site read fantasy leagues yet. Add the fantasy league rules in the Firebase console (see the steps Claude gave you), then refresh.</p>` : err ? `<p class="lgmsg bad">${esc(err)}</p>` : ""}
      ${started == "local" ? `<p class="meta">Saved on this device only (not connected to the shared league).</p>` : ""}
      ${draft ? formView() : `<div class="row"><button class="btn" data-act="lgadd">+ Create fantasy league</button></div>`}
      <ul class="lglist">${saved.map(([id, L]) => itemView(id, L, false)).join("")}${built.map(([id, L]) => itemView(id, L, true)).join("")}</ul>`;
  }

  function validate(d) {
    if (!d.name.trim()) return "Give the league a name.";
    if (!/^[a-z0-9-]{3,40}$/.test(d.id)) return "The address needs 3–40 letters, numbers or dashes.";
    if (!editId && (docs[d.id] || LEAGUES[d.id])) return "There's already a league with that address. Change the name.";
    if (!d.lockDate || !d.lockTime) return "Pick when lineups lock.";
    if (!d.divs.length) return "Pick at least one division.";
    if (d.team.some(s => s != "FLEX" && !(s.startsWith("BOW:") ? d.divs.some(x => DIVISIONS[x] && DIVISIONS[x].bow == s.slice(4)) : d.divs.includes(s)))) return "One of the picks uses a division this league doesn't have. Fix the picks or the divisions.";
    return "";
  }

  async function save() {
    readForm(); const v = validate(draft); if (v) { msg = v; dep.rerender(true); return; }
    busy = true; msg = ""; dep.rerender(true);
    const lock = new Date(`${draft.lockDate}T${draft.lockTime}`);
    const doc = { name: draft.name.trim(), kind: draft.kind, status: draft.status, teamSize: draft.team.length, team: draft.team, captain: +draft.captain || 1.5,
      prizes: { 1: draft.p1.trim(), 2: draft.p2.trim(), 3: draft.p3.trim() }, photos: !!draft.photos, at: Date.now(),
      event: { name: (draft.evName || draft.name).trim(), season: (draft.start || draft.lockDate).slice(0, 4), start: draft.start || draft.lockDate, end: draft.end || draft.start || draft.lockDate,
               divisions: draft.divs, provider: "eos2", tournamentId: String(draft.tid || "").trim(), archiveId: String(draft.aid || "").trim() } };
    try {
      const { fs, db } = dep.get();
      if (started == "local") { const L = local(); L[draft.id] = { ...doc, lockAt: lock.toISOString() }; localStorage.setItem(LOCAL, JSON.stringify(L)); docs = L; }
      else await fs.setDoc(fs.doc(db, "leagues", draft.id), { ...doc, lockAt: fs.Timestamp.fromDate(lock) });
      dep.toast(editId ? "League saved" : "League created"); draft = null; editId = null;
    } catch (e) { msg = e && e.code == "permission-denied" ? "The database refused the save. Check the fantasy league rules are published in the Firebase console." : "Couldn't save: " + ((e && e.message) || e); }
    busy = false; dep.rerender(true);
  }

  async function find() {
    readForm(); if (!draft.tname.trim()) { msg = "Type the exact tournament name first."; dep.rerender(true); return; }
    busy = true; msg = ""; dep.rerender(true);
    try { draft.tid = await findTournamentId(draft.tname.trim()); msg = "Found it. Tournament linked."; } catch (e) { msg = (e && e.message) || "Not found"; }
    busy = false; dep.rerender(true);
  }

  async function findA() {
    readForm(); const n = (draft.evName || draft.name).trim(); if (!n) { msg = "Type the event name first."; dep.rerender(true); return; }
    busy = true; msg = ""; dep.rerender(true);
    try { draft.aid = await findArchiveId(n); msg = "Found it in the archive. Save to use its final results."; } catch (e) { msg = ((e && e.message) || "Not found") + ". The event name must match the archive exactly, or paste the ID."; }
    busy = false; dep.rerender(true);
  }

  async function del(id) {
    try {
      const { fs, db } = dep.get();
      if (started == "local") { const L = local(); delete L[id]; localStorage.setItem(LOCAL, JSON.stringify(L)); docs = L; }
      else await fs.deleteDoc(fs.doc(db, "leagues", id));
      dep.toast("League settings deleted");
    } catch (e) { dep.toast("Couldn't delete: " + ((e && e.message) || e)); }
    armDel = null; dep.rerender(true);
  }

  function act(a, el) {
    const id = el && el.dataset ? el.dataset.id : null;
    if (a == "lgadd") { draft = BLANK(); editId = null; msg = ""; dep.rerender(true); return true; }
    if (a == "lgcancel") { draft = null; editId = null; msg = ""; dep.rerender(true); return true; }
    if (a == "lgsave") { save(); return true; }
    if (a == "lgfind") { find(); return true; }
    if (a == "lgfinda") { findA(); return true; }
    if (a == "lgedit") {
      const L = leagueFromDoc(id, docs[id] || {}), [ld, lt] = localParts(L.lockAt);
      draft = { name: L.name, id, idTouched: true, kind: L.kind, status: L.status, evName: L.eventDef.name, start: L.eventDef.dates.start, end: L.eventDef.dates.end,
        tid: L.eventDef.scoring.tournamentId, tname: "", aid: L.eventDef.scoring.archiveId || "", divs: [...L.eventDef.divisions], team: [...L.team], captain: L.captain, lockDate: ld, lockTime: lt,
        p1: (L.prizes || {})[1] || "", p2: (L.prizes || {})[2] || "", p3: (L.prizes || {})[3] || "", photos: L.photos };
      editId = id; msg = ""; dep.rerender(true); scrollTo(0, 0); return true;
    }
    if (a == "lgdel") { if (armDel == id) del(id); else { armDel = id; dep.rerender(true); } return true; }
    if (a == "lgdelno") { armDel = null; dep.rerender(true); return true; }
    return false;
  }
  return { view, act };
}

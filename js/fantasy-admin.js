/* =====================================================================
   Commissioner page: 🎯 Fantasy tab for a tournament with fantasy turned on.
   The game is the fantasy league leagues/<event id>; its tournament details
   (name, dates, divisions, Eyes on Score link) come from the event itself.
   Sections: the game (status, lineup lock, link), players and teams,
   the archer list, and game settings (picks, captain, lock time, prizes).
   ===================================================================== */
import { DIVISIONS } from "./events.js";
import { TEAM_TEMPLATES, RINGER_SCORING, leagueFromDoc } from "./leagues.js";
import { fetchRoster, mergeRoster } from "./roster.js";
import { findArchiveId } from "./scoring/eos2.js";

const LOCAL = "rfLeaguesLocal";
const BOWS = ["FC", "BH", "RC", "BB", "TR"];
const STATUS = { draft: "Draft (hidden)", open: "Open", final: "Final" };
const LOCKS = { auto: "Lock at the time", open: "Keep open", locked: "Locked now" };
const pad = n => String(n).padStart(2, "0");
const lget = k => { try { return JSON.parse(localStorage.getItem(k) || "{}") } catch { return {} } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };

/* dep: { get: () => ({ fs, db, local }), esc, toast, rerender, errText, root } */
export function createFantasyAdmin(dep) {
  const esc = dep.esc;
  let docs = {}, started = "", subs = {}, teams = {}, contacts = {}, rosters = {}, states = {};
  let draft = null, draftFor = "", open = false, busy = {}, msg = {}, arm = null, rosterTry = {};

  /* ---- data ---- */
  function ensure() {
    const { fs, db, local } = dep.get(), want = local ? "local" : db ? "fb" : "";
    if (!want || started == want) { if (want == "local") docs = lget(LOCAL); return; }
    started = want;
    if (want == "local") { docs = lget(LOCAL); return; }
    fs.onSnapshot(fs.collection(db, "leagues"), s => { docs = {}; s.docs.forEach(d => docs[d.id] = d.data()); dep.rerender(); }, () => {});
  }
  function watch(lid) {
    if (subs[lid]) return; subs[lid] = 1;
    const { fs, db, local } = dep.get();
    if (local) { const r = lget("rfRoster:" + lid); try { rosters[lid] = { at: +r.at || 0, list: JSON.parse(r.list || "[]") }; } catch { rosters[lid] = { at: 0, list: [] }; } teams[lid] = []; contacts[lid] = {}; states[lid] = {}; return; }
    fs.onSnapshot(fs.collection(db, "leagues", lid, "teams"), s => { teams[lid] = s.docs.map(d => ({ id: d.id, ...d.data() })); dep.rerender(); }, () => { teams[lid] = []; });
    fs.onSnapshot(fs.collection(db, "leagues", lid, "contacts"), s => { contacts[lid] = {}; s.docs.forEach(d => contacts[lid][d.id] = d.data()); dep.rerender(); }, () => { contacts[lid] = {}; });
    fs.onSnapshot(fs.doc(db, "leagues", lid, "league", "roster"), d => { const x = d.exists() ? d.data() : {}; let list = []; try { list = JSON.parse(x.list || "[]"); } catch {} rosters[lid] = { at: +x.at || 0, list }; dep.rerender(); }, () => {});
    fs.onSnapshot(fs.doc(db, "leagues", lid, "league", "state"), d => { states[lid] = d.exists() ? d.data() : {}; dep.rerender(); }, () => {});
  }
  const L = lid => docs[lid] ? leagueFromDoc(lid, docs[lid]) : null;

  /* The tournament block saved on the league, from the event */
  const eventBlock = (ev, archiveId) => ({ name: ev.name, season: String(ev.date || "").slice(0, 4), start: ev.date || "", end: ev.end || ev.date || "",
    divisions: ev.divs, provider: "eos2", tournamentId: String(ev.tid || ""), archiveId: String(archiveId ?? ""),
    showBales: ev.showBales === true, status: ev.status || "upcoming" });

  async function saveLeague(lid, doc, lockDate, lockTime) {
    const { fs, db, local } = dep.get(), lock = new Date(`${lockDate}T${lockTime}`);
    if (local) { const A = lget(LOCAL); A[lid] = { ...(A[lid] || {}), ...doc, lockAt: lock.toISOString() }; lset(LOCAL, A); docs = A; return; }
    await fs.setDoc(fs.doc(db, "leagues", lid), { ...doc, lockAt: fs.Timestamp.fromDate(lock) }, { merge: true });
  }
  /* Called when the event's details change, so the game follows the event */
  async function syncEvent(lid, ev) {
    const cur = docs[lid]; if (!cur) return;
    const { fs, db, local } = dep.get(), block = eventBlock(ev, (cur.event || {}).archiveId || "");
    if (local) { const A = lget(LOCAL); if (A[lid]) { A[lid].event = block; lset(LOCAL, A); docs = A; } return; }
    await fs.setDoc(fs.doc(db, "leagues", lid), { event: block, at: Date.now() }, { merge: true });
  }
  async function setLock(lid, v) {
    const { fs, db, local } = dep.get();
    if (local) { states[lid] = { ...(states[lid] || {}), lock: v }; return; }
    await fs.setDoc(fs.doc(db, "leagues", lid, "league", "state"), { lock: v }, { merge: true });
  }
  async function saveRoster(lid, list) {
    const { fs, db, local } = dep.get(), doc = { at: Date.now(), list: JSON.stringify(list) };
    if (local) { lset("rfRoster:" + lid, doc); rosters[lid] = { at: doc.at, list }; return; }
    await fs.setDoc(fs.doc(db, "leagues", lid, "league", "roster"), doc);
  }
  /* Keeps the saved archer list up to date while a commissioner has this tab open (at most every 5 minutes) */
  async function refreshRoster(lid, ev, force) {
    const R = rosters[lid]; if (!ev.tid || !R) return;
    if (!force && (rosterTry[lid] && Date.now() - rosterTry[lid] < 5 * 60e3)) return;
    rosterTry[lid] = Date.now(); busy.roster = true;
    try {
      let fresh = await fetchRoster({ tournamentId: ev.tid, allowed: ev.divs });
      /* bale numbers stay out of the saved (public) archer list until the commissioner shows them */
      if (!(ev.showBales === true || ev.status == "live" || ev.status == "final")) fresh = fresh.map(a => ({ ...a, b: "" }));
      const m = mergeRoster(R.list, fresh);
      if (JSON.stringify(m.list) != JSON.stringify(R.list)) { await saveRoster(lid, m.list); msg.roster = { t: `Archer list saved: ${fresh.length} on the scoreboard${m.added ? `, ${m.added} new` : ""}${m.moved ? `, ${m.moved} changed division` : ""}${m.out ? `, ${m.out} withdrew` : ""}.` }; }
      else if (force) msg.roster = { t: "Archer list is up to date." };
    } catch (e) { msg.roster = { t: "Couldn't refresh the archer list: " + ((e && e.message) || e), bad: 1 }; }
    busy.roster = false; dep.rerender();
  }

  /* ---- the settings form ---- */
  function slotOptions(cur, divs) {
    const opts = [["FLEX", "Flex (any archer)"]];
    for (const b of BOWS) { const ds = divs.filter(d => DIVISIONS[d] && DIVISIONS[d].bow == b); if (ds.length > 1) opts.push(["BOW:" + b, `${DIVISIONS[b].name}, any age class`]); }
    for (const d of divs) opts.push([d, DIVISIONS[d] ? DIVISIONS[d].name : d]);
    if (!opts.some(o => o[0] == cur)) opts.push([cur, cur + " (not in this event)"]);
    return opts.map(([v, l]) => `<option value="${esc(v)}"${v == cur ? " selected" : ""}>${esc(l)}</option>`).join("");
  }
  function newDraft(ev, firstLine) {
    const lg = L(ev.lid);
    if (lg) {
      const d = new Date(lg.lockAt);
      return { name: lg.name, status: lg.status, team: [...lg.team], captain: lg.captain, lockDate: isNaN(d) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
        lockTime: isNaN(d) ? "09:00" : `${pad(d.getHours())}:${pad(d.getMinutes())}`, p1: lg.prizes[1] || "", p2: lg.prizes[2] || "", p3: lg.prizes[3] || "", photos: lg.photos, aid: lg.eventDef.scoring.archiveId || "" };
    }
    const kind = ev.kind == "nextgen" ? "nextgen" : "ringer";
    return { name: `${ev.name} Fantasy`, status: "draft", team: [...TEAM_TEMPLATES[kind]], captain: 1.5,
      lockDate: (firstLine && firstLine.date) || ev.date || "", lockTime: (firstLine && firstLine.time) || "09:00", p1: "", p2: "", p3: "", photos: kind != "nextgen", aid: "" };
  }
  function readForm() {
    const f = document.getElementById("fzform"); if (!f || !draft) return;
    const v = n => { const el = f.querySelector(`[name="${n}"]`); return el ? el.value : undefined; };
    for (const k of ["name", "status", "lockDate", "lockTime", "p1", "p2", "p3", "aid"]) { const x = v(k); if (x !== undefined) draft[k] = x; }
    const c = v("captain"); if (c !== undefined) draft.captain = +c || 1.5;
    const ph = f.querySelector('[name="photos"]'); if (ph) draft.photos = ph.checked;
    [...f.querySelectorAll('select[name="slot"]')].forEach((el, i) => { if (i < draft.team.length) draft.team[i] = el.value; });
  }
  document.addEventListener("input", e => { if (draft && e.target.closest && e.target.closest("#fzform")) readForm(); });
  document.addEventListener("change", e => {
    if (!draft || !e.target.closest || !e.target.closest("#fzform")) return;
    readForm();
    if (e.target.name == "teamSize") { const n = Math.max(1, Math.min(12, +e.target.value || 7)); while (draft.team.length < n) draft.team.push("FLEX"); draft.team.length = n; dep.rerender(true); }
  });

  function formView(ev, isNew) {
    const d = draft, inp = (k, l, x = "") => `<label>${l}<input name="${k}" value="${esc(d[k] ?? "")}" ${x}></label>`;
    const opt = (v, l, c) => `<option value="${v}"${c == v ? " selected" : ""}>${esc(l)}</option>`;
    const lg = L(ev.lid), hasTeams = (teams[ev.lid] || []).length;
    return `<form id="fzform" class="cmf" onsubmit="return false">
      <div class="g2">${inp("name", "Game name", 'maxlength="60"')}<label>Status<select name="status">${Object.entries(STATUS).map(([v, l]) => opt(v, l, d.status)).join("")}</select></label></div>
      <p class="meta">Draft games are hidden from players. Set <b>Open</b> when you're ready for picks, and <b>Final</b> after the event.</p>
      <fieldset><legend>Team</legend><div class="g2"><label>Number of picks<input type="number" name="teamSize" min="1" max="12" value="${d.team.length}"></label>
        <label>Captain multiplier<input type="number" name="captain" min="1" max="3" step="0.25" value="${esc(d.captain)}"></label></div>
        <div class="fzslots">${d.team.map((s, i) => `<label>Pick ${i + 1}<select name="slot">${slotOptions(s, ev.divs)}</select></label>`).join("")}</div>
        ${!isNew && hasTeams ? `<p class="bad">${hasTeams} team${hasTeams == 1 ? " has" : "s have"} already been made. Changing the picks can leave them incomplete.</p>` : ""}</fieldset>
      <fieldset><legend>Lineups lock</legend><div class="g2"><label>Date<input type="date" name="lockDate" value="${esc(d.lockDate)}"></label><label>Time (your time zone)<input type="time" name="lockTime" value="${esc(d.lockTime)}"></label></div>
        <p class="meta">Usually the first shooting line. Picks can't change after this.</p></fieldset>
      <fieldset><legend>Fantasy prizes</legend><div class="g2">${inp("p1", "1st place", 'maxlength="80" placeholder="e.g. $100 gift card"')}${inp("p2", "2nd place", 'maxlength="80"')}${inp("p3", "3rd place", 'maxlength="80"')}</div>
        <p class="meta">Shown on the game's Prizes tab. Leave blank to hide.</p>
        <label class="ck" style="margin-top:8px"><input type="checkbox" name="photos"${d.photos ? " checked" : ""}> Show player photos${ev.kind == "nextgen" ? " (youth event: off by default)" : ""}</label></fieldset>
      ${isNew ? "" : `<fieldset><legend>After the event</legend><div class="srfind">${inp("aid", "Eyes on Score archive ID", 'placeholder="leave blank until Eyes on Score archives the event"')}<button class="btn ghost" data-fz="findarch">Find in archive</button></div>
        <p class="meta">Once the event is in the Eyes on Score archive, the final scores and every elimination match come from there.</p></fieldset>`}
      ${msg.form ? `<p class="${msg.form.bad ? "bad" : "ok"}">${esc(msg.form.t)}</p>` : ""}
      <div class="row"><button class="btn" data-fz="save"${busy.save ? " disabled" : ""}>${busy.save ? "Saving…" : isNew ? "Create the game" : "Save settings"}</button>${isNew ? "" : `<button class="btn ghost" data-fz="close">Cancel</button>`}</div></form>`;
  }

  function validate(ev) {
    const d = draft;
    if (!String(d.name).trim()) return "Give the game a name.";
    if (!d.lockDate || !d.lockTime) return "Pick when lineups lock.";
    if (d.team.some(s => s != "FLEX" && !(s.startsWith("BOW:") ? ev.divs.some(x => DIVISIONS[x] && DIVISIONS[x].bow == s.slice(4)) : ev.divs.includes(s)))) return "One of the picks uses a division this event doesn't have.";
    return "";
  }

  /* ---- views ---- */
  /* ev: { lid, name, kind, date, end, divs, tid, eventKey } ; firstLine: first shooting time from Eyes on Score */
  function view(ev, firstLine) {
    ensure(); watch(ev.lid);
    const lg = L(ev.lid), link = dep.root + "fantasy/?league=" + encodeURIComponent(ev.lid);
    if (draftFor != ev.lid) { draft = null; draftFor = ev.lid; open = false; msg = {}; }
    if (!lg) {
      if (!draft) draft = newDraft(ev, firstLine);
      return `<section class="cmcard"><h3>🎯 Set up the fantasy game</h3><p class="meta">Players pick a team of archers from this event and score points from qualification and eliminations. The tournament details and the archer list come from the event and Eyes on Score.</p>${formView(ev, true)}</section>`;
    }
    const st = states[ev.lid] || {}, lockV = ["auto", "open", "locked"].includes(st.lock) ? st.lock : "auto";
    const lockAt = new Date(lg.lockAt), now = Date.now(), isLocked = lockV == "locked" || (lockV != "open" && now >= +lockAt);
    const T = (teams[ev.lid] || []).slice().sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
    const C = contacts[ev.lid] || {}, R = rosters[ev.lid] || { list: [] }, byId = {}; R.list.forEach(a => byId[a.id] = a);
    if (lg.status != "final" && R && ev.tid) refreshRoster(ev.lid, ev);
    const size = lg.team.length;
    const issue = t => { const n = (t.picks || []).filter(Boolean).length, out = (t.picks || []).filter(id => id && byId[id] && byId[id].out).length;
      return [!String(t.name || "").trim() ? "no team name" : "", n < size ? `${n}/${size} picks` : "", t.cap == null || t.cap === "" ? "no captain" : "", out ? `${out} withdrawn archer${out == 1 ? "" : "s"}` : ""].filter(Boolean); };
    const withIssues = T.filter(t => issue(t).length).length;
    const emails = T.map(t => C[t.id] && C[t.id].email).filter(Boolean);
    const lockTxt = lockAt.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    return `<section class="cmcard"><div class="evh"><div><h3>🎯 ${esc(lg.name)}</h3><div class="meta">${size} picks · captain ${lg.captain}× · ${T.length} team${T.length == 1 ? "" : "s"}${lg.prizes[1] ? ` · 1st: ${esc(lg.prizes[1])}` : ""}</div></div>
        <span class="st ${lg.status == "open" ? "live" : lg.status == "final" ? "final" : ""}">${esc(STATUS[lg.status] || lg.status)}</span></div>
      <div class="row"><a class="btn" href="${esc(link)}#${lg.status == "open" && !isLocked ? "team" : "standings"}" target="_blank" rel="noopener">Open the game</a><button class="btn ghost" data-a="copy" data-k="${esc(link)}">Copy link for players</button>
        <button class="btn ghost" data-fz="settings">${open ? "Hide settings" : "⚙️ Game settings"}</button></div>
      ${lg.status == "draft" ? `<p class="bad">Draft: players can't see this game yet. Open ⚙️ Game settings and set the status to Open.</p>` : ""}
      <h4 class="cmh4">Lineups</h4><p class="meta">${isLocked ? `🔒 Locked${lockV == "locked" ? " (you locked them)" : ` since ${esc(lockTxt)}`}` : `🔓 Open until ${lockV == "open" ? "you lock them" : esc(lockTxt)}`}.</p>
      <div class="seg">${Object.entries(LOCKS).map(([k, v]) => `<button class="${lockV == k ? "on upcoming" : ""}" data-fz="lock" data-k="${k}">${v}</button>`).join("")}</div>
      <p class="ok">✅ Points come straight from Eyes on Score on every player's phone and every TV, so there's nothing to pull.</p>
      ${msg.top ? `<p class="${msg.top.bad ? "bad" : "ok"}">${esc(msg.top.t)}</p>` : ""}</section>
      ${open ? `<section class="cmcard"><h3>⚙️ Game settings</h3>${(draft = draft || newDraft(ev, firstLine), formView(ev, false))}</section>` : ""}
      <section class="cmcard"><h3>👥 Players and teams</h3>
        <div class="cstats"><div><b>${T.length}</b>teams</div><div class="${withIssues ? "warn" : ""}"><b>${withIssues}</b>with issues</div><div><b>${emails.length}</b>emails</div></div>
        ${emails.length ? `<div class="row"><button class="btn ghost sm" data-a="copy" data-k="${esc(emails.join(", "))}">Copy all ${emails.length} emails</button><span class="meta">For reminders before the lock and prize winners after.</span></div>` : ""}
        ${T.length ? `<div class="tblw"><table class="atbl"><thead><tr><th>Team</th><th>Player</th><th>Email</th><th>Status</th><th></th></tr></thead><tbody>
          ${T.map(t => { const is = issue(t), a = arm == "rm:" + t.id; return `<tr><td><b>${esc(t.name || "(no name)")}</b></td><td>${esc(t.owner || "")}</td><td>${esc((C[t.id] || {}).email || "")}</td><td>${is.length ? `<span class="warnt">⚠ ${esc(is.join(", "))}</span>` : `<span class="okt">✓ Ready</span>`}</td>
            <td class="n">${a ? `<button class="btn ghost sm" data-fz="disarm">Keep</button>` : ""}<button class="btn ${a ? "danger" : "ghost"} sm" data-fz="rmteam" data-k="${esc(t.id)}">${a ? "Yes, remove" : "Remove"}</button></td></tr>`; }).join("")}</tbody></table></div>`
          : `<p class="meta">No teams yet. ${lg.status == "open" ? "Share the link so players can make their teams." : ""}</p>`}
        ${msg.teams ? `<p class="${msg.teams.bad ? "bad" : "ok"}">${esc(msg.teams.t)}</p>` : ""}</section>
      <section class="cmcard"><h3>🏹 Archer list</h3><p class="meta">Players pick from this list. It's kept up to date from the Eyes on Score scoreboard (new registrations, withdrawals, division changes) and teams keep their picks.</p>
        <p>${R.list.filter(a => !a.out).length} archers${R.list.some(a => a.out) ? ` · ${R.list.filter(a => a.out).length} withdrawn or moved` : ""}${R.at ? ` · saved ${esc(new Date(R.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}` : ""}</p>
        ${!ev.tid ? `<p class="bad">Link the Eyes on Score tournament in ⚙️ Details to fill the archer list.</p>` : `<div class="row"><button class="btn ghost sm" data-fz="roster"${busy.roster ? " disabled" : ""}>${busy.roster ? "Refreshing…" : "↻ Refresh now"}</button></div>`}
        ${msg.roster ? `<p class="${msg.roster.bad ? "bad" : "meta"}">${esc(msg.roster.t)}</p>` : ""}</section>`;
  }

  async function act(a, el, ev) {
    const k = el && el.dataset.k;
    if (a == "settings") { open = !open; if (open) draft = newDraft(ev); msg.form = null; dep.rerender(true); return; }
    if (a == "close") { open = false; draft = null; dep.rerender(true); return; }
    if (a == "disarm") { arm = null; dep.rerender(true); return; }
    if (a == "save") {
      readForm(); const v = validate(ev); if (v) { msg.form = { t: v, bad: 1 }; dep.rerender(true); return; }
      const isNew = !docs[ev.lid];
      busy.save = true; msg.form = null; dep.rerender(true);
      const d = draft, doc = { name: d.name.trim().slice(0, 60), kind: ev.kind == "nextgen" ? "nextgen" : "ringer", status: d.status, teamSize: d.team.length, team: d.team, captain: +d.captain || 1.5,
        prizes: { 1: d.p1.trim(), 2: d.p2.trim(), 3: d.p3.trim() }, photos: !!d.photos, scoring: RINGER_SCORING, at: Date.now(), event: eventBlock(ev, isNew ? "" : String(d.aid || "").trim()) };
      try { await saveLeague(ev.lid, doc, d.lockDate, d.lockTime); dep.toast(isNew ? "Fantasy game created" : "Settings saved"); open = false; draft = null; if (isNew) setTimeout(() => refreshRoster(ev.lid, ev, true), 300); }
      catch (e) { msg.form = { t: dep.errText(e), bad: 1 }; }
      busy.save = false; dep.rerender(true); return;
    }
    if (a == "findarch") {
      readForm(); msg.form = { t: "Searching the archive…" }; dep.rerender(true);
      try { draft.aid = await findArchiveId(ev.name); msg.form = { t: "Found it in the archive. Save settings to use its final results." }; }
      catch (e) { msg.form = { t: ((e && e.message) || "Not found") + ". It may not be archived yet, or its name differs: paste the ID from Eyes on Score.", bad: 1 }; }
      dep.rerender(true); return;
    }
    if (a == "lock") { try { await setLock(ev.lid, k); msg.top = { t: k == "auto" ? "Lineups lock at the set time." : k == "open" ? "Lineups stay open until you lock them." : "Lineups are locked." }; } catch (e) { msg.top = { t: dep.errText(e), bad: 1 }; } dep.rerender(true); return; }
    if (a == "roster") { refreshRoster(ev.lid, ev, true); return; }
    if (a == "rmteam") {
      if (arm != "rm:" + k) { arm = "rm:" + k; dep.rerender(true); return; }
      try { const { fs, db, local } = dep.get(); if (!local) await fs.deleteDoc(fs.doc(db, "leagues", ev.lid, "teams", k)); else teams[ev.lid] = (teams[ev.lid] || []).filter(t => t.id != k); msg.teams = { t: "Team removed." }; }
      catch (e) { msg.teams = { t: dep.errText(e), bad: 1 }; }
      arm = null; dep.rerender(true); return;
    }
  }
  return { view, act, syncEvent, hasGame: lid => { ensure(); return !!docs[lid]; } };
}

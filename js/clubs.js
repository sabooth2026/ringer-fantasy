/* =====================================================================
   Archer clubs (the team or club an archer shoots for)
   Saved in eventInfo/archer-clubs = { clubs: { <name key>: { c, n, s, at } } }
     c: the club ("" = the commissioner chose no club)   n: the archer's name as shown
     s: "eos" (the first club they entered in Eyes on Score) or "cm" (set by a commissioner)
   The first club an archer enters in Eyes on Score is saved and stays, even if they enter
   a different one later. A commissioner can add or change any archer's club, and that wins.
   Saving needs a commissioner, so it happens from the Commissioner page. Until a club is
   saved, public pages show the one Eyes on Score has right now.
   ===================================================================== */
import { nameKey, canonKey } from "./series-core.js";
import { EOS2_API } from "./scoring/eos2.js";

export const CLUB_KEY = "archer-clubs";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const cleanClub = s => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 60);

/* Style C: Ringer red, next to the name (its own line on phones, or when asked with blk) */
export const CLUB_CSS = `.club{color:#ff6b6b;font-size:.82em;font-weight:500;margin-left:6px;font-style:normal}.club.blk{display:block;margin:2px 0 0}
.stflag{display:inline-block;width:20px;height:13px;object-fit:cover;vertical-align:-1px;margin-left:7px;border-radius:2px;box-shadow:0 0 0 1px rgba(255,255,255,.25)}.sttag{width:auto;height:auto;font:600 10px/1 system-ui,sans-serif;padding:2px 4px;background:#2b2b30;color:#fff;vertical-align:1px}.stflag.big{width:30px;height:20px;vertical-align:-2px;margin-left:10px}
@media(max-width:640px){.club{display:block;margin:2px 0 0}}.clubh{display:block;color:#ff6b6b;font-size:18px;margin-top:4px;font-family:inherit}`;
let cssDone = false;
export function addClubCss() { if (cssDone) return; cssDone = true; try { const st = document.createElement("style"); st.textContent = CLUB_CSS; document.head.appendChild(st); } catch {} }

/* The club to show for an archer: saved first (commissioner's or the first one), then what Eyes on Score has now */
export function clubFor(map, name, al, live) {
  const k = nameKey(name); if (!k) return "";
  const ck = al ? canonKey(k, al) : k, M = map || {}, L = live || {};
  const e = M[ck] || M[k];
  if (e && e.c != null) return cleanClub(e.c);
  return cleanClub(L[ck] || L[k]);
}
/* ---------- Home state, shown as a small flag next to the name ---------- */
export const STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
/* "TX", "tx", "Texas" or "TX - Texas" all become "TX"; anything else is no state */
const STATE_BY_NAME = Object.fromEntries(Object.entries(STATES).map(([c, n]) => [n.toUpperCase(), c]));
export const cleanState = s => { const v = String(s ?? "").trim().toUpperCase().replace(/\./g, ""); if (STATES[v]) return v;
  if (STATE_BY_NAME[v]) return STATE_BY_NAME[v]; const m = v.match(/^([A-Z]{2})\b/); return m && STATES[m[1]] ? m[1] : STATE_BY_NAME[v.replace(/^[A-Z]{2}\s*[-–·]\s*/, "")] || ""; };
/* The state saved for an archer (set by a commissioner for now; later from Eyes on Score too) */
export function stateFor(map, name, al, live) {
  const k = nameKey(name); if (!k) return "";
  const ck = al ? canonKey(k, al) : k, M = map || {}, L = live || {};
  const e = M[ck] || M[k];
  if (e && "st" in e) return cleanState(e.st);   /* yours, or the first one saved (blank = you chose none) */
  return cleanState(L[ck] || L[k]);
}
/* Flag pictures from flagcdn.com (free); DC has none there, so it shows as a small tag */
export const flagHtml = (st, big) => {
  st = cleanState(st); if (!st) return "";
  const nm = esc(STATES[st]);
  if (st == "DC") return `<span class="stflag sttag${big ? " big" : ""}" title="${nm}" aria-label="${nm}">DC</span>`;
  const lc = st.toLowerCase();
  return `<img class="stflag${big ? " big" : ""}" src="https://flagcdn.com/w40/us-${lc}.png" srcset="https://flagcdn.com/w80/us-${lc}.png 2x" width="20" height="13" alt="${nm}" title="${nm}" loading="lazy" onerror="this.remove()">`;
};
export const clubHtml = (c, blk) => c ? `<span class="club${blk ? " blk" : ""}">${esc(c)}</span>` : "";

export function watchClubs(fs, db, cb) {
  return fs.onSnapshot(fs.doc(db, "eventInfo", CLUB_KEY), s => cb((s.exists() && s.data().clubs) || {}), () => cb({}));
}

/* For pages that don't load Firebase themselves (Texas Ringer, Next Gen, Find an archer) */
let shared = null, sharedCbs = [];
export function onClubs(cb) {
  addClubCss();
  sharedCbs.push(cb); if (shared) { cb(shared); return; }
  if (onClubs.started) return; onClubs.started = true;
  const fc = (window.RINGER_CONFIG || {}).firebaseConfig || {};
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) return;
  (async () => {
    try {
      const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
      const a = app.getApps().length ? app.getApp() : app.initializeApp(fc);
      watchClubs(fs, fs.getFirestore(a), m => { shared = m; sharedCbs.forEach(f => { try { f(m); } catch {} }); });
    } catch {}
  })();
}

/* Every archer on an Eyes on Score scoreboard, with the club they entered: [{ k, n, c }] */
export async function scoreboardClubs(tid) {
  const r = await fetch(`${EOS2_API}/tournaments/${encodeURIComponent(tid)}/scoreboard`, { cache: "no-store" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const d = await r.json(), out = [];
  (function walk(o) {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o == "object") {
      if ("athleteKey" in o || ("firstName" in o && "lastName" in o)) {
        const n = [o.firstName, o.lastName].filter(Boolean).join(" ").replace(/\s+/g, " ").trim(), k = nameKey(n);
        if (k) out.push({ k, n, c: cleanClub(o.club), st: cleanState(o.state) });
      } else Object.values(o).forEach(walk);
    }
  })(d && d.data ? d.data : d);
  return out;
}

/* ---------- Commissioner: 🏹 Clubs ---------- */
export function createClubsAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode }), tids: () => [tid, …] oldest first, esc, toast, rerender } */
  const E = dep.esc;
  let map = null, seen = {}, q = "", filt = "all", busy = false, last = null, msg = "", armDel = "", added = 0, saving = false;
  /* Edits not saved yet, by archer: several can be changed, then saved together */
  let drafts = {};
  const orig = k => map && map[k] && map[k].c != null ? cleanClub(map[k].c) : cleanClub(seen[k] && seen[k].c);
  const origSt = k => map && map[k] && "st" in map[k] ? cleanState(map[k].st) : cleanState(seen[k] && seen[k].st);
  const nDraft = () => Object.keys(drafts).length;
  addEventListener("beforeunload", e => { if (nDraft()) { e.preventDefault(); e.returnValue = ""; } });
  addClubCss();
  try { const st = document.createElement("style"); st.textContent = `
.clt{width:100%;border-collapse:collapse;margin-top:10px}.clt td,.clt th{padding:8px 6px;border-top:1px solid #2a2a2d;text-align:left;vertical-align:middle}.clt th{color:#a9a9b0;font-weight:400;font-size:13px;border-top:0}
.clt select{padding:8px 6px;border-radius:8px;border:1px solid #444;background:#0b0b0d;color:#fff;font:inherit;max-width:150px}.clt input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid #444;background:#0b0b0d;color:#fff;font:inherit}
.clt .src{font-size:12px;color:#a9a9b0;white-space:nowrap}.clt .src.cm{color:#ff6b6b}.clt .acts{white-space:nowrap;text-align:right}
.clbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}.clbar input{flex:1 1 220px;padding:9px 12px;border-radius:10px;border:1px solid #444;background:#0b0b0d;color:#fff;font:inherit}
.cladd{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 4px}.cladd input{flex:1 1 200px;padding:9px 12px;border-radius:10px;border:1px solid #444;background:#0b0b0d;color:#fff;font:inherit}
.clt tr.chg td{background:rgba(255,107,107,.08)}.clt tr.chg input,.clt tr.chg select{border-color:#ff6b6b}
.clsavebar{position:sticky;bottom:0;z-index:5;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:flex-end;padding:12px;margin:12px -4px 0;background:#18181b;border:1px solid #ff6b6b;border-radius:12px}.clsavebar[hidden]{display:none}.clsavebar span{flex:1 1 auto;color:#fff}
@media(max-width:640px){.clt .src{display:none}}`; document.head.appendChild(st); } catch {}

  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    subs.push(watchClubs(fs, db, m => { const first = map == null; map = m; dep.rerender(); if (first) setTimeout(() => scan(false), 3000); }));
  }
  async function write(data) {
    const { fs, db } = dep.get();
    await fs.setDoc(fs.doc(db, "eventInfo", CLUB_KEY), { clubs: data, at: Date.now() }, { merge: true });
  }
  /* Read every linked tournament on Eyes on Score and save the first club of anyone who has none saved */
  async function scan(force) {
    const { mode } = dep.get(); if (mode != "fb" || map == null || busy) return;
    let lastAt = 0; try { lastAt = +localStorage.getItem("rfClubScan") || 0; } catch {}
    if (!force && Date.now() - lastAt < 10 * 60e3 && Object.keys(seen).length) return;
    busy = true; msg = ""; if (force) dep.rerender(true);
    const tids = [...new Set((dep.tids() || []).map(String).filter(Boolean))], found = {}, foundSt = {};
    let ok = 0;
    for (const tid of tids) {   /* oldest first, so an archer's first club wins */
      try { for (const a of await scoreboardClubs(tid)) { if (!seen[a.k]) seen[a.k] = { n: a.n, c: "", st: "" }; if (a.c && !seen[a.k].c) seen[a.k].c = a.c; if (a.st && !seen[a.k].st) seen[a.k].st = a.st;
        if (a.c && !found[a.k]) found[a.k] = a; if (a.st && !foundSt[a.k]) foundSt[a.k] = a; } ok++; } catch {}
    }
    const add = {};
    for (const [k, a] of Object.entries(found)) if (!map[k] || map[k].c == null) add[k] = { c: a.c, n: a.n, s: "eos", at: Date.now() };
    /* the first state an archer enters is saved too; a state you picked (even "none") stays */
    let addedSt = 0;
    for (const [k, a] of Object.entries(foundSt)) if (!map[k] || !("st" in map[k])) { add[k] = { ...(add[k] || { n: a.n, at: Date.now() }), st: a.st, sts: "eos" }; addedSt++; }
    added = Object.keys(add).length;
    try { if (added) await write(add); last = Date.now(); try { localStorage.setItem("rfClubScan", String(last)); } catch {} }
    catch (e) { msg = e && e.code == "permission-denied" ? "The database refused to save clubs." : "Couldn't save clubs: " + ((e && e.message) || e); }
    if (!ok && tids.length) msg = msg || "Couldn't reach Eyes on Score. Try again in a minute.";
    busy = false; dep.rerender();
    if (force && !msg) dep.toast(added ? `Saved new clubs or states for ${added} archer${added == 1 ? "" : "s"}` : "Nothing new from Eyes on Score");
  }

  function list() {
    const L = {};
    for (const [k, v] of Object.entries(seen)) L[k] = { k, n: v.n, live: v.c, liveSt: v.st || "", e: null };
    for (const [k, e] of Object.entries(map || {})) L[k] = { ...(L[k] || { k, live: "", liveSt: "" }), n: e.n || (L[k] && L[k].n) || k, e };
    return Object.values(L).sort((a, b) => String(a.n).localeCompare(String(b.n)));
  }
  function view() {
    const { mode } = dep.get();
    if (mode != "fb") return `<section class="cmcard"><h2>🏹 Archer clubs</h2><p class="meta">This needs the live database, so it doesn't work in practice mode.</p></section>`;
    if (map == null) return `<section class="cmcard"><h2>🏹 Archer clubs</h2><p class="meta">Loading…</p></section>`;
    const all = list(), qq = q.trim().toLowerCase();
    /* the state shown: the one saved (yours or the first from Eyes on Score), else what Eyes on Score has now */
    const stOf = r => r.e && "st" in r.e ? cleanState(r.e.st) : cleanState(r.liveSt);
    const has = r => r.e && r.e.c != null ? !!cleanClub(r.e.c) : !!r.live;
    const L = all.filter(r => (!qq || String(r.n).toLowerCase().includes(qq) || String(r.e ? r.e.c : r.live).toLowerCase().includes(qq))
      && (filt == "all" || (filt == "none" && !has(r)) || (filt == "nost" && !stOf(r)) || (filt == "cm" && r.e && r.e.s == "cm")));
    const none = all.filter(r => !has(r)).length;
    const src = r => r.e && r.e.c != null ? (r.e.s == "cm" ? `<span class="src cm">Set by you</span>` : `<span class="src">First club from Eyes on Score</span>`) : r.live ? `<span class="src">Not saved yet</span>` : `<span class="src">No club</span>`;
    const d = k => drafts[k] || {};
    const cval = r => "c" in d(r.k) ? d(r.k).c : (r.e && r.e.c != null ? r.e.c : r.live);
    const sval = r => "st" in d(r.k) ? d(r.k).st : stOf(r);
    const stSel = r => `<select data-clst="${E(r.k)}" aria-label="Home state for ${E(r.n)}"><option value="">State</option>${Object.entries(STATES).map(([c, n]) => `<option value="${c}"${sval(r) == c ? " selected" : ""}>${c} · ${E(n)}</option>`).join("")}</select>`;
    const row = r => `<tr data-clrow="${E(r.k)}"${r.k in drafts ? ' class="chg"' : ""}><td>${E(r.n)}${flagHtml(sval(r))}</td><td><input data-clin="${E(r.k)}" value="${E(cval(r))}" placeholder="Add a club" maxlength="60" aria-label="Club for ${E(r.n)}"></td><td>${stSel(r)}</td><td>${src(r)}</td>
      <td class="acts">${r.e && r.e.c != null ? `<button class="btn ghost sm" data-a="cldel" data-k="${E(r.k)}">${armDel == r.k ? "Tap again to reset" : "Reset"}</button>` : ""}</td></tr>`;
    const shownL = L.slice(0, 150);
    const fb = (k, l) => `<button class="btn ${filt == k ? "" : "ghost "}sm" data-a="clfilt" data-k="${k}">${l}</button>`;
    return `<section class="cmcard"><h2>🏹 Archer clubs</h2>
      <p class="meta">The club shows in red next to each archer's name on the player card, live scoring and results, with a flag for their home state. The first state an archer enters in Eyes on Score is saved too. Pick one here to change it. The first club an archer enters in Eyes on Score is saved here and stays. Anything you type here wins over Eyes on Score. <b>Reset</b> forgets a club, so the next one they enter in Eyes on Score is saved.</p>
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><button class="btn ghost sm" data-a="clscan"${busy ? " disabled" : ""}>${busy ? "Checking Eyes on Score…" : "Check Eyes on Score now"}</button>
        <span class="meta">${last ? `Checked ${E(new Date(last).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }))}${added ? ` · ${added} new saved` : ""}` : "Checks every linked tournament and stop when this page opens."}</span></div>
      ${msg ? `<p class="bad">${E(msg)}</p>` : ""}
      <div class="cladd"><input id="cladn" placeholder="Archer's full name" maxlength="60" aria-label="Archer's name"><input id="cladc" placeholder="Club" maxlength="60" aria-label="Club"><select id="cladst" aria-label="Home state" style="padding:9px 8px;border-radius:10px;border:1px solid #444;background:#0b0b0d;color:#fff;font:inherit"><option value="">State</option>${Object.entries(STATES).map(([c, n]) => `<option value="${c}">${c} · ${E(n)}</option>`).join("")}</select><button class="btn sm" data-a="cladd">Add</button></div>
      <div class="clbar"><input id="clq" type="search" placeholder="Search archers or clubs" value="${E(q)}" aria-label="Search archers or clubs">${fb("all", `All · ${all.length}`)}${fb("none", `No club · ${none}`)}${fb("nost", `No state · ${all.filter(r => !stOf(r)).length}`)}${fb("cm", "Set by you")}</div>
      ${shownL.length ? `<table class="clt"><thead><tr><th>Archer</th><th>Club</th><th>State</th><th>Club from</th><th></th></tr></thead><tbody>${shownL.map(row).join("")}</tbody></table>${L.length > shownL.length ? `<p class="meta">Showing ${shownL.length} of ${L.length}. Search to find others.</p>` : ""}`
        : `<p class="meta">${all.length ? "No archers match." : "No archers yet. They show up here once they register for a linked tournament or stop."}</p>`}
      ${saveBar()}
    </section>`;
  }
  const barText = n => n == 1 ? "1 archer changed, not saved yet" : `${n} archers changed, not saved yet`;
  function saveBar() {
    const n = nDraft();
    return `<div class="clsavebar" data-clbar${n ? "" : " hidden"}><span data-clbarn>${barText(n)}</span><button class="btn ghost sm" data-a="clundo">Undo changes</button><button class="btn sm" data-a="clsaveall"${saving ? " disabled" : ""}>${saving ? "Saving…" : "Save all changes"}</button></div>`;
  }
  /* Typing in a club box: remember it and update the save bar without redrawing the list */
  function noteDraft(inp) {
    const isSt = inp.dataset.clst != null, k = isSt ? inp.dataset.clst : inp.dataset.clin, v = inp.value;
    const dd = { ...(drafts[k] || {}) };
    if (isSt) { if (cleanState(v) == origSt(k)) delete dd.st; else dd.st = cleanState(v); }
    else { if (cleanClub(v) == orig(k)) delete dd.c; else dd.c = v; }
    if (Object.keys(dd).length) drafts[k] = dd; else delete drafts[k];
    const tr = inp.closest("tr"); if (tr) tr.classList.toggle("chg", k in drafts);
    const n = nDraft();
    document.querySelectorAll("[data-clbar]").forEach(b => { b.hidden = !n; const t = b.querySelector("[data-clbarn]"); if (t) t.textContent = barText(n); });
  }
  function onEvent(e) {
    if (e.target.dataset && (e.target.dataset.clin != null || e.target.dataset.clst != null)) { noteDraft(e.target); return; }
    if (e.target.id == "clq") { q = e.target.value; clearTimeout(onEvent.t); onEvent.t = setTimeout(() => dep.rerender(true), 250); }
  }
  async function save(k, n, c) {
    c = cleanClub(c);
    try { await write({ [k]: { c, n: n || k, s: "cm", at: Date.now() } }); dep.toast(c ? "Club saved" : "Saved: no club for this archer"); }
    catch (e) { dep.toast(e && e.code == "permission-denied" ? "The database refused." : "Couldn't save."); }
  }
  async function act(a, b) {
    const k = b && b.dataset.k;
    if (a == "clscan") { scan(true); return true; }
    if (a == "clfilt") { filt = k; dep.rerender(true); return true; }
    if (a == "clsaveall") {
      const ks = Object.keys(drafts); if (!ks.length || saving) return true;
      const names = Object.fromEntries(list().map(r => [r.k, r.n])), data = {};
      for (const key of ks) {
        const dd = drafts[key], o = { n: names[key] || key, at: Date.now() };
        if ("c" in dd) { o.c = cleanClub(dd.c); o.s = "cm"; }
        if ("st" in dd) o.st = cleanState(dd.st);
        data[key] = o;
      }
      saving = true; dep.rerender(true);
      try { await write(data); drafts = {}; dep.toast(ks.length == 1 ? "Saved 1 archer" : `Saved ${ks.length} archers`); }
      catch (e) { dep.toast(e && e.code == "permission-denied" ? "The database refused. Nothing was saved." : "Couldn't save. Your changes are still here."); }
      saving = false; armDel = ""; dep.rerender(true); return true;
    }
    if (a == "clundo") { drafts = {}; dep.rerender(true); return true; }
    if (a == "cladd") {
      const n = cleanClub((document.getElementById("cladn") || {}).value), c = cleanClub((document.getElementById("cladc") || {}).value), key = nameKey(n);
      if (!key || n.split(" ").length < 2) { dep.toast("Type the archer's first and last name"); return true; }
      const st = cleanState((document.getElementById("cladst") || {}).value);
      if (!c && !st) { dep.toast("Type the club or pick a state"); return true; }
      const o = { n, at: Date.now() }; if (c) { o.c = c; o.s = "cm"; } if (st) o.st = st;
      try { await write({ [key]: o }); dep.toast("Saved"); } catch { dep.toast("Couldn't save."); }
      return true;
    }
    if (a == "cldel") {
      if (armDel != k) { armDel = k; dep.rerender(true); return true; }
      armDel = ""; delete drafts[k];
      try { const { fs, db } = dep.get(); const e = map && map[k];
        if (e && e.st) await fs.updateDoc(fs.doc(db, "eventInfo", CLUB_KEY), { [`clubs.${k}.c`]: fs.deleteField(), [`clubs.${k}.s`]: fs.deleteField() });
        else await fs.updateDoc(fs.doc(db, "eventInfo", CLUB_KEY), { ["clubs." + k]: fs.deleteField() });
        dep.toast("Club reset"); }
      catch { dep.toast("Couldn't reset."); }
      return true;
    }
    return false;
  }
  return { watch, view, onEvent, act, scan };
}

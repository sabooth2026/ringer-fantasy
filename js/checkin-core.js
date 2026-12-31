/* =====================================================================
   Check-in for one event: used on the Ring Leaders page's Check-in tab
   and on the helpers' page (texasringer.live/checkin/).

   Firestore: eventCheckin/{key}   key: "e-<event id>" or "s-<series stop id>"
     { in: { <name key>: time checked in }, owe: { <name key>: dollars }, paid: { <name key>: time }, at }
   Private: only Ring Leaders and that event's Ring Crew can read or change it.
   The archer list comes from the event's Eyes on Score scoreboard.
   ===================================================================== */
import { DIVISIONS, baseDiv } from "./events.js";
import { fetchEvent as eos2Event } from "./scoring/eos2.js";
import { fixCase } from "./archive-data.js";
import { nameKey } from "./series-core.js";

const LOCAL_CI = "rfEventCheckinLocal";
const ALL_DIVS = Object.keys(DIVISIONS);
const lget = k => { try { return JSON.parse(localStorage.getItem(k) || "{}") } catch { return {} } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
const ciClean = d => ({ in: { ...(d && d.in || {}) }, owe: { ...(d && d.owe || {}) }, paid: { ...(d && d.paid || {}) } });
const money = v => "$" + (Math.round(v * 100) % 100 ? (+v).toFixed(2) : Math.round(v));
const tshort = at => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const lineSort = (a, b) => String(a.time).localeCompare(String(b.time), undefined, { numeric: true }) || String(a.bale).localeCompare(String(b.bale), undefined, { numeric: true }) || a.name.localeCompare(b.name);

/* dep: { get: () => ({ fs, db, local }), esc, toast, rerender, errText } */
export function createCheckin(dep) {
  const esc = dep.esc;
  let roster = {}, ci = {}, subs = {}, err = {};
  let cq = "", cf = "all", csort = "line", bulkOpen = false, bulkMsg = "", ctx = null;

  /* ---- archer list ---- */
  async function loadRoster(tid, force) {
    const r = roster[tid];
    if (!tid || (r && r.busy) || (!force && r && r.list && Date.now() - r.at < 60e3)) return;
    roster[tid] = { ...(r || {}), busy: true };
    try {
      const ev = await eos2Event({ tournamentId: tid, allowed: ALL_DIVS, cleanName: fixCase, genders: true });
      roster[tid] = { at: Date.now(), list: ev.divisions.flatMap(d => d.qualification.map(q => ({ k: nameKey(q.name), name: q.name, code: d.code, time: q.time || "", bale: q.bale || "" }))), err: "" };
    } catch (e) { roster[tid] = { ...(r || {}), at: Date.now(), err: (e && e.message) || "Couldn't load", busy: false }; }
    dep.rerender();
  }

  /* ---- check-in data ---- */
  function watch(key) {
    if (subs[key]) return;
    const { fs, db, local } = dep.get();
    if (local) { ci[key] = ciClean(lget(LOCAL_CI)[key]); subs[key] = 1; return; }
    subs[key] = fs.onSnapshot(fs.doc(db, "eventCheckin", key), d => { ci[key] = ciClean(d.exists() ? d.data() : {}); err[key] = ""; dep.rerender(); },
      e => { err[key] = e && e.code == "permission-denied" ? "denied" : (e && e.message) || "error"; delete subs[key]; dep.rerender(); });
  }
  async function set(key, field, k, val) {
    const C = ci[key] = ci[key] || ciClean({}), prev = JSON.parse(JSON.stringify(C));
    if (val == null) delete C[field][k]; else C[field][k] = val;
    dep.rerender(true);
    try {
      const { fs, db, local } = dep.get();
      if (local) { const A = lget(LOCAL_CI); A[key] = C; lset(LOCAL_CI, A); return true; }
      await fs.setDoc(fs.doc(db, "eventCheckin", key), { [field]: { [k]: val == null ? fs.deleteField() : val }, at: Date.now() }, { merge: true });
      return true;
    } catch (e) { ci[key] = prev; dep.toast(dep.errText(e)); dep.rerender(true); return false; }
  }

  /* One row per person: an archer who shoots two divisions checks in once */
  function people(c) {
    const r = roster[c.tid]; if (!r || !r.list) return null;
    const P = {};
    for (const a of r.list.filter(x => c.divs.includes(baseDiv(x.code))).sort(lineSort)) {
      const p = P[a.k] = P[a.k] || { k: a.k, name: a.name, codes: [], bales: [], time: a.time, bale: a.bale };
      p.codes.push(a.code); if (a.bale) p.bales.push(a.bale);
    }
    return Object.values(P);
  }

  /* c: { key, tid, divs, noTid (html shown when no tournament is linked), deniedHtml } */
  function view(c) {
    ctx = c;
    const head = `<h3>✅ Check-in</h3>`;
    if (!c.tid) return head + (c.noTid || `<p class="bad">No Eyes on Score tournament is linked to this event yet.</p>`);
    watch(c.key);
    if (err[c.key] == "denied") return head + (c.deniedHtml || `<p class="bad">You don't have access to this event's check-in.</p>`);
    const r = roster[c.tid];
    if (!r || (!r.list && !r.err)) { loadRoster(c.tid); return head + `<p class="meta">Loading archers from Eyes on Score…</p>`; }
    if (Date.now() - r.at > 60e3) loadRoster(c.tid);
    if (!r.list) return head + `<p class="bad">Couldn't load archers: ${esc(r.err)}</p>`;
    const L = people(c);
    if (!L.length) return head + `<p class="meta">No archers on the Eyes on Score scoreboard yet. They show up once the host moves registrations onto the shooting roster.</p>`;
    const C = ci[c.key] || ciClean({});
    const owes = a => (+C.owe[a.k] || 0) > 0 && !C.paid[a.k];
    const here = L.filter(a => C.in[a.k]), oweL = L.filter(owes), oweTot = oweL.reduce((t, a) => t + (+C.owe[a.k] || 0), 0);
    const q = cq.trim().toLowerCase();
    const F = { all: () => true, not: a => !C.in[a.k], here: a => !!C.in[a.k], owe: owes };
    let shown = L.filter(a => (F[cf] || F.all)(a) && (!q || a.name.toLowerCase().includes(q) || a.bales.some(b => String(b).toLowerCase() == q)));
    shown = csort == "az" ? shown.sort((a, b) => a.name.localeCompare(b.name)) : shown.sort(lineSort);
    const groups = {}; shown.forEach(a => { const g = csort == "az" ? "" : a.time || "No line time"; (groups[g] = groups[g] || []).push(a); });
    /* Division (age class), bow class and Male/Female, e.g. "13U · Bowhunter · Female" */
    const tag = cd => { const D = DIVISIONS[cd]; if (!D) return `<span class="tag">${esc(cd)}</span>`;
      const parts = [D.age == "adult" ? "Adult" : D.age, (DIVISIONS[D.bow] || {}).name || D.bow, { M: "Male", W: "Female" }[D.gender] || ""].filter(Boolean);
      return `<span class="tag t-${esc(baseDiv(cd))}">${esc(parts.join(" · "))}</span>`; };
    const row = a => { const at = C.in[a.k], ow = +C.owe[a.k] || 0, pd = C.paid[a.k];
      return `<li class="${at ? "here" : ""}"><div class="who"><div class="nmr"><b>${esc(a.name)}</b>${a.bales.length ? `<span class="cibale">Bale ${a.bales.map(esc).join(", ")}</span>` : `<span class="cibale none">No bale yet</span>`}</div><span>${a.codes.map(tag).join("")}</span></div>
        <label class="owe">Owes $<input data-owe="${esc(a.k)}" value="${ow || ""}" inputmode="decimal" placeholder="0" aria-label="${esc(a.name)} owes"></label>
        ${ow > 0 ? `<button class="btn ${pd ? "" : "ghost "}sm paid" data-ci="paid" data-k="${esc(a.k)}">${pd ? "✓ Paid" : `Mark ${money(ow)} paid`}</button>` : `<span></span>`}
        <button class="btn ${at ? "ok " : ""}ci" data-ci="in" data-k="${esc(a.k)}">${at ? `✓ Here ${esc(tshort(at))}` : "Check in"}</button></li>`; };
    return head + `<p class="meta">${c.intro || ""}Tap <b>Check in</b> when an archer arrives; tap again to undo. Updates live on every device.</p>
      <div class="cstats"><div><b>${here.length}</b>of ${L.length} here</div><div><b>${L.length - here.length}</b>not here yet</div><div class="${oweL.length ? "warn" : ""}"><b>${oweL.length}</b>owe money</div><div class="${oweTot ? "warn" : ""}"><b>${money(oweTot)}</b>still owed</div></div>
      <div class="row"><input id="cq" class="srch" value="${esc(cq)}" placeholder="Search name or bale" aria-label="Search archers">
        ${[["all", "All"], ["not", "Not here"], ["here", "Here"], ["owe", "Owe money"]].map(([k, l]) => `<button class="btn ${cf == k ? "" : "ghost "}sm" data-ci="filter" data-k="${k}">${l}</button>`).join("")}
        <span style="flex:1"></span>${[["line", "By line time"], ["az", "A–Z"]].map(([k, l]) => `<button class="btn ${csort == k ? "" : "ghost "}sm" data-ci="sort" data-k="${k}">${l}</button>`).join("")}</div>
      <details class="emd"${bulkOpen ? " open" : ""} id="cibulk"><summary>Enter who owes money from a list</summary>
        <p class="meta">One archer per line: name, then the amount. For example <code>Jon Starks, 40</code>. Names are matched to the archer list.</p>
        <textarea id="cibulkt" rows="4" placeholder="Jon Starks, 40&#10;Tara Lamb, 25"></textarea><div class="row"><button class="btn sm" data-ci="bulk">Save amounts</button></div>${bulkMsg ? `<p class="meta">${esc(bulkMsg)}</p>` : ""}</details>
      ${Object.entries(groups).map(([g, xs]) => `${g ? `<h4 class="cmh4">${esc(g)} <span class="meta">${xs.filter(a => C.in[a.k]).length} of ${xs.length} here</span></h4>` : ""}<ul class="cil">${xs.map(row).join("")}</ul>`).join("")}
      ${!shown.length ? `<p class="meta">No archers match.</p>` : ""}`;
  }

  async function act(a, el) {
    if (!ctx) return false;
    const key = ctx.key, k = el && el.dataset.k, C = ci[key] || ciClean({});
    if (a == "in") { await set(key, "in", k, C.in[k] ? null : Date.now()); return true; }
    if (a == "paid") { await set(key, "paid", k, C.paid[k] ? null : Date.now()); return true; }
    if (a == "filter") { cf = k; dep.rerender(true); return true; }
    if (a == "sort") { csort = k; dep.rerender(true); return true; }
    if (a == "bulk") {
      const L = people(ctx) || [], byK = {}; L.forEach(x => byK[x.k] = x);
      const lines = String((document.getElementById("cibulkt") || {}).value || "").split(/\n/).map(l => l.trim()).filter(Boolean);
      let ok = 0; const miss = [];
      for (const l of lines) {
        const m = /^(.*?)[,\t ]+\$?\s*([\d.]+)\s*$/.exec(l); if (!m) { miss.push(l); continue; }
        const k2 = nameKey(m[1]); if (!byK[k2]) { miss.push(m[1]); continue; }
        if (await set(key, "owe", k2, Math.round(+m[2] * 100) / 100 || null)) ok++;
      }
      bulkOpen = true; bulkMsg = `Saved ${ok} amount${ok == 1 ? "" : "s"}.${miss.length ? ` Not found: ${miss.slice(0, 8).join(", ")}${miss.length > 8 ? "…" : ""}` : ""}`; dep.rerender(true); return true;
    }
    return false;
  }

  /* typing and amounts */
  document.addEventListener("input", e => { if (e.target.id == "cq") { cq = e.target.value; clearTimeout(act.t); act.t = setTimeout(() => dep.rerender(true), 250); } });
  document.addEventListener("change", e => {
    if (ctx && e.target.dataset && e.target.dataset.owe != null) {
      const v = Math.round(parseFloat(String(e.target.value).replace(/[$,\s]/g, "")) * 100) / 100;
      set(ctx.key, "owe", e.target.dataset.owe, v > 0 ? v : null);
    }
  });
  document.addEventListener("toggle", e => { if (e.target && e.target.id == "cibulk") bulkOpen = e.target.open; }, true);
  document.addEventListener("click", e => { const b = e.target.closest("[data-ci]"); if (b) { e.preventDefault(); act(b.dataset.ci, b); } });

  return { view, loadRoster, roster: () => roster };
}

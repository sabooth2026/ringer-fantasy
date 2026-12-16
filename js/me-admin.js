/* =====================================================================
   Commissioner page → Ringer Series → 👤 Archer accounts (My Performance).
   - Upload an Eyes on Score registration export (CSV): every email on it is
     linked to the archers it registered, so those people see their archers
     on texasringer.live/me/ as soon as they sign in.
   - Add or remove a single link by hand.
   - Approve or deny requests from people whose email didn't match.
   Firestore: archerEmails/{email}, meApproved/{uid}, meRequests/{id} (rules: firestore-me.rules)
   ===================================================================== */
import { nameKey } from "./series-core.js";
import { readXlsx } from "./xlsx-lite.js";

/* Small CSV reader: quotes, commas and new lines inside quotes */
export function parseCsv(text) {
  const rows = [], t = String(text || "").replace(/^﻿/, "");
  let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c == '"') { if (t[i + 1] == '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c == '"') q = true; else if (c == "," || c == "\t") { row.push(cell); cell = ""; }
    else if (c == "\n" || c == "\r") { if (c == "\r" && t[i + 1] == "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}
const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
/* Registrations → { email: [archer names] } */
export function linksFromCsv(rows) {
  if (!rows.length) return { links: {}, n: 0, noEmail: 0, cols: null };
  const H = rows[0].map(h => String(h).trim().toLowerCase());
  const idx = re => H.findIndex(h => re.test(h));
  const first = idx(/^(archer\s*)?first(\s*name)?$|first\s*name/), last = idx(/^(archer\s*)?last(\s*name)?$|last\s*name|surname/);
  const full = first < 0 ? idx(/^(archer\s*|full\s*|participant\s*)?name$|archer|participant/) : -1;
  const emails = H.map((h, i) => /e-?mail/.test(h) ? i : -1).filter(i => i >= 0);
  const cols = { first: rows[0][first], last: rows[0][last], full: rows[0][full], emails: emails.map(i => rows[0][i]) };
  if ((first < 0 || last < 0) && full < 0) return { links: {}, n: 0, noEmail: 0, cols, error: "Couldn't find the archer's name columns (First Name and Last Name, or Name)." };
  const links = {}; let n = 0, noEmail = 0;
  for (const r of rows.slice(1)) {
    const name = (full >= 0 ? String(r[full] || "") : `${r[first] || ""} ${r[last] || ""}`).replace(/\s+/g, " ").trim();
    if (!name) continue; n++;
    const E = [...new Set(emails.flatMap(i => String(r[i] || "").split(/[;,\s]+/)).map(x => x.trim().toLowerCase()).filter(x => EMAIL_RE.test(x)))];
    if (!E.length) { noEmail++; continue; }
    for (const e of E) { const L = links[e] = links[e] || []; if (!L.some(x => nameKey(x) == nameKey(name))) L.push(name); }
  }
  return { links, n, noEmail, cols, error: emails.length ? "" : "Couldn't find an email column." };
}

/* A request's note starts with the relationship the person picked: "Parent/Guardian · anything else" */
const RELS = ["Parent/Guardian", "Friend"];
export function splitNote(note) {
  const t = String(note || ""), i = t.indexOf(" · "), head = i < 0 ? t : t.slice(0, i);
  return RELS.includes(head) ? { rel: head, note: i < 0 ? "" : t.slice(i + 3) } : { rel: "", note: t };
}

/* Every key an archer link can go by, saved as "keys" so the database rules can check, without reading the
   archer list, that a family is linked to an archer before they upload that archer's photo */
export const keysOf = L => [...new Set((L || []).flatMap(a => [a.key, nameKey(a.name)]).filter(Boolean))];

export function createMeAdmin(dep) {
  /* dep: { get: () => ({ fs, db, user, mode }), esc, toast, rerender } */
  const esc = dep.esc;
  let emails = [], reqs = [], approved = {}, denied = false, preview = null, busy = false, msg = "", q = "", arm = null, showAll = false;
  try { const st = document.createElement("style"); st.textContent = `
.mea table{width:100%;border-collapse:collapse;font-size:14px}.mea td,.mea th{padding:7px 8px;border-bottom:1px solid #2a2a30;text-align:left;vertical-align:top}.mea th{color:#9a9aa2;font-weight:400}
.mea .chip{display:inline-flex;gap:6px;align-items:center;border:1px solid #444;border-radius:99px;padding:2px 4px 2px 10px;margin:2px 4px 2px 0}
.mea .chip button{background:none;border:0;color:#ff8a8a;cursor:pointer;font-size:15px;padding:0 4px}
.mea .drop{border:2px dashed #444;border-radius:14px;padding:14px;text-align:center;margin-top:8px}
.mea .req{border:1px solid var(--gold,#ffc72c);border-radius:12px;padding:10px 14px;margin-top:8px}`; document.head.appendChild(st); } catch {}

  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    const fail = e => { if (e && e.code == "permission-denied") { denied = true; dep.rerender(); } };
    subs.push(fs.onSnapshot(fs.collection(db, "archerEmails"), s => { emails = s.docs.map(d => ({ email: d.id, archers: (d.data().archers || []), keys: d.data().keys })).sort((a, b) => a.email.localeCompare(b.email)); fillKeys("archerEmails", emails.map(e => [e.email, e.archers, e.keys])); dep.rerender(); }, fail));
    subs.push(fs.onSnapshot(fs.collection(db, "meRequests"), s => { reqs = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.at && b.at.toMillis ? b.at.toMillis() : 0) - (a.at && a.at.toMillis ? a.at.toMillis() : 0)); dep.rerender(); }, fail));
    subs.push(fs.onSnapshot(fs.collection(db, "meApproved"), s => { approved = {}; s.docs.forEach(d => approved[d.id] = d.data().archers || []); fillKeys("meApproved", s.docs.map(d => [d.id, d.data().archers || [], d.data().keys])); dep.rerender(); }, fail));
  }
  /* Links saved before photo uploads existed have no "keys": add them (once, quietly) */
  const filled = new Set();
  async function fillKeys(coll, rows) {
    const { fs, db } = dep.get();
    for (const [id, archers, keys] of rows) {
      const want = keysOf(archers), tag = coll + "/" + id;
      if (filled.has(tag) || (Array.isArray(keys) && want.every(k => keys.includes(k)))) continue;
      filled.add(tag);
      try { await fs.updateDoc(fs.doc(db, coll, id), { keys: want }); } catch {}
    }
  }
  const newCount = () => reqs.filter(r => r.status == "new").length;
  /* Archers this person can already see: from registrations on their email, and earlier approvals */
  function already(r) {
    const out = [], seen = new Set(), e = emails.find(x => x.email == String(r.email || "").toLowerCase());
    for (const a of (e ? e.archers : [])) if (!seen.has(a.key)) { seen.add(a.key); out.push({ name: a.name, how: "registration" }); }
    for (const a of approved[r.uid] || []) if (!seen.has(a.key)) { seen.add(a.key); out.push({ name: a.name, how: a.rel ? "approved, " + a.rel : "approved" }); }
    return out;
  }

  function view() {
    const { mode } = dep.get();
    const head = `<h3>👤 Archer accounts</h3><p class="meta">For <a href="../me/" target="_blank" rel="noopener">My Performance</a>. When someone signs in with an email that registered archers on Eyes on Score, those archers show up for them automatically. Anyone else can request an archer, and you approve it here.</p>`;
    if (mode != "fb") return `<section class="cmcard mea">${head}<p class="meta">This needs the live database, so it doesn't work in practice mode.</p></section>`;
    if (denied) return `<section class="cmcard mea">${head}<p class="bad">The database won't open archer accounts yet. Publish the My Performance rules in the Firebase console, then refresh.</p></section>`;
    const R = reqs.filter(r => showAll || r.status == "new");
    const totalArchers = emails.reduce((t, e) => t + e.archers.length, 0);
    const E = q ? emails.filter(e => e.email.includes(q.toLowerCase()) || e.archers.some(a => nameKey(a.name).includes(nameKey(q)))) : emails;
    return `<section class="cmcard mea">${head}
      <h4 class="cmh4">Requests${newCount() ? ` <span class="hs host">${newCount()} new</span>` : ""}</h4>
      ${R.length ? R.map(r => { const n = splitNote(r.note), has = already(r);
        return `<div class="req"><b>${esc(r.email)}</b> asks to see <b>${esc(r.name)}</b>
        <div class="meta" style="margin-top:4px">Relationship: <b>${esc(n.rel || "not given")}</b></div>${n.note ? `<div class="meta">“${esc(n.note)}”</div>` : ""}
        <div class="meta">Already on this email: ${has.length ? has.map(x => `<span class="chip" style="padding:2px 10px">${esc(x.name)}${x.how ? ` <small>(${esc(x.how)})</small>` : ""}</span>`).join("") : "<i>no archers yet</i>"}</div>
        ${r.status == "new" ? `<div class="row"><button class="btn sm" data-a="meok" data-k="${esc(r.id)}">Approve</button><button class="btn ghost sm" data-a="meno" data-k="${esc(r.id)}">Deny</button></div>` : `<div class="meta">${r.status == "approved" ? "✅ Approved" : "Denied"}</div>`}</div>`; }).join("")
        : `<p class="meta">${reqs.length ? "No new requests." : "No requests yet."}</p>`}
      ${reqs.some(r => r.status != "new") ? `<button class="lnk" data-a="meall">${showAll ? "Hide handled requests" : "Show handled requests"}</button>` : ""}

      <h4 class="cmh4">Upload registrations</h4>
      <p class="meta">On Eyes on Score, export a tournament's registrations and upload the file here (Excel or CSV). Every email on it is linked to the archers it registered. Upload each stop's list; it only adds, and never removes, links.</p>
      <div class="drop"><label class="btn">⬆️ Upload registrations (Excel or CSV)<input type="file" id="mefile" accept=".xlsx,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label></div>
      ${preview ? previewView() : ""}${msg ? `<p class="${/saved|linked/i.test(msg) ? "ok" : "bad"}">${esc(msg)}</p>` : ""}

      <h4 class="cmh4">Linked emails (${emails.length} emails · ${totalArchers} archers)</h4>
      <form class="cmf" id="meadd" onsubmit="return false"><div class="g2"><label>Email<input name="email" type="email" maxlength="120"></label><label>Archer's name (as on the scoreboard)<input name="name" maxlength="80"></label></div>
        <div class="row" style="margin:0"><button class="btn ghost sm" data-a="meadd">Link by hand</button></div></form>
      ${emails.length > 8 ? `<input class="cmsearch" id="meq" placeholder="Search emails or names" value="${esc(q)}" style="margin-top:10px">` : ""}
      ${E.length ? `<table><thead><tr><th>Email</th><th>Archers</th></tr></thead><tbody>${E.slice(0, 200).map(e => `<tr><td>${esc(e.email)}</td><td>${e.archers.map(a => `<span class="chip">${esc(a.name)}<button title="Remove" data-a="meunlink" data-k="${esc(e.email)}" data-n="${esc(a.key)}">×</button></span>`).join("")}</td></tr>`).join("")}</tbody></table>` : `<p class="meta">${emails.length ? "No matches." : "No emails linked yet."}</p>`}
    </section>`;
  }
  function previewView() {
    const p = preview, L = Object.entries(p.links);
    return `<div class="card" style="margin-top:10px;border:1px solid #444;border-radius:12px;padding:12px 14px">
      <b>${esc(p.file)}</b>
      ${p.error ? `<p class="bad">${esc(p.error)}</p>` : `<p class="meta">${p.n} registrations · ${L.length} emails · ${L.reduce((t, [, v]) => t + v.length, 0)} archer links${p.noEmail ? ` · ${p.noEmail} with no email` : ""}. Columns used: name from <b>${esc(p.cols.full || `${p.cols.first} + ${p.cols.last}`)}</b>, email from <b>${esc(p.cols.emails.join(", "))}</b>.</p>
        <table><tbody>${L.slice(0, 6).map(([e, n]) => `<tr><td>${esc(e)}</td><td>${n.map(esc).join(", ")}</td></tr>`).join("")}</tbody></table>${L.length > 6 ? `<p class="meta">…and ${L.length - 6} more</p>` : ""}
        <div class="row"><button class="btn" data-a="mesave"${busy ? " disabled" : ""}>${busy ? "Saving…" : `Link ${L.length} emails`}</button><button class="btn ghost" data-a="mecancel">Cancel</button></div>`}</div>`;
  }

  async function link(email, names) {
    const { fs, db } = dep.get(), ref = fs.doc(db, "archerEmails", email);
    const cur = emails.find(e => e.email == email), L = (cur ? cur.archers : []).slice();
    for (const n of names) { const k = nameKey(n); if (k && !L.some(x => x.key == k)) L.push({ name: n, key: k }); }
    await fs.setDoc(ref, { archers: L, keys: keysOf(L), at: Date.now() });
  }

  async function act(a, b) {
    const k = b && b.dataset.k, { fs, db } = dep.get();
    if (a == "meall") { showAll = !showAll; dep.rerender(true); return true; }
    if (a == "mecancel") { preview = null; msg = ""; dep.rerender(true); return true; }
    if (a == "mesave") {
      busy = true; msg = ""; dep.rerender(true); let n = 0;
      try { for (const [e, names] of Object.entries(preview.links)) { await link(e, names); n++; } msg = `Linked ${n} emails. Those families will see their archers when they sign in.`; preview = null; }
      catch (x) { msg = x && x.code == "permission-denied" ? "The database refused. Publish the My Performance rules in the Firebase console." : `Stopped after ${n} emails: couldn't save.`; }
      busy = false; dep.rerender(true); return true;
    }
    if (a == "meadd") {
      const f = document.getElementById("meadd"), e = String(f.elements.email.value || "").trim().toLowerCase(), n = String(f.elements.name.value || "").replace(/\s+/g, " ").trim();
      if (!EMAIL_RE.test(e) || n.length < 2) { dep.toast("Type an email and the archer's name."); return true; }
      try { await link(e, [n]); dep.toast(`Linked ${n} to ${e}`); f.reset(); } catch { dep.toast("Couldn't save. Check the My Performance rules."); }
      return true;
    }
    if (a == "meunlink") {
      const id = k + "|" + b.dataset.n; if (arm != id) { arm = id; dep.toast("Tap × again to remove this archer from that email."); return true; }
      arm = null; const cur = emails.find(e => e.email == k); if (!cur) return true;
      const L = cur.archers.filter(x => x.key != b.dataset.n);
      try { if (L.length) await fs.setDoc(fs.doc(db, "archerEmails", k), { archers: L, keys: keysOf(L), at: Date.now() }); else await fs.deleteDoc(fs.doc(db, "archerEmails", k)); dep.toast("Removed"); } catch { dep.toast("Couldn't remove it."); }
      return true;
    }
    if (a == "meok" || a == "meno") {
      const r = reqs.find(x => x.id == k); if (!r) return true;
      try {
        if (a == "meok") { const L = (approved[r.uid] || []).slice(); if (!L.some(x => x.key == r.key)) L.push({ name: r.name, key: r.key, ...(splitNote(r.note).rel ? { rel: splitNote(r.note).rel } : {}) }); await fs.setDoc(fs.doc(db, "meApproved", r.uid), { archers: L, keys: keysOf(L), at: Date.now() }); }
        await fs.updateDoc(fs.doc(db, "meRequests", k), { status: a == "meok" ? "approved" : "denied" });
        dep.toast(a == "meok" ? `Approved: ${r.email} can see ${r.name}` : "Denied");
      } catch { dep.toast("Couldn't save. Check the My Performance rules."); }
      return true;
    }
    return false;
  }
  async function onEvent(e) {
    if (e.type == "change" && e.target.id == "mefile") {
      const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
      if (/\.xls$/i.test(f.name)) { msg = "That's an old-style Excel file (.xls). In Excel, use File → Save As and pick Excel Workbook (.xlsx) or CSV, then upload that."; preview = null; dep.rerender(true); return; }
      try {
        const rows = /\.xlsx$/i.test(f.name) ? await readXlsx(await f.arrayBuffer()) : parseCsv(await f.text());
        preview = { file: f.name, ...linksFromCsv(rows) }; msg = "";
      } catch (err) { preview = null; msg = "Couldn't read that file: " + ((err && err.message) || err); }
      dep.rerender(true);
    }
    if (e.type == "input" && e.target.id == "meq") { q = e.target.value; clearTimeout(onEvent.t); onEvent.t = setTimeout(() => { dep.rerender(true); const n = document.getElementById("meq"); if (n) { n.focus(); n.setSelectionRange(q.length, q.length); } }, 250); }
  }
  return { watch, view, act, onEvent, newCount };
}

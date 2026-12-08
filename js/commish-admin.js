/* =====================================================================
   Commissioner screen: "👤 Commissioners" tab (owner only)
   The owner adds or removes commissioners here. The list lives in the
   database (commissioners/{email}); the database rules check it, so only
   the owner can change it and only listed people can save commissioner
   changes. The owner is written into the rules and can't be removed.
   ===================================================================== */

const LOCAL_KEY = "rfCommishLocal";
const EMAIL_RE = /^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/;

const css = `
.cmalist{list-style:none;margin:8px 0 18px;padding:0;display:grid;gap:8px}
.cmalist li{border:1px solid #333;border-radius:10px;padding:10px 12px;display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap}
.cmalist .who{display:grid;gap:2px}.cmalist .who span{font-size:13px;color:#aaa}
.cmalist .own{border-color:#b8902f;background:#1a160c}
.cmaform{display:grid;grid-template-columns:1.4fr 1fr auto;gap:8px;align-items:end;border:1px solid #444;border-radius:12px;padding:12px;margin:8px 0 14px}
.cmaform label{display:grid;gap:4px;font-size:13px;color:#bbb}
.cmaform input{font:inherit;font-size:15px;padding:8px 10px;border-radius:8px;border:1px solid #444;background:#111;color:#fff}
.cmamsg{font-size:13px;color:#9ec9ff}.cmamsg.bad{color:#ff8a8a}
@media(max-width:640px){.cmaform{grid-template-columns:1fr}}`;

export function createCommishAdmin(dep) {
  /* dep: { get: () => ({ fs, db, shared }), esc, toast, rerender, owner, configEmails } */
  const esc = dep.esc, owner = String(dep.owner || "").toLowerCase();
  let list = [], started = "", err = "", msg = null, busy = false, arm = null, unsub = null;
  try { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); } catch {}
  /* Enter in the form adds the person (and lets the screen refresh) */
  document.addEventListener("keydown", e => { const t = e.target; if (e.key == "Enter" && t && (t.id == "cmaemail" || t.id == "cmaname")) { e.preventDefault(); t.blur(); const f = document.getElementById("cmaemail"), n = document.getElementById("cmaname"); add(f && f.value, n && n.value); } });

  const local = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]") } catch { return [] } };
  const saveLocal = L => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(L)) } catch {} };

  function ensure() {
    const { fs, db, shared } = dep.get();
    const want = shared && db ? "fb" : "local";
    if (started == want) return;
    if (unsub) { try { unsub() } catch {} unsub = null; }
    started = want; err = "";
    if (want == "local") { list = local(); return; }
    unsub = fs.onSnapshot(fs.collection(db, "commissioners"), s => {
      list = s.docs.map(d => ({ email: d.id, name: String(d.data().name || ""), addedAt: +d.data().addedAt || 0 }));
      err = ""; dep.rerender();
    }, e => { err = e && e.code == "permission-denied" ? "rules" : (e && e.message) || "error"; dep.rerender(); });
  }

  const sorted = () => list.slice().sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
  const has = e => list.some(x => x.email == e);

  async function add(email, name) {
    email = String(email || "").trim().toLowerCase(); name = String(name || "").trim().slice(0, 60);
    if (!EMAIL_RE.test(email)) { msg = { t: "That email doesn't look right.", bad: 1 }; dep.rerender(); return; }
    if (email == owner) { msg = { t: "That's you. You're always a commissioner.", bad: 1 }; dep.rerender(); return; }
    if (has(email)) { msg = { t: `${email} is already a commissioner.`, bad: 1 }; dep.rerender(); return; }
    busy = true; msg = null; dep.rerender();
    const row = { email, name, addedAt: Date.now() };
    try {
      if (started == "local") { list = list.concat([row]); saveLocal(list); }
      else { const { fs, db } = dep.get(); await fs.setDoc(fs.doc(db, "commissioners", email), row); }
      msg = { t: `Added ${name || email}. They'll see the ⚙️ Commissioner tab after they sign in with ${email}.` };
      const f = document.getElementById("cmaemail"), n = document.getElementById("cmaname"); if (f) f.value = ""; if (n) n.value = "";
    } catch (e) {
      msg = { t: e && e.code == "permission-denied" ? "The database refused. Check that the new commissioner rules are published in the Firebase console, with your email as the owner." : "Couldn't add: " + ((e && e.message) || e), bad: 1 };
    }
    busy = false; dep.rerender();
  }

  async function remove(email) {
    try {
      if (started == "local") { list = list.filter(x => x.email != email); saveLocal(list); }
      else { const { fs, db } = dep.get(); await fs.deleteDoc(fs.doc(db, "commissioners", email)); }
      msg = { t: `Removed ${email}. They can't make commissioner changes anymore.` };
    } catch (e) { msg = { t: "Couldn't remove: " + ((e && e.message) || e), bad: 1 }; }
    arm = null; dep.rerender();
  }

  function view() {
    ensure();
    const L = sorted();
    const fromConfig = (dep.configEmails || []).map(x => String(x).toLowerCase()).filter(x => x && x != owner && !has(x));
    const rules = err == "rules" ? `<p class="cmamsg bad">The database won't show the commissioner list yet. Publish the new commissioner rules in the Firebase console (see the steps Claude gave you), with your email as the owner, then refresh.</p>` : err ? `<p class="cmamsg bad">${esc(err)}</p>` : "";
    return `<p class="cmint">Add or remove commissioners. They can do everything on the Commissioner screen except this tab: only you can add or remove commissioners. Each person signs in with the email you add here, using Google sign-in or a verified email.</p>
      ${rules}
      <form class="cmaform" onsubmit="return false"><label>Email<input id="cmaemail" type="email" maxlength="120" placeholder="name@gmail.com" autocomplete="off"></label>
        <label>Name (optional)<input id="cmaname" maxlength="60" placeholder="e.g. Jane Smith" autocomplete="off"></label>
        <button class="btn" data-act="cmadmadd"${busy ? " disabled" : ""}>${busy ? "Adding…" : "+ Add commissioner"}</button></form>
      ${msg ? `<p class="cmamsg${msg.bad ? " bad" : ""}">${esc(msg.t)}</p>` : ""}
      <ul class="cmalist">
        ${owner ? `<li class="own"><div class="who"><b>${esc(owner)}</b><span>Owner (you) · can't be removed</span></div></li>` : ""}
        ${L.map(x => { const a = arm == x.email; return `<li><div class="who"><b>${esc(x.name || x.email)}</b><span>${x.name ? esc(x.email) + " · " : ""}${x.addedAt ? "added " + esc(new Date(x.addedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })) : ""}</span></div>
          <div class="row" style="margin:0">${a ? `<button class="btn ghost sm" data-act="cmadmno">Cancel</button>` : ""}<button class="btn ${a ? "" : "ghost "}sm" data-act="cmadmdel" data-email="${esc(x.email)}">${a ? "Yes, remove" : "Remove"}</button></div></li>`; }).join("")}
      </ul>
      ${!L.length ? `<p class="meta">No other commissioners yet.</p>` : ""}
      ${fromConfig.length ? `<h3 class="sec">Still only in config.js</h3><p class="meta">These emails are in config.js but not on this list, so the database won't accept their changes. Add them here.</p>
        <ul class="cmalist">${fromConfig.map(e => `<li><div class="who"><b>${esc(e)}</b><span>config.js</span></div><button class="btn sm" data-act="cmadmcfg" data-email="${esc(e)}">Add to list</button></li>`).join("")}</ul>` : ""}`;
  }

  /* Returns true when it handled the click */
  function act(a, el) {
    if (a == "cmadmadd") { const f = document.getElementById("cmaemail"), n = document.getElementById("cmaname"); add(f && f.value, n && n.value); return true; }
    if (a == "cmadmcfg") { add(el.dataset.email, ""); return true; }
    if (a == "cmadmdel") { const e = el.dataset.email; if (arm == e) remove(e); else { arm = e; dep.rerender(); } return true; }
    if (a == "cmadmno") { arm = null; dep.rerender(); return true; }
    return false;
  }

  return { view, act, ensure };
}

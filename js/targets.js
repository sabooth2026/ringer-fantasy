/* =====================================================================
   Ordering the official targets. The target company takes orders by
   phone or email only; people ask for "Texas Ringer Targets".
   The commissioner sets the company's name, phone and email on the
   Commissioner page (Ringer Series → Stops → 🎯 Ordering targets).
   Firestore series/{seriesId}/settings/targets: { company, phone, email, note }
   Shown on the Ringer Series page, the host request form and the host
   agreement page. Nothing shows until a phone or email is saved.
   ===================================================================== */
export const ASK_FOR = "Texas Ringer Targets";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const hasTargets = t => !!(t && (t.phone || t.email));

export function watchTargets(fs, db, seriesId, cb) {
  return fs.onSnapshot(fs.doc(db, "series", seriesId, "settings", "targets"), s => cb(s.exists() ? s.data() : null), () => cb(null));
}
export async function getTargets(fs, db, seriesId) {
  try { const s = await fs.getDoc(fs.doc(db, "series", seriesId, "settings", "targets")); return s.exists() ? s.data() : null; } catch { return null; }
}

const telOf = p => String(p || "").replace(/[^\d+]/g, "");
const mailOf = t => `mailto:${encodeURIComponent(t.email)}?subject=${encodeURIComponent(ASK_FOR + " order")}&body=${encodeURIComponent(`Hello,\n\nI'd like to order ${ASK_FOR}.\n\nHow many: \nName: \nClub or shop: \nShipping address: \nPhone: \n\nThank you!`)}`;

export const TARGETS_CSS = `
.tgbox{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;border:1px solid #6b5300;background:linear-gradient(120deg,#1d1806,#121215);border-radius:14px;padding:14px 18px;margin:14px 0}
.tgbox .tgt{flex:1 1 280px}.tgbox .tgt b{color:#ffc72c}.tgbox .tgt p{margin:2px 0 0;color:#cfcfcf;font-size:14px}
.tgbox .tgl{display:flex;flex-wrap:wrap;gap:8px}
.tgbox a.tgb{display:inline-flex;align-items:center;gap:6px;font-weight:600;font-size:15px;text-decoration:none;color:#fff;border:1px solid #888;border-radius:10px;padding:9px 14px;min-height:42px;white-space:nowrap}
.tgbox a.tgb:hover{border-color:#ffc72c;color:#ffc72c}
@media print{.tgbox{border-color:#999;background:none}.tgbox a.tgb{color:#000;border-color:#999}.tgbox .tgt b{color:#000}}`;

/* The box: "🎯 Order the official targets: call or email X and ask for Texas Ringer Targets" */
export function targetsBox(t, lead) {
  if (!hasTargets(t)) return "";
  const who = t.company ? esc(t.company) : "the target company";
  return `<div class="tgbox"><div class="tgt"><b>🎯 ${lead ? esc(lead) : "Order the official targets"}</b>
      <p>Call or email ${who} and ask for <b>${ASK_FOR}</b>.${t.note ? " " + esc(t.note) : ""}</p></div>
    <div class="tgl">${t.phone ? `<a class="tgb" href="tel:${esc(telOf(t.phone))}">📞 ${esc(t.phone)}</a>` : ""}${t.email ? `<a class="tgb" href="${esc(mailOf(t))}">✉️ ${esc(t.email)}</a>` : ""}</div></div>`;
}

/* ---------- Commissioner: set who to order from ---------- */
export function createTargetsAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode }), esc, toast, rerender, seriesId } */
  let cur = null, loaded = false, edit = false, busy = false, msg = "", denied = false;
  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    subs.push(fs.onSnapshot(fs.doc(db, "series", dep.seriesId, "settings", "targets"), s => { cur = s.exists() ? s.data() : null; loaded = true; denied = false; dep.rerender(); },
      e => { loaded = true; if (e && e.code == "permission-denied") denied = true; dep.rerender(); }));
  }
  function view() {
    const { mode } = dep.get(); if (mode != "fb") return "";
    const t = cur || {};
    const head = `<h3>🎯 Ordering targets</h3><p class="meta">Shown on the Ringer Series page, the "Want to host a stop?" form and the host agreement page. People are told to call or email and ask for <b>${ASK_FOR}</b>.</p>`;
    if (denied) return `<section class="cmcard">${head}<p class="bad">The database won't open this setting yet. Publish the series settings rules in the Firebase console, then refresh.</p></section>`;
    if (!loaded) return `<section class="cmcard">${head}<p class="meta">Loading…</p></section>`;
    if (!edit) return `<section class="cmcard">${head}${hasTargets(t) ? `<div style="max-width:720px">${targetsBox(t)}</div>` : `<p class="bad">Not set up yet, so nothing shows on the site.</p>`}
      <div class="row"><button class="btn${hasTargets(t) ? " ghost" : ""}" data-a="tgedit">${hasTargets(t) ? "✏️ Edit" : "Add the target company"}</button></div></section>`;
    return `<section class="cmcard">${head}<form class="cmf" id="tgf" onsubmit="return false">
      <div class="g2"><label>Company name<input name="company" value="${dep.esc(t.company || "")}" maxlength="80"></label>
        <label>Phone<input name="phone" type="tel" value="${dep.esc(t.phone || "")}" maxlength="30"></label>
        <label>Email<input name="email" type="email" value="${dep.esc(t.email || "")}" maxlength="120"></label>
        <label>Extra note <i>(optional)</i><input name="note" value="${dep.esc(t.note || "")}" maxlength="200" placeholder="e.g. Allow 2 weeks for shipping."></label></div>
      ${msg ? `<p class="bad">${dep.esc(msg)}</p>` : ""}
      <div class="row"><button class="btn" data-a="tgsave"${busy ? " disabled" : ""}>${busy ? "Saving…" : "Save"}</button><button class="btn ghost" data-a="tgcancel">Cancel</button></div></form></section>`;
  }
  async function act(a) {
    if (a == "tgedit") { edit = true; msg = ""; dep.rerender(true); return true; }
    if (a == "tgcancel") { edit = false; dep.rerender(true); return true; }
    if (a == "tgsave") {
      const f = document.getElementById("tgf"), v = n => String(f.elements[n].value || "").trim();
      const t = { company: v("company"), phone: v("phone"), email: v("email").toLowerCase(), note: v("note") };
      msg = !t.phone && !t.email ? "Add a phone number or an email." : t.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email) ? "Check the email address." : "";
      if (msg) { dep.rerender(true); return true; }
      busy = true; dep.rerender(true);
      const { fs, db } = dep.get();
      try { await fs.setDoc(fs.doc(db, "series", dep.seriesId, "settings", "targets"), { ...t, at: Date.now() }); edit = false; dep.toast("Saved"); }
      catch (e) { msg = e && e.code == "permission-denied" ? "The database refused. Publish the series settings rules in the Firebase console." : "Couldn't save."; }
      busy = false; dep.rerender(true); return true;
    }
    return false;
  }
  return { watch, view, act };
}

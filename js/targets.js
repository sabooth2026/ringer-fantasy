/* =====================================================================
   Ordering the official targets. The target company takes orders by
   phone or email only; people ask for "Texas Ringer Targets".
   The commissioner sets the company's name, phone and email on the
   Commissioner page (Ringer Series → Stops → 🎯 Ordering targets).
   Firestore series/{seriesId}/settings/targets: { company, phone, email, note }
   Shown on the Ringer Series page, the host request form and the host
   agreement page. Nothing shows until a phone or email is saved.
   ===================================================================== */
import { sendMail, okMailUrl } from "./mail.js";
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
.tgbox a.tgb:hover,.tgbox button.tgb:hover{border-color:#ffc72c;color:#ffc72c}
.tgbox button.tgb{font:inherit;font-weight:600;font-size:15px;cursor:pointer;background:#e70000;border:1px solid #e70000;color:#fff;border-radius:10px;padding:9px 14px;min-height:42px}
.tgbox button.tgb:hover{background:#ffc72c;border-color:#ffc72c;color:#000}
.tgform{flex:1 1 100%;display:grid;gap:10px;border-top:1px solid #4a3a00;padding-top:12px}
.tgform .g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.tgform label{display:grid;gap:4px;font-size:13px;color:#c9c9c9}.tgform label i{font-style:normal;color:#8d8d95}
.tgform input,.tgform textarea{font:inherit;font-size:16px;padding:9px 11px;border-radius:8px;border:1px solid #444;background:#0b0b0d;color:#fff;width:100%;box-sizing:border-box}
.tgform textarea{min-height:64px;resize:vertical}.tgform .bad{color:#ff8a8a;margin:0}.tgform .ok{color:#7be0a0;margin:0}
.tgform .send{justify-self:start;font:inherit;font-weight:700;font-size:16px;cursor:pointer;background:#e70000;border:0;color:#fff;border-radius:10px;padding:11px 20px}
.tgform .send[disabled]{opacity:.5}
@media print{.tgbox{border-color:#999;background:none}.tgbox a.tgb{color:#000;border-color:#999}.tgbox .tgt b{color:#000}}`;

/* The order form (when emails are set up): sent through the commissioner's Gmail script to the target company */
let ord = { open: false, busy: false, sent: null, err: "", d: { qty: "" } }, ordDep = null;
export function initTargetOrder(dep) {   /* dep: { getMail: () => url, rerender } */
  ordDep = dep;
  const read = () => { const f = document.getElementById("tgform"); if (!f) return; for (const k of ["qty", "name", "club", "email", "phone", "address", "notes"]) if (f.elements[k]) ord.d[k] = f.elements[k].value; };
  document.addEventListener("input", e => { if (e.target.closest && e.target.closest("#tgform")) read(); });
  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("[data-tg]"); if (!b) return;
    e.preventDefault();
    if (b.dataset.tg == "open") { ord.open = !ord.open; ord.err = ""; if (ord.sent) { ord.sent = null; ord.d = { qty: "" }; } dep.rerender(); return; }
    if (b.dataset.tg != "send" || ord.busy) return;
    read(); const d = ord.d, t = x => String(x || "").trim();
    ord.err = !(+d.qty >= 1 && +d.qty <= 10000) ? "How many targets?" : t(d.name).length < 2 ? "Type your name." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t(d.email)) ? "Check your email address."
      : t(d.phone).replace(/\D/g, "").length < 7 ? "Add a phone number." : t(d.address).length < 8 ? "Add the shipping address." : "";
    if (ord.err) { dep.rerender(); return; }
    ord.busy = true; dep.rerender();
    const order = { qty: String(Math.round(+d.qty)), name: t(d.name), club: t(d.club), email: t(d.email).toLowerCase(), phone: t(d.phone), address: t(d.address), notes: t(d.notes) };
    const r = await sendMail(dep.getMail(), "targetOrder", { order });
    ord.busy = false;
    if (r.ok) { ord.sent = order; ord.open = false; ord.err = ""; } else ord.err = (r.error || "Couldn't send the order.") + " You can still call or email them.";
    dep.rerender();
  });
}
function orderForm(t) {
  const d = ord.d;
  return `<form class="tgform" id="tgform" onsubmit="return false">
    <div class="g2"><label>How many targets<input name="qty" type="number" min="1" max="10000" inputmode="numeric" value="${esc(d.qty)}"></label>
      <label>Your name<input name="name" value="${esc(d.name)}" maxlength="80" autocomplete="name"></label>
      <label><span>Club or shop <i>(optional)</i></span><input name="club" value="${esc(d.club)}" maxlength="100" autocomplete="organization"></label>
      <label>Email<input name="email" type="email" value="${esc(d.email)}" maxlength="120" autocomplete="email"></label>
      <label>Phone<input name="phone" type="tel" value="${esc(d.phone)}" maxlength="30" autocomplete="tel"></label></div>
    <label>Ship to (full address)<textarea name="address" maxlength="300" autocomplete="street-address">${esc(d.address)}</textarea></label>
    <label><span>Anything else? <i>(optional)</i></span><input name="notes" value="${esc(d.notes)}" maxlength="500"></label>
    ${ord.err ? `<p class="bad">${esc(ord.err)}</p>` : ""}
    <button class="send" data-tg="send"${ord.busy ? " disabled" : ""}>${ord.busy ? "Sending…" : `Send my order to ${t.company ? esc(t.company) : "them"}`}</button>
    <p class="meta" style="margin:0;font-size:13px">${t.company ? esc(t.company) : "The target company"} will reply to you by email to confirm price, payment and shipping.</p></form>`;
}

/* The box: "🎯 Order the official targets: call or email X and ask for Texas Ringer Targets" */
export function targetsBox(t, lead) {
  if (!hasTargets(t)) return "";
  const who = t.company ? esc(t.company) : "the target company";
  const online = !!(t.email && ordDep && okMailUrl(ordDep.getMail()));
  return `<div class="tgbox"><div class="tgt"><b>🎯 ${lead ? esc(lead) : "Order the official targets"}</b>
      <p>${online ? "Order here, or call or email" : "Call or email"} ${who} and ask for <b>${ASK_FOR}</b>.${t.note ? " " + esc(t.note) : ""}</p>
      ${ord.sent ? `<p class="ok" style="color:#7be0a0">✅ Order sent for ${esc(ord.sent.qty)} target${ord.sent.qty == "1" ? "" : "s"}. ${who} will reply to ${esc(ord.sent.email)}.</p>` : ""}</div>
    <div class="tgl">${online ? `<button class="tgb" data-tg="open">${ord.open ? "Close" : "🛒 Order online"}</button>` : ""}${t.phone ? `<a class="tgb" href="tel:${esc(telOf(t.phone))}">📞 ${esc(t.phone)}</a>` : ""}${t.email ? `<a class="tgb" href="${esc(mailOf(t))}">✉️ ${esc(t.email)}</a>` : ""}</div>
    ${online && ord.open ? orderForm(t) : ""}</div>`;
}

/* ---------- Commissioner: set who to order from ---------- */
export function createTargetsAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode }), esc, toast, rerender, seriesId } */
  let cur = null, loaded = false, edit = false, busy = false, msg = "", denied = false;
  try { const st = document.createElement("style"); st.textContent = TARGETS_CSS; document.head.appendChild(st); } catch {}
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
        <label><span>Extra note <i>(optional)</i></span><input name="note" value="${dep.esc(t.note || "")}" maxlength="200" placeholder="e.g. Allow 2 weeks for shipping."></label></div>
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

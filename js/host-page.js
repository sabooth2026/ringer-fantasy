/* =====================================================================
   texasringer.live/host/#<token>: a stop's host reads and signs the
   Ringer Series host agreement. The token in the link is the stop's own
   private key (a commissioner makes it on the stop's Host agreement tab).
   No sign-in: the database only accepts a signature for a real link, with
   the exact published text, and only once.
   After signing, the same link shows the signed copy to print or save as PDF.
   ===================================================================== */
import { fillText, mdToHtml, sigBlock, AGREEMENT_CSS } from "./host-agreement.js";
import { getTargets, targetsBox, initTargetOrder, TARGETS_CSS } from "./targets.js";
import { getMailUrl, sendMail } from "./mail.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const CFG = window.RINGER_CONFIG || {}, FC = CFG.firebaseConfig || {};
const ROOT = new URL("../", import.meta.url).href;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const fmtWhen = t => { const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null; return d ? d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }) : ""; };
try { const st = document.createElement("style"); st.textContent = AGREEMENT_CSS + TARGETS_CSS + `#ha .hahead .prt{display:none}@media print{#ha .hahead .scr{display:none}#ha .hahead .prt{display:block}}`; document.head.appendChild(st); } catch {}

let fs = null, db = null, token = "", invite = null, agreement = null, sig = null, TG = null, MAIL = "", state = "loading", err = "", busy = false, draft = null;

async function load() {
  token = decodeURIComponent(location.hash.replace(/^#/, "")).trim();
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) { state = "bad"; render(); return; }
  if (!FC.apiKey || /PASTE/.test(FC.apiKey)) { state = "error"; err = "This page needs the live database."; render(); return; }
  try {
    const app = await import(SDK + "firebase-app.js"); fs = await import(SDK + "firebase-firestore.js");
    db = fs.getFirestore(app.initializeApp(FC));
    const iv = await fs.getDoc(fs.doc(db, "hostInvites", token));
    const sv = await fs.getDoc(fs.doc(db, "hostSignatures", token));
    sig = sv.exists() ? sv.data() : null;
    if (!iv.exists() && !sig) { state = "bad"; render(); return; }
    invite = iv.exists() ? iv.data() : null;
    if (!sig) {
      const av = await fs.getDoc(fs.doc(db, "hostAgreement", "v" + invite.version));
      if (!av.exists()) { state = "error"; err = "This agreement isn't available. Ask the series for a new link."; render(); return; }
      agreement = av.data();
      const F = invite.fill || {};
      draft = draft || { name: F["HOST NAME"] || "", title: "", email: F["HOST EMAIL"] || "", phone: F["HOST PHONE"] || "", sig: "", agree: false };
    }
    const sid = (invite && invite.series) || "ringer-series-2027";
    [TG, MAIL] = await Promise.all([getTargets(fs, db, sid), getMailUrl(fs, db, sid)]);
    state = sig ? "signed" : "sign";
  } catch (e) { state = "error"; err = e && e.code == "permission-denied" ? "The database refused. Ask the series to check the host agreement rules." : "Couldn't load the agreement. Check your connection and refresh."; }
  render();
}

function header(F) {
  return `<div class="hahead"><img class="scr" src="${ROOT}img/ringer-logo.png" alt=""><img class="prt" src="${ROOT}img/ringer-logo-print.png" alt="">
    <div><div class="k">THE RINGER SERIES</div><h1>Host agreement</h1></div></div>
    <div class="stopc"><div>Stop<b>${esc(F["STOP NAME"] || "Ringer Series stop")}</b></div><div>Date<b>${esc(F["STOP DATE"] || "TBD")}</b></div>
      <div>Host club<b>${esc(F["CLUB NAME"] || "—")}</b></div>${F["CLUB LOCATION"] ? `<div>Location<b>${esc(F["CLUB LOCATION"])}</b></div>` : ""}</div>`;
}

function render() {
  const el = $("#ha"); if (!el) return;
  if (state == "loading") { el.innerHTML = `<p class="meta">Loading the agreement…</p>`; return; }
  if (state == "bad") { el.innerHTML = `<section class="cmcard"><h2>This link doesn't work</h2><p>It may have been replaced with a new one, or not copied in full. Ask the Ringer Series for a new link.</p></section>`; return; }
  if (state == "error") { el.innerHTML = `<section class="cmcard"><h2>Host agreement</h2><p class="bad">${esc(err)}</p></section>`; return; }
  if (state == "signed") {
    const F = sig.fill || {}, done = !!sig.series;
    el.innerHTML = header(F) + `
      <div class="banner ${done ? "" : "wait"} noprint">${done ? `✅ <b>Fully signed.</b> Both the host and the Ringer Series have signed. Print it or save it as a PDF for your records.` : `✅ <b>Thanks, you've signed.</b> The Ringer Series will countersign next. Come back to this link any time to see or print the signed copy.`}</div>
      <div class="row noprint"><button class="btn" data-a="print">🖨 Print or save as PDF</button></div>
      <div class="noprint">${targetsBox(TG, "Next: order your targets")}</div>
      <section class="cmcard"><div class="hadoc">${mdToHtml(fillText(sig.text, F))}</div>
        <h3 class="hah2" style="font-family:Forum,Georgia,serif;font-weight:400;font-size:24px;margin:24px 0 6px">Signed</h3>${sigBlock(sig, fmtWhen)}
        <p class="meta">Agreement version ${esc(sig.version)} · signed online at texasringer.live</p></section>`;
    return;
  }
  const F = invite.fill || {}, d = draft;
  el.innerHTML = header(F) + `
    <p class="noprint">Please read the agreement below, then sign at the bottom. It takes about a minute.</p>
    <section class="cmcard"><div class="hadoc">${mdToHtml(fillText(agreement.text, F))}</div></section>
    ${targetsBox(TG, "The host buys the targets (section 3)")}
    <section class="cmcard noprint"><h3 style="font-size:26px;margin:0 0 6px">Sign for ${esc(F["CLUB NAME"] || "the host")}</h3>
      <form class="signf" id="signf" onsubmit="return false">
        <div class="g2"><label>Your full name<input name="name" value="${esc(d.name)}" maxlength="80" autocomplete="name" required></label>
          <label>Your title<input name="title" value="${esc(d.title)}" maxlength="80" placeholder="e.g. Owner, Club president"></label>
          <label>Email<input name="email" type="email" value="${esc(d.email)}" maxlength="120" autocomplete="email" required></label>
          <label>Phone<input name="phone" type="tel" value="${esc(d.phone)}" maxlength="30" autocomplete="tel"></label></div>
        <label class="ck"><input type="checkbox" name="agree"${d.agree ? " checked" : ""}> <span>I have read this agreement, I agree to it, and I'm authorized to sign for ${esc(F["CLUB NAME"] || "the host")}.</span></label>
        <label style="margin-top:12px">Type your full name to sign<input class="sgin" name="sig" value="${esc(d.sig)}" maxlength="80" autocomplete="off"></label>
        ${err ? `<p class="bad">${esc(err)}</p>` : ""}
        <div class="row"><button class="btn" data-a="sign"${busy ? " disabled" : ""}>${busy ? "Signing…" : "Sign the agreement"}</button></div>
        <p class="meta">Signing here has the same effect as signing on paper. You'll be able to print or save the signed copy.</p>
      </form></section>`;
}

function readForm() {
  const f = $("#signf"); if (!f || !draft) return;
  for (const k of ["name", "title", "email", "phone", "sig"]) draft[k] = f.elements[k].value;
  draft.agree = f.elements.agree.checked;
}

async function sign() {
  readForm(); const d = draft, t = s => String(s || "").trim();
  err = t(d.name).length < 2 ? "Type your full name." : !EMAIL_RE.test(t(d.email)) ? "Check your email address." : !d.agree ? "Check the box to agree." : t(d.sig).length < 2 ? "Type your full name to sign." : "";
  if (err) { render(); return; }
  busy = true; render();
  const rec = { stop: invite.stop, version: invite.version, text: agreement.text, fill: invite.fill,
    host: { name: t(d.name), title: t(d.title), email: t(d.email).toLowerCase(), phone: t(d.phone), sig: t(d.sig), agree: true }, signedAt: fs.serverTimestamp() };
  try { await fs.setDoc(fs.doc(db, "hostSignatures", token), rec); err = ""; busy = false;
    if (MAIL) sendMail(MAIL, "hostSigned", { token });   /* tells the series to countersign */
    await load(); scrollTo(0, 0); return; }
  catch (e) { err = e && e.code == "permission-denied" ? "The agreement couldn't be signed. It may already be signed, or the link was replaced. Refresh the page, or ask the series for a new link." : "Couldn't sign: " + ((e && e.message) || e); }
  busy = false; render();
}

document.addEventListener("input", e => { if (e.target.closest && e.target.closest("#signf")) readForm(); });
document.addEventListener("change", e => { if (e.target.closest && e.target.closest("#signf")) readForm(); });
document.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b || !b.closest("#ha")) return;
  e.preventDefault();
  if (b.dataset.a == "sign" && !busy) sign();
  if (b.dataset.a == "print") print();
});
initTargetOrder({ getMail: () => MAIL, rerender: () => render() });
addEventListener("hashchange", () => { draft = null; state = "loading"; render(); load(); });
load();

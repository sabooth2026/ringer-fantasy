/* =====================================================================
   texasringer.live/insurance/#<token>: a host sends the Ringer Series a
   copy of their insurance certificate. A commissioner makes the private
   link on the host request (Commissioner page → Host requests) and emails it.
   No sign-in: the database only takes a file for a real link. The host
   can send a new file later, which replaces the old one. Only commissioners
   can open the file.
   ===================================================================== */
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const CFG = window.RINGER_CONFIG || {}, FC = CFG.firebaseConfig || {};
const ROOT = new URL("../", import.meta.url).href;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtWhen = t => { const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null; return d ? d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };
const MAX = 700 * 1024;   /* the database keeps up to about 1 MB a record, and a file grows by a third when stored */
const kb = n => n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";

let fs = null, db = null, token = "", req = null, meta = null, state = "loading", err = "", busy = false, done = false;

async function load() {
  token = decodeURIComponent(location.hash.replace(/^#/, "")).trim();
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) { state = "bad"; render(); return; }
  if (!FC.apiKey || /PASTE/.test(FC.apiKey)) { state = "error"; err = "This page needs the live database."; render(); return; }
  try {
    const app = await import(SDK + "firebase-app.js"); fs = await import(SDK + "firebase-firestore.js");
    db = fs.getFirestore(app.getApps().length ? app.getApp() : app.initializeApp(FC));
    const r = await fs.getDoc(fs.doc(db, "hostInsurance", token));
    if (!r.exists()) { state = "bad"; render(); return; }
    req = r.data();
    const m = await fs.getDoc(fs.doc(db, "hostInsuranceMeta", token));
    meta = m.exists() ? m.data() : null;
    state = "ok";
  } catch (e) { state = "error"; err = e && e.code == "permission-denied" ? "The database refused. Ask the Ringer Series to check the insurance rules." : "Couldn't load this page. Check your connection and refresh."; }
  render();
}

function render() {
  const el = $("#ha"); if (!el) return;
  const head = `<div class="hahead"><img class="scr" src="${ROOT}img/ringer-logo.png" alt=""><div><div class="k">THE RINGER SERIES</div><h1>Insurance certificate</h1></div></div>`;
  if (state == "loading") { el.innerHTML = `<p class="meta">Loading…</p>`; return; }
  if (state == "bad") { el.innerHTML = head + `<section class="cmcard"><h2>This link doesn't work</h2><p>It may not have been copied in full. Ask the Ringer Series for a new link.</p></section>`; return; }
  if (state == "error") { el.innerHTML = head + `<section class="cmcard"><p class="bad">${esc(err)}</p></section>`; return; }
  const who = [req.club, req.city].filter(Boolean).join(" · ");
  el.innerHTML = head + `
    <section class="cmcard">
      ${who ? `<div class="stopc"><div>Host club<b>${esc(req.club || "—")}</b></div>${req.city ? `<div>Location<b>${esc(req.city)}</b></div>` : ""}<div>Contact<b>${esc(req.name || "—")}</b></div></div>` : ""}
      <p style="margin-top:14px">Thanks for hosting a Ringer Series stop! Please send us a copy of your club's or shop's <b>certificate of insurance</b>. A PDF, or a clear photo of the certificate, is fine.</p>
      ${meta ? `<div class="banner${done ? "" : " wait"}" style="margin-top:12px">${done ? "✅ Got it, thank you!" : "✅ We already have your certificate."} <b>${esc(meta.fname)}</b> (${esc(kb(meta.size))}), received ${esc(fmtWhen(meta.uploadedAt))}.<br><span class="meta">Need to send a newer one? Choose it below and it replaces this one.</span></div>` : ""}
      <form id="insf" class="signf" onsubmit="return false" style="margin-top:14px">
        <label>Certificate (PDF, JPG or PNG)<input type="file" id="insfile" accept="application/pdf,image/jpeg,image/png,image/heic,image/*"></label>
        ${err ? `<p class="bad" style="margin-top:10px">${esc(err)}</p>` : ""}
        <div class="row"><button class="btn" data-a="send"${busy ? " disabled" : ""}>${busy ? "Sending…" : meta ? "Send the new certificate" : "Send my certificate"}</button></div>
      </form>
      <p class="meta" style="margin-top:10px">Only the Ringer Series commissioners can see what you send. This link is just for you, so please don't share it.</p>
    </section>`;
}

const readAsDataURL = f => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(f); });
/* Photos are shrunk to a sharp but small JPEG so they fit */
async function shrinkImage(f) {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("That picture couldn't be opened. Try a JPG or PNG, or a PDF.")); i.src = url; });
    for (const [side, q] of [[2200, .85], [1800, .8], [1500, .75], [1200, .7]]) {
      const s = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL("image/jpeg", q), size = Math.round((data.length - data.indexOf(",") - 1) * 3 / 4);
      if (size <= MAX) return { data, type: "image/jpeg", size };
    }
    throw new Error("That picture is too big even after shrinking it. Try a smaller photo or a PDF.");
  } finally { URL.revokeObjectURL(url); }
}

async function send() {
  const f = ($("#insfile") || {}).files && $("#insfile").files[0];
  err = ""; if (!f) { err = "Choose your certificate first."; render(); return; }
  busy = true; render();
  try {
    let out;
    if (f.type == "application/pdf" || /\.pdf$/i.test(f.name)) {
      if (f.size > MAX) throw new Error(`That PDF is ${kb(f.size)}, and the limit is ${kb(MAX)}. Try a photo of the certificate instead, or a smaller PDF.`);
      const data = await readAsDataURL(f); out = { data: data.replace(/^data:[^;,]*/, "data:application/pdf"), type: "application/pdf", size: f.size };
    } else out = await shrinkImage(f);
    const fname = String(f.name || "certificate").replace(/[\r\n]/g, " ").slice(0, 120).replace(/\.(heic|heif|png|jpe?g|webp)$/i, "") + (out.type == "image/jpeg" ? ".jpg" : /\.pdf$/i.test(f.name) ? "" : ".pdf");
    await fs.setDoc(fs.doc(db, "hostInsuranceFiles", token), { fname, type: out.type, size: out.size, data: out.data, uploadedAt: fs.serverTimestamp() });
    await fs.setDoc(fs.doc(db, "hostInsuranceMeta", token), { fname, type: out.type, size: out.size, uploadedAt: fs.serverTimestamp() });
    meta = { fname, type: out.type, size: out.size, uploadedAt: new Date() }; done = true;
  } catch (e) { err = e && e.code == "permission-denied" ? "The database didn't accept that file. Ask the Ringer Series for a new link." : (e && e.message) || String(e); }
  busy = false; render();
}

document.addEventListener("click", e => { const b = e.target.closest("[data-a]"); if (!b || !b.closest("#ha")) return; e.preventDefault(); if (b.dataset.a == "send" && !busy) send(); });
addEventListener("hashchange", () => { state = "loading"; meta = null; done = false; render(); load(); });
load();

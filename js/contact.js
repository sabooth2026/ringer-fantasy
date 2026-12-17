/* =====================================================================
   Contact us: the people behind the Texas Ringer, Next Gen and The Ringer
   Series, with a photo, a few words about each and how to reach them.
   Firestore eventInfo/contact-us: { intro, people: [{ name, role, email,
   phone, about, img }], at } (eventInfo: everyone reads, commissioners
   write). Edited on the Commissioner page (📇 Contact us).
   ===================================================================== */
import { loadImage, autoCrop, renderCrop } from "./photos.js";

export const CONTACT_KEY = "contact-us";
/* Mailing list sign-ups: Firestore mailingList/{email} { name, email, at }. Anyone can add themselves;
   only commissioners can read, download or remove (see firestore-mailing.rules). */
export const MAIL_COLL = "mailingList";
export const DEFAULT_CONTACT = {
  intro: "Questions about the Texas Ringer, Texas Ringer Next Gen or The Ringer Series? Want to host a stop or sponsor an event? Reach out. We're happy to help.",
  people: [
    { name: "Scott Booth", role: "", email: "scott@texasringer.com", phone: "", about: "", img: "" },
    { name: "Robin", role: "", email: "robin@texasringer.com", phone: "", about: "", img: "" },
  ],
};

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const okImg = s => typeof s == "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 300000;
const okEmail = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s || "").trim());
const telOf = s => String(s || "").replace(/[^\d+]/g, "");
const initials = n => esc(String(n || "?").split(/\s+/).map(w => w[0] || "").join("").slice(0, 2).toUpperCase());
const paras = t => String(t || "").trim().split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");

export const CONTACT_CSS = `
.ctin{font-size:18px;color:#dcdcdc;max-width:760px;margin:0 0 24px}
.ctg{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px}
.ctc{background:var(--card,#121215);border:1px solid var(--line,#2a2a30);border-radius:18px;padding:24px;display:flex;flex-direction:column;gap:12px}
.ctc .cth{display:flex;align-items:center;gap:16px}
.ctc .ctp{width:96px;height:96px;border-radius:50%;object-fit:cover;flex:none;background:#1d1d22;border:2px solid #333}
.ctc span.ctp{display:inline-flex;align-items:center;justify-content:center;font-family:Forum,Georgia,serif;font-size:34px;color:#fff}
.ctc h3{margin:0;font-family:Forum,Georgia,serif;font-weight:400;font-size:30px;line-height:1.1}
.ctc .ctr{color:#ffc72c;font-size:15px;margin-top:2px}
.ctc .cta{color:#dcdcdc;font-size:16px}.ctc .cta p{margin:0 0 8px}
.ctc .ctl{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}
.ctc .ctl a{display:inline-flex;align-items:center;gap:6px;min-height:44px;box-sizing:border-box;padding:8px 14px;border-radius:10px;border:1px solid #555;color:#fff;text-decoration:none;font-size:15px;overflow-wrap:anywhere}
.ctc .ctl a.em{background:var(--red,#e70000);border-color:var(--red,#e70000);font-weight:600}
.ctc .ctl a:hover{border-color:#fff}
.mlj{margin-top:34px;background:var(--card,#121215);border:1px solid var(--red,#e70000);border-radius:18px;padding:24px;max-width:760px}
.mlj h2{margin:0 0 4px;font-family:Forum,Georgia,serif;font-weight:400;font-size:32px}.mlj p{margin:0 0 14px;color:#cfcfcf}
.mlj form{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:end}
.mlj label{display:grid;gap:4px;font-size:14px;color:#c9c9c9}.mlj input{font:inherit;font-size:16px;padding:11px 12px;border-radius:10px;border:1px solid #555;background:#0b0b0d;color:#fff;min-height:44px;box-sizing:border-box}
.mlj button{font:inherit;font-weight:700;min-height:44px;padding:10px 20px;border:0;border-radius:10px;background:var(--red,#e70000);color:#fff;cursor:pointer}.mlj button:disabled{opacity:.6}
.mlj .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.mlj .ok{color:#7be0a0;margin:12px 0 0}.mlj .bad{color:#ff8a8a;margin:12px 0 0}
@media(max-width:640px){.mlj form{grid-template-columns:1fr}}`;

export function contactHtml(d) {
  d = d || DEFAULT_CONTACT;
  const people = (d.people || []).filter(p => p && String(p.name || "").trim());
  return `${String(d.intro || "").trim() ? `<div class="ctin">${paras(d.intro)}</div>` : ""}
  <div class="ctg">${people.map(p => `<article class="ctc">
    <div class="cth">${okImg(p.img) ? `<img class="ctp" src="${p.img}" alt="Photo of ${esc(p.name)}">` : `<span class="ctp" aria-hidden="true">${initials(p.name)}</span>`}
      <div><h3>${esc(p.name)}</h3>${p.role ? `<div class="ctr">${esc(p.role)}</div>` : ""}</div></div>
    ${String(p.about || "").trim() ? `<div class="cta">${paras(p.about)}</div>` : ""}
    <div class="ctl">${okEmail(p.email) ? `<a class="em" href="mailto:${esc(String(p.email).trim())}">✉️ ${esc(String(p.email).trim())}</a>` : ""}${telOf(p.phone).length >= 7 ? `<a href="tel:${esc(telOf(p.phone))}">📞 ${esc(p.phone)}</a>` : ""}</div>
  </article>`).join("")}</div>`;
}

const joinHtml = () => `<section class="mlj" aria-labelledby="mljh"><h2 id="mljh">Join the mailing list</h2><p>Get news about new Ringer Series stops, the Texas Ringer, Next Gen and Fantasy.</p>
  <form id="mlform" novalidate><label>Name<input name="name" autocomplete="name" maxlength="80" required></label><label>Email<input name="email" type="email" autocomplete="email" maxlength="120" required></label>
  <label class="hp" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label><button type="submit">Join</button></form><div id="mlmsg" role="status"></div></section>`;

/* The public Contact page */
export async function mountContact(el, joinEl) {
  if (!el) return;
  try { const st = document.createElement("style"); st.textContent = CONTACT_CSS; document.head.appendChild(st); } catch {}
  el.innerHTML = contactHtml(DEFAULT_CONTACT);
  let FS = null, DB = null;
  if (joinEl) {
    joinEl.innerHTML = joinHtml();
    const f = joinEl.querySelector("#mlform"), out = joinEl.querySelector("#mlmsg"), say = (t, ok) => { out.innerHTML = `<p class="${ok ? "ok" : "bad"}">${esc(t)}</p>`; };
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const name = f.name.value.trim(), email = f.email.value.trim().toLowerCase();
      if (f.website.value) { say("Thanks! You're on the list.", true); f.reset(); return; }   /* a bot filled the hidden box */
      if (name.length < 2) { say("Please type your name."); f.name.focus(); return; }
      if (!okEmail(email)) { say("Please check your email address."); f.email.focus(); return; }
      if (!FS) { say("Sign-ups aren't working right now. Please email us instead."); return; }
      const btn = f.querySelector("button"); btn.disabled = true; btn.textContent = "Joining…";
      try { await FS.setDoc(FS.doc(DB, MAIL_COLL, email), { name: name.slice(0, 80), email, at: FS.serverTimestamp() }); say(`Thanks, ${name.split(/\s+/)[0]}! You're on the list.`, true); f.reset(); }
      catch (x) { if (x && x.code == "permission-denied") { say("You're already on the list. Thanks!", true); f.reset(); } else say("Couldn't sign you up just now. Please try again."); }
      btn.disabled = false; btn.textContent = "Join";
    });
  }
  const fc = (window.RINGER_CONFIG || {}).firebaseConfig || {};
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) return;
  try {
    const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
    const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
    const a = app.getApps().length ? app.getApp() : app.initializeApp(fc);
    FS = fs; DB = fs.getFirestore(a);
    fs.onSnapshot(fs.doc(DB, "eventInfo", CONTACT_KEY), s => { el.innerHTML = contactHtml(s.exists() && Array.isArray(s.data().people) ? s.data() : DEFAULT_CONTACT); }, () => {});
  } catch {}
}

/* ---------- Commissioner: edit the Contact page ---------- */
export function createContactAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode }), esc, toast, rerender } */
  let saved = null, draft = null, msg = "", busy = false, armDel = -1, photoBusy = -1;
  let list = null, listErr = "", mq = "", armRm = "";
  try { const st = document.createElement("style"); st.textContent = CONTACT_CSS + `
.ctad .ctp-ed{display:grid;grid-template-columns:110px 1fr;gap:16px;align-items:start;border:1px solid #2a2a30;border-radius:14px;padding:16px;margin:12px 0}
.ctad .ctp-ed .ph{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:13px}
.ctad .ctp-ed .ph img,.ctad .ctp-ed .ph span.av{width:96px;height:96px;border-radius:50%;object-fit:cover;background:#1d1d22;display:flex;align-items:center;justify-content:center;font-size:30px;color:#fff}
.ctad label{display:grid;gap:4px;font-size:14px;color:#c9c9c9}.ctad input,.ctad textarea{font:inherit;padding:9px 11px;border-radius:9px;border:1px solid #444;background:#0b0b0d;color:#fff}
.ctad textarea{min-height:90px;resize:vertical}.ctad .g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
@media(max-width:600px){.ctad .ctp-ed{grid-template-columns:1fr}}`; document.head.appendChild(st); } catch {}
  const clone = d => JSON.parse(JSON.stringify(d));
  const cur = () => draft || (saved && Array.isArray(saved.people) ? saved : DEFAULT_CONTACT);
  const edit = () => { if (!draft) draft = clone(cur()); return draft; };
  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    subs.push(fs.onSnapshot(fs.doc(db, "eventInfo", CONTACT_KEY), s => { saved = s.exists() ? s.data() : {}; dep.rerender(); }, () => { saved = {}; dep.rerender(); }));
    subs.push(fs.onSnapshot(fs.collection(db, MAIL_COLL), s => {
      list = s.docs.map(d => { const v = d.data(), t = v.at && v.at.toMillis ? v.at.toMillis() : +v.at || 0; return { id: d.id, name: String(v.name || ""), email: String(v.email || d.id), at: t }; }).sort((a, b) => b.at - a.at);
      listErr = ""; dep.rerender();
    }, e => { list = []; listErr = e && e.code == "permission-denied" ? "The mailing list needs its database rule published first." : "Couldn't load the mailing list."; dep.rerender(); }));
  }
  const newCount = () => (list || []).filter(r => Date.now() - r.at < 7 * 864e5).length;
  function listView() {
    const E = dep.esc, q = mq.trim().toLowerCase();
    const L = (list || []).filter(r => !q || r.name.toLowerCase().includes(q) || r.email.includes(q));
    const day = t => t ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
    return `<section class="cmcard ctad"><h3>📬 Mailing list${list ? ` · ${list.length}` : ""}</h3>
      <p class="meta">People who joined on the <a href="../contact/" target="_blank" rel="noopener">Contact us</a> page. Download it as a spreadsheet file (CSV) that opens in Excel or Google Sheets, or imports into an email service.</p>
      ${listErr ? `<p class="bad">${E(listErr)}</p>` : list === null ? `<p class="meta">Loading…</p>` : `
      <div class="row"><button class="btn" data-a="ctcsv"${list.length ? "" : " disabled"}>⬇️ Download the list (${list.length})</button>
        <label style="flex:1;min-width:200px"><input data-mlq value="${E(mq)}" placeholder="Search names or emails" aria-label="Search the mailing list"></label></div>
      ${L.length ? `<div style="overflow-x:auto"><table class="cmt" style="width:100%;border-collapse:collapse;margin-top:10px"><thead><tr><th style="text-align:left">Name</th><th style="text-align:left">Email</th><th style="text-align:left">Joined</th><th></th></tr></thead><tbody>
        ${L.map(r => `<tr><td>${E(r.name)}</td><td style="overflow-wrap:anywhere">${E(r.email)}</td><td>${E(day(r.at))}</td><td style="text-align:right"><button class="lnk" data-a="ctrm" data-k="${E(r.id)}">${armRm == r.id ? "Tap again to remove" : "Remove"}</button></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="meta">${list.length ? "No one matches that search." : "No one has joined yet."}</p>`}`}
    </section>`;
  }
  function downloadCsv() {
    const cell = v => { let t = String(v ?? ""); if (/^[=+\-@]/.test(t)) t = "'" + t; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
    const rows = [["Name", "Email", "Joined"], ...(list || []).map(r => [r.name, r.email, r.at ? new Date(r.at).toISOString().slice(0, 10) : ""])];
    const blob = new Blob(["\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `mailing-list-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function view() {
    const E = dep.esc, { mode } = dep.get();
    const head = `<h3>📇 Contact us page</h3><p class="meta">Shown at <a href="../contact/" target="_blank" rel="noopener">texasringer.live/contact</a>. Add a photo and a few words about each person. Changes show as soon as you save.</p>`;
    if (mode != "fb") return `<section class="cmcard ctad">${head}<p class="meta">This needs the live database, so it doesn't work in practice mode.</p></section>`;
    if (saved === null) return `<section class="cmcard ctad">${head}<p class="meta">Loading…</p></section>`;
    const d = cur(), changed = !!draft;
    return `<section class="cmcard ctad">${head}
      <label><span>Welcome text at the top</span><textarea data-ct="intro" maxlength="1500">${E(d.intro || "")}</textarea></label>
      ${(d.people || []).map((p, i) => `<div class="ctp-ed">
        <div class="ph">${okImg(p.img) ? `<img src="${p.img}" alt="">` : `<span class="av">${initials(p.name)}</span>`}
          <label class="lnk" style="display:block;cursor:pointer">${photoBusy == i ? "Saving…" : okImg(p.img) ? "📷 Change photo" : "📷 Add photo"}<input type="file" accept="image/*" data-ctimg="${i}" hidden></label>
          ${okImg(p.img) ? `<button class="lnk" data-a="ctnoimg" data-k="${i}">Remove photo</button>` : ""}</div>
        <div style="display:grid;gap:10px">
          <div class="g2"><label><span>Name</span><input data-ct="name" data-i="${i}" value="${E(p.name || "")}" maxlength="80"></label>
            <label><span>Title or role <i>(optional)</i></span><input data-ct="role" data-i="${i}" value="${E(p.role || "")}" maxlength="80" placeholder="e.g. Tournament Director"></label>
            <label><span>Email</span><input data-ct="email" data-i="${i}" type="email" value="${E(p.email || "")}" maxlength="120"></label>
            <label><span>Phone <i>(optional)</i></span><input data-ct="phone" data-i="${i}" type="tel" value="${E(p.phone || "")}" maxlength="30"></label></div>
          <label><span>About <i>(a few sentences)</i></span><textarea data-ct="about" data-i="${i}" maxlength="1500">${E(p.about || "")}</textarea></label>
          <div class="row">${i > 0 ? `<button class="btn ghost sm" data-a="ctup" data-k="${i}">↑ Move up</button>` : ""}<button class="btn ghost sm" data-a="ctdel" data-k="${i}">${armDel == i ? "Tap again to remove" : "Remove person"}</button></div>
        </div></div>`).join("")}
      <div class="row"><button class="btn ghost" data-a="ctadd">＋ Add a person</button></div>
      ${msg ? `<p class="${/saved|added/i.test(msg) ? "ok" : "bad"}">${E(msg)}</p>` : ""}
      <div class="row"><button class="btn" data-a="ctsave"${busy || !changed ? " disabled" : ""}>${busy ? "Saving…" : changed ? "Save contact page" : "Saved"}</button>${changed ? `<button class="btn ghost" data-a="ctundo">Undo changes</button>` : ""}</div>
      ${saved && saved.at ? `<p class="meta">Last saved ${E(new Date(saved.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}.</p>` : `<p class="meta">Not saved yet: the page is showing the starting details.</p>`}
    </section>`;
  }
  async function act(a, b) {
    if (a == "ctcsv") { downloadCsv(); return true; }
    if (a == "ctrm") {
      const id = b.dataset.k; if (armRm != id) { armRm = id; dep.rerender(true); return true; }
      armRm = ""; const { fs, db } = dep.get();
      try { await fs.deleteDoc(fs.doc(db, MAIL_COLL, id)); dep.toast("Removed from the mailing list"); } catch { dep.toast("Couldn't remove that one"); }
      return true;
    }
    const i = b && +b.dataset.k;
    if (a == "ctadd") { edit().people.push({ name: "", role: "", email: "", phone: "", about: "", img: "" }); msg = ""; dep.rerender(true); return true; }
    if (a == "ctup") { const L = edit().people; [L[i - 1], L[i]] = [L[i], L[i - 1]]; dep.rerender(true); return true; }
    if (a == "ctdel") { if (armDel != i) { armDel = i; dep.rerender(true); return true; } armDel = -1; edit().people.splice(i, 1); dep.rerender(true); return true; }
    if (a == "ctnoimg") { edit().people[i].img = ""; dep.rerender(true); return true; }
    if (a == "ctundo") { draft = null; msg = ""; dep.rerender(true); return true; }
    if (a == "ctsave") {
      const d = clone(cur());
      d.people = (d.people || []).map(p => ({ name: String(p.name || "").trim(), role: String(p.role || "").trim(), email: String(p.email || "").trim(), phone: String(p.phone || "").trim(), about: String(p.about || "").trim(), img: okImg(p.img) ? p.img : "" })).filter(p => p.name || p.email);
      const bad = d.people.find(p => !p.name || (p.email && !okEmail(p.email)));
      if (bad) { msg = !bad.name ? "Every person needs a name." : `Check the email for ${bad.name}.`; dep.rerender(true); return true; }
      busy = true; dep.rerender(true);
      const { fs, db } = dep.get();
      try { await fs.setDoc(fs.doc(db, "eventInfo", CONTACT_KEY), { intro: String(d.intro || "").trim(), people: d.people, at: Date.now() }); draft = null; msg = "Saved. The contact page is updated."; dep.toast("Contact page saved"); }
      catch (e) { msg = e && e.code == "permission-denied" ? "The database refused. Check that you're signed in as a commissioner." : "Couldn't save. The photos may be too large; try again."; }
      busy = false; dep.rerender(true); return true;
    }
    return false;
  }
  async function onEvent(e) {
    const t = e.target; if (!t || !t.dataset) return;
    if (e.type == "input" && t.dataset.mlq != null) { mq = t.value; clearTimeout(onEvent.qT); onEvent.qT = setTimeout(() => { dep.rerender(true); const n = document.querySelector("[data-mlq]"); if (n) { n.focus(); n.setSelectionRange(mq.length, mq.length); } }, 250); return; }
    if (e.type == "input" && t.dataset.ct) {
      const d = edit(); if (t.dataset.ct == "intro") d.intro = t.value; else d.people[+t.dataset.i][t.dataset.ct] = t.value;
      msg = ""; const btn = document.querySelector('[data-a="ctsave"]'); if (btn) { btn.disabled = false; btn.textContent = "Save contact page"; }
      return;
    }
    if (e.type == "change" && t.dataset.ctimg != null) {
      const i = +t.dataset.ctimg, f = t.files && t.files[0]; t.value = ""; if (!f) return;
      photoBusy = i; dep.rerender(true);
      try { const im = await loadImage(f); edit().people[i].img = renderCrop(im, await autoCrop(im)); msg = "Photo added. Press Save contact page to publish it."; }
      catch (x) { msg = (x && x.message) || "Couldn't read that picture."; }
      photoBusy = -1; dep.rerender(true);
    }
  }
  return { watch, view: () => view() + listView(), act, onEvent, newCount };
}

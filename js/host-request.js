/* =====================================================================
   "Want to host a stop?" on the Ringer Series page (series/#host).
   Anyone can send a request; it's saved to Firestore hostRequests/{auto id},
   which only commissioners can read (rules: firestore-host.rules). The
   Commissioner page lists them on the Ringer Series tab.
   ===================================================================== */
import { targetsBox } from "./targets.js";
import { sendMail } from "./mail.js";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const HOST_REQ_CSS = `
.hostcta{display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;background:linear-gradient(120deg,#1a0b0b,#0b1430);border:1px solid #3a2a2a;border-radius:16px;padding:18px 22px;margin:28px 0 0}
.hostcta h3{font-family:Forum,Georgia,serif;font-weight:400;font-size:clamp(26px,3.4vw,34px);margin:0 0 4px}
.hostcta p{margin:0;color:#cfcfcf;max-width:620px}
.hbtn{font:inherit;font-size:16px;font-weight:600;cursor:pointer;background:var(--red,#e10600);border:1px solid var(--red,#e10600);color:#fff;border-radius:10px;padding:11px 20px;min-height:44px;text-decoration:none;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.hbtn.ghost{background:none;border-color:#666}.hbtn[disabled]{opacity:.5;cursor:default}
.hostwhy{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:0 0 22px}
.hostwhy div{background:var(--card,#121215);border:1px solid var(--line,#2a2a30);border-radius:12px;padding:12px 14px;color:#cfcfcf;font-size:15px}
.hostwhy b{display:block;color:#fff;font-size:17px;margin-bottom:2px}
.hostf{background:var(--card,#121215);border:1px solid var(--line,#2a2a30);border-radius:16px;padding:18px 20px;display:grid;gap:14px}
.hostf h3{font-family:Forum,Georgia,serif;font-weight:400;font-size:26px;margin:4px 0 -4px}
.hostf .g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.hostf label{display:grid;gap:5px;font-size:14px;color:#c9c9c9}
.hostf label i{font-style:normal;color:#8d8d95}
.hostf input,.hostf select,.hostf textarea{font:inherit;font-size:16px;padding:10px 12px;border-radius:8px;border:1px solid #444;background:#0b0b0d;color:#fff;width:100%;box-sizing:border-box}
.hostf textarea{min-height:96px;resize:vertical}
.hostf .opts{display:flex;flex-wrap:wrap;gap:8px}
.hostf .opts label{display:flex;align-items:center;gap:8px;border:1px solid #444;border-radius:99px;padding:8px 14px;color:#fff;cursor:pointer;font-size:15px}
.hostf .opts input{width:18px;height:18px;margin:0}
.hostf .opts label:has(input:checked){border-color:var(--red,#e10600);background:#2a0d0d}
.hostf .bad{color:#ff8a8a;margin:0}.hostf .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.hostok{background:#0f1a13;border:1px solid #2f9e5b;border-radius:16px;padding:18px 20px}`;

export function hostCta() {
  return `<div class="hostcta"><div><h3>Want to host a stop?</h3><p>Bring The Ringer Series to your club or shop. You get half of registration, $1 per archer toward targets, and a packed range.</p></div>
    <a class="hbtn" href="#host">Host a stop →</a></div>`;
}

let draft = { kind: "host" }, sent = null, err = "", busy = false;

const opt = (name, val, label, cur) => `<label><input type="radio" name="${name}" value="${val}"${cur == val ? " checked" : ""}> ${label}</label>`;

export function hostRequestView(tg) {
  if (sent) return `<a class="back" href="#board">← Leaderboards</a><h2>Thanks, ${esc(sent.name.split(/\s+/)[0])}!</h2>
    <div class="hostok"><p><b>We got your ${sent.kind == "info" ? "question" : "request"}.</b> The Ringer Series will reach out to you at ${esc(sent.email)}${sent.phone ? " or " + esc(sent.phone) : ""} soon.</p>
    ${targetsBox(tg, "Hosts buy the official targets")}
    <p class="meta">Want to send another? <a href="#host" data-hr="again" style="color:#fff">Start a new one</a>.</p></div>`;
  const d = draft;
  return `<a class="back" href="#board">← Leaderboards</a><h2>Want to host a stop?</h2>
    <p style="margin:-4px 0 18px;color:#cfcfcf;max-width:720px">The Ringer Series travels to clubs and shops. Every stop shoots the same 60-arrow round, archers score on their phones, and results go live on texasringer.live. Tell us about your range, or just ask a question.</p>
    <div class="hostwhy"><div><b>50% of registration</b>Hosts get half of every entry fee for their stop.</div><div><b>+ $1 per archer</b>To help cover the targets you buy.</div>
      <div><b>We run the tech</b>Registration, live scoring, TV screens and results.</div></div>
    ${targetsBox(tg, "Hosts buy the official targets")}
    <form class="hostf" id="hostf" onsubmit="return false" novalidate>
      <div><div style="font-size:14px;color:#c9c9c9;margin-bottom:6px">I'd like to…</div><div class="opts">${opt("kind", "host", "Host a stop", d.kind)}${opt("kind", "info", "Just get more information", d.kind)}</div></div>
      <h3>About you</h3>
      <div class="g2"><label>Your name<input name="name" value="${esc(d.name)}" maxlength="80" autocomplete="name"></label>
        <label>Club or shop name<input name="club" value="${esc(d.club)}" maxlength="100" autocomplete="organization"></label>
        <label>Email<input name="email" type="email" value="${esc(d.email)}" maxlength="120" autocomplete="email"></label>
        <label>Phone<input name="phone" type="tel" value="${esc(d.phone)}" maxlength="30" autocomplete="tel"></label>
        <label>City and state<input name="city" value="${esc(d.city)}" maxlength="80" placeholder="e.g. Austin, TX"></label>
        <label><span>Website or Facebook <i>(optional)</i></span><input name="web" value="${esc(d.web)}" maxlength="200"></label></div>
      ${d.kind == "info" ? "" : `<h3>Your range</h3>
      <div class="g2"><label>Number of bales<input name="bales" type="number" min="1" max="200" inputmode="numeric" value="${esc(d.bales)}"></label>
        <label>Archers per bale<select name="perBale">${["", "2", "3", "4", "5+"].map(v => `<option value="${v}"${d.perBale == v ? " selected" : ""}>${v || "Choose"}</option>`).join("")}</select></label>
        <label><span>Requested dates <i>(optional)</i></span><input name="dates" value="${esc(d.dates)}" maxlength="200" placeholder="e.g. a Saturday in March"></label>
        <label><span>Shooting lines you could run in a day <i>(optional)</i></span><input name="lines" value="${esc(d.lines)}" maxlength="120" placeholder="e.g. 10am, 1pm, 4pm"></label></div>
      <div class="g2"><div><div style="font-size:14px;color:#c9c9c9;margin-bottom:6px">Indoor range that can shoot 18 meters?</div><div class="opts">${opt("indoor", "yes", "Yes", d.indoor)}${opt("indoor", "no", "No", d.indoor)}${opt("indoor", "unsure", "Not sure", d.indoor)}</div></div>
        <div><div style="font-size:14px;color:#c9c9c9;margin-bottom:6px">Have you hosted a tournament before?</div><div class="opts">${opt("hosted", "yes", "Yes", d.hosted)}${opt("hosted", "no", "Not yet", d.hosted)}</div></div>
        <div><div style="font-size:14px;color:#c9c9c9;margin-bottom:6px">Do you carry liability insurance?</div><div class="opts">${opt("insured", "yes", "Yes", d.insured)}${opt("insured", "no", "No", d.insured)}${opt("insured", "unsure", "Not sure", d.insured)}</div></div>
        <div><div style="font-size:14px;color:#c9c9c9;margin-bottom:6px">Will someone be available to help with the tech on the day? <i style="font-style:normal;color:#8d8d95">(Wi-Fi, the TV screen, helping archers score on their phones)</i></div><div class="opts">${opt("tech", "yes", "Yes", d.tech)}${opt("tech", "no", "No", d.tech)}${opt("tech", "unsure", "Not sure", d.tech)}</div></div></div>
      ${d.tech == "yes" ? `<label><span>Who will help with the tech? <i>(optional)</i></span><input name="techWho" value="${esc(d.techWho)}" maxlength="120" placeholder="Name and phone"></label>` : ""}`}
      <label><span>${d.kind == "info" ? "Your question" : "Anything else? Questions, parking, your league nights…"} ${d.kind == "info" ? "" : "<i>(optional)</i>"}</span><textarea name="notes" maxlength="2000">${esc(d.notes)}</textarea></label>
      <div class="hp" aria-hidden="true"><label>Leave this empty<input name="website2" tabindex="-1" autocomplete="off"></label></div>
      ${err ? `<p class="bad">${esc(err)}</p>` : ""}
      <div><button class="hbtn" data-hr="send"${busy ? " disabled" : ""}>${busy ? "Sending…" : d.kind == "info" ? "Send my question" : "Send my host request"}</button></div>
      <p class="meta" style="margin:0">Only the Ringer Series sees what you send. We'll use it to contact you about hosting.</p>
    </form>`;
}

function readForm() {
  const f = document.getElementById("hostf"); if (!f) return;
  const radio = k => { const c = f.querySelector(`input[name="${k}"]:checked`); return c ? c.value : ""; };
  for (const k of ["kind", "indoor", "hosted", "insured", "tech"]) if (f.querySelector(`input[name="${k}"]`)) draft[k] = radio(k);
  for (const k of ["name", "club", "email", "phone", "city", "web", "bales", "perBale", "dates", "lines", "notes", "techWho"]) if (f.elements[k]) draft[k] = f.elements[k].value;
  draft.hp = f.elements.website2 ? f.elements.website2.value : "";
}

/* deps: { getDb: () => ({ fs, db }) | null, rerender } */
export function initHostRequest(dep) {
  const onChange = e => {
    if (!e.target.closest || !e.target.closest("#hostf")) return;
    const before = draft.kind, tb = draft.tech; readForm();
    if ((e.target.name == "kind" && draft.kind != before) || (e.target.name == "tech" && draft.tech != tb)) { if (e.target.name == "tech" && /tech/.test(err)) err = ""; dep.rerender(); }
  };
  document.addEventListener("input", onChange);
  document.addEventListener("change", onChange);
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-hr]"); if (!b) return;
    if (b.dataset.hr == "again") { e.preventDefault(); sent = null; draft = { kind: "host" }; err = ""; dep.rerender(); return; }
    if (b.dataset.hr != "send" || busy) return;
    e.preventDefault(); readForm();
    const t = s => String(s || "").trim(), d = draft, info = d.kind == "info";
    err = t(d.name).length < 2 ? "Type your name." : !EMAIL_RE.test(t(d.email)) ? "Check your email address." : t(d.phone).replace(/\D/g, "").length < 7 ? "Add a phone number we can reach you at."
      : !info && t(d.club).length < 2 ? "Add your club or shop name." : !info && !(+d.bales >= 1 && +d.bales <= 200) ? "How many bales does your range have?"
      : !info && !d.tech ? "Tell us whether someone can help with the tech on the day."
      : info && t(d.notes).length < 3 ? "Type your question." : "";
    if (err) { dep.rerender(); return; }
    if (t(d.hp)) { sent = { name: t(d.name), email: t(d.email), kind: d.kind }; dep.rerender(); return; }   /* a bot filled the hidden field */
    const c = dep.getDb();
    if (!c) { err = "Requests can't be sent from this preview. Email the Ringer Series instead."; dep.rerender(); return; }
    const rec = { kind: info ? "info" : "host", name: t(d.name), club: t(d.club), email: t(d.email).toLowerCase(), phone: t(d.phone), city: t(d.city), web: t(d.web),
      bales: info ? 0 : Math.round(+d.bales || 0), perBale: info ? "" : t(d.perBale), dates: info ? "" : t(d.dates), lines: info ? "" : t(d.lines),
      indoor: info ? "" : t(d.indoor), hosted: info ? "" : t(d.hosted), insured: info ? "" : t(d.insured),
      notes: (info ? t(d.notes) : [`Tech help on the day: ${{ yes: "Yes", no: "No", unsure: "Not sure" }[d.tech]}${d.tech == "yes" && t(d.techWho) ? " (" + t(d.techWho) + ")" : ""}`, t(d.notes)].filter(Boolean).join("\n\n")).slice(0, 2000), status: "new", at: c.fs.serverTimestamp() };
    busy = true; dep.rerender();
    try { await c.fs.addDoc(c.fs.collection(c.db, "hostRequests"), rec); sent = rec; draft = { kind: "host" }; err = ""; scrollTo(0, 0);
      const mail = dep.getMail && dep.getMail(); if (mail) { const { at, status, ...request } = rec; sendMail(mail, "hostRequest", { request }); }   /* alert the commissioner */ }
    catch (x) { err = x && x.code == "permission-denied" ? "Sorry, your request couldn't be sent. Please try again later." : "Couldn't send. Check your connection and try again."; }
    busy = false; dep.rerender();
  });
}

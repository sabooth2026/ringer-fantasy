/* =====================================================================
   Commissioner page: Ringer Series host agreements.
   - Ringer Series section: the agreement text (publish a new version) and
     where every stop's agreement stands.
   - Each stop's 🤝 Host agreement tab: make the stop's private signing link,
     copy or email it to the host, see when the host signed, and countersign.
   Text and helpers: js/host-agreement.js. Rules: firestore-host.rules.
   ===================================================================== */
import { sendMail } from "./mail.js";
import { DEFAULT_TEXT, FILL_KEYS, fillText, blanksIn, mdToHtml, sigBlock, newToken, AGREEMENT_CSS } from "./host-agreement.js";

export function createHostAdmin(dep) {
  /* dep: { get: () => ({ fs, db, user, mode }), esc, toast, rerender, root, fmtDate, seriesId } */
  const esc = dep.esc;
  let insReqs = [], insMeta = {}, insDenied = false;
  let versions = [], invites = [], sigs = {}, priv = {}, loaded = false, denied = false, reqs = [], reqDenied = false, showDone = false;
  let edit = null, preview = false, busy = {}, msg = {}, arm = null, cs = null, contactEdit = false;
  try { const st = document.createElement("style"); st.textContent = AGREEMENT_CSS + `
.hastat{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}
.hastat li{display:grid;grid-template-columns:1fr auto auto;gap:4px 12px;align-items:center;border:1px solid #2c2c33;border-radius:10px;padding:8px 12px}
.hastat li span.meta{grid-column:1}
.hs{font-size:12px;font-weight:700;letter-spacing:.5px;border-radius:99px;padding:3px 10px;white-space:nowrap;background:#2a2a33;color:#ccc}
.hs.sent{background:#0b2a6b;color:#fff}.hs.host{background:#5a4300;color:#ffd75e}.hs.done{background:#1f5f3a;color:#fff}.hs.ready{background:#3a3a44;color:#fff}
.hasteps{list-style:none;margin:10px 0 0;padding:0;display:grid;gap:10px}
.hasteps>li{border:1px solid #2c2c33;border-radius:12px;padding:10px 14px}.hasteps>li.done{border-color:#2f9e5b}.hasteps>li .t{font-weight:600}
.halink{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.halink code{background:#0b0b0d;border:1px solid #333;border-radius:8px;padding:6px 10px;font-size:13px;word-break:break-all;flex:1 1 280px}
.haed textarea{width:100%;min-height:420px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;padding:10px;border-radius:8px;border:1px solid #444;background:#0b0b0d;color:#fff}
.hadoc.box{max-height:560px;overflow:auto;border:1px solid #2c2c33;border-radius:10px;padding:10px 16px;margin-top:10px}
.hreq{border:1px solid #2c2c33;border-radius:12px;padding:10px 14px;margin-top:8px}.hreq.new{border-color:var(--gold,#ffc72c)}
.hreq dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;margin:8px 0 0;font-size:14px}.hreq dt{color:#9a9aa2}.hreq dd{margin:0;white-space:pre-wrap}
.hasendvia{display:flex;flex-wrap:wrap;gap:8px;align-items:center;flex-basis:100%}
.hareqag{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;margin-top:10px;padding:8px 10px;border:1px solid #2c2c33;border-radius:10px;background:#111116}.hareqag.ok{border-color:#2f9e5b}
.hablank{border:1px solid #6b5300;background:#1d1806;border-radius:10px;padding:8px 12px;margin-top:10px;font-size:14px}`; document.head.appendChild(st); } catch {}

  const latest = () => versions.length ? versions[versions.length - 1] : null;
  const linkOf = token => dep.root + "host/#" + token;
  const fmtWhen = t => { const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null; return d ? d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };
  const ms = t => t && t.toMillis ? t.toMillis() : +t || 0;
  /* The stop's current link: its newest invite, or the one that was signed */
  const inviteFor = id => { const L = invites.filter(x => x.stop == id).sort((a, b) => ms(b.createdAt) - ms(a.createdAt)); return L.find(x => sigs[x.id]) || L[0] || null; };
  function statusOf(id) {
    const iv = inviteFor(id), s = iv && sigs[iv.id];
    if (s && s.series) return { k: "done", t: "Fully signed", iv, s };
    if (s) return { k: "host", t: "Host signed · countersign", iv, s };
    if (iv && iv.sentAt) return { k: "sent", t: "Sent " + fmtWhen(iv.sentAt).replace(/,? \d+:\d+.*$/, ""), iv };
    if (iv) return { k: "ready", t: "Link made, not sent", iv };
    return { k: "", t: "Not sent", iv: null };
  }

  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    const fail = e => { if (e && e.code == "permission-denied") { denied = true; dep.rerender(); } };
    subs.push(fs.onSnapshot(fs.collection(db, "hostAgreement"), s => { versions = s.docs.map(d => d.data()).filter(v => typeof v.version == "number").sort((a, b) => a.version - b.version); loaded = true; dep.rerender(); }, fail));
    subs.push(fs.onSnapshot(fs.collection(db, "hostInvites"), s => { invites = s.docs.map(d => ({ id: d.id, ...d.data() })); autoHandle(); dep.rerender(); }, fail));
    subs.push(fs.onSnapshot(fs.collection(db, "hostSignatures"), s => { sigs = {}; s.docs.forEach(d => sigs[d.id] = d.data()); autoHandle(); dep.rerender(); }, fail));
    subs.push(fs.onSnapshot(fs.collection(db, "hostRequests"), s => { reqs = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.at) - ms(a.at)); reqDenied = false; autoHandle(); dep.rerender(); }, e => { if (e && e.code == "permission-denied") { reqDenied = true; dep.rerender(); } }));
    /* insurance certificates: the private upload links, and what's been received (the files themselves load only when opened) */
    const insFail = e => { if (e && e.code == "permission-denied") { insDenied = true; dep.rerender(); } };
    subs.push(fs.onSnapshot(fs.collection(db, "hostInsurance"), s => { insReqs = s.docs.map(d => ({ id: d.id, ...d.data() })); insDenied = false; dep.rerender(); }, insFail));
    subs.push(fs.onSnapshot(fs.collection(db, "hostInsuranceMeta"), s => { insMeta = {}; s.docs.forEach(d => insMeta[d.id] = d.data()); dep.rerender(); }, insFail));
    subs.push(fs.onSnapshot(fs.collection(db, "seriesPrivate"), s => { priv = {}; s.docs.forEach(d => priv[d.id] = d.data()); dep.rerender(); }, () => {}));
  }

  const rulesMsg = `<p class="bad">The database won't open host agreements yet. Publish the host agreement rules (hostAgreement, hostInvites, hostSignatures) in the Firebase console, then refresh.</p>`;
  const blanksHtml = (B, what) => B.length ? `<div class="hablank">⚠️ ${what} still has blanks: ${B.map(b => `<b>${esc(b)}</b>`).join(", ")}. Fill them in by publishing a new version before you send it.</div>` : "";

  /* ---------- Ringer Series section: the text and every stop's status ---------- */
  function seriesView(stops) {
    const { mode } = dep.get();
    if (mode != "fb") return `<section class="cmcard"><h3>🤝 Host agreements</h3><p class="meta">Host agreements need the live database, so they don't work in practice mode.</p></section>`;
    if (denied) return `<section class="cmcard"><h3>🤝 Host agreements</h3>${rulesMsg}</section>`;
    const v = latest();
    const S = stops.slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    return `<section class="cmcard"><h3>🤝 Host agreements</h3>
      <p class="meta">One agreement for every host. Each stop gets its own private signing link: open the stop and use its <b>🤝 Host agreement</b> tab to send it. The host reads and signs it online, then you countersign.</p>
      ${!loaded ? `<p class="meta">Loading…</p>` : v ? `<p>Current agreement: <b>version ${v.version}</b>, published ${esc(fmtWhen(v.at))}${v.by ? ` by ${esc(v.by)}` : ""}.</p>${blanksHtml(blanksIn(v.text), "This version")}`
        : `<p>No agreement published yet. Start from the draft, fill in the blanks, and publish it.</p>`}
      ${edit != null ? editorView() : `<div class="row"><button class="btn${v ? " ghost" : ""}" data-a="haedit">${v ? "✏️ Edit and publish a new version" : "Review and publish version 1"}</button>${v ? `<button class="btn ghost" data-a="hapreview">${preview ? "Hide the text" : "Read the current text"}</button>` : ""}</div>
        ${v && preview ? `<div class="hadoc box">${mdToHtml(v.text)}</div>` : ""}`}
      <h4 class="cmh4">Stops</h4>
      ${S.length ? `<ul class="hastat">${S.map(s => { const st = statusOf(s.id); return `<li><b>${esc(s.name || "Unnamed stop")}</b><span class="hs ${st.k}">${esc(st.t)}</span>
        <button class="btn ghost sm" data-a="hostopen" data-k="${esc(s.id)}">Open</button><span class="meta">${esc([dep.fmtDate(s.date), s.club].filter(Boolean).join(" · "))}</span></li>`; }).join("")}</ul>` : `<p class="meta">No stops yet.</p>`}
    </section>`;
  }
  function editorView() {
    const B = blanksIn(edit), v = latest();
    return `<div class="haed" style="margin-top:10px">
      <p class="meta">Edit the text below. <b>## Heading</b> for a section, <b>- </b> for a bullet, <b>1. </b> for a numbered item, <b>**bold**</b> for bold. These are filled in for each stop: ${Object.keys(FILL_KEYS).map(k => `<code>[${k}]</code>`).join(" ")}. Hosts who already signed keep the version they signed; unsigned links can move to the new version.</p>
      <div class="row" style="margin:0 0 8px"><button class="btn ghost sm" data-a="haedpv">${preview ? "✏️ Edit" : "👁 Preview"}</button></div>
      ${preview ? `<div class="hadoc box" style="margin:0">${mdToHtml(edit)}</div>` : `<textarea id="haedtext" spellcheck="true">${esc(edit)}</textarea>`}
      ${blanksHtml(B, "This text")}
      ${msg.ed ? `<p class="bad">${esc(msg.ed)}</p>` : ""}
      <div class="row"><button class="btn" data-a="hapublish"${busy.pub ? " disabled" : ""}>${busy.pub ? "Publishing…" : `Publish as version ${(v ? v.version : 0) + 1}`}</button><button class="btn ghost" data-a="hacancel">Cancel</button></div></div>`;
  }

  /* ---------- "Want to host a stop?" requests from the series page ---------- */
  const YN = { yes: "Yes", no: "No", unsure: "Not sure" };
  /* A request's own signing link (made from the request, before there's a stop) */
  const reqInvite = rid => invites.filter(x => x.request == rid).sort((a, b) => ms(b.createdAt) - ms(a.createdAt)).find((x, i, L) => sigs[x.id] || i == 0) || null;
  const reqSigned = rid => { const L = invites.filter(x => x.request == rid); const iv = L.find(x => sigs[x.id]); return iv ? { iv, s: sigs[iv.id] } : null; };
  const fillForReq = r => ({ "STOP NAME": "Ringer Series stop" + (r.club ? " at " + r.club : ""), "STOP DATE": r.dates || "To be set", "CLUB NAME": r.club || "",
    "CLUB LOCATION": r.city || "", "HOST NAME": r.name || "", "HOST EMAIL": String(r.email || "").toLowerCase(), "HOST PHONE": r.phone || "" });
  /* The email for a request: who it goes to, subject and body. Sent with Gmail, your email app, or copied */
  const asMailto = m => `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
  const asGmail = m => { const me = ((dep.get().user || {}).email || "").toLowerCase(); return `https://mail.google.com/mail/?view=cm&fs=1${me ? "&authuser=" + encodeURIComponent(me) : ""}&to=${encodeURIComponent(m.to)}&su=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`; };
  const asText = m => `To: ${m.to}\nSubject: ${m.subject}\n\n${m.body}`;
  function mailtoOf(fn, r, token, again) { const url = fn(r, token, again); const q = new URL(url.replace(/^mailto:/, "https://x/")); return { to: decodeURIComponent(q.pathname.slice(1)), subject: q.searchParams.get("subject") || "", body: q.searchParams.get("body") || "" }; }
  let pick = "", sending = "", sendErr = {};   /* sending: "ag:<id>" / "ins:<id>" while the email script works; sendErr by the same key */   /* the request whose send choices are open: "ag:<id>" or "ins:<id>" */
  const sendBtn = (kind, r, label, act) => sending == kind + ":" + r.id ? `<button class="btn sm" disabled>Sending…</button>` : `<button class="btn sm" data-a="${act}" data-k="${esc(r.id)}">${label}</button>`;
  const otherBtn = (kind, r) => dep.mailUrl && dep.mailUrl() ? `<button class="btn ghost sm" data-a="hasendother" data-kind="${kind}" data-k="${esc(r.id)}">Other ways</button>` : "";
  const errLine = (kind, r) => sendErr[kind + ":" + r.id] ? `<p class="bad" style="flex-basis:100%;margin:4px 0 0">${esc(sendErr[kind + ":" + r.id])}</p>` : "";
  function sendChoices(kind, r) {
    const k = esc(r.id), d = `data-kind="${kind}" data-k="${k}"`;
    return `<div class="hasendvia"><span class="meta">Send it with:</span><button class="btn sm" data-a="hasendvia" data-via="gmail" ${d}>Open in Gmail</button><button class="btn ghost sm" data-a="hasendvia" data-via="app" ${d}>My email app</button><button class="btn ghost sm" data-a="hasendvia" data-via="copy" ${d}>📋 Copy the email</button><button class="btn ghost sm" data-a="hasendpick" data-k="">Cancel</button></div>`;
  }
  function mailtoReq(r, token, again) {
    const u = dep.get().user || {}, first = String(r.name || "").split(/\s+/)[0] || "there";
    const body = again
      ? `Hi ${first},\n\nJust a reminder about the Ringer Series host agreement${r.club ? " for " + r.club : ""}. When you have a minute, please read and sign it here:\n\n${linkOf(token)}\n\nThis link is just for you, so please don't share it. Let us know if you have any questions.\n\nThanks,\n${u.displayName || "The Ringer Series"}`
      : `Hi ${first},\n\nThanks for wanting to host a Ringer Series stop${r.club ? " at " + r.club : ""}! The next step is the host agreement. Please read and sign it here:\n\n${linkOf(token)}\n\nIt takes about a minute. This link is just for you, so please don't share it. Once you sign, we'll be in touch to set the date and get your stop on the calendar.\n\nThanks,\n${u.displayName || "The Ringer Series"}`;
    return `mailto:${encodeURIComponent(r.email || "")}?subject=${encodeURIComponent((again ? "Reminder: " : "") + "Ringer Series host agreement" + (r.club ? " for " + r.club : ""))}&body=${encodeURIComponent(body)}`;
  }
  /* Where a request's agreement stands, with its buttons */
  function reqAgreementHtml(r) {
    if (r.kind == "info") return "";
    const done = reqSigned(r.id);
    if (done) {
      const h = done.s.host || {};
      const S = done.s.series;
      return `<div class="hareqag ok"><span class="hs done">✅ Agreed</span><span>${esc(h.name || r.name)} signed the host agreement ${esc(fmtWhen(done.s.signedAt))}.</span>
        ${S ? `<span class="hs done">✍️ Countersigned</span><span class="meta">${esc(S.name)}${S.title ? ", " + esc(S.title) : ""} · ${esc(fmtWhen(S.signedAt))}</span>`
            : csReq == r.id ? "" : `<button class="btn sm" data-a="hareqcs" data-k="${esc(r.id)}">✍️ Countersign</button>`}
        <a class="btn ghost sm" href="${esc(linkOf(done.iv.id))}" target="_blank" rel="noopener">📄 Open the signed copy</a>
        ${!S && csReq == r.id ? `<div style="flex-basis:100%">${csForm(done.iv.id)}</div>` : ""}</div>`;
    }
    const v = latest(), iv = reqInvite(r.id);
    if (!v) return `<div class="hareqag"><span class="meta">To send the host agreement, first publish it under Ringer Series → 🤝 Agreements.</span></div>`;
    const open = pick == "ag:" + r.id;
    if (!iv || !iv.sentAt) return `<div class="hareqag">${open ? `<span class="hs">📄 Host agreement to ${esc(r.email)}</span>${sendChoices("ag", r)}`
      : `${sendBtn("ag", r, "📄 Send host agreement", "hareqsend")}<span class="meta">${dep.mailUrl && dep.mailUrl() ? "Emails" : "An email to"} ${esc(r.email)} with their own signing link${dep.mailUrl && dep.mailUrl() ? ", from your email." : "."}</span>`}${errLine("ag", r)}</div>`;
    const n = iv.sends || 1;
    return `<div class="hareqag"><span class="hs sent">Agreement sent ${esc(fmtWhen(iv.sentAt).replace(/,? \d+:\d+.*$/, ""))}${n > 1 ? ` · ${n} times` : ""}</span><span class="meta">Waiting for ${esc(String(r.name || "them").split(/\s+/)[0])} to sign.</span>
      ${open ? sendChoices("ag", r) : `${sendBtn("ag", r, "✉️ Resend agreement", "hareqsend")}<button class="btn ghost sm" data-a="hacopy" data-k="${esc(iv.id)}">Copy link</button>${otherBtn("ag", r)}`}${errLine("ag", r)}</div>`;
  }
  /* ---------- insurance certificate for a request ---------- */
  const insLinkOf = token => dep.root + "insurance/#" + token;
  const insFor = rid => insReqs.filter(x => x.request == rid).sort((a, b) => ms(b.createdAt) - ms(a.createdAt))[0] || null;
  const kb = n => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((n || 0) / 1024)) + " KB";
  function mailtoIns(r, token, again) {
    const u = dep.get().user || {}, first = String(r.name || "").split(/\s+/)[0] || "there";
    const body = (again ? `Hi ${first},\n\nJust a reminder: we still need a copy of your certificate of insurance` : `Hi ${first},\n\nThanks for wanting to host a Ringer Series stop${r.club ? " at " + r.club : ""}! We need a copy of your certificate of insurance`)
      + ` before the stop. You can send it here (a PDF or a clear photo is fine):\n\n${insLinkOf(token)}\n\nThis link is just for you, so please don't share it. Only the Ringer Series commissioners can see what you send.\n\nThanks,\n${u.displayName || "The Ringer Series"}`;
    return `mailto:${encodeURIComponent(r.email || "")}?subject=${encodeURIComponent((again ? "Reminder: " : "") + "Certificate of insurance" + (r.club ? " for " + r.club : "") + " · Ringer Series")}&body=${encodeURIComponent(body)}`;
  }
  function reqInsuranceHtml(r) {
    if (r.kind == "info") return "";
    if (insDenied) return `<div class="hareqag"><span class="meta">🛡️ Insurance requests need the insurance rules published in the Firebase console.</span></div>`;
    const ir = insFor(r.id), m = ir && insMeta[ir.id];
    const open = pick == "ins:" + r.id;
    if (!m && (!ir || !ir.sentAt)) return `<div class="hareqag">${open ? `<span class="hs">🛡️ Insurance request to ${esc(r.email)}</span>${sendChoices("ins", r)}`
      : `${sendBtn("ins", r, "🛡️ Request insurance", "hainsreq")}<span class="meta">${dep.mailUrl && dep.mailUrl() ? "Emails" : "An email to"} ${esc(r.email)} a private link to send their certificate${dep.mailUrl && dep.mailUrl() ? ", from your email." : "."}</span>`}${errLine("ins", r)}</div>`;
    const n = ir.sends || 1, sent = ir.sentAt ? `Requested ${esc(fmtWhen(ir.sentAt).replace(/,? \d+:\d+.*$/, ""))}${n > 1 ? ` · ${n} times` : ""}` : "";
    if (m) return `<div class="hareqag ok"><span class="hs done">🛡️ Insurance received</span><span>${esc(m.fname)} (${esc(kb(m.size))}) · ${esc(fmtWhen(m.uploadedAt))}</span>
      <button class="btn sm" data-a="hainsview" data-k="${esc(ir.id)}">👁 View</button><button class="btn ghost sm" data-a="hainsdl" data-k="${esc(ir.id)}">⬇️ Download</button><span class="meta">${sent}</span></div>`;
    return `<div class="hareqag"><span class="hs sent">🛡️ Insurance ${sent.replace(/^Requested/, "requested")}</span><span class="meta">Waiting for the certificate.</span>
      ${open ? sendChoices("ins", r) : `${sendBtn("ins", r, "✉️ Resend request", "hainsreq")}<button class="btn ghost sm" data-a="hainscopy" data-k="${esc(ir.id)}">Copy link</button>${otherBtn("ins", r)}`}${errLine("ins", r)}</div>`;
  }
  async function insFile(token) {
    const { fs, db } = dep.get();
    const d = await fs.getDoc(fs.doc(db, "hostInsuranceFiles", token)); if (!d.exists()) throw new Error("The file isn't there.");
    const f = d.data(), type = ["application/pdf", "image/jpeg", "image/png"].includes(f.type) ? f.type : "application/octet-stream";
    const bin = atob(String(f.data || "").split(",")[1] || ""), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { url: URL.createObjectURL(new Blob([u8], { type })), name: f.fname || "insurance" };
  }

  /* When a host signs from a request, mark the request handled (once) */
  let autoBusy = {}, csReq = null;
  function autoHandle() {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    for (const r of reqs) {
      if (r.kind == "info" || r.agreedAt || autoBusy[r.id]) continue;
      const done = reqSigned(r.id); if (!done) continue;
      autoBusy[r.id] = 1;
      fs.updateDoc(fs.doc(db, "hostRequests", r.id), { status: "done", agreedAt: done.s.signedAt || fs.serverTimestamp(), agreement: done.iv.id })
        .then(() => dep.toast(`${r.name} signed the host agreement · marked handled`)).catch(() => { delete autoBusy[r.id]; });
    }
  }
  function requestsView() {
    const { mode } = dep.get(); if (mode != "fb") return "";
    if (reqDenied) return `<section class="cmcard"><h3>📬 Host requests</h3><p class="bad">The database won't open host requests yet. Publish the hostRequests rules in the Firebase console, then refresh.</p></section>`;
    const fresh = reqs.filter(r => r.status != "done"), done = reqs.filter(r => r.status == "done");
    const L = showDone ? reqs : fresh;
    const one = r => {
      /* the tech-help answer is saved as the first line of the notes */
      const tm = String(r.notes || "").match(/^Tech help on the day: ([^\n]*)(?:\n\n)?/), tech = tm ? tm[1] : "", notes = tm ? String(r.notes).slice(tm[0].length) : r.notes;
      const rows = [["Club", r.club], ["City", r.city], ["Email", r.email], ["Phone", r.phone], ["Website", r.web],
        ["Bales", r.bales || ""], ["Archers per bale", r.perBale], ["Dates", r.dates], ["Shooting lines", r.lines],
        ["Indoor 20 yd", YN[r.indoor]], ["Hosted before", YN[r.hosted]], ["Insurance", YN[r.insured]], ["Tech help", tech], [r.kind == "info" ? "Question" : "Notes", notes]].filter(x => x[1]);
      const reply = `mailto:${encodeURIComponent(r.email || "")}?subject=${encodeURIComponent(r.kind == "info" ? "The Ringer Series" : "Hosting a Ringer Series stop")}&body=${encodeURIComponent(`Hi ${String(r.name || "").split(/\s+/)[0]},\n\nThanks for reaching out about The Ringer Series`+(r.club ? ` and ${r.club}` : "")+`.\n\n`)}`;
      return `<div class="hreq ${r.status != "done" ? "new" : ""}"><div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center">
          <b>${esc(r.name)}</b><span class="hs ${r.kind == "info" ? "ready" : "sent"}">${r.kind == "info" ? "Question" : "Wants to host"}</span>${r.status == "done" ? `<span class="hs done">Handled</span>` : ""}<span class="meta">${esc(fmtWhen(r.at))}</span></div>
        ${reqAgreementHtml(r)}${reqInsuranceHtml(r)}
        <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${k == "Email" ? `<a href="mailto:${esc(v)}">${esc(v)}</a>` : k == "Phone" ? `<a href="tel:${esc(String(v).replace(/[^\d+]/g, ""))}">${esc(v)}</a>` : esc(v)}</dd>`).join("")}</dl>
        <div class="row"><a class="btn sm" href="${esc(reply)}">✉️ Reply</a><button class="btn ghost sm" data-a="hareq" data-k="${esc(r.id)}">${r.status == "done" ? "Mark as new" : "✓ Mark handled"}</button>
          ${arm == "rq:" + r.id ? `<button class="btn ghost sm" data-a="haarm">Keep it</button><button class="btn danger sm" data-a="hareqdel" data-k="${esc(r.id)}">Yes, delete it</button>` : `<button class="btn ghost sm" data-a="hareqdel" data-k="${esc(r.id)}">Delete</button>`}</div></div>`;
    };
    return `<section class="cmcard"><h3>📬 Host requests${fresh.length ? ` <span class="hs host">${fresh.length} new</span>` : ""}</h3>
      <p class="meta">From the <a href="${esc(dep.root)}series/#host" target="_blank" rel="noopener">Want to host a stop?</a> form on the Ringer Series page. Only commissioners see these.</p>
      ${L.length ? L.map(one).join("") : `<p class="meta">${reqs.length ? "No new requests." : "No requests yet."}</p>`}
      ${done.length ? `<div class="row"><button class="btn ghost sm" data-a="hareqshow">${showDone ? "Hide handled" : `Show handled (${done.length})`}</button></div>` : ""}</section>`;
  }

  /* ---------- a stop's 🤝 Host agreement tab ---------- */
  function stopView(stop) {
    const { mode } = dep.get();
    if (mode != "fb") return `<section class="cmcard"><h3>🤝 Host agreement</h3><p class="meta">Host agreements need the live database, so they don't work in practice mode.</p></section>`;
    if (denied) return `<section class="cmcard"><h3>🤝 Host agreement</h3>${rulesMsg}</section>`;
    if (!loaded) return `<section class="cmcard"><h3>🤝 Host agreement</h3><p class="meta">Loading…</p></section>`;
    const v = latest(), P = priv[stop.id] || {}, st = statusOf(stop.id), iv = st.iv, s = st.s;
    const head = `<h3>🤝 Host agreement</h3><p class="meta">The host gets a private link to read and sign the agreement online. Then you countersign, and both of you can print the signed copy.</p>`;
    if (!v) return `<section class="cmcard">${head}<p class="bad">Publish the agreement first, on <button class="lnk" data-a="stabgo" data-k="agreements">Ringer Series → Host agreements</button>.</p></section>`;
    if (s) return `<section class="cmcard">${head}${signedView(stop, iv, s)}</section>`;
    const missing = !P.hname || !P.hemail;
    const B = blanksIn(v.text);
    const step1 = iv ? `<li class="done"><div class="t">1. Link made</div><div class="meta">Version ${esc(iv.version)}, made ${esc(fmtWhen(iv.createdAt))}.</div>
        <div class="halink"><code>${esc(linkOf(iv.id))}</code><button class="btn sm" data-a="hacopy" data-k="${esc(iv.id)}">Copy link</button><a class="btn ghost sm" href="${esc(linkOf(iv.id))}" target="_blank" rel="noopener">Open</a></div>
        ${iv.version != v.version ? `<p class="meta" style="margin-top:8px">A newer agreement (version ${v.version}) is published. <button class="btn ghost sm" data-a="haupgrade" data-k="${esc(iv.id)}">Use version ${v.version} for this link</button></p>` : ""}
        <div class="row">${arm == "rv:" + iv.id ? `<button class="btn ghost sm" data-a="haarm">Keep it</button><button class="btn danger sm" data-a="harevoke" data-k="${esc(iv.id)}">Yes, turn this link off</button>` : `<button class="btn ghost sm" data-a="harevoke" data-k="${esc(iv.id)}">Turn off this link</button>`}</div></li>`
      : `<li><div class="t">1. Make the stop's link</div>
        ${missing || contactEdit ? contactForm(P, missing) : `<p class="meta">For ${esc(P.hname)} (${esc(P.hemail)}${P.hphone ? ", " + esc(P.hphone) : ""}) at ${esc(stop.club || "the host club")}. <button class="lnk" data-a="hacontact">Change</button></p>`}
        ${blanksHtml(B, "The agreement")}
        <div class="row"><button class="btn" data-a="hamake"${missing || busy.make ? " disabled" : ""}>${busy.make ? "Making…" : "Make the signing link"}</button></div></li>`;
    const step2 = `<li class="${iv && iv.sentAt ? "done" : ""}"><div class="t">2. Send it to the host</div>
        ${iv ? `<p class="meta">${iv.sentAt ? `Marked as sent ${esc(fmtWhen(iv.sentAt))}.` : "Email opens a ready-to-send message in your email app. Copy the link to text it instead."}</p>
          ${dep.mailUrl && dep.mailUrl() ? `<div class="row"><button class="btn${iv.sentAt ? " ghost" : ""} sm" data-a="hamailsend" data-k="${esc(iv.id)}"${busy.send ? " disabled" : ""}>${busy.send ? "Sending…" : `✉️ ${iv.sentAt ? "Email it again to" : "Email it to"} ${esc(P.hname || "the host")}`}</button>${iv.sentAt ? "" : `<button class="btn ghost sm" data-a="hasent" data-k="${esc(iv.id)}">I sent it another way</button>`}</div>
            <p class="meta" style="margin-top:6px">Goes from your Gmail to ${esc(P.hemail || "the host")}, with a copy to you. <a data-a="hamail" data-k="${esc(iv.id)}" href="${esc(mailto(stop, P, iv))}">Or open it in my email app</a>.</p>`
          : `<div class="row"><a class="btn${iv.sentAt ? " ghost" : ""} sm" data-a="hamail" data-k="${esc(iv.id)}" href="${esc(mailto(stop, P, iv))}">✉️ Email ${esc(P.hname || "the host")}</a>${iv.sentAt ? "" : `<button class="btn ghost sm" data-a="hasent" data-k="${esc(iv.id)}">I sent it another way</button>`}</div>`}` : `<p class="meta">After the link is made.</p>`}</li>`;
    const step3 = `<li><div class="t">3. Host signs</div><p class="meta">Waiting for the host. This updates on its own when they sign.</p></li>`;
    return `<section class="cmcard">${head}${msg.stop ? `<p class="bad">${esc(msg.stop)}</p>` : ""}<ol class="hasteps">${step1}${step2}${step3}</ol></section>`;
  }

  function signedView(stop, iv, s) {
    const H = s.host || {}, link = linkOf(iv.id);
    const top = `<ol class="hasteps"><li class="done"><div class="t">Host signed</div><div class="meta">${esc(H.name)}${H.title ? `, ${esc(H.title)}` : ""} · ${esc(H.email)} · ${esc(fmtWhen(s.signedAt))} · version ${esc(s.version)}</div></li>
      <li class="${s.series ? "done" : ""}"><div class="t">${s.series ? "Countersigned" : "Countersign for the Ringer Series"}</div>${s.series ? `<div class="meta">${esc(s.series.name)}${s.series.title ? `, ${esc(s.series.title)}` : ""} · ${esc(fmtWhen(s.series.signedAt))}</div>` : csForm()}</li></ol>`;
    return top + `<div class="row"><a class="btn${s.series ? "" : " ghost"}" href="${esc(link)}" target="_blank" rel="noopener">📄 Open the signed copy</a><button class="btn ghost" data-a="hacopy" data-k="${esc(iv.id)}">Copy link</button><button class="btn ghost" data-a="hapreview">${preview ? "Hide the text" : "Read what they signed"}</button></div>
      <p class="meta">The signed copy can't be changed or deleted. The host can open the same link any time to print or save it as a PDF.</p>
      ${preview ? `<div class="hadoc box">${mdToHtml(fillText(s.text, s.fill))}${sigBlock(s, fmtWhen)}</div>` : ""}`;
  }
  function csForm(token) {
    const u = dep.get().user || {}, c = cs || (cs = { name: u.displayName || "", title: "", sig: "", agree: false });
    return `<form class="cmf" id="hacs" onsubmit="return false" style="margin-top:8px">
      <div class="g2"><label>Your full name<input name="name" value="${esc(c.name)}" maxlength="80"></label><label>Your title<input name="title" value="${esc(c.title)}" maxlength="80" placeholder="e.g. Commissioner"></label></div>
      <label class="ck"><input type="checkbox" name="agree"${c.agree ? " checked" : ""}> I agree to this agreement for the Ringer Series, and I'm authorized to sign for it.</label>
      <label style="margin-top:8px">Type your full name to sign<input name="sig" value="${esc(c.sig)}" maxlength="80" autocomplete="off" style="font-family:'Brush Script MT','Segoe Script',cursive;font-size:24px"></label>
      <p class="meta">Signed as ${esc(u.email || "")}.</p>
      ${msg.cs ? `<p class="bad">${esc(msg.cs)}</p>` : ""}
      <div class="row"><button class="btn" data-a="hacsign"${token ? ` data-k="${esc(token)}"` : ""}${busy.cs ? " disabled" : ""}>${busy.cs ? "Signing…" : "Countersign"}</button>${token ? `<button class="btn ghost" data-a="hareqcs" data-k="">Cancel</button>` : ""}</div></form>`;
  }

  function contactForm(P, missing) {
    return `<form class="cmf" id="hact" onsubmit="return false" style="margin-top:6px">
      <p class="${missing ? "bad" : "meta"}" style="margin:0 0 8px">${missing ? "Who's the host contact for this stop? Their name, email and phone go into the agreement, and the link is emailed to them." : "Host contact for this stop. It's private: only commissioners see it."}</p>
      <div class="g2"><label>Name<input name="hname" value="${esc(P.hname || "")}" maxlength="80"></label><label>Email<input name="hemail" type="email" value="${esc(P.hemail || "")}" maxlength="120"></label><label>Phone (optional)<input name="hphone" type="tel" value="${esc(P.hphone || "")}" maxlength="30"></label></div>
      ${msg.ct ? `<p class="bad">${esc(msg.ct)}</p>` : ""}
      <div class="row" style="margin:0"><button class="btn sm" data-a="hactsave"${busy.ct ? " disabled" : ""}>${busy.ct ? "Saving…" : "Save host contact"}</button>${missing ? "" : `<button class="btn ghost sm" data-a="hacontact">Cancel</button>`}</div></form>`;
  }
  function fillFor(stop, P) {
    return { "STOP NAME": stop.name || "", "STOP DATE": dep.fmtDate(stop.date), "CLUB NAME": stop.club || "",
      "CLUB LOCATION": [stop.city, stop.state].filter(Boolean).join(", "), "HOST NAME": P.hname || "", "HOST EMAIL": P.hemail || "", "HOST PHONE": P.hphone || "" };
  }
  function mailto(stop, P, iv) {
    const u = dep.get().user || {}, first = String(P.hname || "").split(/\s+/)[0] || "there";
    const body = `Hi ${first},\n\nThanks for hosting ${stop.name || "a Ringer Series stop"}${stop.date ? " on " + dep.fmtDate(stop.date) : ""}. Please read and sign the Ringer Series host agreement here:\n\n${linkOf(iv.id)}\n\nIt takes about a minute. This link is just for ${stop.club || "your club"}, so please don't share it. Once you sign, we'll countersign, and you can print or save the signed copy from the same link.\n\nThanks,\n${u.displayName || "The Ringer Series"}`;
    return `mailto:${encodeURIComponent(P.hemail || "")}?subject=${encodeURIComponent("Ringer Series host agreement: " + (stop.name || "your stop"))}&body=${encodeURIComponent(body)}`;
  }

  const errText = e => e && e.code == "permission-denied" ? "The database refused. Check that the host agreement rules are published in the Firebase console." : "Couldn't save: " + ((e && e.message) || e);
  function readCs() { const f = document.getElementById("hacs"); if (!f || !cs) return; cs.name = f.elements.name.value; cs.title = f.elements.title.value; cs.sig = f.elements.sig.value; cs.agree = f.elements.agree.checked; }
  const keepEdit = () => { const t = document.getElementById("haedtext"); if (t && edit != null) edit = t.value; };

  /* Returns true if it handled the action */
  async function act(a, b, stop) {
    const k = b && b.dataset.k, { fs, db, user } = dep.get();
    if (a == "haedit") { edit = latest() ? latest().text : DEFAULT_TEXT; preview = false; msg.ed = ""; dep.rerender(true); return true; }
    if (a == "hacancel") { edit = null; preview = false; dep.rerender(true); return true; }
    if (a == "haedpv") { keepEdit(); preview = !preview; dep.rerender(true); return true; }
    if (a == "hapreview") { preview = !preview; dep.rerender(true); return true; }
    if (a == "haarm") { arm = null; dep.rerender(true); return true; }
    if (a == "hapublish") {
      keepEdit(); const text = String(edit || "").replace(/\r/g, "").trim() + "\n";
      if (text.trim().length < 200) { msg.ed = "The agreement text looks too short."; dep.rerender(true); return true; }
      if (latest() && latest().text == text) { msg.ed = "Nothing has changed from the current version."; dep.rerender(true); return true; }
      const n = (latest() ? latest().version : 0) + 1; busy.pub = true; msg.ed = ""; dep.rerender(true);
      try { await fs.setDoc(fs.doc(db, "hostAgreement", "v" + n), { version: n, text, at: fs.serverTimestamp(), by: (user && user.email || "").toLowerCase() }); edit = null; preview = false; dep.toast(`Version ${n} published`); }
      catch (e) { msg.ed = e && e.code == "permission-denied" ? errText(e) + " (If someone else just published, refresh and try again.)" : errText(e); }
      busy.pub = false; dep.rerender(true); return true;
    }
    /* Send buttons: make the private link if there isn't one yet, then email it from your email script
       (or, without one, show the ways to send it yourself) */
    if (a == "hainsreq" || a == "hareqsend" || a == "hareqresend") {
      const r = reqs.find(x => x.id == k); if (!r) return true;
      const kind = a == "hainsreq" ? "ins" : "ag", key = kind + ":" + k, email = String(r.email || "").trim().toLowerCase();
      let L = kind == "ins" ? insFor(k) : reqInvite(k);
      const token = L ? L.id : newToken(), again = !!(L && L.sentAt);
      delete sendErr[key];
      try {
        if (!L) {
          if (kind == "ag") { const v = latest(); if (!v) return true;
            await fs.setDoc(fs.doc(db, "hostInvites", token), { stop: "req:" + k, request: k, series: dep.seriesId, version: v.version, fill: fillForReq(r), createdAt: fs.serverTimestamp(), sends: 0, by: (user && user.email || "").toLowerCase() }); }
          else await fs.setDoc(fs.doc(db, "hostInsurance", token), { request: k, name: r.name || "", club: r.club || "", city: r.city || "", email, series: dep.seriesId,
            createdAt: fs.serverTimestamp(), sends: 0, by: (user && user.email || "").toLowerCase() });
          L = { id: token, sends: 0 };
        } else if (kind == "ins" && L.email != email) await fs.updateDoc(fs.doc(db, "hostInsurance", token), { email });
      } catch (e) { dep.toast(errText(e)); return true; }
      const url = dep.mailUrl && dep.mailUrl();
      if (!url) { pick = key; dep.rerender(true); return true; }
      sending = key; pick = ""; dep.rerender(true);
      const res = await sendMail(url, kind == "ins" ? "hostInsurance" : "hostInvite", { token, again });
      sending = "";
      if (res.ok) {
        try { await fs.updateDoc(fs.doc(db, kind == "ins" ? "hostInsurance" : "hostInvites", token), { sentAt: fs.serverTimestamp(), sends: (L.sends || 0) + 1 }); } catch {}
        dep.toast((again ? "Reminder emailed to " : "Emailed ") + r.email);
      } else { sendErr[key] = "The email didn't send: " + (res.error || "unknown problem") + ". You can send it another way below."; pick = key; }
      dep.rerender(true); return true;
    }
    if (a == "hasendother") { pick = b.dataset.kind + ":" + k; dep.rerender(true); return true; }
    if (a == "hasendpick") { pick = ""; dep.rerender(true); return true; }
    if (a == "hasendvia") {
      const kind = b.dataset.kind, via = b.dataset.via, r = reqs.find(x => x.id == k); if (!r) return true;
      const L = kind == "ins" ? insFor(k) : reqInvite(k); if (!L) return true;
      const m = mailtoOf(kind == "ins" ? mailtoIns : mailtoReq, r, L.id, !!L.sentAt);
      /* open it right away, while the click still counts */
      if (via == "gmail") window.open(asGmail(m), "_blank", "noopener");
      else if (via == "app") location.href = asMailto(m);
      else { try { await navigator.clipboard.writeText(asText(m)); } catch { prompt("Copy this email:", asText(m)); } }
      try {
        await fs.updateDoc(fs.doc(db, kind == "ins" ? "hostInsurance" : "hostInvites", L.id), { sentAt: fs.serverTimestamp(), sends: (L.sends || 0) + 1 });
        dep.toast(via == "gmail" ? "Opened in Gmail. Press Send there." : via == "app" ? "Opened in your email app. Press Send there." : "Email copied. Paste it into a new email to " + r.email + ".");
      } catch (e) { dep.toast(errText(e)); }
      pick = ""; dep.rerender(true); return true;
    }
    if (a == "hainscopy") { const L = insLinkOf(k); try { await navigator.clipboard.writeText(L); dep.toast("Link copied"); } catch { prompt("Copy this link:", L); } return true; }
    if (a == "hainsview" || a == "hainsdl") {
      const w = a == "hainsview" ? window.open("", "_blank") : null;
      try {
        const f = await insFile(k);
        if (w) w.location.href = f.url;
        else { const el = document.createElement("a"); el.href = f.url; el.download = f.name; document.body.appendChild(el); el.click(); el.remove(); }
        setTimeout(() => URL.revokeObjectURL(f.url), 60000);
      } catch (e) { if (w) w.close(); dep.toast(e && e.code == "permission-denied" ? "The database refused to open the file." : "Couldn't open it: " + ((e && e.message) || e)); }
      return true;
    }
    if (a == "hareqcs") { csReq = k || null; cs = null; msg.cs = ""; dep.rerender(true); return true; }
    if (a == "hareqshow") { showDone = !showDone; dep.rerender(true); return true; }
    if (a == "hareq") { const r = reqs.find(x => x.id == k); if (!r) return true; try { await fs.updateDoc(fs.doc(db, "hostRequests", k), { status: r.status == "done" ? "new" : "done" }); } catch (e) { dep.toast(errText(e)); } return true; }
    if (a == "hareqdel") {
      if (arm != "rq:" + k) { arm = "rq:" + k; dep.rerender(true); return true; }
      try { await fs.deleteDoc(fs.doc(db, "hostRequests", k)); dep.toast("Request deleted"); } catch (e) { dep.toast(errText(e)); }
      arm = null; dep.rerender(true); return true;
    }
    if (a == "hacontact") { contactEdit = !contactEdit; msg.ct = ""; dep.rerender(true); return true; }
    if (a == "hactsave" && stop) {
      const f = document.getElementById("hact"), t = n => String(f.elements[n].value || "").trim();
      const c = { hname: t("hname"), hemail: t("hemail").toLowerCase(), hphone: t("hphone") };
      msg.ct = c.hname.length < 2 ? "Type the host's name." : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.hemail) ? "Check the host's email." : "";
      if (msg.ct) { dep.rerender(true); return true; }
      busy.ct = true; dep.rerender(true);
      try { await fs.setDoc(fs.doc(db, "seriesPrivate", stop.id), { ...c, series: dep.seriesId, at: Date.now() }, { merge: true }); priv[stop.id] = { ...(priv[stop.id] || {}), ...c }; contactEdit = false; dep.toast("Host contact saved"); }
      catch (e) { msg.ct = errText(e); }
      busy.ct = false; dep.rerender(true); return true;
    }
    if (a == "hamake" && stop) {
      const v = latest(), P = priv[stop.id] || {}; if (!v || !P.hname || !P.hemail) return true;
      busy.make = true; msg.stop = ""; dep.rerender(true);
      try { await fs.setDoc(fs.doc(db, "hostInvites", newToken()), { stop: stop.id, series: dep.seriesId, version: v.version, fill: fillFor(stop, P), createdAt: fs.serverTimestamp(), by: (user && user.email || "").toLowerCase() }); dep.toast("Signing link made"); }
      catch (e) { msg.stop = errText(e); }
      busy.make = false; dep.rerender(true); return true;
    }
    if (a == "haupgrade" && stop) {
      const v = latest(), P = priv[stop.id] || {};
      try { await fs.updateDoc(fs.doc(db, "hostInvites", k), { version: v.version, fill: fillFor(stop, P) }); dep.toast(`The link now uses version ${v.version}`); } catch (e) { msg.stop = errText(e); }
      dep.rerender(true); return true;
    }
    if (a == "harevoke") {
      if (arm != "rv:" + k) { arm = "rv:" + k; dep.rerender(true); return true; }
      try { await fs.deleteDoc(fs.doc(db, "hostInvites", k)); dep.toast("Link turned off"); } catch (e) { msg.stop = errText(e); }
      arm = null; dep.rerender(true); return true;
    }
    if (a == "hacopy") { const L = linkOf(k); try { await navigator.clipboard.writeText(L); dep.toast("Link copied"); } catch { prompt("Copy this link:", L); } return true; }
    if (a == "hamail") { location.href = b.getAttribute("href"); markSent(k); return true; }
    if (a == "hasent") { markSent(k); return true; }
    if (a == "hamailsend") {
      busy.send = true; msg.stop = ""; dep.rerender(true);
      const r = await sendMail(dep.mailUrl(), "hostInvite", { token: k });
      busy.send = false;
      if (r.ok) { await markSent(k); dep.toast("Emailed the signing link"); } else msg.stop = "The email didn't send: " + (r.error || "unknown problem") + ". You can copy the link instead.";
      dep.rerender(true); return true;
    }
    if (a == "hacsign") {
      readCs(); const t = x => String(x || "").trim(), c = cs, em = (user && user.email || "").toLowerCase();
      msg.cs = t(c.name).length < 2 ? "Type your full name." : !c.agree ? "Check the box to agree." : t(c.sig).length < 2 ? "Type your full name to sign." : "";
      if (msg.cs) { dep.rerender(true); return true; }
      const iv = k ? { id: k } : stop ? inviteFor(stop.id) : null; if (!iv) return true;
      busy.cs = true; dep.rerender(true);
      try { await fs.updateDoc(fs.doc(db, "hostSignatures", iv.id), { series: { name: t(c.name), title: t(c.title), email: em, sig: t(c.sig), agree: true, signedAt: fs.serverTimestamp() } }); cs = null; csReq = null; dep.toast("Countersigned. The agreement is fully signed.");
        if (dep.mailUrl && dep.mailUrl()) sendMail(dep.mailUrl(), "hostCountersigned", { token: iv.id }).then(r => dep.toast(r.ok ? "The host was emailed a signed copy" : "Couldn't email the host a copy: " + (r.error || ""))); }
      catch (e) { msg.cs = errText(e); }
      busy.cs = false; dep.rerender(true); return true;
    }
    return false;
  }
  async function markSent(k) {
    const iv = invites.find(x => x.id == k); if (!iv || iv.sentAt) return;
    const { fs, db } = dep.get();
    try { await fs.updateDoc(fs.doc(db, "hostInvites", k), { sentAt: fs.serverTimestamp() }); } catch (e) { msg.stop = errText(e); dep.rerender(true); }
  }
  function onInput(e) { if (e.target.closest && e.target.closest("#hacs")) readCs(); if (e.target.id == "haedtext") edit = e.target.value; }
  function reset() { preview = false; arm = null; cs = null; msg = {}; contactEdit = false; }

  return { watch, seriesView, stopView, requestsView, newRequests: () => reqs.filter(r => r.status != "done").length, act, onInput, reset };
}

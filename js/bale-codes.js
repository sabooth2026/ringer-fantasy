/* =====================================================================
   🎯 Bales: each bale's archers and its Eyes on Score scoring code.

   Used on the Ring Leaders page (an event's 🎯 Bales tab) and on the
   helpers' page (texasringer.live/checkin/).

   The Ring Leader pastes the bale list Eyes on Score gives out:
     Bale 1: T8TB7T · https://www.eyesonscore.online/bale/T8TB7T
   Each bale then gets a card with its QR code, the code, and the archers
   on that bale (from the Eyes on Score scoreboard). The cards print, or
   go full screen so archers can scan them off a TV or tablet.

   Saved in eventCheckin/{key}.baleCodes  ({ "1": "T8TB7T", ... }): private,
   only Ring Leaders and that event's helpers can read it (same rules as
   check-in). Only Ring Leaders get the paste box.
   The scan link is always built from the code, on eyesonscore.online.
   ===================================================================== */
import { DIVISIONS, baseDiv } from "./events.js";

const LOCAL_BC = "rfBaleCodesLocal";
const QR_JS = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
const scanUrl = code => "https://www.eyesonscore.online/bale/" + encodeURIComponent(code);
const lget = k => { try { return JSON.parse(localStorage.getItem(k) || "{}") } catch { return {} } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };
const num = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

/* "Bale 1: T8TB7T · https://…/bale/T8TB7T" (one per line). Also takes "1 T8TB7T", "Bale 1 - T8TB7T",
   or just the link after the bale number. Returns { codes: { "1": "T8TB7T" }, bad: [lines it couldn't read] } */
export function parseBaleCodes(text) {
  const codes = {}, bad = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    const m = /^(?:bale|target)?\s*#?\s*(\d{1,3})\s*[:\-–—.)]?\s*(?:([A-Za-z0-9]{4,12})\b)?/i.exec(l);
    const fromUrl = /\/bale\/([A-Za-z0-9]{4,12})\b/i.exec(l);
    const code = ((m && m[2] && !/^https?$/i.test(m[2]) ? m[2] : "") || (fromUrl ? fromUrl[1] : "")).toUpperCase();
    if (!m || !code) { bad.push(l); continue; }
    codes[String(+m[1])] = code;
  }
  return { codes, bad };
}

/* "5A" → { n: "5", spot: "A" } */
const baleOf = b => { const m = /^\s*(\d+)\s*([A-Za-z]*)/.exec(String(b || "")); return m ? { n: String(+m[1]), spot: m[2].toUpperCase() } : null; };

let qrLoading = null;
function loadQR(done) {
  if (window.QRCode) return true;
  if (!qrLoading) qrLoading = new Promise((ok, no) => { const s = document.createElement("script"); s.src = QR_JS; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  qrLoading.then(done, () => {});
  return false;
}
const qrCache = {};
function qrImg(code) {
  if (qrCache[code]) return qrCache[code];
  try {
    const box = document.createElement("div");
    new window.QRCode(box, { text: scanUrl(code), width: 600, height: 600, colorDark: "#000000", colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.M });
    const cv = box.querySelector("canvas");
    return qrCache[code] = cv ? cv.toDataURL("image/png") : "";
  } catch { return ""; }
}

const CSS = `
.bcgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-top:12px}
.bccard{background:#0b0b0d;border:1px solid #2c2c33;border-radius:14px;padding:12px;display:grid;gap:8px;align-content:start}
.bccard h4{margin:0;font-size:22px;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.bccard h4 code{font-size:15px;letter-spacing:.08em;color:var(--mut)}
.bccard .qr{background:#fff;border-radius:10px;padding:16px;cursor:zoom-in;border:0;display:block;width:100%}
.bccard .qr img{display:block;width:100%;height:auto;image-rendering:pixelated}
.bccard .noqr{border:1px dashed #444;border-radius:10px;padding:14px;text-align:center;color:var(--mut);font-size:14px}
.bccard ul{list-style:none;margin:0;padding:0;display:grid;gap:3px;font-size:14px}
.bccard li{display:flex;gap:6px;align-items:baseline}.bccard li b.sp{min-width:16px;color:#fff}
.bccard .ln{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);margin-top:4px}
.bcpaste textarea{width:100%;font:inherit;font-size:14px;padding:8px 10px;border-radius:10px;border:1px solid #444;background:#000;color:#fff;box-sizing:border-box}
#bcscreen{position:fixed;inset:0;z-index:9999;background:#000;color:#fff;display:flex;flex-direction:column;padding:2vmin;box-sizing:border-box}
#bcscreen .top{display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:2.4vmin}
#bcscreen .top b{font-size:3.2vmin}
#bcscreen .g{flex:1;display:grid;gap:2vmin;margin-top:2vmin;min-height:0}
#bcscreen .c{background:#fff;color:#000;border-radius:1.6vmin;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1.2vmin;min-height:0;min-width:0;cursor:pointer}
#bcscreen .c .n{font-weight:800;font-size:var(--fs,4vmin);line-height:1.05}
#bcscreen .c img{flex:1;min-height:0;max-width:100%;object-fit:contain;image-rendering:pixelated;padding:1.6vmin;box-sizing:border-box}
#bcscreen .c code{font-size:calc(var(--fs,4vmin)*.55);letter-spacing:.1em;font-weight:700}
#bcscreen .one{flex:1;display:flex;align-items:center;justify-content:center;gap:4vmin;min-height:0}
#bcscreen .one .c{height:100%;aspect-ratio:3/4;max-width:100%;--fs:9vmin;cursor:default}
#bcscreen .one .who{font-size:3.6vmin;display:grid;gap:1vmin}
#bcscreen button{font:inherit;font-size:2.2vmin;background:#222;color:#fff;border:1px solid #555;border-radius:1vmin;padding:.8vmin 1.6vmin;cursor:pointer}
`;

/* dep: { get: () => ({ fs, db, local }), esc, toast, rerender, errText, checkin (the createCheckin instance) } */
export function createBaleCodes(dep) {
  const esc = dep.esc;
  let codes = {}, subs = {}, err = {}, draft = "", msg = null, busy = false, arm = false, ctx = null, cards = [];
  try { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); } catch {}

  function watch(key) {
    if (subs[key]) return;
    const { fs, db, local } = dep.get();
    if (local) { codes[key] = { ...(lget(LOCAL_BC)[key] || {}) }; subs[key] = 1; return; }
    subs[key] = fs.onSnapshot(fs.doc(db, "eventCheckin", key), d => { const v = d.exists() ? d.data().baleCodes : null; codes[key] = v && typeof v == "object" ? v : {}; err[key] = ""; dep.rerender(); },
      e => { err[key] = e && e.code == "permission-denied" ? "denied" : (e && e.message) || "error"; delete subs[key]; dep.rerender(); });
  }
  async function save(key, obj) {
    const { fs, db, local } = dep.get();
    if (local) { const A = lget(LOCAL_BC); A[key] = obj; lset(LOCAL_BC, A); codes[key] = obj; return; }
    await fs.setDoc(fs.doc(db, "eventCheckin", key), { baleCodes: obj, at: Date.now() }, { mergeFields: ["baleCodes", "at"] });
    codes[key] = obj;
  }

  /* Every bale with a code or an archer, in order, each with its archers grouped by line time */
  function build(c) {
    const C = codes[c.key] || {}, B = {};
    const add = n => B[n] = B[n] || { n, code: "", lines: {} };
    Object.entries(C).forEach(([n, code]) => add(n).code = String(code));
    const r = dep.checkin && dep.checkin.roster()[c.tid];
    const seen = {};
    for (const a of (r && r.list || []).filter(x => !c.divs || c.divs.includes(baseDiv(x.code)))) {
      const b = baleOf(a.bale); if (!b) continue;
      const id = b.n + "|" + a.time + "|" + a.k; if (seen[id]) { seen[id].codes.push(a.code); continue; }
      const L = add(b.n).lines, t = a.time || "";
      (L[t] = L[t] || []).push(seen[id] = { spot: b.spot, name: a.name, codes: [a.code] });
    }
    return Object.values(B).sort((p, q) => num(p.n, q.n)).map(b => ({ ...b,
      lines: Object.entries(b.lines).sort((p, q) => num(p[0], q[0])).map(([t, xs]) => ({ t, xs: xs.sort((p, q) => p.spot.localeCompare(q.spot) || p.name.localeCompare(q.name)) })) }));
  }
  const short = cd => { const D = DIVISIONS[cd]; if (!D) return cd;
    return [D.age == "adult" ? "" : D.age, (DIVISIONS[D.bow] || {}).short || D.bow, { M: "Male", W: "Female" }[D.gender] || ""].filter(Boolean).join(" "); };
  const whoHtml = b => b.lines.map(l => `${b.lines.length > 1 || l.t ? `<div class="ln">${esc(l.t || "No line time")}</div>` : ""}<ul>${l.xs.map(x => `<li><b class="sp">${esc(x.spot)}</b><span>${esc(x.name)} <span class="meta">${x.codes.map(short).map(esc).join(", ")}</span></span></li>`).join("")}</ul>`).join("");

  /* c: { key, tid, divs, title, canEdit } */
  function view(c) {
    ctx = c; watch(c.key);
    if (c.tid && dep.checkin) { const r = dep.checkin.roster()[c.tid]; if (!r || (!r.list && !r.err) || Date.now() - r.at > 60e3) dep.checkin.loadRoster(c.tid); }
    if (err[c.key] == "denied") return `<section class="cmcard"><h3>🎯 Bales</h3><p class="bad">You don't have access to this event's bales. Ask the organizer to add your email to the Ring Crew.</p></section>`;
    const ready = loadQR(() => dep.rerender(true));
    cards = build(c);
    const C = codes[c.key] || {}, n = Object.keys(C).length;
    const paste = c.canEdit ? `<section class="cmcard bcpaste"><h3>🎯 Bale scoring codes</h3>
      <p class="meta">Paste the bale list from Eyes on Score, one bale per line, like <code>Bale 1: T8TB7T · https://www.eyesonscore.online/bale/T8TB7T</code>. Saving replaces the list. Only you and this event's Ring Crew can see the codes.</p>
      <textarea id="bctext" rows="6" placeholder="Bale 1: T8TB7T · https://www.eyesonscore.online/bale/T8TB7T&#10;Bale 2: 8KFRQ2 · https://www.eyesonscore.online/bale/8KFRQ2">${esc(draft)}</textarea>
      <div class="row"><button class="btn" data-bc="save"${busy ? " disabled" : ""}>${busy ? "Saving…" : n ? "Replace bale codes" : "Save bale codes"}</button>
        ${n ? `<span class="meta">${n} bale${n == 1 ? "" : "s"} saved</span><span style="flex:1"></span>${arm ? `<button class="btn ghost sm" data-bc="keep">Keep</button>` : ""}<button class="btn ${arm ? "danger" : "ghost"} sm" data-bc="clear">${arm ? "Yes, clear them" : "Clear codes"}</button>` : ""}</div>
      ${msg ? `<p class="${msg.bad ? "bad" : "ok"}">${esc(msg.t)}</p>` : ""}</section>` : "";
    const r = c.tid && dep.checkin ? dep.checkin.roster()[c.tid] : null;
    const note = !c.tid ? "This event isn't linked to Eyes on Score yet, so there are no archers to show."
      : r && r.err ? "Couldn't load archers from Eyes on Score: " + r.err
      : r && r.list && !cards.some(b => b.lines.length) ? "No bales assigned in Eyes on Score yet. Archers show on their bale once they are." : "";
    const grid = cards.length ? `<div class="bcgrid">${cards.map((b, i) => `<div class="bccard"><h4>Bale ${esc(b.n)}${b.code ? ` <code>${esc(b.code)}</code>` : ""}</h4>
        ${b.code ? (ready ? `<button class="qr" data-bc="one" data-k="${i}" title="Show big"><img alt="QR code for bale ${esc(b.n)}" src="${qrImg(b.code)}"></button>` : `<div class="noqr">Drawing QR code…</div>`) : `<div class="noqr">No scoring code yet</div>`}
        ${b.lines.length ? whoHtml(b) : `<p class="meta" style="margin:0">No archers on this bale.</p>`}</div>`).join("")}</div>` : "";
    const any = cards.some(b => b.code);
    return paste + `<section class="cmcard"><h3>🎯 Bales</h3>
      <p class="meta">Each bale's archers from Eyes on Score${n ? ", with the QR code archers scan to score" : ""}. ${c.canEdit ? "" : "Private: only Ring Leaders and this event's Ring Crew can see the codes. "}</p>
      ${any ? `<div class="row"><button class="btn" data-bc="screen">📺 Show on screen</button><button class="btn ghost" data-bc="print" data-k="1">🖨 Print, 1 per page</button><button class="btn ghost" data-bc="print" data-k="4">🖨 Print, 4 per page</button></div>` : n ? "" : `<p class="meta">${c.canEdit ? "Paste the bale codes above to get QR codes." : "The organizer hasn't added the bale scoring codes yet."}</p>`}
      ${note ? `<p class="meta">${esc(note)}</p>` : ""}${grid}</section>`;
  }

  /* ---- print: one card per bale (QR, code, archers), 1 or 4 per page ---- */
  function print(per) {
    const L = cards.filter(b => b.code); if (!L.length) return;
    const t = (ctx && ctx.title) || "";
    const big = per == 1;
    const card = b => `<div class="pc"><div class="k">${esc(t)}</div><div class="n">BALE ${esc(b.n)}</div><img src="${qrImg(b.code)}" alt=""><div class="cd">${esc(b.code)}</div><div class="hint">Scan to score · eyesonscore.online/bale/${esc(b.code)}</div>${b.lines.length ? `<div class="who">${whoHtml(b)}</div>` : ""}</div>`;
    const w = window.open("", "_blank"); if (!w) { dep.toast("Allow pop-ups to print"); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Bales · ${esc(t)}</title><style>
      @page{size:letter;margin:.4in}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#000}
      .pg{display:grid;${big ? "grid-template-columns:1fr;" : "grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;"}gap:.3in;height:10.1in;page-break-after:always;break-after:page}
      .pg:last-child{page-break-after:auto;break-after:auto}
      .pc{border:2px solid #000;border-radius:12px;padding:${big ? ".4in" : ".15in"};display:flex;flex-direction:column;align-items:center;text-align:center;overflow:hidden}
      .k{font-size:${big ? "18px" : "11px"};letter-spacing:.08em;text-transform:uppercase}
      .n{font-size:${big ? "84px" : "36px"};font-weight:800;line-height:1}
      img{width:${big ? "5.2in" : "2.3in"};height:auto;image-rendering:pixelated;margin:${big ? ".2in" : ".06in"} 0}
      .cd{font-size:${big ? "40px" : "20px"};font-weight:700;letter-spacing:.12em}
      .hint{font-size:${big ? "14px" : "9px"};color:#333}
      .who{margin-top:${big ? ".25in" : ".06in"};font-size:${big ? "18px" : "10px"};text-align:left}
      .who ul{list-style:none;margin:0;padding:0}.who li{display:flex;gap:6px}.who b{min-width:14px}.who .meta{color:#555}
      .ln{font-size:.8em;text-transform:uppercase;color:#555;margin-top:4px}
    </style></head><body>${Array.from({ length: Math.ceil(L.length / per) }, (_, p) => `<div class="pg">${L.slice(p * per, p * per + per).map(card).join("")}</div>`).join("")}
    <script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
  }

  /* ---- full screen: every bale's QR on one screen; tap one to show it big ---- */
  let one = -1;
  function screen() {
    const L = cards.filter(b => b.code); if (!L.length) return;
    let el = document.getElementById("bcscreen");
    if (!el) { el = document.createElement("div"); el.id = "bcscreen"; document.body.appendChild(el); try { el.requestFullscreen && el.requestFullscreen().catch(() => {}); } catch {} }
    const t = (ctx && ctx.title) || "";
    if (one >= 0 && L[one]) {
      const b = L[one];
      el.innerHTML = `<div class="top"><b>${esc(t)}</b><span><button data-bcs="prev">◀</button> <button data-bcs="all">All bales</button> <button data-bcs="next">▶</button> <button data-bcs="close">✕ Close</button></span></div>
        <div class="one"><div class="c"><div class="n">Bale ${esc(b.n)}</div><img src="${qrImg(b.code)}" alt=""><code>${esc(b.code)}</code></div>${b.lines.length ? `<div class="who">${b.lines.map(l => `${l.t ? `<div style="opacity:.7;font-size:.75em">${esc(l.t)}</div>` : ""}${l.xs.map(x => `<div><b>${esc(x.spot)}</b> ${esc(x.name)}</div>`).join("")}`).join("")}</div>` : ""}</div>`;
      return;
    }
    const W = el.clientWidth || innerWidth, H = (el.clientHeight || innerHeight) * .9, N = L.length;
    let best = 1, bs = 0;
    for (let cols = 1; cols <= N; cols++) { const rows = Math.ceil(N / cols), s = Math.min(W / cols, H / rows * .8); if (s > bs) { bs = s; best = cols; } }
    el.innerHTML = `<div class="top"><b>${esc(t)} · Scan your bale to score</b><button data-bcs="close">✕ Close</button></div>
      <div class="g" style="grid-template-columns:repeat(${best},1fr);grid-template-rows:repeat(${Math.ceil(N / best)},minmax(0,1fr));--fs:${Math.max(14, Math.round(bs * .12))}px">${L.map((b, i) => `<div class="c" data-bcs="pick" data-k="${i}"><div class="n">Bale ${esc(b.n)}</div><img src="${qrImg(b.code)}" alt=""><code>${esc(b.code)}</code></div>`).join("")}</div>`;
  }
  function closeScreen() { one = -1; const el = document.getElementById("bcscreen"); if (el) el.remove(); try { document.fullscreenElement && document.exitFullscreen(); } catch {} }

  async function act(a, el) {
    if (!ctx) return;
    const key = ctx.key;
    if (a == "save") {
      const t = document.getElementById("bctext"); draft = t ? t.value : draft;
      const { codes: P, bad } = parseBaleCodes(draft), n = Object.keys(P).length;
      if (!n) { msg = { t: "Couldn't find any bales in that. Paste lines like: Bale 1: T8TB7T", bad: 1 }; dep.rerender(true); return; }
      busy = true; msg = null; dep.rerender(true);
      try { await save(key, P); draft = ""; msg = { t: `Saved ${n} bale code${n == 1 ? "" : "s"}.${bad.length ? ` Skipped ${bad.length} line${bad.length == 1 ? "" : "s"} it couldn't read: ${bad.slice(0, 3).join(" | ")}` : ""}`, bad: bad.length ? 1 : 0 }; }
      catch (e) { msg = { t: dep.errText(e), bad: 1 }; }
      busy = false; dep.rerender(true); return;
    }
    if (a == "clear") { if (!arm) { arm = true; dep.rerender(true); return; } arm = false; try { await save(key, {}); msg = { t: "Bale codes cleared." }; } catch (e) { msg = { t: dep.errText(e), bad: 1 }; } dep.rerender(true); return; }
    if (a == "keep") { arm = false; dep.rerender(true); return; }
    if (a == "print") { print(+el.dataset.k || 1); return; }
    if (a == "screen") { one = -1; screen(); return; }
    if (a == "one") { const L = cards.filter(b => b.code), b = cards[+el.dataset.k]; one = L.indexOf(b); screen(); return; }
  }

  document.addEventListener("input", e => { if (e.target.id == "bctext") draft = e.target.value; });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-bc]"); if (b) { e.preventDefault(); act(b.dataset.bc, b); return; }
    const s = e.target.closest("[data-bcs]"); if (!s) return;
    const N = cards.filter(x => x.code).length, a = s.dataset.bcs;
    if (a == "close") closeScreen(); else if (a == "all") { one = -1; screen(); } else if (a == "pick") { one = +s.dataset.k; screen(); }
    else if (a == "next") { one = (one + 1) % N; screen(); } else if (a == "prev") { one = (one - 1 + N) % N; screen(); }
  });
  document.addEventListener("keydown", e => {
    if (!document.getElementById("bcscreen")) return;
    const N = cards.filter(x => x.code).length;
    if (e.key == "Escape") closeScreen();
    else if (e.key == "ArrowRight") { one = one < 0 ? 0 : (one + 1) % N; screen(); }
    else if (e.key == "ArrowLeft") { one = one < 0 ? N - 1 : (one - 1 + N) % N; screen(); }
  });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && document.getElementById("bcscreen")) closeScreen(); });

  return { view };
}

/* =====================================================================
   texasringer.live/me/: My Performance.
   An archer (or a parent) signs in with Google. Archers registered with
   that email (from the Eyes on Score registration list a commissioner
   imports) show up automatically; anyone else can request an archer and
   a commissioner approves it. For each archer: their Ringer Series season
   (rank, best 3, average, 7s, next goal, score by stop, where their points
   come from, end by end, every stop) and their Texas Ringer history.

   Firestore (rules: firestore-me.rules)
     archerEmails/{email}  { archers: [{ name, key }] }   readable only by that signed-in email
     meApproved/{uid}      { archers: [{ name, key }] }   readable only by that user
     meRequests/{auto}     { uid, email, name, key, note, status, at }  created by the user
   ===================================================================== */
import { SERIES, DIVISIONS, divisionCSS, baseDiv, YOUTH_DIVS, stopDivs } from "./events.js";
import { ALIAS_DOC, withCodes, canonKey, resolveName, nameKey } from "./series-core.js";
import { fetchEvent } from "./scoring/eos2.js";
import { loadAll, archerIndex } from "./archive-data.js";
import { watchPhotos, photoFor, loadImage, autoCrop, renderCrop, PHOTO_COLL } from "./photos.js";

const SID = Object.keys(SERIES)[0], CFG = SERIES[SID], N = CFG.countBest || 3;
const ROUND = CFG.round && CFG.round.total ? CFG.round.total : 60;
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const FC = (window.RINGER_CONFIG || {}).firebaseConfig || {};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmt = (d, o = { month: "short", day: "numeric" }) => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", o) : ""; };
const divsOf = r => { try { return typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {}; } catch { return {}; } };
const ordinal = n => { const v = n % 100; return n + (v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); };
const short = n => String(n || "").replace(/^\d{4}\s+Ringer Series\s*[-–·]\s*/i, "");
const divName = c => (DIVISIONS[c] && DIVISIONS[c].name) || c;
const youth = c => YOUTH_DIVS.includes(baseDiv(c));
try { const st = document.createElement("style"); st.textContent = divisionCSS(); document.head.appendChild(st); } catch {}

let fs = null, db = null, fa = null, auth = null, user = null, mode = "loading", err = "";
let stops = [], results = {}, mine = [], pending = [], pick = "", PH = {};
let detail = {};          /* tid -> { rows } from the stop's Eyes on Score scoreboard (loaded once, cached this session) */
let hist = null;          /* Texas Ringer / Next Gen archive index */
let adding = false, q = "", reqNote = "", reqMsg = "", busy = false, reqRel = "";
let phBusy = false, phMsg = "", phArm = "";   /* the family's own photo uploads (no approval; a commissioner can remove any photo) */
try { const st = document.createElement("style"); st.textContent = `.mepic0{display:inline-flex;align-items:center;justify-content:center;background:#1d1d22;color:#fff;font-size:26px;font-family:Forum,Georgia,serif}.mephoto{margin-top:6px;font-size:14px}.mephoto label{cursor:pointer}.mephoto .ok{color:#7be0a0}.mepub{display:flex;gap:8px;align-items:center;margin-top:6px;font-size:14px;cursor:pointer}.mepub input{width:18px;height:18px}.mephoto .bad{color:#ff8a8a}`; document.head.appendChild(st); } catch {}
/* How the person is connected to an archer they ask to add. Saved at the start of the request's note
   ("Parent/Guardian · anything else they typed"), so the commissioner sees it with the request. */
const RELS = ["Parent/Guardian", "Friend"];
try { const st = document.createElement("style"); st.textContent = `.rels{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 4px}.rels button{background:none;border:1px solid #555;color:inherit;border-radius:99px;padding:8px 16px;font:inherit;cursor:pointer}.rels button.on{border-color:var(--red,#e00);background:var(--red,#e00);color:#fff;font-weight:700}.relq{margin:10px 0 0;font-weight:600}`; document.head.appendChild(st); } catch {}

const AL = () => withCodes(results, results[ALIAS_DOC]);   /* name merges + automatic joins by Eyes on Score code */
const keyOf = n => resolveName(n, AL()).k;
const shown = n => resolveName(n, AL()).name;

/* ---------- series data: every finished stop's saved results ---------- */
function allScores() {
  const out = [];
  for (const s of stops) {
    if (s.status != "final") continue;
    const r = results[s.id]; if (!r) continue;
    const best = {};
    for (const [div, rows] of Object.entries(divsOf(r))) {
      if (!stopDivs(s).includes(baseDiv(div))) continue;
      for (const [name, score, x, six, shot, of] of rows) {
        if (!name || !(of > 0) || shot < of || (ROUND && of != ROUND)) continue;
        const e = { div, name: shown(name), raw: name, k: keyOf(name), score: +score || 0, x: +x || 0, six: +six || 0, stop: s };
        const id = div + "|" + e.k, b = best[id];
        if (!b || e.score > b.score || (e.score == b.score && e.x > b.x)) best[id] = e;
      }
    }
    out.push(...Object.values(best));
  }
  return out;
}
function standings(div, S) {
  const A = {};
  for (const r of S) if (r.div == div) (A[r.k] = A[r.k] || { k: r.k, all: [] }).all.push(r);
  const L = Object.values(A).map(a => {
    a.all.sort((p, q) => q.score - p.score || q.x - p.x);
    a.cnt = a.all.slice(0, N); a.total = a.cnt.reduce((t, r) => t + r.score, 0); a.xs = a.cnt.reduce((t, r) => t + r.x, 0);
    a.next = a.all[N] ? a.all[N].score : -1; a.full = a.cnt.length >= N; return a;
  });
  L.sort((a, b) => (b.full - a.full) || b.total - a.total || b.xs - a.xs || b.next - a.next);
  return L;
}

/* ---------- arrow and end detail from each stop's scoreboard (one request per stop, cached) ---------- */
async function loadDetail(s) {
  if (!s.tid || s.provider != "eos2" || detail[s.tid]) return;
  const ck = "rfMeSB:" + s.tid;
  try { const c = JSON.parse(sessionStorage.getItem(ck) || "null"); if (c) { detail[s.tid] = c; return; } } catch {}
  detail[s.tid] = { loading: true };
  try {
    const ev = await fetchEvent({ tournamentId: s.tid, allowed: stopDivs(s), genders: !!CFG.genders });
    const rows = [];
    for (const dv of ev.divisions) for (const r of dv.qualification) rows.push({ k: keyOf(r.name), score: r.run, ends: r.ends || [], sid: r.sid || "", div: dv.code });
    detail[s.tid] = { rows };
    try { sessionStorage.setItem(ck, JSON.stringify(detail[s.tid])); } catch {}
  } catch { detail[s.tid] = { rows: [], failed: true }; }
}
const arrowsOf = e => (Array.isArray(e) ? e : String(e || "").split(/[\s,]+/)).map(a => String(a).trim().toUpperCase()).filter(Boolean);
const pts = a => a == "X" ? 7 : a == "M" ? 0 : (+a || 0);

/* ---------- views ---------- */
function signInView() {
  return `<div class="auth"><h2>My Performance</h2><p class="lead">See every score, end and arrow from your season, for you or the archers you shoot with.</p>
    <div class="card"><h3>Sign in</h3>
      <button class="gbtn" data-a="google"><span class="g">G</span> Continue with Google</button>
      ${err ? `<p class="bad">${esc(err)}</p>` : ""}
      <p class="meta">Use the email you register with on Eyes on Score, and your archers show up on their own. It's the same sign-in as Ringer Fantasy.</p></div></div>`;
}
function addView(S) {
  const have = new Set(mine.map(a => a.key)), pend = new Set(pending.map(p => p.key));
  const names = {}; for (const r of S) if (!names[r.k]) names[r.k] = { name: r.name, divs: new Set(), stops: new Set(), last: "" };
  for (const r of S) { const n = names[r.k]; n.divs.add(r.div); n.stops.add(r.stop.id); if (String(r.stop.date) > n.last) n.last = r.stop.date; }
  if (hist) for (const a of Object.values(hist)) if (!names[a.key]) names[a.key] = { name: a.name, divs: new Set(), stops: new Set(), last: "", ringer: a.results.length };
  const qq = nameKey(q);
  const hits = qq.length >= 2 ? Object.entries(names).filter(([k, n]) => k.includes(qq) || nameKey(n.name).includes(qq)).slice(0, 12) : [];
  return `<div class="card find" id="addbox"><h3>Add an archer</h3>
    <p class="meta">Type a name as it shows on the scoreboard. A commissioner approves each request, usually the same day, so only the archer and their family see the details.</p>
    <p class="relq">You are the archer's:</p>
    <div class="rels" role="radiogroup" aria-label="Your relationship to the archer">${RELS.map(r => `<button role="radio" aria-checked="${reqRel == r}" class="${reqRel == r ? "on" : ""}" data-a="rel" data-v="${esc(r)}">${esc(r)}</button>`).join("")}</div>
    <label class="meta" style="display:grid;gap:4px;margin:6px 0 12px">How are you connected? <i>(required)</i><input id="menote" value="${esc(reqNote)}" maxlength="150" required aria-required="true" placeholder="e.g. I'm his grandmother and take him to shoots"></label>
    <input id="meq" value="${esc(q)}" placeholder="Archer's name" autocomplete="off">
    ${hits.map(([k, n]) => `<div class="match"><span><b>${esc(n.name)}</b><br><small>${[...n.divs].map(divName).join(", ") || (n.ringer ? "Texas Ringer results" : "")}${n.stops.size ? ` · ${n.stops.size} stop${n.stops.size == 1 ? "" : "s"}` : ""}${n.last ? ` · last shot ${fmt(n.last)}` : ""}</small></span>
      ${have.has(k) ? `<span class="tag g">Added</span>` : pend.has(k) ? `<span class="tag">Requested · waiting for approval</span>` : `<button class="b" data-a="req" data-k="${esc(k)}" data-n="${esc(n.name)}"${busy ? " disabled" : ""}>Request</button>`}</div>`).join("")}
    ${qq.length >= 2 && !hits.length ? `<p class="meta">No archer by that name has series or Texas Ringer scores yet.</p>` : ""}
    ${reqMsg ? `<p class="${/sent/i.test(reqMsg) ? "ok" : "bad"}">${esc(reqMsg)}</p>` : ""}
    ${mine.length ? `<button class="lnk" data-a="addclose">Done</button>` : ""}</div>`;
}

function archerView(a, S) {
  const my = S.filter(r => r.k == a.key).sort((x, y) => String(x.stop.date).localeCompare(String(y.stop.date)));
  const divs = [...new Set(my.map(r => r.div))];
  const div = divs.sort((p, q) => my.filter(r => r.div == q).length - my.filter(r => r.div == p).length)[0];
  const kid = div ? youth(div) : false;
  const pic = photoFor(PH, a.name), ini = esc(a.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase());
  const head = `<div class="mehead">${pic ? `<img class="mepic" src="${esc(pic)}" alt="">` : `<span class="mepic mepic0">${ini}</span>`}<div><h3 style="font-size:34px">${esc(a.name)}</h3>${div ? `<span class="div div-${esc(baseDiv(div))}">${esc(divName(div))}</span>` : ""}
      <div class="mephoto"><label class="lnk">${phBusy ? "Saving photo…" : pic ? "📷 Change photo" : "📷 Add a photo"}<input type="file" id="mephotofile" data-n="${esc(a.name)}" accept="image/*" hidden${phBusy ? " disabled" : ""}></label>${pic && !phBusy ? ` · <button class="lnk" data-a="phrm" data-n="${esc(a.name)}">${phArm == a.name ? "Tap again to remove" : "Remove photo"}</button>` : ""}
        ${phMsg ? `<span class="${/saved|removed/i.test(phMsg) ? "ok" : "bad"}"> ${esc(phMsg)}</span>` : ""}
        ${kid && pic ? `<label class="mepub"><input type="checkbox" id="mepub" data-n="${esc(a.name)}"${PH["pub:" + nameKey(a.name)] ? " checked" : ""}${phBusy ? " disabled" : ""}> Show this photo next to their name on the public site</label>`
          : kid ? `<div class="meta" style="font-size:13px">Youth photos show only to you unless you choose to show them on the public site.</div>` : ""}</div></div></div>`;
  const ringer = hist && hist[a.key] ? hist[a.key].results.slice().sort((x, y) => String(y.date).localeCompare(String(x.date))) : [];
  const ringerCard = ringer.length ? `<div class="card"><h3>Texas Ringer history</h3><div class="meta">From the Eyes on Score archive</div><div class="tw"><table class="st"><tbody>
      ${ringer.map(r => `<tr><td>${esc(r.eventName)}</td><td>${esc(r.label)}</td><td class="n">${r.total}</td><td class="n hm">${r.x ?? ""} 7s</td><td class="n">${r.place ? `Qualified #${r.place} of ${r.of}` : ""}${r.finalPlace ? ` · finished ${esc(String(r.finalPlace))}` : ""}</td></tr>`).join("")}</tbody></table></div></div>` : "";
  if (!my.length) return head + `<div class="card"><p>No finished Ringer Series rounds yet this season.${ringer.length ? "" : " Once they shoot a stop, their scores show up here."}</p></div>` + ringerCard;

  const L = standings(div, S), me = L.find(x => x.k == a.key), rank = L.indexOf(me) + 1;
  const inDiv = my.filter(r => r.div == div), counted = new Set(me.cnt.map(r => r.stop.id + "|" + r.div));
  const avg = Math.round(my.reduce((t, r) => t + r.score, 0) / my.length);
  const pb = my.reduce((m, r) => r.score > m.score ? r : m, my[0]);
  const low = me.full ? me.cnt[me.cnt.length - 1].score : null;

  /* arrows and ends from the scoreboards */
  const per = my.map(r => { const d = r.stop.tid && detail[r.stop.tid]; const row = d && d.rows ? d.rows.find(x => x.k == a.key && x.score == r.score) || d.rows.find(x => x.k == a.key) : null; return { r, row, loading: d && d.loading }; });
  const ar = { 7: 0, 6: 0, 5: 0, lo: 0 }, endSum = Array(12).fill(0), endN = Array(12).fill(0); let nA = 0;
  for (const p of per) if (p.row) p.row.ends.forEach((e, i) => { const A = arrowsOf(e); A.forEach(x => { const v = pts(x); nA++; if (v >= 7) ar[7]++; else if (v == 6) ar[6]++; else if (v == 5) ar[5]++; else ar.lo++; }); if (i < 12) { endSum[i] += A.reduce((t, x) => t + pts(x), 0); endN[i]++; } });
  const sevens = my.reduce((t, r) => t + r.x, 0), arrows = my.length * ROUND;
  const loading = per.some(p => p.loading);
  const pc = n => nA ? Math.round(n / nA * 100) : 0;
  const endAvg = endSum.map((s, i) => endN[i] ? Math.round(s / endN[i] * 10) / 10 : null);
  const ev = endAvg.filter(v => v != null), eMax = Math.max(...ev), eMin = Math.min(...ev);
  const firstHalf = ev.slice(0, 3).reduce((t, v) => t + v, 0) / 3, rest = ev.slice(3).reduce((t, v) => t + v, 0) / Math.max(1, ev.length - 3);
  const endNote = ev.length < 12 ? "" : firstHalf < rest - 0.4 ? "You start a little slow, then settle in after the first few ends." : ev.slice(-3).reduce((t, v) => t + v, 0) / 3 < rest - 0.4 ? "You're strong early and fade a little near the end." : "Steady from the first end to the last.";
  const col = v => v == null ? "#333" : v >= eMax - 0.3 ? "#7be0a0" : v <= eMin + 0.3 ? "#ff9a7a" : "#ffd75e";

  /* score by stop chart */
  const W = 560, H = 220, lo = Math.floor((Math.min(...my.map(r => r.score)) - 15) / 10) * 10, hi = Math.ceil((Math.max(...my.map(r => r.score)) + 10) / 10) * 10;
  const yy = v => 190 - (v - lo) / Math.max(1, hi - lo) * 160, xx = i => my.length == 1 ? 290 : 60 + i * (470 / (my.length - 1));
  const step = Math.max(10, Math.ceil((hi - lo) / 4 / 10) * 10), gridV = []; for (let v = lo; v <= hi; v += step) gridV.push(v);
  const chart = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Score by stop">
    ${gridV.map(v => `<line x1="44" x2="545" y1="${yy(v)}" y2="${yy(v)}" stroke="#2a2a30"/><text x="38" y="${yy(v) + 4}" fill="#888" font-size="11" text-anchor="end">${v}</text>`).join("")}
    <line x1="44" x2="545" y1="${yy(avg)}" y2="${yy(avg)}" stroke="#ffc72c" stroke-dasharray="5 5"/><text x="545" y="${yy(avg) + 15}" fill="#ffc72c" font-size="11" text-anchor="end">avg ${avg}</text>
    ${my.length > 1 ? `<polyline fill="none" stroke="#e70000" stroke-width="3" points="${my.map((r, i) => `${xx(i)},${yy(r.score)}`).join(" ")}"/>` : ""}
    ${my.map((r, i) => { const c = counted.has(r.stop.id + "|" + r.div); return `<circle cx="${xx(i)}" cy="${yy(r.score)}" r="7" fill="${c ? "#ffc72c" : "#555"}" stroke="#000" stroke-width="2"/><text x="${xx(i)}" y="${yy(r.score) - 14}" fill="#fff" font-size="13" text-anchor="middle" font-weight="700">${r.score}</text><text x="${xx(i)}" y="212" fill="#999" font-size="11" text-anchor="middle">${esc(fmt(r.stop.date))}</text>`; }).join("")}</svg>`;

  const scLink = (r, p) => `../live/#a/${encodeURIComponent(r.stop.id)}/${p && p.row && p.row.sid ? encodeURIComponent(p.row.sid) : `n=${encodeURIComponent(r.raw)}=${r.score}`}`;
  const goal = !me.full ? `🎯 <b>Next goal:</b> ${N - me.cnt.length} more stop${N - me.cnt.length == 1 ? "" : "s"} and you'll have a full best-${N} total.`
    : `🎯 <b>Next goal:</b> your lowest counted score is <b>${low}</b>. Shoot <b>${low + 1} or better</b> at your next stop to raise your total. A <b>${pb.score + 1}</b> would be a new personal best.`;

  return head + `
    <div class="tiles"><div class="tile hi"><div class="k">Series rank</div><div class="v">#${rank}</div><div class="s">of ${L.length} in ${esc(divName(div))}</div></div>
      <div class="tile"><div class="k">Best ${N} total</div><div class="v">${me.total.toLocaleString()}</div><div class="s">${me.cnt.map(r => r.score).join(" + ")}</div></div>
      <div class="tile"><div class="k">Stops shot</div><div class="v">${my.length}</div><div class="s">${my.length >= N ? `${my.length - N ? `${my.length - N} more than needed` : "a full total"}` : `${N - my.length} to go for a full total`}</div></div>
      <div class="tile"><div class="k">Average</div><div class="v">${avg}</div><div class="s">per ${ROUND}-arrow round</div></div>
      <div class="tile"><div class="k">7s</div><div class="v">${Math.round(sevens / arrows * 100)}%</div><div class="s">${sevens} of ${arrows} arrows</div></div>
      <div class="tile"><div class="k">Personal best</div><div class="v">${pb.score}</div><div class="s">${esc(short(pb.stop.name))} · ${esc(fmt(pb.stop.date))}</div></div></div>
    <div class="goal">${goal}</div>
    <div class="g2"><div class="card"><h3>Score by stop</h3><div class="meta">Gold dots count toward your total; gray is dropped.</div>${chart}</div>
      <div><div class="card"><h3>Where your points come from</h3><div class="meta">${nA ? `All ${nA} arrows this season` : loading ? "Loading arrows…" : "Arrow details aren't available for these stops."}</div>
        ${nA ? `<div class="bar"><span style="width:${pc(ar[7])}%;background:#ffc72c">${pc(ar[7]) > 9 ? `7 · ${pc(ar[7])}%` : ""}</span><span style="width:${pc(ar[6])}%;background:#e8e8e8">${pc(ar[6]) > 9 ? `6 · ${pc(ar[6])}%` : ""}</span><span style="width:${pc(ar[5])}%;background:#7aa7ff">${pc(ar[5]) > 9 ? `5 · ${pc(ar[5])}%` : ""}</span><span style="width:${100 - pc(ar[7]) - pc(ar[6]) - pc(ar[5])}%;background:#ff7a7a"></span></div>
        <div class="legend"><span><i style="background:#ffc72c"></i>7s ${ar[7]}</span><span><i style="background:#e8e8e8"></i>6s ${ar[6]}</span><span><i style="background:#7aa7ff"></i>5s ${ar[5]}</span><span><i style="background:#ff7a7a"></i>4 or less ${ar.lo}</span></div>` : ""}</div>
      <div class="card"><h3>End by end</h3><div class="meta">${ev.length ? `Your average score for each end. ${endNote}` : loading ? "Loading ends…" : "End details aren't available for these stops."}</div>
        ${ev.length ? `<div class="ends">${endAvg.map((v, i) => `<div style="background:${col(v)}">${v ?? "–"}<small>E${i + 1}</small></div>`).join("")}</div>` : ""}</div></div></div>
    <div class="card"><h3>Every stop</h3><div class="tw"><table class="st"><thead><tr><th class="hm">Date</th><th>Stop</th><th class="r">Score</th><th class="r hm">7s</th><th class="r">Place</th><th></th><th class="hm"></th></tr></thead><tbody>
      ${per.map(({ r }, i) => { const p = per[i]; const c = counted.has(r.stop.id + "|" + r.div); const field = S.filter(x => x.stop.id == r.stop.id && x.div == r.div).sort((m, n) => n.score - m.score || n.x - m.x); const pl = field.findIndex(x => x.k == a.key) + 1;
        return `<tr><td class="hm">${esc(fmt(r.stop.date))}</td><td>${esc(short(r.stop.name))}${r.div != div ? ` <small class="meta">(${esc(divName(r.div))})</small>` : ""}</td><td class="n ${c ? "ct" : r.div == div ? "drop" : ""}">${r.score}</td><td class="n hm">${r.x}</td><td class="n">${ordinal(pl)} of ${field.length}</td>
          <td>${r.div != div ? "" : c ? `<span class="tag g">COUNTS</span>` : `<span class="tag">DROPPED</span>`}</td><td class="hm"><a class="sc" href="${scLink(r, p)}">Scorecard →</a></td></tr>`; }).join("")}</tbody></table></div></div>` + ringerCard;
}

function render() {
  const el = $("#me"); if (!el) return;
  if (mode == "loading") { el.innerHTML = `<p class="meta">Loading…</p>`; return; }
  if (mode == "error") { el.innerHTML = `<div class="card"><p class="bad">${esc(err)}</p></div>`; return; }
  if (!user) { el.innerHTML = signInView(); return; }
  const S = allScores();
  /* follow name merges and code joins: a linked name may now count under another spelling */
  const al = AL(); for (const x of mine) { x.orig = x.orig || x.key; x.key = canonKey(x.orig, al); }
  for (let i = mine.length - 1; i >= 0; i--) if (mine.findIndex(y => y.key == mine[i].key) < i) mine.splice(i, 1);
  const a = mine.find(x => x.key == pick || x.orig == pick) || mine[0];
  const top = `<div class="signed"><span>Signed in as ${esc(user.email)} · <button class="lnk" data-a="signout">Sign out</button></span><span>${esc(CFG.name || "Ringer Series")} season</span></div><h2>My Performance</h2>`;
  if (!mine.length) {
    el.innerHTML = top + `<div class="card"><p>We didn't find archers registered with <b>${esc(user.email)}</b>.</p><p class="meta">If you registered with a different email, sign out and sign in with that one. Or find your archer below and request access.</p></div>
      ${pending.length ? `<div class="card"><h3>Waiting for approval</h3>${pending.map(p => `<p>${esc(p.name)} <span class="tag">Requested</span></p>`).join("")}</div>` : ""}` + addView(S);
    return;
  }
  el.innerHTML = top + `<div class="who">${mine.map(x => { const pic = photoFor(PH, x.name); const d = S.find(r => r.k == x.key);
      return `<button class="${x.key == a.key ? "on" : ""}" data-a="pick" data-k="${esc(x.key)}"><span class="av">${pic ? `<img src="${esc(pic)}" alt="">` : esc(x.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase())}</span><span><b>${esc(x.name)}</b><small>${d ? esc(divName(d.div)) : "No series scores yet"}</small></span></button>`; }).join("")}
      ${pending.map(p => `<span class="pendchip">${esc(p.name)} · waiting for approval</span>`).join("")}
      <button class="add" data-a="addopen">＋ Add an archer</button></div>
    ${adding ? addView(S) : ""}` + archerView(a, S);
  /* load arrow details for this archer's stops */
  const need = S.filter(r => r.k == a.key).map(r => r.stop).filter(s => s.tid && s.provider == "eos2" && !detail[s.tid]);
  if (need.length) Promise.all([...new Set(need)].map(loadDetail)).then(render);
}

/* ---------- data ---------- */
async function loadMine() {
  mine = []; pending = [];
  if (!user) return;
  const email = String(user.email || "").toLowerCase(), seen = new Set();
  const add = L => { for (const x of L || []) { const k = x.key || keyOf(x.name); if (k && !seen.has(k)) { seen.add(k); mine.push({ key: k, name: x.name }); } } };
  try { const s = await fs.getDoc(fs.doc(db, "archerEmails", email)); if (s.exists()) add(s.data().archers); } catch {}
  try { const s = await fs.getDoc(fs.doc(db, "meApproved", user.uid)); if (s.exists()) add(s.data().archers); } catch {}
  try { const s = await fs.getDocs(fs.query(fs.collection(db, "meRequests"), fs.where("uid", "==", user.uid))); pending = s.docs.map(d => d.data()).filter(p => p.uid == user.uid && p.status == "new" && !seen.has(p.key)); } catch {}
  if (!mine.some(x => x.key == pick)) pick = mine[0] ? mine[0].key : "";
}

async function start() {
  if (!FC.apiKey || /PASTE/.test(FC.apiKey)) { mode = "error"; err = "My Performance needs the live database."; render(); return; }
  try {
    const app = await import(SDK + "firebase-app.js"); fs = await import(SDK + "firebase-firestore.js"); fa = await import(SDK + "firebase-auth.js");
    const a = app.initializeApp(FC); db = fs.getFirestore(a); auth = fa.getAuth(a);
    const [st, rs] = await Promise.all([fs.getDocs(fs.collection(db, "series", SID, "stops")), fs.getDocs(fs.collection(db, "series", SID, "results"))]);
    stops = st.docs.map(d => ({ id: d.id, ...d.data() })); results = {}; rs.docs.forEach(d => results[d.id] = d.data());
    watchPhotos(fs, db, m => { PH = m; if (mode == "ready") render(); });
    loadAll().then(all => { hist = archerIndex(all); if (mode == "ready") render(); }).catch(() => {});
    fa.onAuthStateChanged(auth, async u => { user = u && u.email ? u : null; mode = "loading"; render(); await loadMine(); mode = "ready"; render(); });
  } catch (e) { mode = "error"; err = "Couldn't load My Performance. Check your connection and refresh."; render(); }
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-a]"); if (!b || !b.closest("#me")) return;
  const a = b.dataset.a;
  if (a == "google") { err = ""; const gp = new fa.GoogleAuthProvider(); gp.setCustomParameters({ prompt: "select_account" }); try { await fa.signInWithPopup(auth, gp); } catch (x) { err = x && x.code == "auth/popup-closed-by-user" ? "" : "Couldn't sign in. Try again."; render(); } return; }
  if (a == "signout") { await fa.signOut(auth); return; }
  if (a == "pick") { pick = b.dataset.k; adding = false; phMsg = ""; phArm = ""; render(); scrollTo(0, 0); return; }
  if (a == "phrm") {
    const n = b.dataset.n; if (phArm != n) { phArm = n; render(); return; }
    phArm = ""; phBusy = true; render();
    try { await fs.deleteDoc(fs.doc(db, PHOTO_COLL, nameKey(n))); phMsg = "Photo removed."; } catch (x) { phMsg = x && x.code == "permission-denied" ? "You can only change photos for your own archers." : "Couldn't remove the photo."; }
    phBusy = false; render(); return;
  }
  if (a == "addopen") { adding = true; reqMsg = ""; render(); const i = $("#meq"); if (i) i.focus(); return; }
  if (a == "addclose") { adding = false; render(); return; }
  if (a == "rel") { reqRel = b.dataset.v; reqMsg = ""; render(); return; }
  if (a == "req" && !busy) {
    if (!RELS.includes(reqRel)) { reqMsg = "Choose Parent/Guardian or Friend first."; render(); return; }
    if (reqNote.trim().length < 3) { reqMsg = "Tell the commissioner how you are connected to this archer."; render(); const n = $("#menote"); if (n) n.focus(); return; }
    busy = true; reqMsg = ""; render();
    try {
      await fs.addDoc(fs.collection(db, "meRequests"), { uid: user.uid, email: String(user.email).toLowerCase(), name: b.dataset.n, key: b.dataset.k, note: (reqRel + " · " + reqNote.trim()).slice(0, 200), status: "new", at: fs.serverTimestamp() });
      pending.push({ key: b.dataset.k, name: b.dataset.n }); reqMsg = `Request sent for ${b.dataset.n}. You'll see them here once a commissioner approves it.`;
    } catch (x) { reqMsg = x && x.code == "permission-denied" ? "The request couldn't be sent. Please try again later." : "Couldn't send the request."; }
    busy = false; render();
  }
});
document.addEventListener("change", async e => {
  if (e.target.id == "mepub") {   /* a parent shows or hides their youth archer's photo on the public site */
    const n = e.target.dataset.n, k = nameKey(n), on = e.target.checked; if (!PH[k] || phBusy) return;
    phBusy = true; phMsg = ""; render();
    try { await fs.setDoc(fs.doc(db, PHOTO_COLL, k), { name: n, img: PH[k], at: fs.serverTimestamp(), by: String(user.email || "").toLowerCase(), public: on }); phMsg = on ? "Photo saved: it now shows on the public site." : "Photo saved: it now shows only to you."; }
    catch (x) { phMsg = x && x.code == "permission-denied" ? "Couldn't change that: you can only change photos for your own archers." : "Couldn't save that change."; }
    phBusy = false; render(); return;
  }
  if (e.target.id != "mephotofile") return;
  const f = e.target.files && e.target.files[0], n = e.target.dataset.n; e.target.value = ""; if (!f || !n || phBusy) return;
  phBusy = true; phMsg = ""; render();
  try {
    const im = await loadImage(f), img = renderCrop(im, await autoCrop(im));   /* square, centered on the face */
    await fs.setDoc(fs.doc(db, PHOTO_COLL, nameKey(n)), { name: n, img, at: fs.serverTimestamp(), by: String(user.email || "").toLowerCase(), public: !!PH["pub:" + nameKey(n)] });
    phMsg = "Photo saved.";
  } catch (x) { phMsg = x && x.code == "permission-denied" ? "Couldn't save: you can only add photos for archers linked to your account." : (x && x.message) || "Couldn't save the photo."; }
  phBusy = false; render();
});
document.addEventListener("input", e => {
  if (e.target.id == "meq") { q = e.target.value; clearTimeout(render.t); render.t = setTimeout(() => { render(); const i = $("#meq"); if (i) { i.focus(); i.setSelectionRange(q.length, q.length); } }, 200); }
  if (e.target.id == "menote") reqNote = e.target.value;
});
start();

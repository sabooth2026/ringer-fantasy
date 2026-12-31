/* =====================================================================
   The Ringer Series: public page (texasringer.live/series/)
   Calendar of stops, a leaderboard per division (best 3 scores count),
   archer pages and each stop's results. Reads what the Commissioner's
   Ringer Series tab saves. Its only write is a host request (#host).
   Pages: #board/BB · #calendar · #host · #stop/<id> · #archer/<division>/<name key>
   ===================================================================== */
import { SERIES, DIVISIONS, ADULT_DIVS, YOUTH_DIVS, divisionCSS, baseDiv, sortDivs, stopDivs } from "./events.js";
import { monthHtml, startMonth, shiftMonth, thisMonth } from "./calendar.js";
import { ALIAS_DOC, withCodes, canonKey, nameKey, resolveName, bestPerArcher, paceRank, PACE_MIN, tryLabel } from "./series-core.js";
import { fetchEvent as eos2Event, liveTournaments } from "./scoring/eos2.js";
import { lineTimes, signupHtml, shootDays, daysLabel } from "./event-info.js";
import { hostCta, hostRequestView, initHostRequest, HOST_REQ_CSS } from "./host-request.js";
import { watchPhotos, photoFor, youthPhotoFor } from "./photos.js";
import { watchTargets, targetsBox, hasTargets, initTargetOrder, TARGETS_CSS } from "./targets.js";
import { watchRules, rulesHtml, RULES_CSS, DEFAULT_RULES } from "./rules.js";
import { watchMail } from "./mail.js";
import { watchClubs, clubFor, clubHtml, CLUB_CSS, stateFor, flagHtml } from "./clubs.js";

/* A stop's registration link, only if it is a real web address */
const regLink = s => { try { const u = new URL(String(s.regUrl || "")); return /^https?:$/.test(u.protocol) ? u.href : ""; } catch { return ""; } };
const canRegister = s => !!regLink(s) && (s.status || "upcoming") == "upcoming";


const SID = Object.keys(SERIES)[0];
const CFG = SERIES[SID];
const N = CFG.countBest;
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const STATUS = { upcoming: "Upcoming", live: "Live now", final: "Final" };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* Loose name key so "Jon Starks" and "jon  starks jr." land on the same archer */
const AL = () => withCodes(results, results[ALIAS_DOC]);   /* name merges + automatic joins by Eyes on Score code */
const key = n => resolveName(n, AL()).k;
const shown = n => resolveName(n, AL()).name;
/* Archer clubs: saved ones (first club, or the commissioner's), else what Eyes on Score has now */
let CL = {}; const LIVEC = {};
const LIVES = {};
const noteClub = (n, c, st) => { if (c) LIVEC[nameKey(n)] = c; if (st) LIVES[nameKey(n)] = st; };
const clubOf = n => clubFor(CL, n, AL(), LIVEC);
const flagOf = (n, big) => flagHtml(stateFor(CL, n, AL(), LIVES), big);

let stops = [], results = {}, loaded = false, failed = "";
/* Live stops on the new Eyes on Score server are read straight from Eyes on Score (unofficial until the stop is Final) */
const liveRes = {};
/* A stop is live when the commissioner set it Live, or Eyes on Score is scoring it */
let eosLive = new Set();
const liveNow = s => s.status == "live" || (s.status != "final" && s.provider == "eos2" && s.tid && eosLive.has(String(s.tid)));
/* Sign-up counts for upcoming stops, from Eyes on Score */
const sgn = {};
function signups(s, detailed) {
  if (s.status != "upcoming" || liveNow(s) || s.provider != "eos2" || !s.tid) return "";
  if (!(s.tid in sgn)) { sgn[s.tid] = null; lineTimes(s.tid).then(L => { sgn[s.tid] = L || []; if (loaded) render(); }); }
  return signupHtml(sgn[s.tid], detailed);
}
/* The days a stop actually shoots, from its Eyes on Score shooting times (read once per visit) */
function daysOf(s) {
  if (s.provider == "eos2" && s.tid && !(s.tid in sgn)) { sgn[s.tid] = null; lineTimes(s.tid).then(L => { sgn[s.tid] = L || []; if (loaded) render(); }); }
  return shootDays(s.provider == "eos2" && s.tid ? sgn[s.tid] : null, s.date);
}
/* How many archers are in each division at a stop: from the saved or live results, or for an upcoming stop
   from its Eyes on Score scoreboard (registered archers are listed there before they shoot). Read once per visit. */
const regs = {};
function divCounts(s) {
  const r = resOf(s);
  if (r) { const D = divsOf(r), o = {}; for (const [c, rows] of Object.entries(D)) if (stopDivs(s).includes(baseDiv(c))) o[c] = (rows || []).filter(x => x && x[0]).length; return { o, done: s.status == "final" }; }
  if (s.provider != "eos2" || !s.tid) return null;
  if (!(s.tid in regs)) {
    regs[s.tid] = null;
    let c = null; try { c = JSON.parse(sessionStorage.getItem("rfRegs:" + s.tid) || "null"); } catch {}
    if (c && Date.now() - c.at < 10 * 60e3) regs[s.tid] = c.o;
    else eos2Event({ tournamentId: s.tid, allowed: stopDivs(s), genders: !!CFG.genders }).then(ev => {
      const o = {}; for (const dv of ev.divisions) { o[dv.code] = (o[dv.code] || 0) + dv.qualification.length; dv.qualification.forEach(r => noteClub(r.name, r.club, r.state)); }
      regs[s.tid] = o; try { sessionStorage.setItem("rfRegs:" + s.tid, JSON.stringify({ at: Date.now(), o })); } catch {}
      if (loaded) render();
    }).catch(() => { regs[s.tid] = {}; });
  }
  return regs[s.tid] ? { o: regs[s.tid], done: false } : null;
}
function countsHtml(s) {
  const c = divCounts(s); if (!c) return "";
  const codes = sortDivs(Object.keys(c.o).filter(k => c.o[k] > 0), stopDivs(s));
  if (!codes.length) return c.done ? "" : `<div class="dvc meta">No one registered yet.</div>`;
  const tot = codes.reduce((t, k) => t + c.o[k], 0);
  return `<div class="dvc"><span class="dvl">${c.done ? "Archers" : "Registered"} · ${tot}:</span> ${codes.map(k => `<span>${esc(DIVISIONS[k]?.short || k)} <b>${c.o[k]}</b></span>`).join("")}</div>`;
}
const resOf = s => (liveNow(s) && s.provider == "eos2" && liveRes[s.id]) || results[s.id];
async function refreshLive() {
  const dd = s => dparts(s.date) ? (dparts(s.date) - new Date(new Date().toDateString())) / 864e5 : 99;
  /* the next 8 linked stops, however far off: a stop can go live on Eyes on Score before its listed date */
  const near = stops.filter(s => s.provider == "eos2" && s.tid && s.status != "final" && dd(s) >= -3).sort((a, b) => dd(a) - dd(b)).slice(0, 8).map(s => s.tid);
  const was = [...eosLive].join(); try { eosLive = await liveTournaments(near); } catch {}
  const L = stops.filter(s => liveNow(s) && s.provider == "eos2" && s.tid);
  if ([...eosLive].join() != was && loaded) render();
  await Promise.all(L.map(async s => {
    try {
      const ev = await eos2Event({ tournamentId: s.tid, allowed: stopDivs(s), genders: !!CFG.genders }), divs = {};
      for (const dv of ev.divisions) dv.qualification.forEach(r => noteClub(r.name, r.club, r.state));
      for (const dv of ev.divisions) divs[dv.code] = (divs[dv.code] || []).concat(dv.qualification.map(r => [r.name, r.run, r.x, r.six, r.shot, r.of, r.time || "", r.slot ?? 0]));
      liveRes[s.id] = { at: Date.now(), divs, live: true };
    } catch {}
  }));
  if (L.length && loaded) render();
  clearTimeout(refreshLive.t); refreshLive.t = setTimeout(() => document.visibilityState == "hidden" ? (refreshLive.t = setTimeout(refreshLive, 60e3)) : refreshLive(), 3 * 60e3);   /* slow, and never while the tab is hidden */
}

try { const st = document.createElement("style"); st.textContent = divisionCSS() + HOST_REQ_CSS + TARGETS_CSS + RULES_CSS + CLUB_CSS + `
.stoph{font-family:Forum,Georgia,serif;font-weight:400;font-size:26px;margin:18px 0 8px}.stops.done .stop{opacity:.82}.dvc{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px;font-size:14px;color:#cfcfcf}.dvc b{color:#fff}.dvc .dvl{color:#9a9aa2}`; document.head.appendChild(st); } catch {}
let FB = null, PH = {}, TG = null, MAIL = "", RULES = DEFAULT_RULES.series;   /* TG: who to order the official targets from */
/* An archer's photo (uploaded on the Commissioner page); never in youth divisions */
const picOf = (div, name) => YOUTH_DIVS.includes(baseDiv(div)) ? youthPhotoFor(PH, name) : photoFor(PH, name);
const avatar = (src, cls) => src ? `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "";   /* { fs, db } once Firebase loads: used to send host requests */

/* ---------- data ---------- */
async function start() {
  const C = window.RINGER_CONFIG || {}, fc = C.firebaseConfig || {};
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) { /* local preview: use what the Commissioner tab saved on this device */
    try { const L = JSON.parse(localStorage.getItem("rfSeriesLocal") || "{}"); stops = L.stops || []; results = L.results || {}; } catch {}
    loaded = true; render(); refreshLive(); return;
  }
  try {
    const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
    const db = fs.getFirestore(app.initializeApp(fc));
    FB = { fs, db };
    watchPhotos(fs, db, m => { PH = m; if (loaded) render(); });
    watchTargets(fs, db, SID, t => { TG = t; if (loaded) render(); });
    watchMail(fs, db, SID, u => { MAIL = u; if (loaded) render(); });
    watchClubs(fs, db, m => { CL = m; if (loaded) render(); });
    watchRules(fs, db, "series", t => { RULES = t; if (loaded && route().v == "rules") render(); });
    let a = false, b = false; const ready = () => { if (a && b && !loaded) { loaded = true; render(); refreshLive(); } };
    fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => { stops = s.docs.map(d => ({ id: d.id, ...d.data() })); a = true; ready(); if (loaded) render(); },
      e => { failed = e && e.code; loaded = true; render(); });
    fs.onSnapshot(fs.collection(db, "series", SID, "results"), s => { results = {}; s.docs.forEach(d => results[d.id] = d.data()); b = true; ready(); if (loaded) render(); },
      () => { b = true; ready(); });
  } catch (e) { failed = "load"; loaded = true; render(); }
}

const visible = () => stops.filter(s => s.name && s.date);
const byDate = L => L.slice().sort((x, y) => String(x.date).localeCompare(String(y.date)) || String(x.name).localeCompare(String(y.name)));
const divsOf = r => { try { return typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {}; } catch { return {}; } };
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmt = (d, o) => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", o) : "Date TBD"; };
const place = s => [s.city, s.state].filter(Boolean).join(", ");
/* The stop's street address, linked to Google Maps directions */
const addrHtml = s => { const a = String(s && s.address || "").trim(); return a ? `<p class="addr" style="margin:6px 0 0;font-size:15px;line-height:1.4">📍 <a style="color:#fff" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(a)}" target="_blank" rel="noopener">${esc(a)}</a> <span class="meta">· Directions</span></p>` : ""; };


/* Every finished round from every stop that has scores (Live stops count as provisional) */
const ROUND = CFG.round && CFG.round.total ? CFG.round.total : 0;   /* 60 arrows */
function allScores() {
  const out = [];
  for (const s of visible()) {
    if (s.status == "upcoming" && !liveNow(s)) continue;
    const r = resOf(s); if (!r) continue;
    const best = {};   /* one score per stop: if an archer shot this stop more than once, keep their best */
    for (const [div, rows] of Object.entries(divsOf(r))) {
      if (!stopDivs(s).includes(baseDiv(div))) continue;   /* BBM / BBW count when the stop runs Barebow */
      for (const [name, score, x, six, shot, of] of rows) {
        if (!name || !(of > 0) || shot < of) continue;   /* only completed rounds count */
        if (ROUND && of != ROUND) continue;              /* only the series round (12 ends of 5 arrows) */
        const e = { div, name: shown(name), k: key(name), score: +score || 0, x: +x || 0, six: +six || 0, stop: s, live: liveNow(s) };
        const id = div + "|" + e.k, b = best[id];
        if (!b || e.score > b.score || (e.score == b.score && e.x > b.x)) best[id] = e;
      }
    }
    out.push(...Object.values(best));
  }
  return out;
}

/* Leaderboard for one division: best N scores, ties by 7s in those scores, then the next-best score */
function board(div) {
  const A = {};
  for (const r of allScores()) { if (r.div != div) continue; (A[r.k] = A[r.k] || { k: r.k, name: r.name, all: [] }).all.push(r); }
  const L = Object.values(A).map(a => {
    a.all.sort((p, q) => q.score - p.score || q.x - p.x || String(p.stop.date).localeCompare(String(q.stop.date)));
    a.cnt = a.all.slice(0, N); a.drop = a.all.slice(N);
    a.total = a.cnt.reduce((t, r) => t + r.score, 0); a.xs = a.cnt.reduce((t, r) => t + r.x, 0);
    a.next = a.all[N] ? a.all[N].score : -1; a.full = a.cnt.length >= N; a.live = a.all.some(r => r.live);
    a.name = a.all[0].name; return a;
  });
  const cmp = (p, q) => q.total - p.total || q.xs - p.xs || q.next - p.next || p.name.localeCompare(q.name);
  const full = L.filter(a => a.full).sort(cmp), part = L.filter(a => !a.full).sort((p, q) => q.cnt.length - p.cnt.length || cmp(p, q));
  const same = (p, q) => p.total == q.total && p.xs == q.xs && p.next == q.next && p.cnt.length == q.cnt.length;
  const rank = xs => xs.forEach((a, i) => { a.rk = i && same(xs[i - 1], a) ? xs[i - 1].rk : i + 1; });
  rank(full); rank(part);
  return { full, part };
}

/* ---------- views ---------- */
const route = () => { const h = decodeURIComponent(location.hash.slice(1)); const p = h.split("/"); return { v: p[0] || "board", a: p[1], b: p[2] }; };
const tag = c => `<span class="tag t-${c}">${esc(DIVISIONS[c]?.short || c)}</span>`;
/* A score links to that round's scorecard (every arrow) on the live page */
const cardUrl = (stop, name, score) => `../live/#a/${encodeURIComponent(stop.id)}/n=${encodeURIComponent(name)}=${+score || 0}`;
const chip = r => `<a class="chip ${r.c ? "c" : "x"}" href="${cardUrl(r.stop, r.name, r.score)}" title="${esc(r.stop.name)}: see the scorecard">${r.score}${r.live ? "*" : ""}</a>`;

function nav(v) {
  const L = [["board", "Leaderboards"], ["calendar", "Register Here!"], ["targets", "Order Ringer Targets"], ["rules", "Rules"], ["host", "Host a stop"]];
  $("#nav").innerHTML = L.map(([h, l]) => `<a href="#${h}" class="${v == h || (h == "board" && v == "archer") || (h == "calendar" && v == "stop") ? "on" : ""}">${l}</a>`).join("")
;
}

let lastDiv = (() => { try { return localStorage.getItem("rfSeriesDiv") || "" } catch { return "" } })();
function boardView(div) {
  /* Divisions to offer: the mixed one, or Men's and Women's where stops split it (whichever has scores) */
  const seen = new Set(visible().flatMap(s => Object.keys(divsOf(resOf(s) || {}))));
  const shown = list => list.filter(c => CFG.divisions.includes(c)).flatMap(c => { const g = [c + "M", c + "W"].filter(x => seen.has(x)); return g.length ? [...(seen.has(c) ? [c] : []), ...g] : [c]; });
  const offer = [...shown(ADULT_DIVS), ...shown(YOUTH_DIVS)];
  if (!offer.includes(div)) div = offer.includes(lastDiv) ? lastDiv : offer[0];
  lastDiv = div; try { localStorage.setItem("rfSeriesDiv", div) } catch {}
  const S = visible(), done = S.filter(s => s.status == "final").length, next = byDate(S.filter(s => s.status != "final" && dparts(s.date) >= new Date(new Date().toDateString())))[0];
  const B = board(div), anyLive = [...B.full, ...B.part].some(a => a.live);
  const pick = (title, list) => `<span class="grp">${title}</span>` + list.map(c => `<button data-div="${c}" class="${c == div ? "on" : ""}" style="--c:${DIVISIONS[c].color}">${esc(DIVISIONS[c].short)}</button>`).join("");
  const row = a => {
    a.cnt.forEach(r => r.c = 1); a.drop.forEach(r => r.c = 0);
    const empties = Array.from({ length: Math.max(0, N - a.cnt.length) }, () => `<span class="chip e">–</span>`).join("");
    return `<tr><td class="rk">${a.rk}</td><td class="nm"><a href="#archer/${div}/${a.k}">${avatar(picOf(div, a.name), "sav")}${esc(a.name)}${flagOf(a.name)}</a>${clubHtml(clubOf(a.name), true)}</td>
      <td><div class="chips">${a.cnt.map(chip).join("")}${empties}${a.drop.map(chip).join("")}</div></td>
      <td class="n hidem">${a.xs}</td><td class="n tot">${a.total}</td></tr>`;
  };
  const table = L => `<table><thead><tr><th>#</th><th>Archer</th><th>Scores (best ${N} count)</th><th class="n hidem">7s</th><th class="n">Total</th></tr></thead><tbody>${L.map(row).join("")}</tbody></table>`;
  return `<div class="hero"><div><span class="meta">Stops</span><b>${S.length}</b></div><div><span class="meta">Finished</span><b>${done}</b></div>
      <div><span class="meta">Next stop</span><b>${next ? esc(fmt(next.date, { month: "short", day: "numeric" })) : "TBA"}</b>${next ? `<span class="meta">${esc(next.name)}${place(next) ? " · " + esc(place(next)) : ""}</span>` : ""}</div>
      <div><span class="meta">Format</span><b>Best ${N}</b><span class="meta">scores count · ${ROUND || 60} arrows</span></div></div>
    <h2>${esc(DIVISIONS[div].name)}</h2>
    <div class="divpick">${pick("ADULT", shown(ADULT_DIVS))}${pick("YOUTH", shown(YOUTH_DIVS))}</div>
    ${!B.full.length && !B.part.length ? `<p class="empty">No scores in ${esc(DIVISIONS[div].name)} yet. Scores appear here as stops finish.</p>`
      : (B.full.length ? table(B.full) : "")
        + (B.part.length ? `<div class="part">${B.full.length ? `<h3>Working toward ${N} scores</h3><p class="meta">These archers have fewer than ${N} scores so far. Each new round adds to their total until they have ${N}.</p>` : `<p class="meta">Nobody has ${N} scores yet, so this ranks everyone by their scores so far.</p>`}${table(B.part)}</div>` : "")}
    <p class="meta" style="margin-top:14px">Every stop is 12 ends of 5 arrows. One score per stop: if you shoot the same stop more than once, only your best score there is used. Gold scores count toward the total; crossed-out scores are dropped.${anyLive ? " * from a stop that's still live, so it may change." : ""} Ties go to the most 7s in the counted scores, then the next-best score. Youth archers' scores count in the age class they shot in.</p>`;
}

let calMonth = null;
function calendarView() {
  const L = byDate(visible());
  if (!L.length) return `<h2>Calendar</h2><p class="empty">Stops will be listed here as hosts sign up.</p>`;
  const I = L.map(s => { const D = daysOf(s); return { name: s.name, date: D[0] || s.date, end: D[D.length - 1] || s.date, days: D, href: liveNow(s) || s.status == "upcoming" || !resOf(s) ? "../live/#stop/" + s.id : "#stop/" + s.id, kind: "series",
    status: s.status || "upcoming", live: liveNow(s), sub: [s.club, place(s)].filter(Boolean).join(" · "), reg: canRegister(s) ? regLink(s) : "" }; });
  const month = monthHtml(I, calMonth || (calMonth = startMonth(I)));
  const item = s => {
    const r = resOf(s), n = r ? Object.values(divsOf(r)).reduce((t, x) => t + x.length, 0) : 0;
    const D = daysOf(s), d0 = D[0] || s.date, two = D.length > 1;
    return `<li class="stop"><div class="dt"><span>${esc(fmt(d0, { month: "short" }).toUpperCase())}</span><b${two ? ' style="font-size:22px"' : ""}>${esc(D.length > 2 ? fmt(d0, { day: "numeric" }) + "–" + fmt(D[D.length - 1], { day: "numeric" }) : D.map(d => fmt(d, { day: "numeric" })).join(" & ") || fmt(s.date, { day: "numeric" }))}</b><span>${esc((D.length > 2 ? [D[0], D[D.length - 1]] : D.length ? D : [s.date]).map(d => fmt(d, { weekday: "short" }).toUpperCase()).join(D.length > 2 ? "–" : " & "))}</span></div>
      <div><h3>${esc(s.name)}</h3><div class="meta">${[s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div>${addrHtml(s)}${countsHtml(s)}</div>
      <span class="st ${esc(s.status || "upcoming")}">${esc(STATUS[s.status] || "Upcoming")}</span>
      <div class="act">${liveNow(s) ? `<a class="btn" href="../live/#stop/${esc(s.id)}" style="border-color:#e70000">🔴 Watch live</a>` : ""}${s.status != "upcoming" && r ? `<a class="btn" href="#stop/${esc(s.id)}">Results · ${n} archer${n == 1 ? "" : "s"}</a>` : ""}
        ${signups(s, true) ? `<div class="sgnrow">${signups(s, true)}</div>` : ""}${s.status == "upcoming" && !liveNow(s) && s.provider == "eos2" && s.tid ? `<a class="btn" href="../live/#stop/${esc(s.id)}">👥 Who's signed up</a> ` : ""}${liveNow(s) ? "" : canRegister(s) ? `<a class="btn reg" href="${esc(regLink(s))}" target="_blank" rel="noopener">📝 Register</a>` : s.status == "upcoming" ? `<span class="btn dis">Registration opens soon</span>` : ""}</div></li>`;
  };
  const done = s => s.status == "final" && !liveNow(s);
  const open = L.filter(s => !done(s)).sort((a, b) => (liveNow(b) ? 1 : 0) - (liveNow(a) ? 1 : 0)), past = L.filter(done).slice().reverse();   /* a stop shooting now goes first */
  return `<h2>Register for a stop</h2><p class="meta" style="margin-top:-6px">Every stop shoots the same round: 12 ends of 5 arrows (60 arrows), with adult and youth divisions on the same day. Shoot as many stops as you like: your best 3 scores make your total. If you shoot the same stop more than once, only your best score there counts.</p>
    ${open.length ? `<ul class="stops">${open.map(item).join("")}</ul>` : `<p class="meta">No open stops right now. New stops show up here as hosts sign up.</p>`}
    <h2 style="margin-top:30px">Calendar</h2>${month}
    ${past.length ? `<h3 class="stoph" style="margin-top:26px">Completed stops <span class="meta" style="font-size:15px">· ${past.length}</span></h3><ul class="stops done">${past.map(item).join("")}</ul>` : ""}`;
}

function stopView(id) {
  const s = visible().find(x => x.id == id);
  if (!s) return `<a class="back" href="#calendar">← Calendar</a><p class="empty">That stop isn't listed.</p>`;
  const D = divsOf(resOf(s) || {});
  const sec = c => {
    const rows = bestPerArcher((D[c] || []).filter(r => r[0]).map(([name, score, x, six, shot, of, time, slot]) => ({ name, score: +score || 0, x: +x || 0, six: +six || 0, done: of > 0 && shot >= of, shot, of, time: time || "", slot: +slot || 0 })),
        { key: r => key(r.name), done: r => r.done, score: r => r.score, x: r => r.x, shot: r => r.shot, slot: r => r.slot }, { open: true });   /* one score per stop */
    if (!rows.length) return "";
    paceRank(rows, { score: r => r.score, x: r => r.x, shot: r => r.shot, of: r => r.of, name: r => r.name })   /* finished by score, shooters by pace */
      .forEach((r, i) => rows[i] = r);
    return `<h3 style="font-size:28px;margin:22px 0 6px">${tag(c)} ${esc(DIVISIONS[c].name)}</h3><table><thead><tr><th>#</th><th>Archer</th><th class="n hidem">6s</th><th class="n">7s</th><th class="n">Score</th></tr></thead><tbody>
      ${rows.map(r => `<tr${r.shooting ? ' class="shoot"' : ""}><td class="rk">${r.rk ?? ""}</td><td class="nm"><a href="#archer/${c}/${key(r.name)}">${esc(r.name)}</a>${flagOf(r.name)}${clubHtml(clubOf(r.name))}${r.again ? ` <span class="again">${tryLabel(r.try || 2)}</span>` : ""}${r.done ? "" : ` <span class="meta">(${r.shot ? `${r.shot}/${r.of} arrows` : "not started"})</span>`}${r.time ? `<div class="tm">${esc(r.time)}</div>` : ""}</td><td class="n hidem">${r.six}</td><td class="n">${r.x}</td><td class="n tot"><a class="sclink" href="${cardUrl(s, r.name, r.score)}" title="See the scorecard">${r.score}</a>${r.paced ? `<small class="pc">pace ${r.pace}</small>` : ""}</td></tr>`).join("")}</tbody></table>
      ${rows.some(r => r.shooting) ? `<p class="meta pkey"><i></i>Green rows are still shooting, placed where their pace (average so far over 60 arrows) would finish. Pace counts after ${PACE_MIN} arrows.</p>` : ""}`;
  };
  const here = Object.keys(D).filter(c => stopDivs(s).includes(baseDiv(c)));
  const body = (here.length ? sortDivs(here, stopDivs(s)) : stopDivs(s)).map(sec).join("");
  return `<a class="back" href="#calendar">← Calendar</a><h2>${esc(s.name)}</h2>
    <p class="meta" style="margin-top:-6px">${esc(daysLabel(daysOf(s), { weekday: "long", month: "long", day: "numeric" }, fmt) + ", " + fmt(daysOf(s).slice(-1)[0] || s.date, { year: "numeric" }))} · ${[s.club, place(s)].filter(Boolean).map(esc).join(" · ")} · <span class="st ${esc(s.status)}" style="padding:2px 9px">${esc(STATUS[s.status] || "")}</span></p>${addrHtml(s)}
    ${signups(s, true)}<p>${canRegister(s) ? `<a class="btn reg" href="${esc(regLink(s))}" target="_blank" rel="noopener">📝 Register for this stop</a> ` : ""}<a class="btn" href="#tv/${esc(s.id)}">📺 Live scoring TV</a></p>
    ${liveNow(s) ? `<div class="note">This stop is still live. Scores update as rounds are finished, and only finished rounds count toward the series.</div>` : ""}
    ${body || `<p class="empty">No scores for this stop yet.</p>`}`;
}

function archerView(div, k) {
  if (!DIVISIONS[div]) return boardView("");
  const B = board(div), all = [...B.full, ...B.part], a = all.find(x => x.k == k);
  if (!a) return `<a class="back" href="#board/${div}">← ${esc(DIVISIONS[div].name)} leaderboard</a><p class="empty">No finished rounds for this archer in ${esc(DIVISIONS[div].name)} yet.</p>`;
  a.cnt.forEach(r => r.c = 1); a.drop.forEach(r => r.c = 0);
  const other = CFG.divisions.filter(d => { if (d == div) return false; const o = board(d); return [...o.full, ...o.part].some(x => x.k == k); });
  const low = a.full ? a.cnt[N - 1].score : null;
  const goal = a.full ? `Beat <b>${low}</b> at a stop to raise the total` : `Every finished round adds to the total until there are ${N}`;
  const rows = a.all.slice().sort((p, q) => String(p.stop.date).localeCompare(String(q.stop.date)));
  return `<a class="back" href="#board/${div}">← ${esc(DIVISIONS[div].name)} leaderboard</a>
    <div class="sapn">${avatar(picOf(div, a.name), "sapic")}<div><h2>${esc(a.name)}${flagOf(a.name, true)}</h2>${clubOf(a.name) ? `<span class="clubh">${esc(clubOf(a.name))}</span>` : ""}</div></div><div>${tag(div)}${other.map(d => ` <a href="#archer/${d}/${k}" style="text-decoration:none">${tag(d)}</a>`).join("")}</div>
    <div class="ap"><div><span class="meta">Rank</span><b>${a.full ? "#" + a.rk : "–"}</b><span class="meta">${a.full ? "of " + B.full.length + " with " + N + " scores" : a.cnt.length + " of " + N + " scores"}</span></div>
      <div><span class="meta">Series total</span><b>${a.total}</b><span class="meta">best ${Math.min(N, a.cnt.length)}</span></div>
      <div><span class="meta">7s in counted scores</span><b>${a.xs}</b></div>
      <div><span class="meta">Next</span><span style="display:block;margin-top:6px">${goal}</span></div></div>
    <table><thead><tr><th>Date</th><th>Stop</th><th class="n hidem">6s</th><th class="n">7s</th><th class="n">Score</th><th></th></tr></thead><tbody>
    ${rows.map(r => `<tr class="${r.c ? "cnt" : ""}"><td>${esc(fmt(r.stop.date, { month: "short", day: "numeric" }))}</td><td><a href="#stop/${esc(r.stop.id)}" style="text-decoration:none">${esc(r.stop.name)}</a><div class="meta">${esc(place(r.stop))}</div></td>
      <td class="n hidem">${r.six}</td><td class="n">${r.x}</td><td class="n tot"><a class="sclink" href="${cardUrl(r.stop, r.name, r.score)}" title="See the scorecard">${r.score}${r.live ? "*" : ""}</a></td><td>${r.c ? `<span class="chip c">counts</span>` : `<span class="chip x">dropped</span>`}</td></tr>`).join("")}</tbody></table>
    ${other.length ? `<p class="meta" style="margin-top:14px">Also has scores in ${other.map(d => esc(DIVISIONS[d].name)).join(", ")}. Each division has its own total.</p>` : ""}`;
}


/* ---------- Big board: #tv/<stopId> ----------
   A TV screen for the host's range. Shows every division's running scores for one stop, six
   divisions at a time, rotating every 15 seconds. Updates by itself as scores are pulled. */
const TV_PER = 6, TV_ROWS = 7, TV_SECS = 15;
let tvPage = 0, tvTimer = null;
function tvView(id) {
  const s = visible().find(x => x.id == id);
  if (!s) return `<div class="tvmsg">That stop isn't listed. <a href="#calendar">Back to the calendar</a></div>`;
  const D = divsOf(resOf(s) || {});
  const panels = sortDivs(Object.keys(D).filter(c => stopDivs(s).includes(baseDiv(c))), stopDivs(s)).filter(c => (D[c] || []).some(r => r[0])).map(c => {
    const rows = bestPerArcher(D[c].filter(r => r[0]).map(([name, score, x, six, shot, of, time, slot]) => ({ name, sc: +score || 0, x: +x || 0, shot: +shot || 0, of: +of || 0, slot: +slot || 0 })),
        { key: r => key(r.name), done: r => r.of && r.shot >= r.of, score: r => r.sc, x: r => r.x, shot: r => r.shot, slot: r => r.slot }, { open: true });   /* one score per stop */
    paceRank(rows, { score: r => r.sc, x: r => r.x, shot: r => r.shot, of: r => r.of, name: r => r.name }).forEach((r, i) => rows[i] = r);   /* finished by score, shooters by pace */
    const done = rows.filter(r => r.of && r.shot >= r.of).length;
    return `<section class="tvp"><div class="tvph"><span class="tag t-${c}">${esc(DIVISIONS[c].name)}</span><span>${done == rows.length ? "Finished" : `${done}/${rows.length} finished`}</span></div>
      <ol>${rows.slice(0, TV_ROWS).map(r => `<li${r.shooting ? ' class="shoot"' : ""}><b class="r">${r.rk ?? "–"}</b><span class="n">${esc(shown(r.name))}${r.again ? `<small class="ag">${tryLabel(r.try || 2)}</small>` : ""}</span><span class="p">${r.of && r.shot < r.of ? (r.shot ? `${r.paced ? `<em>pace ${r.pace}</em> · ` : ""}${r.shot}/${r.of}` : "–") : "✓"}</span><span class="x">${r.x}<small>×7</small></span><b class="s">${r.sc}</b></li>`).join("")}</ol>
      ${rows.length > TV_ROWS ? `<div class="more">+ ${rows.length - TV_ROWS} more</div>` : ""}</section>`;
  });
  const pages = Math.max(1, Math.ceil(panels.length / TV_PER)), per = Math.ceil(panels.length / pages) || TV_PER; tvPage %= pages;
  clearTimeout(tvTimer); if (pages > 1) tvTimer = setTimeout(() => { tvPage++; if (route().v == "tv") render(); }, TV_SECS * 1000);
  const at = resOf(s) && resOf(s).at ? new Date(resOf(s).at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  return `<div class="tv"><div class="tvh"><img src="../img/ringer-logo.png" alt=""><div class="tvt"><div class="k">THE RINGER SERIES</div><h1>${esc(s.name)}</h1><div class="m">${[s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div></div>
      ${liveNow(s) ? `<span class="tvlive"><i></i>LIVE</span>` : s.status == "final" ? `<span class="tvfin">FINAL</span>` : ""}
      <div class="tvr"><div class="url">texasringer.live/series</div><div class="m">${at ? "Updated " + esc(at) : "Waiting for scores"}${pages > 1 ? ` · page ${tvPage + 1} of ${pages}` : ""}</div><button class="tvfs" data-tvfs>Full screen</button></div></div>
    ${panels.length ? `<div class="tvg">${panels.slice(tvPage * per, tvPage * per + per).join("")}</div>` : `<div class="tvmsg">Scores will appear here as soon as archers start shooting.</div>`}
    <div class="tvf">Best 3 scores count toward the series · leaderboards at texasringer.live/series</div></div>`;
}
function render() {
  const { v, a, b } = route(); nav(v);
  document.body.classList.toggle("bb", v == "tv");
  if (!loaded) return;
  let html;
  if (v == "host") html = hostRequestView(TG);
  else if (v == "targets") html = `<h2>Order Ringer Targets</h2><p class="meta" style="margin:-4px 0 14px">Every Ringer Series stop shoots the official Texas Ringer target. Hosts order them for their stop, and archers can order their own to practice on.</p>`
    + (hasTargets(TG) ? targetsBox(TG, "Order the official targets") : `<p class="meta">Ordering details are coming soon.</p>`) + hostCta();
  else if (v == "rules") html = `<h2>Rules</h2><p class="meta" style="margin:-4px 0 14px">The rules for every Ringer Series stop. Tap a section to open it.</p>` + rulesHtml(RULES, { open: 1 }) + hostCta();
  else if (failed) html = `<div class="note">The series couldn't load right now. Please refresh in a minute.</div>`;
  else if (v == "calendar") html = calendarView() + hostCta();
  else if (v == "stop") html = stopView(a);
  else if (v == "tv") html = tvView(a);
  else if (v == "archer") html = archerView(a, b);
  else html = boardView(a) + hostCta();
  $("#view").innerHTML = html;
}

document.addEventListener("click", e => {
  const cn = e.target.closest("[data-calnav]");
  if (cn) { const v = cn.dataset.calnav; calMonth = v == "today" ? thisMonth() : shiftMonth(calMonth || thisMonth(), +v); render(); return; }
  if (e.target.closest("[data-tvfs]")) { const el = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen && el.requestFullscreen()).catch?.(() => {}); return; }
  const d = e.target.closest("[data-div]"); if (d) { location.hash = "board/" + d.dataset.div; }
});
/* Scrolling when the page changes:
   - switching division or tab: stay where you are
   - opening an archer, a stop or the TV board: go to the start of it (just under the header), only if you're below that
   - going back to a page you were on (Back button or a "← back" link): return to the exact spot you left */
try { history.scrollRestoration = "manual"; } catch {}
const spotOf = {}, trail = [location.hash];
const viewKind = h => String(h || "").replace(/^#/, "").split("/")[0] || "board";
addEventListener("hashchange", e => {
  let oldH = ""; try { oldH = new URL(e.oldURL).hash; } catch {}
  const newH = location.hash;
  spotOf[oldH] = scrollY;
  /* Back (the browser's button or a "← back" link) to a page from earlier on this visit */
  const i = trail.lastIndexOf(newH, trail.length - 2), back = i >= 0;
  if (back) trail.length = i + 1; else trail.push(newH);
  if (trail.length > 60) trail.splice(0, trail.length - 60);
  render();
  requestAnimationFrame(() => {
    if (back && spotOf[newH] != null) { scrollTo(0, spotOf[newH]); return; }
    if (["archer", "stop", "tv"].includes(viewKind(newH))) {
      const v = $("#view"); if (!v) return;
      const top = Math.max(0, v.getBoundingClientRect().top + scrollY - 12);
      if (scrollY > top) scrollTo(0, top);
    }
  });
});
initHostRequest({ getDb: () => FB, getMail: () => MAIL, rerender: () => render() });
initTargetOrder({ getMail: () => MAIL, rerender: () => render() });
nav(route().v);
start();

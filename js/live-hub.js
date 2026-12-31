/* =====================================================================
   texasringer.live/live/: every live event in one place.
   Pages:  #                 the hub: live now, coming up, just finished
           #stop/<id>        one event, live: a Ringer Series stop, or a Texas Ringer /
                             Next Gen tournament added on the Commissioner page
           #tv/<id>          that event's big board for a TV
           #bales/<id>       that event's bale board for a TV (two shooting lines at a time)
   Updates the commissioner posts show on the event page and the big board.
   Scores are read straight from Eyes on Score in each visitor's browser:
   checked every 15 seconds, plus instant updates over Eyes on Score's
   live connection (Socket.IO) when it's available. Nobody has to refresh.
   The 2026 Texas Ringer keeps its own live screens at /live/ringer/.
   ===================================================================== */
import { EVENTS, SERIES, DIVISIONS, YOUTH_DIVS, baseDiv, divisionCSS, divRank, stopDivs } from "./events.js";
import { EOS2_API, eos2Get, fetchEvent, liveTournaments } from "./scoring/eos2.js";
import { resolveName, ALIAS_DOC, bestPerArcher, paceRank, PACE_MIN, tryLabel, nameKey } from "./series-core.js";
import { asLiveItem, cleanUpdates, updateKey, when, linkify, LOCAL_EVENTS, LOCAL_UPDATES, localGet, balesShown } from "./event-registry.js";
import { LOCAL_INFO, cleanInfo, lineTimes, scheduleHtml, payoutsHtml, sponsorsHtml, signupHtml, shootDays, daysLabel } from "./event-info.js";
import { monthHtml, startMonth, shiftMonth, thisMonth } from "./calendar.js";
import { watchPhotos, photoFor, youthPhotoFor } from "./photos.js";
import { watchClubs, clubFor, clubHtml, CLUB_CSS, stateFor, flagHtml } from "./clubs.js";

/* A stop's registration link, only if it is a real web address */
const regLink = s => { try { const u = new URL(String(s.regUrl || "")); return /^https?:$/.test(u.protocol) ? u.href : ""; } catch { return ""; } };
const canRegister = s => !!regLink(s) && (s.status || "upcoming") == "upcoming";
const merge = () => { stops = [...rawStops.map(x => ({ ...x, type: "stop" })), ...evItems]; };
const updatesOf = s => updates[updateKey(s.type == "event" ? "event" : "stop", s.id)] || [];
const lastDay = s => s.end || s.date;
const infoOf = s => infos[updateKey(s.type == "event" ? "event" : "stop", s.id)] || cleanInfo({});
/* Schedule, payouts and sponsors the commissioner set on the Event info tab */
function infoView(s) {
  const I = infoOf(s), tid = s.provider == "eos2" ? s.tid : "";
  if (tid && I.eosTimes && !(tid in lines)) { lines[tid] = null; lineTimes(tid).then(L => { lines[tid] = L || []; render(); }); }
  const sch = scheduleHtml(I, tid ? lines[tid] : []), pay = payoutsHtml(I, s.divs), sp = sponsorsHtml(I);
  if (!sch && !pay && !sp) return "";
  return `<div class="einfo">${sch ? `<details class="ei"${s.status == "live" ? "" : " open"}><summary><h3 class="sh">📅 Schedule</h3></summary>${sch}</details>` : ""}
    ${pay ? `<details class="ei"${s.status == "live" ? "" : " open"}><summary><h3 class="sh">💰 Payouts</h3></summary>${pay}</details>` : ""}
    ${sp ? `<div class="ei"><h3 class="sh">🤝 Thank you to our sponsors</h3>${sp}</div>` : ""}</div>`;
}


const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const SID = Object.keys(SERIES)[0];
/* Eyes on Score asked us not to poll: a stop page gets scores pushed over one websocket (no long-polling),
   and only re-asks on a slow timer if that connection is down. Nothing is fetched while the tab is hidden. */
const POLL_MS = 3 * 60e3, POLL_NOSOCK_MS = 60e3, HUB_MS = 3 * 60e3;
const visible = () => document.visibilityState != "hidden";
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dparts = d => { const [y, m, day] = String(d || "").split("-").map(Number); return y ? new Date(y, m - 1, day) : null; };
const fmt = (d, o) => { const x = dparts(d); return x ? x.toLocaleDateString("en-US", o) : ""; };
const place = s => [s.city, s.state].filter(Boolean).join(", ");
/* The stop's street address, linked to Google Maps directions */
const addrHtml = s => { const a = String(s && s.address || "").trim(); return a ? `<p class="addr" style="margin:6px 0 0;font-size:15px;line-height:1.4">📍 <a style="color:#fff" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(a)}" target="_blank" rel="noopener">${esc(a)}</a> <span class="meta">· Directions</span></p>` : ""; };

const today0 = () => new Date(new Date().toDateString());
const daysFrom = d => { const x = dparts(d); return x ? Math.round((x - today0()) / 864e5) : null; };
try { const st = document.createElement("style"); st.textContent = divisionCSS() + CLUB_CSS; document.head.appendChild(st); } catch {}

/* Old links to the 2026 Ringer screens (/live/#scoreboard ...) */
{ const h = location.hash.slice(1); if (["results", "scoreboard", "bales"].includes(h)) location.replace("ringer/#" + h); }

let stops = [], rawStops = [], evItems = [], updates = {}, infos = {}, lines = {}, aliases = null, ringerAt = 0, ringerSeason = "", eosLive = new Set(), loaded = false;
const boards = {};           /* stop id -> { ev, at, err } */
let follow = (() => { try { return JSON.parse(localStorage.getItem("rfLiveFollow") || "[]") } catch { return [] } })();
let tab = {}, tvPage = 0, tvTimer = null, PH = {};

/* ---------- which events are live ---------- */
/* A stop is live when you set it to Live, or when its tournament is live on Eyes on Score (unless you set it to Final) */
const isLive = s => s.status == "live" || (s.status != "final" && s.provider == "eos2" && s.tid && eosLive.has(String(s.tid)));
const ringerLive = () => ringerAt && Date.now() - ringerAt < 20 * 60e3;
const ringerEv = () => Object.values(EVENTS).filter(e => e.kind == "ringer").sort((a, b) => String(b.season).localeCompare(String(a.season)))[0];

/* Live on Eyes on Score: its live list, plus the scoreboard status of the next linked stops (a tournament
   scored before its listed date isn't in the live list) */
async function checkEosLive() {
  /* the next 8 linked stops, however far off: a stop can go live on Eyes on Score before its listed date */
  const near = stops.filter(s => s.provider == "eos2" && s.tid && s.status != "final" && (daysFrom(lastDay(s)) ?? -99) >= -3)
    .sort((a, b) => String(a.date).localeCompare(String(b.date))).slice(0, 8).map(s => s.tid);
  try { eosLive = await liveTournaments(near); } catch {}
}

/* ---------- scores for one stop ---------- */
async function loadBoard(id) {
  const s = stops.find(x => x.id == id); if (!s || !s.tid) return;
  try {
    const ev = s.provider == "eos2" ? await fetchEvent({ tournamentId: s.tid, allowed: stopDivs(s), genders: s.type != "event" }) : await fromPulled(s);
    /* Ringer Series stops: one score per archer, so a second round at the same stop shows only the better one */
    if (s.type != "event") for (const dv of ev.divisions || []) dv.qualification = bestPerArcher(dv.qualification || [],
      { key: r => resolveName(r.name, aliases).name.toLowerCase(), done: r => r.of && r.shot >= r.of, score: r => +r.run || 0, x: r => +r.x || 0, shot: r => +r.shot || 0, slot: r => r.slot }, { open: true });
    /* Bale assignments stay off the site until the commissioner shows them (or the event is live) */
    if (!balesShown({ ...s, status: isLive(s) ? "live" : s.status })) for (const dv of ev.divisions || []) for (const r of dv.qualification || []) r.bale = "";
    boards[id] = { ev, at: Date.now(), err: "" };
  } catch (e) { boards[id] = { ...(boards[id] || {}), err: (e && e.message) || "Couldn't load scores" }; }
}
/* Stops on the old Eyes on Score server: use the scores the Commissioner's auto-pull saved */
let pulled = {};
async function fromPulled(s) {
  const r = pulled[s.id]; if (!r) throw new Error("No scores pulled yet for this stop.");
  let D = {}; try { D = typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {}; } catch {}
  return { divisions: Object.entries(D).map(([code, rows]) => ({ code, qualification: rows.map(([name, run, x, six, shot, of]) => ({ name, run, x, six, shot, of, bale: "", time: "" })) })) };
}

/* ---------- Socket.IO: instant updates ---------- */
let socket = null, joined = null, sockTimer = null;
function liveSocket(tid) {
  if (!window.io || !tid) return;
  if (!socket) {
    try { socket = window.io(EOS2_API, { path: "/socket.io", transports: ["websocket"], upgrade: false, reconnection: true, reconnectionDelay: 5e3, reconnectionDelayMax: 60e3 }); } catch { socket = null; return; }
    const ping = () => { clearTimeout(sockTimer); sockTimer = setTimeout(() => { const r = route(); if (r.id && visible()) refreshStop(r.id); }, 2500); };
    ["score:updated", "ranking:updated", "slot:status"].forEach(ev => socket.on(ev, ping));
    socket.on("connect", () => { if (joined) socket.emit("join:tournament", { tournamentId: Number(joined) || joined }); });
  }
  if (joined != tid) { joined = tid; if (socket.connected) socket.emit("join:tournament", { tournamentId: Number(tid) || tid }); }
}

/* ---------- views ---------- */
const route = () => { const p = decodeURIComponent(location.hash.slice(1)).split("/"); return { v: p[0] || "hub", id: p[1], sub: p[2] }; };
const name = n => resolveName(n, aliases).name;
/* An archer's club: saved (first club, or the commissioner's), else what Eyes on Score has for them now */
let CL = {};
const clubOf = r => clubFor(CL, r.nm || r.name, aliases, { [nameKey(r.nm || r.name)]: r.club || "" });
const flagOf = (r, big) => flagHtml(stateFor(CL, r.nm || r.name, aliases, { [nameKey(r.nm || r.name)]: r.state || "" }), big);
const rowsOf = dv => dv.qualification.filter(r => r.name).map(r => ({ ...r, nm: name(r.name) }))
  .sort((p, q) => (q.run || 0) - (p.run || 0) || (q.x || 0) - (p.x || 0) || p.nm.localeCompare(q.nm))
  .map((r, i, L) => r);
/* Finished archers by final score, archers still shooting placed by pace (see paceRank) */
const rank = L => paceRank(L, { score: r => r.run, x: r => r.x, shot: r => r.shot, of: r => r.of, name: r => r.nm });
const prog = ev => { let shot = 0, of = 0, n = 0; for (const dv of ev.divisions) for (const r of dv.qualification) { shot += r.shot || 0; of += r.of || 0; n++; } return { pct: of ? Math.round(100 * shot / of) : 0, n }; };

function stopCard(s, live) {
  const b = boards[s.id], ev = b && b.ev;
  const leaders = ev ? ev.divisions.filter(d => d.qualification.length).sort((a, c) => divRank(stopDivs(s))(a.code) - divRank(stopDivs(s))(c.code)).slice(0, 6).map(d => {
    const L = rank(rowsOf(d)); const t = L[0]; return t ? `<li>${tagOf(d.code)} <b>${esc(t.nm)}</b> <span>${t.run}${t.paced ? ` <small class="meta">pace ${t.pace}</small>` : ""}</span></li>` : "";
  }).join("") : "";
  const p = ev ? prog(ev) : null;
  return `<a class="card${live ? " live" : ""}" href="#stop/${esc(s.id)}"><div class="ch">${live ? `<span class="lv"><i></i>LIVE</span>` : `<span class="dd">${esc(fmt(s.date, { weekday: "short", month: "short", day: "numeric" }))}</span>`}
      <h3>${esc(s.name)}</h3><div class="meta">${[s.type == "event" ? s.kindLabel : "", s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div></div>
    ${live && p ? `<div class="pb"><i style="width:${p.pct}%"></i></div><div class="meta">${p.n} archers · ${p.pct}% of arrows shot</div>` : ""}
    ${live && leaders ? `<ul class="ld">${leaders}</ul>` : live && b && b.err ? `<p class="meta">${esc(b.err)}</p>` : live ? `<p class="meta">Loading scores…</p>` : ""}
    <span class="go">${live ? "Watch live →" : s.status == "final" ? "Results →" : "Details →"}</span></a>`;
}
const tagOf = c => `<span class="tag t-${c}">${esc(DIVISIONS[c]?.short || c)}</span>`;

/* The last Texas Ringer Next Gen before tournaments were added on the Commissioner page. Its results and
   brackets are on the Next Gen page. It stays under Just finished until a newer Next Gen has finished. */
const NG_PAST = { name: "2026 Texas Ringer Next Gen", date: "2026-08-29" };
const ngCard = () => `<a class="card" href="../nextgen/"><div class="ch"><span class="dd">${esc(fmt(NG_PAST.date, { month: "short", day: "numeric", year: "numeric" }))}</span><h3>${esc(NG_PAST.name)}</h3><div class="meta">Texas Ringer Next Gen · full results and brackets</div></div><span class="go">Results and brackets →</span></a>`;
const ngNewer = L => L.some(s => s.type == "event" && s.kind == "nextgen" && String(s.date) > NG_PAST.date && !isLive(s) && (s.status == "final" || (daysFrom(lastDay(s)) ?? 0) < 0));

/* Search: every event (live, coming up at any date, and finished) by name, club, city, state or event type */
let hq = "";
const hayOf = s => [s.name, s.club, s.city, s.state, s.kindLabel, s.type == "event" ? "" : "Ringer Series", fmt(s.date, { month: "long", year: "numeric" })].filter(Boolean).join(" ").toLowerCase();
function searchView(L, R, ringerCard) {
  const words = hq.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = s => words.every(w => hayOf(s).includes(w));
  const M = L.filter(hit);
  const live = M.filter(isLive);
  const soon = M.filter(s => !isLive(s) && s.status != "final" && (daysFrom(lastDay(s)) ?? -1) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const done = M.filter(s => !isLive(s) && !soon.includes(s)).sort((a, b) => b.date.localeCompare(a.date));
  const ringerHit = R && words.every(w => `${R.name} texas ringer ${R.season || ""}`.toLowerCase().includes(w));
  const ngHit = words.every(w => `${NG_PAST.name} nextgen next gen youth texas ringer august 2026`.toLowerCase().includes(w));
  const doneCards = [...(ringerHit && !ringerLive() ? [ringerCard("done")] : []), ...(ngHit ? [ngCard()] : []), ...done.map(s => stopCard(s, false))];
  const n = live.length + soon.length + doneCards.length;
  const sec = (t, cards) => cards.length ? `<section class="sec"><h2>${t} <span class="meta" style="font-size:18px">${cards.length}</span></h2><div class="cards">${cards.join("")}</div></section>` : "";
  return `<p class="meta">${n ? `${n} event${n == 1 ? " matches" : "s match"} “${esc(hq.trim())}”.` : `No events match “${esc(hq.trim())}”. Try a city, a club, or part of the name.`}</p>
    ${sec("Live now", [...(ringerHit && ringerLive() ? [ringerCard("live")] : []), ...live.map(s => stopCard(s, true))])}${sec("Coming up", soon.map(s => stopCard(s, false)))}${sec("Finished", doneCards)}`;
}
const searchBox = () => `<div class="hsearch"><input id="hq" type="search" value="${esc(hq)}" placeholder="Search events: name, club, city or state" aria-label="Search events" autocomplete="off">${hq ? `<button class="lnkb" data-hqclear>Clear</button>` : ""}</div>`;

/* Calendar: every event and Ringer Series stop on the day it runs, plus the Texas Ringer and Next Gen pages */
let calMonth = null, calJumped = false;   /* #calendar opens the hub scrolled to the calendar */
/* A series stop's real shooting days, from its Eyes on Score shooting times (tournaments keep their own dates) */
function stopDays(s) {
  if (s.type == "event" || s.provider != "eos2" || !s.tid) return null;
  if (!(s.tid in lines)) { lines[s.tid] = null; lineTimes(s.tid).then(L => { lines[s.tid] = L || []; render(); }); }
  const D = shootDays(lines[s.tid], ""); return D.length ? D : null;
}
const whenLine = s => { const D = stopDays(s), o = { weekday: "long", month: "long", day: "numeric" };
  return D ? daysLabel(D, o, fmt) : fmt(s.date, o) + (s.end && s.end != s.date ? " – " + fmt(s.end, o) : ""); };
function calItems(L, R) {
  const I = L.map(s => { const D = stopDays(s); return { name: s.name, date: D ? D[0] : s.date, end: D ? D[D.length - 1] : s.end || "", days: D || undefined, href: "#stop/" + s.id, kind: s.type == "event" ? (s.kind == "nextgen" ? "nextgen" : "ringer") : "series",
    status: s.status || "upcoming", live: isLive(s), sub: [s.club, place(s)].filter(Boolean).join(" · ") }; });
  if (R && R.dates && R.dates.start && !L.some(s => s.type == "event" && s.kind == "ringer" && s.date == R.dates.start))
    I.push({ name: R.name, date: R.dates.start, end: R.dates.end || "", href: "ringer/", kind: "ringer", status: ringerLive() ? "live" : "final", live: ringerLive(), sub: "Results and brackets" });
  if (!L.some(s => s.type == "event" && s.kind == "nextgen" && s.date == NG_PAST.date))
    I.push({ name: NG_PAST.name, date: NG_PAST.date, href: "../nextgen/", kind: "nextgen", status: "final", sub: "Results and brackets" });
  return I;
}

function hubView() {
  const L = stops.filter(s => s.name && s.date);
  const live = L.filter(isLive);
  /* Coming up: everything in the next two weeks (tournaments: 60 days), and always at least the next 2 events, however far off */
  const ahead = L.filter(s => !isLive(s) && s.status != "final" && (daysFrom(lastDay(s)) ?? -1) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const soon = ahead.filter((s, i) => i < 2 || (daysFrom(s.date) ?? 99) <= (s.type == "event" ? 60 : 14));
  const done = L.filter(s => !isLive(s) && (s.status == "final" || (daysFrom(lastDay(s)) ?? 0) < 0) && (daysFrom(lastDay(s)) ?? -99) >= -21).sort((a, b) => b.date.localeCompare(a.date));
  const R = ringerEv(), rDays = R && R.dates ? daysFrom(R.dates.end) : null;
  /* "Dec 4–6, 2026" (or "Nov 30 – Dec 2, 2026"), like the date on the other cards */
  const rDate = () => { const a = R.dates && R.dates.start, b = R.dates && R.dates.end; if (!a) return "";
    if (!b || b == a) return fmt(a, { month: "short", day: "numeric", year: "numeric" });
    const A = dparts(a), B = dparts(b), y = B.getFullYear();
    return A.getMonth() == B.getMonth() ? `${fmt(a, { month: "short" })} ${A.getDate()}–${B.getDate()}, ${y}` : `${fmt(a, { month: "short", day: "numeric" })} – ${fmt(b, { month: "short", day: "numeric" })}, ${y}`; };
  const ringerCard = (state) => `<a class="card${state == "live" ? " live" : ""}" href="ringer/"><div class="ch">${state == "live" ? `<span class="lv"><i></i>LIVE</span>` : rDate() ? `<span class="dd">${esc(rDate())}</span>` : ""}<h3>${esc(R.name)}</h3><div class="meta">Live scores, brackets and bale assignments</div></div><span class="go">${state == "live" ? "Watch live →" : "Scores and brackets →"}</span></a>`;
  const liveCards = [...(ringerLive() ? [ringerCard("live")] : []), ...live.map(s => stopCard(s, true))];
  /* Just finished: newest first, by the day each event finished */
  const doneCards = [...(!ringerLive() && R && rDays != null && rDays < 0 && rDays >= -21 ? [{ at: R.dates.end || R.dates.start, html: ringerCard("done") }] : []),
    ...(ngNewer(L) ? [] : [{ at: NG_PAST.end || NG_PAST.date, html: ngCard() }]),
    ...done.map(s => ({ at: lastDay(s), html: stopCard(s, false) }))]
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || ""))).map(x => x.html);
  if (hq.trim()) return searchBox() + searchView(L, R, ringerCard);
  return searchBox() + `<section><h2>Live now</h2>${liveCards.length ? `<div class="cards">${liveCards.join("")}</div>` : `<p class="empty">Nothing is being scored right now. Live events show up here automatically as soon as scoring starts.</p>`}</section>
    <section class="sec"><h2>Coming up</h2>${soon.length ? `<div class="cards">${soon.map(s => stopCard(s, false)).join("")}</div>` : `<p class="empty">No upcoming events yet. See the <a href="#calendar">calendar</a> below.</p>`}</section>
    ${(I => `<section class="sec" id="calendar"><h2>Calendar</h2>${monthHtml(I, calMonth || (calMonth = startMonth(I)))}</section>`)(calItems(L, R))}
    ${doneCards.length ? `<section class="sec"><h2>Just finished</h2><div class="cards">${doneCards.join("")}</div></section>` : ""}
    <p class="meta sec">Scores come straight from Eyes on Score and update on their own: no need to refresh.</p>`;
}

function stopView(id) {
  const s = stops.find(x => x.id == id);
  if (!s) return `<a class="back" href="#">← All live events</a><p class="empty">That event isn't listed.</p>`;
  const b = boards[id], ev = b && b.ev, live = isLive(s);
  const divs = ev ? ev.divisions.filter(d => d.qualification.length).sort((a, c) => divRank(stopDivs(s))(a.code) - divRank(stopDivs(s))(c.code)) : [];
  let cur = tab[id]; if (!divs.some(d => d.code == cur)) cur = tab[id] = divs[0] && divs[0].code;
  const fset = new Set(follow);
  const fol = divs.flatMap(d => rank(rowsOf(d)).filter(r => fset.has(d.code + "|" + r.nm)).map(r => ({ ...r, code: d.code })));
  const row = (r, code, showDiv) => { const k = code + "|" + r.nm, f = fset.has(k), pct = r.of ? Math.min(100, Math.round(100 * (r.shot || 0) / r.of)) : 0;
    return `<tr class="${[f ? "fol" : "", r.shooting ? "shoot" : ""].join(" ").trim()}"><td class="rk">${r.rk ?? "–"}</td><td><button class="star${f ? " on" : ""}" data-fol="${esc(k)}" aria-label="${f ? "Unfollow" : "Follow"} ${esc(r.nm)}">${f ? "★" : "☆"}</button></td>
      <td class="nm">${r.sid ? `<a class="anm" href="#a/${esc(s.id)}/${esc(r.sid)}">${esc(r.nm)}</a>` : esc(r.nm)}${flagOf(r)}${clubHtml(clubOf(r))}${showDiv ? " " + tagOf(code) : ""}${r.again ? ` <span class="again">${tryLabel(r.try || 2)}</span>` : ""}${r.of && r.shot < r.of ? ` <span class="meta showm">· ${r.shot}/${r.of}</span>` : ""}${r.time || r.bale ? `<div class="tm">${[r.time, r.bale ? "Bale " + r.bale : ""].filter(Boolean).map(esc).join(" · ")}</div>` : ""}</td>
      <td class="pr hidem">${r.of ? `<div class="pb sm"><i style="width:${pct}%"></i></div><span class="meta">${r.shot >= r.of ? "Finished" : !r.shot ? "Not started" : `${r.shot}/${r.of}`}</span>` : ""}</td>
      <td class="n">${r.x ?? ""}</td><td class="n hidem">${r.six ?? ""}</td><td class="n sc">${r.run ?? 0}${r.paced ? `<small class="pc">pace ${r.pace}</small>` : ""}</td></tr>`; };
  const table = (L, code, showDiv) => `<table class="lt"><thead><tr><th>#</th><th></th><th>Archer</th><th class="hidem">Arrows</th><th class="n">7s</th><th class="n hidem">6s</th><th class="n">Score</th></tr></thead><tbody>${L.map(r => row(r, code || r.code, showDiv)).join("")}</tbody></table>`;
  const d = divs.find(x => x.code == cur);
  /* Before the event: who's signed up (and their bales once the commissioner shows them), no scoreboard */
  const pre = !live && (s.status || "upcoming") == "upcoming";
  if (pre) {
    const showB = balesShown(s);
    const whoRows = dv => dv.qualification.filter(r => r.name).map(r => ({ nm: name(r.name), time: r.time || "", bale: r.bale || "" }))
      .sort((p, q) => showB ? (String(p.time).localeCompare(String(q.time), undefined, { numeric: true }) || String(p.bale).localeCompare(String(q.bale), undefined, { numeric: true }) || p.nm.localeCompare(q.nm)) : p.nm.localeCompare(q.nm));
    const total = divs.reduce((t, x) => t + x.qualification.filter(r => r.name).length, 0);
    const who = !ev ? (b && b.err ? "" : `<p class="meta">Loading…</p>`) : !divs.length ? "" : `
      <h3 class="sh" style="color:#fff">👥 Who's signed up <span class="meta" style="font-size:16px">${total}</span></h3>
      <p class="meta">${showB ? "Bale assignments are set." : "Bale assignments will be posted here before the event."}</p>
      <div class="tabs">${divs.map(x => `<button data-tab="${x.code}" class="${x.code == cur ? "on" : ""}" style="--c:${DIVISIONS[x.code]?.color || "#fff"}">${esc(DIVISIONS[x.code]?.short || x.code)} <span>${x.qualification.filter(r => r.name).length}</span></button>`).join("")}</div>
      ${d ? `<table class="lt"><thead><tr><th>Archer</th><th>Shooting time</th>${showB ? `<th>Bale</th>` : ""}</tr></thead><tbody>${whoRows(d).map(r => `<tr><td class="nm">${esc(r.nm)}</td><td>${esc(r.time)}</td>${showB ? `<td><b>${esc(r.bale || "–")}</b></td>` : ""}</tr>`).join("")}</tbody></table>` : ""}`;
    return `<a class="back" href="#">← All live events</a>
    <div class="eh"><div><h2>${esc(s.name)}</h2><div class="meta">${[whenLine(s), s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div>${addrHtml(s)}</div>
      <div class="er"><span class="fin" style="background:#2a2a33">UPCOMING</span></div></div>
    <div class="btns">${canRegister(s) ? `<a class="btn reg" href="${esc(regLink(s))}" target="_blank" rel="noopener">📝 Register</a>` : ""}${s.type == "event" ? `<a class="btn" href="../${s.kind == "nextgen" ? "nextgen" : "ringer"}/">${esc(s.kindLabel)} results</a>` : `<a class="btn" href="../series/#board">Series standings</a>`}</div>
    ${s.provider == "eos2" && s.tid ? (() => { if (!(s.tid in lines)) { lines[s.tid] = null; lineTimes(s.tid).then(L => { lines[s.tid] = L || []; render(); }); } return signupHtml(lines[s.tid], true); })() : ""}
    ${updatesView(s)}${who}${infoView(s)}
    <p class="meta sec">Live scores and the Live scoring TV screen appear here when the event starts.</p>`;
  }
  const at = b && b.at ? new Date(b.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "";
  return `<a class="back" href="#">← All live events</a>
    <div class="eh"><div><h2>${esc(s.name)}</h2><div class="meta">${[whenLine(s), s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div>${addrHtml(s)}</div>
      <div class="er">${live ? `<span class="lv big"><i></i>LIVE</span>` : s.status == "final" ? `<span class="fin">FINAL</span>` : ""}<div class="meta">${at ? `Updated ${esc(at)}` : ""}${socket && socket.connected ? " · instant updates on" : ""}</div></div></div>
    <div class="btns">${canRegister(s) && !live ? `<a class="btn reg" href="${esc(regLink(s))}" target="_blank" rel="noopener">📝 Register</a>` : ""}<a class="btn" href="#tv/${esc(id)}">📺 Live scoring</a>${balesShown({ ...s, status: live ? "live" : s.status }) ? `<a class="btn" href="#bales/${esc(id)}">🎯 Bale assignments</a>` : ""}${s.type == "event" ? `<a class="btn" href="../${s.kind == "nextgen" ? "nextgen" : "ringer"}/">${esc(s.kindLabel)} results</a>` : `<a class="btn" href="../series/#board">Series standings</a>`}</div>
    ${(s.status || "upcoming") == "upcoming" && !live && s.provider == "eos2" && s.tid ? (() => { if (!(s.tid in lines)) { lines[s.tid] = null; lineTimes(s.tid).then(L => { lines[s.tid] = L || []; render(); }); } return signupHtml(lines[s.tid], true); })() : ""}
    ${updatesView(s)}${live || (ev && divs.length) ? "" : infoView(s)}
    ${b && b.err && !ev ? `<p class="empty">${esc(b.err)}</p>` : !ev ? `<p class="meta">Loading scores…</p>` : !divs.length ? `<p class="empty">No scores yet. They'll appear here as soon as archers start shooting.</p>` : `
    ${fol.length ? `<h3 class="sh">★ Following</h3>${table(fol, null, true)}` : `<p class="meta">Tap ☆ next to an archer to follow them. They'll stay pinned at the top.</p>`}
    <div class="tabs">${divs.map(x => `<button data-tab="${x.code}" class="${x.code == cur ? "on" : ""}" style="--c:${DIVISIONS[x.code]?.color || "#fff"}">${esc(DIVISIONS[x.code]?.short || x.code)} <span>${x.qualification.length}</span></button>`).join("")}</div>
    ${d ? (L => table(L, d.code, false) + (L.some(r => r.shooting) ? `<p class="meta pkey"><i></i>Green rows are still shooting. They're placed where their pace (average so far over the full round) would finish. Pace counts after ${PACE_MIN} arrows.</p>` : ""))(rank(rowsOf(d))) : ""}`}
    ${live || (ev && divs.length) ? infoView(s) : ""}
    <p class="meta sec">Scores straight from Eyes on Score${s.provider == "eos2" ? "" : " (via the Commissioner's auto-pull)"}. This page updates on its own.</p>`;
}

/* Updates the commissioner posted for this event (newest first) */
let upAll = false;
function updatesView(s) {
  const U = updatesOf(s); if (!U.length) return "";
  const L = upAll ? U : U.slice(0, 3);
  return `<div class="ups"><h3 class="sh" style="color:#fff">📣 Updates</h3><ul>${L.map((u, i) => `<li${i == 0 && Date.now() - u.at < 3 * 36e5 ? ' class="new"' : ""}><span class="meta">${esc(when(u.at))}</span><p>${linkify(esc(u.text))}</p></li>`).join("")}</ul>
    ${U.length > 3 ? `<button class="lnkb" data-upall>${upAll ? "Show fewer" : `Show all ${U.length} updates`}</button>` : ""}</div>`;
}

/* Big board: shooting time and bale after the name, short ("Sat 10am · Bale 2A"); just the bale while they're
   shooting (room for pace); bales only once the commissioner shows them */
const tvWhere = r => r.shooting && r.bale ? "Bale " + r.bale : [String(r.time || "").replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*day\b/i, "$1"), r.bale ? "Bale " + r.bale : ""].filter(Boolean).join(" · ");
/* ---------- Bale board: #bales/<id> ----------
   A TV for check-in: every bale with its A/B/C/D archers, two shooting lines side by side. When Eyes on Score
   closes a line (status "complete"), it drops off and the next line moves over. Pages flip if a line has
   more bales than fit. Hidden until the commissioner turns bale assignments on. */
let balePage = 0, baleTimer = null;
const baleOf = b => { const m = /^\s*(\d+)\s*([A-Za-z]?)\s*$/.exec(String(b || "")); return m ? { n: +m[1], spot: (m[2] || "").toUpperCase() } : null; };
function baleView(id) {
  const s = stops.find(x => x.id == id), b = boards[id], ev = b && b.ev;
  if (!s) return `<div class="tvmsg">That event isn't listed. <a href="#">All live events</a></div>`;
  const head = `<div class="tvh"><img src="../img/ringer-logo.png" alt=""><div class="tvt"><div class="k">BALE ASSIGNMENTS</div><h1>${esc(s.name)}</h1><div class="m">${[s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div></div>
    ${isLive(s) ? `<span class="tvlive"><i></i>LIVE</span>` : ""}<div class="tvr"><div class="url">texasringer.live/live</div><div class="m">Find your bale on your phone</div><button class="tvfs" data-tvfs>Full screen</button></div></div>`;
  const foot = (() => { const u = updatesOf(s)[0]; return u && Date.now() - u.at < 12 * 36e5 ? `<div class="tvf tvup">📣 ${esc(u.text)} <span>${esc(when(u.at))}</span></div>` : `<div class="tvf">Check in first, then find your bale and spot · texasringer.live/live</div>`; })();
  const wrap = body => `<div class="tv">${head}${body}${foot}</div>`;
  if (!ev) return wrap(`<div class="tvmsg">${b && b.err ? "Couldn't load the bale list. It will try again shortly." : "Loading…"}</div>`);
  if (!balesShown({ ...s, status: isLive(s) ? "live" : s.status })) return wrap(`<div class="tvmsg">Bale assignments will be posted here soon.</div>`);
  /* everyone with a bale, grouped by shooting line */
  const byLine = {};
  for (const d of ev.divisions || []) for (const r of rowsOf(d)) { const bb = baleOf(r.bale); if (!bb) continue; (byLine[r.slot ?? 0] = byLine[r.slot ?? 0] || []).push({ ...r, code: d.code, ...bb }); }
  const lines = (ev.lines && ev.lines.length ? ev.lines : Object.keys(byLine).map(k => ({ slot: +k, name: (byLine[k][0] || {}).time || "", status: "" })))
    .filter(l => (byLine[l.slot] || []).length).sort((a, c) => a.slot - c.slot);
  const open = lines.filter(l => l.status != "complete"), show = open.slice(0, 2);
  if (!show.length) return wrap(`<div class="tvmsg">${lines.length ? "Every shooting line has finished." : "No bales have been assigned yet."}</div>`);
  const per = (show.length == 1 ? 6 : 3) * 4;   /* bales per page: fewer bales get wider tiles and bigger names */
  let maxPages = 1;
  const col = (l, i) => {
    const R = byLine[l.slot], bales = {};
    for (const r of R) (bales[r.n] = bales[r.n] || {})[r.spot || "–"] = r;
    const nums = Object.keys(bales).map(Number).sort((a, c) => a - c);
    const letters = [...new Set(["A", "B", "C", "D", ...R.map(r => r.spot).filter(Boolean)])].sort();
    const pages = Math.max(1, Math.ceil(nums.length / per)); maxPages = Math.max(maxPages, pages);
    const pg = balePage % pages, N = nums.slice(pg * per, pg * per + per);
    const chip = l.status == "live" ? `<span class="bst live">SHOOTING NOW</span>` : l.status == "paused" ? `<span class="bst">PAUSED</span>` : `<span class="bst nx">${show.slice(0, i).some(x => x.status != "live" && x.status != "paused") ? "NEXT" : "UP NEXT"}</span>`;
    return `<section class="bcol"><div class="bch"><h2>${esc(String(l.name || "Shooting line").toUpperCase())}</h2>${chip}<span class="bcm">${R.length} archer${R.length == 1 ? "" : "s"} · ${nums.length} bale${nums.length == 1 ? "" : "s"}${pages > 1 ? ` · page ${pg + 1} of ${pages}` : ""}</span></div>
      <div class="btg" style="${(w => `grid-template-columns:repeat(${w * (show.length == 1 ? 2 : 1)},minmax(0,1fr));--k:${w == 1 ? 1.4 : w == 2 ? 1.2 : 1}`)(N.length <= 4 ? 1 : N.length <= 8 ? 2 : 3)}">${N.map(n => `<div class="bt"><div class="bn">${n}</div><ul>${letters.map(L => { const r = bales[n][L]; return `<li${r ? "" : ' class="op"'}><b>${L}</b><span>${r ? `${esc(r.nm)}${r.again ? ` <small class="ag">${tryLabel(r.try || 2)}</small>` : ""}<small class="bd">${esc(DIVISIONS[r.code]?.short || r.code)}</small>` : "open"}</span></li>`; }).join("")}</ul></div>`).join("")}</div></section>`;
  };
  const body = `<div class="bbg${show.length == 1 ? " one" : ""}">${show.map(col).join("")}</div>`;
  clearTimeout(baleTimer); if (maxPages > 1) baleTimer = setTimeout(() => { balePage++; if (route().v == "bales") render(); }, 12e3);
  return wrap(body);
}

function tvView(id) {
  const s = stops.find(x => x.id == id); const b = boards[id], ev = b && b.ev;
  if (!s) return `<div class="tvmsg">That event isn't listed. <a href="#">All live events</a></div>`;
  const panels = ev ? ev.divisions.filter(d => d.qualification.length).sort((a, c) => divRank(stopDivs(s))(a.code) - divRank(stopDivs(s))(c.code)).map(d => {
    const L = rank(rowsOf(d)), done = L.filter(r => r.of && r.shot >= r.of).length;
    return `<section class="tvp"><div class="tvph">${tagOf(d.code)}<span>${done == L.length ? "Finished" : `${done}/${L.length} finished`}</span></div>
      <ol>${L.slice(0, 7).map(r => `<li${r.shooting ? ' class="shoot"' : ""}><b class="r">${r.rk ?? "–"}</b><span class="n">${esc(r.nm)}${r.again ? `<small class="ag">${tryLabel(r.try || 2)}</small>` : ""}${tvWhere(r) ? `<small class="tb">${esc(tvWhere(r))}</small>` : ""}</span><span class="p">${r.of && r.shot < r.of ? (r.shot ? `${r.paced ? `<em>pace ${r.pace}</em> · ` : ""}${r.shot}/${r.of}` : "–") : "✓"}</span><span class="x">${r.x ?? ""}<small>×7</small></span><b class="s">${r.run}</b></li>`).join("")}</ol>
      ${L.length > 7 ? `<div class="more">+ ${L.length - 7} more</div>` : ""}</section>`; }) : [];
  const pages = Math.max(1, Math.ceil(panels.length / 6)), per = Math.ceil(panels.length / pages) || 6; tvPage %= pages;
  clearTimeout(tvTimer); if (pages > 1) tvTimer = setTimeout(() => { tvPage++; if (route().v == "tv") render(); }, 15e3);
  const at = b && b.at ? new Date(b.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  return `<div class="tv"><div class="tvh"><img src="../img/ringer-logo.png" alt=""><div class="tvt"><div class="k">${s.type == "event" ? esc(String(s.kindLabel).toUpperCase()) : "THE RINGER SERIES"}</div><h1>${esc(s.name)}</h1><div class="m">${[s.club, place(s)].filter(Boolean).map(esc).join(" · ")}</div></div>
    ${isLive(s) ? `<span class="tvlive"><i></i>LIVE</span>` : s.status == "final" ? `<span class="tvfin">FINAL</span>` : ""}
    <div class="tvr"><div class="url">texasringer.live/live</div><div class="m">${at ? "Updated " + esc(at) : "Waiting for scores"}${pages > 1 ? ` · page ${tvPage + 1} of ${pages}` : ""}</div><button class="tvfs" data-tvfs>Full screen</button></div></div>
    ${panels.length ? `<div class="tvg">${panels.slice(tvPage * per, tvPage * per + per).join("")}</div>` : `<div class="tvmsg">Scores will appear here as soon as archers start shooting.</div>`}
    ${(() => { const u = updatesOf(s)[0]; return u && Date.now() - u.at < 12 * 36e5 ? `<div class="tvf tvup">📣 ${esc(u.text)} <span>${esc(when(u.at))}</span></div>` : `<div class="tvf">${s.type == "event" ? "Live scores on your phone · texasringer.live/live" : "Best 3 scores count toward The Ringer Series · texasringer.live/series"}</div>`; })()}</div>`;
}

/* ---------- one archer: every arrow, plus a phone-sized scorecard image to share or save ---------- */
const arrowVal = v => /^\d+$/.test(v) ? +v : 0;            /* "M" (miss) = 0 */
function findArcher(id, sid) {
  const s = stops.find(x => x.id == id), b = s && boards[id], ev = b && b.ev;
  if (!ev) return { s };
  /* from the Ringer Series page: "n=<name>=<score>", the archer's round with that score (else their best) */
  const byName = /^n=(.*)=(\d*)$/.exec(String(sid || ""));
  if (byName) {
    const want = nameKey(byName[1]), sc = +byName[2]; let hit = null;
    for (const d of ev.divisions || []) for (const r of rowsOf(d)) if (nameKey(r.nm) == want && (!hit || (r.run == sc) > (hit.r.run == sc) || ((r.run == sc) == (hit.r.run == sc) && (r.run || 0) > (hit.r.run || 0)))) hit = { d, r };
    return hit ? { s, ...hit } : { s, missing: true };
  }
  for (const d of ev.divisions || []) { const r = rowsOf(d).find(x => String(x.sid) == String(sid)); if (r) return { s, d, r }; }
  return { s, missing: true };
}
function endsOf(r) {
  let run = 0;
  return (r.ends || []).map((e, i) => { const a = [...e].sort((p, q) => arrowVal(q) - arrowVal(p)), t = a.reduce((x, v) => x + arrowVal(v), 0); run += t;
    return { n: i + 1, a, t, run, s7: a.filter(v => v == "7").length, s6: a.filter(v => v == "6").length }; }).filter(e => e.a.length);
}
const statusOf = r => !r.of ? "" : r.shot >= r.of ? `${r.of}/${r.of} arrows · round complete` : !r.shot ? "Not started" : `${r.shot}/${r.of} arrows · still shooting`;
function archerView(id, sid) {
  const { s, d, r, missing } = findArcher(id, sid);
  if (!s) return `<a class="back" href="#">← All live events</a><p class="empty">That event isn't listed.</p>`;
  const back = `<a class="back" href="#stop/${esc(id)}">← ${esc(s.name)}</a>`;
  if (!r) return back + (missing ? `<p class="empty">That archer isn't on this event's scoreboard.</p>` : `<p class="meta">Loading…</p>`);
  tab[id] = d.code;
  const E = endsOf(r), s7 = r.x ?? E.reduce((t, e) => t + e.s7, 0), s6 = r.six ?? E.reduce((t, e) => t + e.s6, 0), per = r.shot ? (r.run / r.shot).toFixed(2) : "–";
  const chip = v => `<span class="ach${v == "7" ? " a7" : v == "6" ? " a6" : ""}">${esc(v)}</span>`;
  const sh = navigator.canShare ? "Share scorecard" : "Download scorecard";
  /* Photo from Eyes on Score, for adults only: never youth divisions or Next Gen events */
  /* their photo, uploaded on the Commissioner page (never youth divisions or Next Gen) */
  const pic = YOUTH_DIVS.includes(baseDiv(d.code)) || s.kind == "nextgen" ? youthPhotoFor(PH, r.nm) : photoFor(PH, r.nm);
  return `${back}
    <div class="ap">
      <div class="aph"><div class="meta" style="letter-spacing:2px;color:#ffc72c">${esc([fmt(s.date, { weekday: "short", month: "short", day: "numeric" }), s.club].filter(Boolean).join(" · ").toUpperCase())}</div>
        <div class="apnm">${pic ? `<img class="apic" src="${esc(pic)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">` : ""}<div><h2>${esc(r.nm)}${flagOf(r, true)}${r.again ? ` <span class="again">${tryLabel(r.try || 2)}</span>` : ""}</h2>${clubOf(r) ? `<span class="clubh">${esc(clubOf(r))}</span>` : ""}</div></div>
        <div class="apc">${tagOf(d.code)}${r.bale ? `<span class="apt">Bale ${esc(r.bale)}</span>` : ""}${r.time ? `<span class="apt">${esc(r.time)}</span>` : ""}</div></div>
      <section class="apt1"><div class="apr"><div><div class="meta">TOTAL</div><div class="apn">${r.run ?? 0}</div></div><div class="aps">${esc(statusOf(r))}${r.paced ? `<br><span style="color:#9fc9ab">pace ${r.pace}</span>` : ""}</div></div>
        <div class="apg"><div><b>${s7 ?? 0}</b><span>7s</span></div><div><b>${s6 ?? 0}</b><span>6s</span></div><div><b>${per}</b><span>PER ARROW</span></div><div><b>${r.shot || 0}/${r.of || "–"}</b><span>ARROWS</span></div></div></section>
      ${E.length ? `<button class="btn reg apb" data-share="${esc(id)}/${esc(sid)}">⤴ ${sh}</button>` : ""}
      <section class="ape"><div class="apeh"><h3>Every arrow</h3><span class="meta">${E.length ? `${E.length} end${E.length == 1 ? "" : "s"}` : ""}</span></div>
        ${E.length ? `<div class="aerow aehd"><span>END</span><span>ARROWS</span><span>END</span><span>TOTAL</span></div>` + E.map(e => `<div class="aerow${e.n == 6 ? " half" : ""}"><span class="meta">${e.n}</span><span class="aea">${e.a.map(chip).join("")}</span><b>${e.t}</b><span class="meta">${e.run}</span></div>`).join("")
          : `<p class="meta" style="padding:0 12px 12px">No arrows scored yet.</p>`}</section>
      <p class="meta">Scores come straight from Eyes on Score as each end is entered.</p>
    </div>`;
}

/* The share image: 1080 × 1920, the shape of a phone screen */
async function shareCard(id, sid) {
  const { s, d, r } = findArcher(id, sid); if (!r) return;
  if (!document.getElementById("apfont")) { const l = document.createElement("link"); l.id = "apfont"; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600;700;800&display=swap"; document.head.appendChild(l); }
  try { await Promise.race([Promise.all(["108px Anton", "800 24px Inter", "600 24px Inter"].map(f => document.fonts.load(f))), new Promise(z => setTimeout(z, 2500))]); } catch {}
  const logo = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = "../img/ringer-logo.png"; });
  const W = 1080, H = 1920, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
  const AN = px => `${px}px Anton, Impact, sans-serif`, IN = (w, px) => `${w} ${px}px Inter, Arial, sans-serif`;
  const box = (x, y, w, h, rad, fill, stroke) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, rad) : g.rect(x, y, w, h); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 2; g.stroke(); } };
  const fit = (text, font, max, px) => { let p = px; do { g.font = font(p); if (g.measureText(text).width <= max) break; p -= 2; } while (p > 20); return p; };
  const txt = (t, x, y, font, color, align = "left") => { g.font = font; g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(t, x, y); };
  g.fillStyle = "#070708"; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * .85, H * .12, 0, W * .85, H * .12, W * .7); glow.addColorStop(0, "rgba(231,0,0,.32)"); glow.addColorStop(1, "rgba(231,0,0,0)"); g.fillStyle = glow; g.fillRect(0, 0, W, H);
  ["#1f3f8f", "#ffffff", "#e70000"].forEach((col, i) => { g.fillStyle = col; g.fillRect(i * W / 3, 0, W / 3 + 1, 16); });
  const P = 60; let y = 76;
  if (logo) { const lw = 128, lh = lw * logo.height / logo.width; g.drawImage(logo, P, y, lw, lh); }
  const m = /^\s*(\d{4})\s+(?:the\s+)?Ringer Series\s*[-–—:·]\s*(.+)$/i.exec(s.name || "");
  txt(m ? `THE RINGER SERIES · ${m[1]}` : (s.kindLabel || "TEXAS RINGER").toUpperCase(), P + 156, y + 26, IN(800, 22), "#ffc72c");
  const stop = (m ? m[2] : s.name).toUpperCase(); txt(stop, P + 156, y + 82, AN(fit(stop, AN, W - P * 2 - 156, 52)), "#ffffff");
  txt([fmt(s.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" }), r.time].filter(Boolean).join(" · "), P + 156, y + 118, IN(600, 24), "#b4b4bc");
  y = 300; const nm = r.nm.toUpperCase(); const np = fit(nm, AN, W - P * 2, 108); txt(nm, P, y + np * .9, AN(np), "#ffffff");
  y += np + 22; g.font = IN(700, 26); const dv = DIVISIONS[d.code]?.short || d.code, dw = g.measureText(dv).width + 36;
  box(P, y, dw, 50, 12, DIVISIONS[d.code]?.color || "#2a4a9e"); txt(dv, P + 18, y + 34, IN(700, 26), "#ffffff");
  let cx = P + dw + 12; for (const t of [r.bale ? "Bale " + r.bale : "", r.again ? tryLabel(r.try || 2) : ""].filter(Boolean)) { g.font = IN(600, 26); const w = g.measureText(t).width + 36; box(cx, y, w, 50, 12, null, "#4a4a50"); txt(t, cx + 18, y + 34, IN(600, 26), "#ffffff"); cx += w + 12; }
  y += 82; const E = endsOf(r), s7 = r.x ?? 0, s6 = r.six ?? 0;
  box(P, y, 560, 232, 32, "#111214", "#34343c"); txt("TOTAL", P + 32, y + 52, IN(700, 22), "#9a9aa2"); txt(String(r.run ?? 0), P + 28, y + 172, AN(128), "#ffffff"); txt(statusOf(r), P + 32, y + 210, IN(600, 24), "#9fc9ab");
  box(P + 580, y, W - P * 2 - 580, 111, 28, "#2a2205", "#6b5410"); txt("7s", P + 610, y + 68, IN(800, 26), "#ffc72c"); txt(String(s7), W - P - 30, y + 82, AN(64), "#ffffff", "right");
  box(P + 580, y + 121, W - P * 2 - 580, 111, 28, "#111214", "#34343c"); txt("6s", P + 610, y + 189, IN(800, 26), "#d6d6da"); txt(String(s6), W - P - 30, y + 203, AN(64), "#ffffff", "right");
  y += 260; const gh = 72 + Math.max(E.length, 1) * 60 + 20; box(P, y, W - P * 2, gh, 32, "#111214", "#34343c");
  const cols = { end: P + 30, a0: P + 96, aw: 116, et: W - P - 130, run: W - P - 30 };
  txt("END", cols.end, y + 46, IN(600, 20), "#77777e"); txt("ARROWS", cols.a0 + cols.aw * 2.5, y + 46, IN(600, 20), "#77777e", "center"); txt("END", cols.et, y + 46, IN(600, 20), "#77777e", "right"); txt("TOTAL", cols.run, y + 46, IN(600, 20), "#77777e", "right");
  let ry = y + 72;
  for (const e of E) {
    txt(String(e.n), cols.end, ry + 40, IN(600, 24), "#8a8a92");
    e.a.forEach((v, i) => { const bx = cols.a0 + i * cols.aw; box(bx, ry + 6, cols.aw - 12, 48, 12, v == "7" ? "#ffc72c" : v == "6" ? "#e9e9ee" : "#222228"); txt(v, bx + (cols.aw - 12) / 2, ry + 40, IN(700, 28), v == "7" || v == "6" ? "#111111" : "#ffffff", "center"); });
    txt(String(e.t), cols.et, ry + 40, IN(700, 30), "#ffffff", "right"); txt(String(e.run), cols.run, ry + 40, IN(600, 26), "#b4b4b4", "right");
    if (e.n == 6) { g.fillStyle = "#3b3b3e"; g.fillRect(P + 24, ry + 58, W - P * 2 - 48, 3); }
    ry += 60;
  }
  txt("texasringer", P, H - 70, AN(48), "#ffffff"); g.font = AN(48); const tw = g.measureText("texasringer").width; txt(".", P + tw, H - 70, AN(48), "#e70000"); txt("live", P + tw + g.measureText(".").width, H - 70, AN(48), "#ffffff");
  const spon = (infoOf(s).sponsors || [])[0];
  if (spon) { txt("SPONSORED BY", W - P, H - 106, IN(700, 18), "#8a8a92", "right"); txt(spon.n, W - P, H - 70, IN(800, fit(spon.n, px => IN(800, px), 420, 30)), "#ffffff", "right"); }
  const blob = await new Promise(res => c.toBlob(res, "image/png")); if (!blob) return;
  const file = new File([blob], `${r.nm.replace(/[^A-Za-z0-9]+/g, "-")}-${(m ? m[2] : s.name).replace(/[^A-Za-z0-9]+/g, "-")}-scorecard.png`.replace(/-+/g, "-"), { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: `${r.nm} · ${s.name}` }); return; } catch (e) { if (e && e.name == "AbortError") return; } }
  const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
}

function render() {
  const r = route();
  document.body.classList.toggle("bb", r.v == "tv" || r.v == "bales");
  if (!loaded) { $("#view").innerHTML = `<p class="meta">Loading live events…</p>`; return; }
  const scroll = scrollY;
  const a = document.activeElement, keep = a && a.id == "hq" ? { s: a.selectionStart, e: a.selectionEnd } : null;
  $("#view").innerHTML = r.v == "stop" ? stopView(r.id) : r.v == "a" ? archerView(r.id, r.sub) : r.v == "tv" ? tvView(r.id) : r.v == "bales" ? baleView(r.id) : hubView();
  if (r.v == "calendar" && !calJumped) { calJumped = true; const c = $("#calendar"); if (c) { c.scrollIntoView(); return; } }
  if (keep) { const n = $("#hq"); if (n) { n.focus(); try { n.setSelectionRange(keep.s, keep.e); } catch {} } }
  if (r.v != "hub") scrollTo(0, scroll);
}

/* ---------- refresh loops ---------- */
let pollT = null;
async function refreshStop(id) { await loadBoard(id); if (route().id == id) render(); }
async function refreshHub() {
  await checkEosLive();
  await Promise.all(stops.filter(isLive).map(s => loadBoard(s.id)));
  if (route().v == "hub") render();
}
function schedule() {
  clearTimeout(pollT);
  const r = route();
  if (r.id) {
    const s = stops.find(x => x.id == r.id);
    if (s && s.provider == "eos2") liveSocket(s.tid);
    const ms = socket && socket.connected ? POLL_MS : POLL_NOSOCK_MS;
    pollT = setTimeout(async () => { if (visible()) await refreshStop(r.id); schedule(); }, ms);
  } else pollT = setTimeout(async () => { if (visible()) await refreshHub(); schedule(); }, HUB_MS);
}
async function go() {
  { const h = location.hash.slice(1); if (["results", "scoreboard", "bales"].includes(h)) { location.replace("ringer/#" + h); return; } }
  const r = route();
  render();
  if (r.id) { await Promise.all([checkEosLive(), loadBoard(r.id)]); render(); } else await refreshHub();
  schedule();
}

/* ---------- start: series stops and the Ringer's live status from Firebase ---------- */
async function start() {
  const C = window.RINGER_CONFIG || {}, fc = C.firebaseConfig || {};
  const ready = async () => { if (!loaded) { loaded = true; await go(); } else render(); };
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) {
    try { const L = JSON.parse(localStorage.getItem("rfSeriesLocal") || "{}"); rawStops = L.stops || []; pulled = L.results || {}; aliases = pulled[ALIAS_DOC] || null; } catch {}
    evItems = Object.entries(localGet(LOCAL_EVENTS)).map(([id, v]) => asLiveItem({ id, ...v }));
    updates = {}; Object.entries(localGet(LOCAL_UPDATES)).forEach(([k, v]) => updates[k] = cleanUpdates(v)); merge();
    infos = {}; Object.entries(localGet(LOCAL_INFO)).forEach(([k, v]) => infos[k] = cleanInfo(v));
    await ready(); return;
  }
  try {
    const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
    const db = fs.getFirestore(app.initializeApp(fc));
    /* Wait for both the series stops and the tournaments before the first screen */
    let waiting = 2; const one = () => { if (--waiting == 0) ready(); else if (waiting < 0) render(); };
    fs.onSnapshot(fs.collection(db, "series", SID, "stops"), s => { rawStops = s.docs.map(d => ({ id: d.id, ...d.data() })); merge(); one(); }, () => one());
    fs.onSnapshot(fs.collection(db, "events"), s => { evItems = s.docs.map(d => asLiveItem({ id: d.id, ...d.data() })); merge(); one(); }, () => one());
    watchPhotos(fs, db, m => { PH = m; if (loaded && route().v == "a") render(); });
    watchClubs(fs, db, m => { CL = m; if (loaded) render(); });
    fs.onSnapshot(fs.collection(db, "eventInfo"), s => { infos = {}; s.docs.forEach(d => infos[d.id] = cleanInfo(d.data())); if (loaded) render(); }, () => {});
    fs.onSnapshot(fs.collection(db, "updates"), s => { updates = {}; s.docs.forEach(d => updates[d.id] = cleanUpdates(d.data())); if (loaded) render(); }, () => {});
    fs.onSnapshot(fs.collection(db, "series", SID, "results"), s => { pulled = {}; s.docs.forEach(d => pulled[d.id] = d.data()); aliases = pulled[ALIAS_DOC] || null; }, () => {});
    fs.onSnapshot(fs.doc(db, "league", "live"), d => { const x = d.exists() ? d.data() : {}; ringerAt = +x.at || 0; ringerSeason = String(x.season || ""); if (loaded && route().v == "hub") render(); }, () => {});
  } catch { await ready(); }
}

document.addEventListener("input", e => { if (e.target.id == "hq") { hq = e.target.value; clearTimeout(render.qt); render.qt = setTimeout(render, 200); } });
document.addEventListener("click", e => {
  const shb = e.target.closest("[data-share]");
  if (shb) { const [sid0, aid] = shb.dataset.share.split("/"); shb.disabled = true; shareCard(sid0, aid).finally(() => { shb.disabled = false; }); return; }
  if (e.target.closest("[data-hqclear]")) { hq = ""; render(); const n = $("#hq"); if (n) n.focus(); return; }
  const cn = e.target.closest("[data-calnav]");
  if (cn) { const v = cn.dataset.calnav; calMonth = v == "today" ? thisMonth() : shiftMonth(calMonth || thisMonth(), +v); render(); const c = $("#calendar"); if (c && c.getBoundingClientRect().top < 0) c.scrollIntoView(); return; }
  const f = e.target.closest("[data-fol]");
  if (f) { const k = f.dataset.fol; follow = follow.includes(k) ? follow.filter(x => x != k) : [...follow, k]; try { localStorage.setItem("rfLiveFollow", JSON.stringify(follow)) } catch {} render(); return; }
  if (e.target.closest("[data-upall]")) { upAll = !upAll; render(); return; }
  const t = e.target.closest("[data-tab]"); if (t) { const r = route(); tab[r.id] = t.dataset.tab; render(); return; }
  if (e.target.closest("[data-tvfs]")) { const el = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen && el.requestFullscreen())?.catch?.(() => {}); }
});
addEventListener("hashchange", () => { tvPage = 0; calJumped = false; scrollTo(0, 0); go(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState == "visible" && loaded) go(); });
start();

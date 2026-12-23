/* =====================================================================
   Scoring connector: Eyes on Score, new server (eyesonscore.online)
   Same job and same output as eos.js: turns a tournament into the site's
   standard results format, so nothing else on the site changes.

   { divisions: [ { code, name,
       qualification: [ { name, rank, score, x, six, run, shot, of, bale, tc, sid, tid } ],
       bracket: { rounds: [] } } ] }

   Public reads need no sign-in. Browser requests only work once Eyes on
   Score adds texasringer.live to their list of allowed websites (CORS).
   Elimination brackets: not read yet; waiting for a real filled-in
   sample of GET /tournaments/:id/bracket from Eyes on Score.
   ===================================================================== */

/* The API's address. Eyes on Score moved it here on 13 Dec 2026 (the old railway.app address is a temporary forward). */
export const EOS2_API = "https://api.eyesonscore.online";

export async function eos2Get(path) {
  let r;
  try { r = await fetch(EOS2_API + path, { cache: "no-store" }); }
  catch (e) {
    throw new Error("Couldn't reach the new Eyes on Score server. If this keeps happening, Eyes on Score still needs to add texasringer.live to their allowed websites.");
  }
  const j = await r.json().catch(() => ({}));
  if (r.status == 404) throw new Error("Tournament not found. Check the ID, and that the host made the tournament public.");
  if (!j.success) throw new Error(j.error || `Eyes on Score error (${r.status})`);
  return j.data;
}

/* Every public tournament whose name contains the search words (live, upcoming and finished),
   for the commissioner to pick from. Live events first, then upcoming (soonest first), then finished (newest first).
   Only "live"-source tournaments: the pre-2026 archive copies can't be scored live. */
export async function searchTournaments(q, get = eos2Get) {
  q = String(q || "").trim(); if (!q) return [];
  const one = async st => {
    const got = [];
    for (let page = 1; page <= 3; page++) {
      const d = await get(`/tournaments/public?status=${st}&search=${encodeURIComponent(q)}&page=${page}&limit=20`);
      const items = (d && d.items) || []; got.push(...items.map(x => ({ ...x, _st: st })));
      if (items.length < 20) break;
    }
    return got;
  };
  const all = (await Promise.all(["live", "upcoming", "completed"].map(st => one(st).catch(e => { if (st == "upcoming") throw e; return []; })))).flat();
  const seen = new Set(), out = [];
  for (const x of all) {
    if (x.source && x.source != "live") continue;
    const id = String(x.id); if (seen.has(id)) continue; seen.add(id);
    out.push({ id, name: String(x.tournamentName || "").trim(), date: String(x.startDate || "").slice(0, 10),
               phase: x._st, club: String(x.clubName || x.venue || "").trim() });
  }
  const rank = { live: 0, upcoming: 1, completed: 2 };
  return out.sort((a, b) => rank[a.phase] - rank[b.phase] || (a.phase == "completed" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}

/* A tournament's shooting times (line times) from its public registration info:
   [{ date: "2026-12-04", time: "14:00", name: "Friday 2pm", capacity, occupancy }], in order.
   The server stores line times as clock times, so the date and time are read as written. */
export async function fetchLineTimes(id, get = eos2Get) {
  const d = await get(`/tournaments/${encodeURIComponent(id)}/registration/info`);
  return ((d && d.slots) || []).map(x => ({ date: String(x.slotDate || "").slice(0, 10), time: (String(x.slotTime || "").match(/T(\d\d:\d\d)/) || [])[1] || "",
    name: String(x.slotName || "").trim(), capacity: +x.capacity || 0, occupancy: +x.occupancy || 0 }))
    .filter(x => x.date || x.name).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/* Which of these tournaments Eyes on Score is scoring right now. Uses its list of live tournaments, plus
   each tournament's own scoreboard status: a tournament scored before its listed start date stays in
   the "upcoming" list even while scores are coming in. */
export async function liveTournaments(tids, get = eos2Get) {
  const ids = new Set();
  try {
    for (let page = 1; page <= 3; page++) {
      const d = await get(`/tournaments/public?status=live&page=${page}&limit=20`);
      ((d && d.items) || []).forEach(x => (!x.source || x.source == "live") && ids.add(String(x.id)));
      if (((d && d.items) || []).length < 20) break;
    }
  } catch {}
  await Promise.all([...new Set((tids || []).map(String))].filter(t => t && !ids.has(t)).map(async t => {
    try {
      const d = await get(`/tournaments/${encodeURIComponent(t)}/scoreboard`);
      const st = String((d && d.tournament && d.tournament.qualificationStatus) || "").toLowerCase();
      if (st == "live" || st == "in_progress" || st == "active") ids.add(t);
    } catch {}
  }));
  return ids;
}

/* An archer's registration photo on Eyes on Score (only its own photo paths) */
export const photoUrl = p => typeof p == "string" && /^\/tournaments\/\d+\/registration-photo\/\d+$/.test(p) ? EOS2_API + p : "";

/* Eyes on Score's own registration page for a tournament (new server) */
export const eos2RegisterUrl = id => `https://www.eyesonscore.online/register/${encodeURIComponent(id)}`;

/* Finds a public tournament's id by its exact name */
export async function findTournamentId(name, get = eos2Get) {
  const want = String(name || "").trim().toLowerCase();
  for (const st of ["live", "upcoming", "completed"]) {
    for (let page = 1; page <= 5; page++) {
      const d = await get(`/tournaments/public?status=${st}&search=${encodeURIComponent(name)}&page=${page}&limit=20`);
      const items = (d && d.items) || [];
      const t = items.find(x => x.source == "live" && String(x.tournamentName).trim().toLowerCase() == want);
      if (t) return String(t.id);
      if (items.length < 20) break;
    }
  }
  throw new Error(`Couldn't find a public tournament named "${name}" on the new Eyes on Score server`);
}

/* Division code from the new server's age group + bow class, e.g.
   ("U13", "Barebow") -> "BB13", ("Senior", "Freestyle") -> "FC", ("Adult", "Bowhunter Freestyle") -> "BH".
   Returns null for anything that isn't one of the allowed divisions. */
export function mapGroup(divisionName, bowClassName, allowed) {
  const b = String(bowClassName || "").toLowerCase(), a = String(divisionName || "").toLowerCase();
  const both = a + " " + b;
  if (/limited|longbow|crossbow/.test(both)) return null;   /* classes the Ringer doesn't run */
  const bow = /\btrad/.test(both) ? "TR"
    : /bowhunter/.test(both) ? "BH"
    : /barebow/.test(both) ? "BB"
    : /compound|freestyle/.test(both) ? "FC"
    : /recurve/.test(both) ? "RC" : null;
  if (!bow) return null;
  const age = /\b10\s*u\b|\bu\s*-?\s*10\b/.test(both) ? "10" : /\b13\s*u\b|\bu\s*-?\s*13\b/.test(both) ? "13" : /\b17\s*u\b|\bu\s*-?\s*17\b/.test(both) ? "17" : null;
  let code;
  if (age) code = bow + age;
  else if (!a.trim() || /\b(adult|senior|open|men|women|male|female)\b/.test(a) && !/\d\d\+|\bu\s*\d|\d+\s*u\b|youth|junior|young|silver|golden|master|veteran|super|cub/.test(a)) code = bow;
  else return null; /* other age groups (U15, 50+, Youth...) aren't Ringer divisions */
  return allowed.includes(code) ? code : null;
}

/* Options (same as eos.js): tournamentId, mapDivision (optional: (division, bowClass) -> code),
   allowed (division codes this event runs), get, cleanName, sessionCode */
export async function fetchEvent({ tournamentId, allowed, mapDivision, get = eos2Get, cleanName = s => String(s || "").trim(),
                                   sessionCode = () => "", genders = false }) {
  const d = await get(`/tournaments/${encodeURIComponent(tournamentId)}/scoreboard`);
  const t = d.tournament || {};
  const keys = (t.scoring && t.scoring.keys) || [];
  const top = keys[0], second = keys[1];               /* "7" and "6" at the Ringer */
  const of = (+t.rounds || 1) * (+t.totalEnds || 0) * (+t.arrowsPerEnd || 0);
  const timeName = Object.fromEntries((d.times || []).map(x => [x.id, x.name]));
  const timeSlot = Object.fromEntries((d.times || []).map((x, i) => [x.id, i]));   /* shooting lines in order */
  /* genders: a group set up as Male or Female becomes its own division, "BB" -> "BBM" / "BBW" (Ringer Series) */
  const gOf = g => { const v = String(g || "").trim(); return /^(m|male|men|man|boys?)$/i.test(v) ? "M" : /^(f|w|female|women|woman|girls?)$/i.test(v) ? "W" : ""; };
  const map = mapDivision || ((dv, bc, gender) => { const c = mapGroup(dv, bc, allowed || []); const g = genders && c ? gOf(gender) : ""; return c && g ? c + g : c; });
  const byCode = {};
  for (const g of d.standings || []) {
    const dv = g.division && g.division.name, bc = g.bowClass && g.bowClass.name;
    const code = map(dv, bc, g.gender);
    if (!code) continue;
    const label = [dv, bc, g.gender].filter(Boolean).join(" ");
    const out = byCode[code] = byCode[code] || { code, name: label, qualification: [], bracket: { rounds: [] } };
    if (!out.name.includes(label)) out.name += " + " + label;   /* men and women merged into one field */
    for (const a of g.archers || []) {
      const name = cleanName([a.firstName, a.lastName].filter(Boolean).join(" "));
      if (!name) continue;
      const arrows = (a.ends || []).flatMap(e => e.arrows || []).filter(v => v !== null && v !== "");
      const shot = arrows.length;
      const done = of > 0 && shot >= of;
      out.qualification.push({
        name, rank: +a.rank || 0,
        score: done ? +a.totalScore || 0 : 0, run: +a.totalScore || 0,
        x: top != null ? arrows.filter(v => String(v) == top).length : null,       /* 7s */
        six: second != null ? arrows.filter(v => String(v) == second).length : null, /* 6s */
        shot, of, bale: a.bale || "", tc: sessionCode(timeName[a.timeId] || ""), time: timeName[a.timeId] || "", slot: timeSlot[a.timeId] ?? 0,
        sid: String(a.id || ""), tid: String(t.id || tournamentId), photo: photoUrl(a.photoUrl), athleteKey: /^[0-9a-f]{20}$/.test(a.athleteKey || "") ? a.athleteKey : "", club: String(a.club || "").replace(/\s+/g, " ").trim().slice(0, 60), state: String(a.state || "").trim().slice(0, 40),
        ends: (a.ends || []).map(e => (e.arrows || []).filter(v => v !== null && v !== "").map(String))   /* every arrow, end by end */
      });
    }
  }
  /* shooting lines in order, with Eyes on Score's status for each (live / paused / complete) */
  const lines = (d.times || []).map((x, i) => ({ id: x.id, name: x.name || "", status: String(x.status || "").toLowerCase(), slot: i }));
  return { divisions: Object.values(byCode), lines, tournament: { id: t.id, name: t.tournamentName, status: t.qualificationStatus } };
}

/* ---- Archive: finished events (including everything moved over from the old server) ----
   GET /archive/events/:id/results -> { event, groups:[{ bow, className, gender, label, entries:[...] }], matches }
   entries: { name, place (qualification), finalPlace, total, tieCounts [7s, 6s], bales, elimination{ medal, roundReached } } */
export const fetchArchive = id => eos2Get(`/archive/events/${encodeURIComponent(id)}/results`);

/* Lists finished events whose name matches, newest first: [{ id, source, name, date }] */
export async function listArchives(search, get = eos2Get) {
  const out = [], seen = new Set();
  for (let page = 1; page <= 5; page++) {
    const d = await get(`/tournaments/public?status=completed&search=${encodeURIComponent(search)}&page=${page}&limit=20`);
    const items = (d && d.items) || [];
    for (const x of items) {
      const k = x.source + ":" + x.id; if (seen.has(k)) continue; seen.add(k);
      out.push({ id: String(x.id), source: x.source, name: String(x.tournamentName || "").trim(), date: String(x.startDate || "").slice(0, 10) });
    }
    if (items.length < 20) break;
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/* ---- Final results from the archive, in the standard format (qualification + brackets) ----
   Used for events whose live bracket isn't readable yet, and to fill final results after an event.
   Archive matches: { groupKey, round: "R16"|"QF"|"SF"|"F", medal: "gold"|"bronze"|null, winnerKey,
                      a: { entryKey, total, ends[] }, b: {...} }.
   First-round byes aren't listed in the archive, so they're added from the seeds. */
const SEED_PAIRS = [[1, 16], [8, 9], [5, 12], [4, 13], [3, 14], [6, 11], [7, 10], [2, 15]];
const ROUND_NAMES = { R16: "1/8th Round", QF: "Quarterfinal", SF: "Semifinal", F: "Finals" };
export function archiveToStandard(data, { allowed, cleanName = s => String(s || "").trim(), endsPerMatch = 3 } = {}) {
  const divisions = [];
  for (const g of data.groups || []) {
    const code = mapGroup(g.className, g.bow || g.key, allowed || []);
    if (!code) continue;
    const E = new Map((g.entries || []).map(e => [e.key, e]));
    const P = e => e ? { name: cleanName(e.name), seed: +e.place || 0 } : null;
    const qualification = (g.entries || []).filter(e => e.name && e.total > 0).map(e => ({
      name: cleanName(e.name), rank: +e.place || 0, score: +e.total || 0, run: +e.total || 0,
      x: (e.tieCounts || [])[0] ?? null, six: (e.tieCounts || [])[1] ?? null, shot: 0, of: 0,
      bale: ((e.bales || [])[0] || {}).bale || "", tc: "", sid: e.key || "", tid: (data.event && data.event.key) || "" }));
    const ms = (data.matches || []).filter(m => m.groupKey == g.key);
    const side = (s, m) => { const e = s && E.get(s.entryKey); if (!e) return { name: "BYE" };
      return { ...P(e), winner: m.winnerKey == s.entryKey, sc: s.total ?? null, ends: Array.isArray(s.ends) ? s.ends.length : (s.n ?? endsPerMatch), of: endsPerMatch, bale: "", ts: "" }; };
    const rounds = [];
    for (const r of ["R16", "QF", "SF", "F"]) {
      let L = ms.filter(m => m.round == r).sort((x, y) => (x.medal == "gold" ? 0 : 1) - (y.medal == "gold" ? 0 : 1));
      if (!L.length) continue;
      let matches = L.map(m => ({ a: side(m.a, m), b: side(m.b, m) }));
      if (r == "R16") {
        /* lay the first round out by seed pairs, adding byes for seeds without an opponent */
        const bySeed = new Map(); matches.forEach(m => [m.a, m.b].forEach(p => p && p.seed && bySeed.set(p.seed, m)));
        const seedOf = new Map((g.entries || []).filter(e => e.place >= 1 && e.place <= 16).map(e => [+e.place, e]));
        matches = SEED_PAIRS.map(([lo, hi]) => bySeed.get(lo) || bySeed.get(hi)
          || { a: seedOf.has(lo) ? { ...P(seedOf.get(lo)), winner: true, sc: null, ends: 0, of: endsPerMatch } : { name: "BYE" },
               b: seedOf.has(hi) ? { ...P(seedOf.get(hi)), winner: !seedOf.has(lo), sc: null, ends: 0, of: endsPerMatch } : { name: "BYE" } });
      }
      rounds.push({ name: ROUND_NAMES[r], matches });
    }
    divisions.push({ code, name: g.label || g.key, qualification, bracket: { rounds } });
  }
  return { divisions };
}
export async function fetchArchiveEvent({ archiveId, allowed, cleanName }) {
  return archiveToStandard(await fetchArchive(archiveId), { allowed, cleanName });
}

/* Finds an archived event's id by its exact name (for leagues after their event is archived) */
export async function findArchiveId(name, get = eos2Get) {
  const want = String(name || "").trim().toLowerCase();
  const L = await listArchives(name, get);
  const t = L.find(x => x.source == "archive" && x.name.toLowerCase() == want);
  if (!t) throw new Error(`Couldn't find an archived event named "${name}"`);
  return t.id;
}

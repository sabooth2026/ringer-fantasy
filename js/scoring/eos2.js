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

/* The API's address. If Eyes on Score moves it (e.g. to api.eyesonscore.online), change it here. */
export const EOS2_API = "https://api-production-e9a9.up.railway.app";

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
  const age = /\b13\s*u\b|\bu\s*-?\s*13\b/.test(both) ? "13" : /\b17\s*u\b|\bu\s*-?\s*17\b/.test(both) ? "17" : null;
  let code;
  if (age) code = bow + age;
  else if (!a.trim() || /\b(adult|senior|open|men|women|male|female)\b/.test(a) && !/\d\d\+|\bu\s*\d|\d+\s*u\b|youth|junior|young|silver|golden|master|veteran|super|cub/.test(a)) code = bow;
  else return null; /* other age groups (U15, 50+, Youth...) aren't Ringer divisions */
  return allowed.includes(code) ? code : null;
}

/* Options (same as eos.js): tournamentId, mapDivision (optional: (division, bowClass) -> code),
   allowed (division codes this event runs), get, cleanName, sessionCode */
export async function fetchEvent({ tournamentId, allowed, mapDivision, get = eos2Get, cleanName = s => String(s || "").trim(),
                                   sessionCode = () => "" }) {
  const d = await get(`/tournaments/${encodeURIComponent(tournamentId)}/scoreboard`);
  const t = d.tournament || {};
  const keys = (t.scoring && t.scoring.keys) || [];
  const top = keys[0], second = keys[1];               /* "7" and "6" at the Ringer */
  const of = (+t.rounds || 1) * (+t.totalEnds || 0) * (+t.arrowsPerEnd || 0);
  const timeName = Object.fromEntries((d.times || []).map(x => [x.id, x.name]));
  const map = mapDivision || ((dv, bc) => mapGroup(dv, bc, allowed || []));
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
        shot, of, bale: a.bale || "", tc: sessionCode(timeName[a.timeId] || ""), time: timeName[a.timeId] || "",
        sid: String(a.id || ""), tid: String(t.id || tournamentId)
      });
    }
  }
  return { divisions: Object.values(byCode), tournament: { id: t.id, name: t.tournamentName, status: t.qualificationStatus } };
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

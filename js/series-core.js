/* =====================================================================
   The Ringer Series: shared helpers for the public page and the
   Commissioner tools.
   Archer names are matched by a loose key ("Jon Starks Jr." -> "jon-starks").
   Name merges made by the commissioner are saved in the results collection
   as a document named "_aliases" (publicly readable, commissioner-only
   writes, same rules as results):
     { map: { "jonathan-starks": "jon-starks" },   spelling key -> archer key
       names: { "jon-starks": "Jon Starks" },       archer key -> name to show
       no: [ "jon-starks|john-starks" ] }            pairs marked "not the same person"
   ===================================================================== */

export const ALIAS_DOC = "_aliases";

export const nameKey = n => String(n || "").toLowerCase()
  .replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\b(jr|sr|ii|iii|iv)\b\.?/g, " ")
  .replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim().replace(/ /g, "-");

/* Follows merges to the archer's main key (merges can chain: A -> B -> C) */
export function canonKey(k, al) {
  const map = (al && al.map) || {};
  for (let i = 0; i < 8 && map[k] && map[k] != k; i++) k = map[k];
  return k;
}

/* Key and display name for a name as spelled in a stop's results */
export function resolveName(name, al) {
  const k = canonKey(nameKey(name), al);
  return { k, name: (al && al.names && al.names[k]) || name };
}

const lev = (a, b) => {
  if (a == b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};

/* Common nicknames, so "Andy Love" and "Andrew Love" are suggested as the same archer */
const NICK = [["andrew","andy","drew"],["william","bill","will","billy","liam"],["robert","bob","rob","bobby","robbie"],["michael","mike","mikey"],
  ["james","jim","jimmy","jamie"],["richard","rick","rich","dick","ricky"],["thomas","tom","tommy"],["joseph","joe","joey"],["charles","chuck","charlie"],
  ["christopher","chris"],["daniel","dan","danny"],["david","dave"],["steven","steve"],["stephen","steve"],["matthew","matt"],["anthony","tony"],["edward","ed","eddie","ted"],
  ["jonathan","jon","john","johnny"],["john","jack","johnny"],["nicholas","nick"],["benjamin","ben"],["samuel","sam"],["alexander","alex"],["zachary","zach","zack"],
  ["joshua","josh"],["jacob","jake"],["timothy","tim"],["kenneth","ken","kenny"],["ronald","ron"],["donald","don"],["gregory","greg"],["jeffrey","jeff"],["patrick","pat"],
  ["elizabeth","liz","beth","betsy","lizzy"],["katherine","kate","katie","kathy"],["catherine","cathy","kate","katie"],["jennifer","jen","jenny"],["margaret","maggie","meg","peggy"],
  ["rebecca","becky"],["deborah","debbie","deb"],["patricia","pat","patty","trish"],["victoria","vicky","tori"],["samantha","sam"],["alexandra","alex"],["susan","sue","susie"],
  ["kimberly","kim"],["jessica","jess"],["christine","chris"],["vivian","viv"],["catalina","cat"],["nathan","nate"],["nathaniel","nate","nathan"],["spencer","spanky"]];
const NICKSET = new Map(); NICK.forEach(g => g.forEach(n => { const s = NICKSET.get(n) || new Set(); g.forEach(x => s.add(x)); NICKSET.set(n, s); }));
const nickOf = (a, b) => !!(NICKSET.get(a) && NICKSET.get(a).has(b));

/* Do two name keys look like the same person? ("jon-starks" / "jonathan-starks", "chris-ott" / "chris-otto") */
export function looksSame(a, b) {
  if (a == b) return false;
  const A = a.split("-"), B = b.split("-");
  const fa = A[0], fb = B[0], la = A[A.length - 1], lb = B[B.length - 1];
  if (la == lb && fa && fb) {
    if (fa.startsWith(fb) || fb.startsWith(fa)) return true;   /* Jon / Jonathan, Chris / Christopher */
    if (nickOf(fa, fb)) return true;                         /* Andy / Andrew, Bill / William */
    if (lev(fa, fb) <= 1 && Math.min(fa.length, fb.length) >= 3) return true; /* typo in the first name */
  }
  if (fa == fb && la && lb && lev(la, lb) <= 2 && Math.min(la.length, lb.length) >= 4) return true; /* typo in the last name */
  return a.length >= 8 && lev(a, b) <= 2;
}

/* Ringer Series: one score per archer per stop. If an archer shot the same stop more than once,
   keep only their best finished round (ties: more 7s); until one is finished, keep the round
   with the most arrows shot. f: { key, done, score, x, shot } read a row. */
export function bestPerArcher(rows, f, opt = {}) {
  const m = new Map();
  for (const r of rows) {
    const k = f.key(r), b = m.get(k);
    if (!b) { m.set(k, r); continue; }
    const rd = !!f.done(r), bd = !!f.done(b);
    const better = rd != bd ? rd : rd ? (f.score(r) - f.score(b) || f.x(r) - f.x(b)) > 0 : (f.shot(r) - f.shot(b) || f.score(r) - f.score(b)) > 0;
    if (better) m.set(k, r);
  }
  if (!opt.open) return [...m.values()];
  /* open: also list a round that's still to shoot or in progress for an archer whose shown round is
     finished. It's marked try: 2, 3, … (its place among the archer's rounds at this stop, by shooting
     line when f.slot is given). Once it's finished, only the archer's best round shows. */
  const slot = r => (f.slot ? +f.slot(r) || 0 : 0), tries = new Map();
  rows.forEach((r, i) => { const k = f.key(r); (tries.get(k) || tries.set(k, []).get(k)).push([slot(r), i, r]); });
  const nth = (k, r) => tries.get(k).sort((a, b) => a[0] - b[0] || a[1] - b[1]).findIndex(t => t[2] === r) + 1;
  const open = new Map();
  for (const r of rows) {
    const k = f.key(r), best = m.get(k);
    if (f.done(r) || best === r || !f.done(best)) continue;
    const o = open.get(k);
    if (!o || (f.shot(r) - f.shot(o) || f.score(r) - f.score(o) || slot(o) - slot(r)) > 0) open.set(k, r);
  }
  return [...m.values(), ...[...open.entries()].map(([k, r]) => Object.assign(r, { again: true, try: nth(k, r) }))];
}
/* "2nd Try", "3rd Try", … */
export const tryLabel = n => { const v = n % 100, s = v >= 11 && v <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"; return `${n}${s} Try`;
}

/* Live ranking: one list per division. A finished archer is placed by their final score. An archer
   still shooting is placed by pace (score so far ÷ arrows shot × arrows in the round) once they have
   shot PACE_MIN arrows; before that they sit below everyone placed, then archers who haven't started.
   A finished archer stays ahead of a shooter on the same pace. Rows with no arrow count are treated as
   finished. Adds to each row: rk (null if not started), pace, shooting, paced, started.
   g = { score, x, shot, of, name } getters. */
export const PACE_MIN = 10;
export function paceRank(rows, g) {
  const R = rows.map(r => {
    const sc = +g.score(r) || 0, sh = +g.shot(r) || 0, of = +g.of(r) || 0, x = +g.x(r) || 0;
    const done = !of || sh >= of, paced = !done && sh >= PACE_MIN, started = done || sh > 0;
    const pace = done ? sc : paced ? Math.round(sc / sh * of) : null;
    return { r, sc, sh, x, done, paced, started, pace, grp: done || paced ? 0 : started ? 1 : 2, nm: String(g.name(r) || "") };
  });
  R.sort((a, b) => a.grp - b.grp || (a.grp == 0 && (b.pace - a.pace || b.done - a.done)) || b.sc - a.sc || b.x - a.x || a.nm.localeCompare(b.nm));
  return R.map((o, i) => {
    const p = R[i - 1], tie = p && o.done && p.done && p.sc == o.sc && p.x == o.x;
    o.rk = !o.started ? null : tie ? p.rk : i + 1;
    return Object.assign(o.r, { rk: o.rk, pace: o.pace, shooting: !o.done && o.started, paced: o.paced, started: o.started });
  });
}

/* ---- Eyes on Score athlete codes (athleteKey) ----
   Eyes on Score gives each person a permanent 20-character code that stays the same at every event.
   One email can cover a whole family, so a code alone never decides anything (Eyes on Score's rule):
   two spellings join automatically only when they share a code, never shot the same stop, and their
   first names match ("Liz Ginebaugh" / "Liz Ginebaugh-Smith", "Andy Love" / "Andrew Love"). Brothers and
   sisters on a parent's email have different first names, so they stay apart. The commissioner can undo a
   join with "Different people" (stored in the alias doc's "no" list).
   Results rows carry the code as their 7th value: [name, score, x, six, shot, of, code]. */
export const okCode = c => /^[0-9a-f]{20}$/.test(String(c || ""));
const firstSame = (a, b) => {
  const fa = a.split("-")[0], fb = b.split("-")[0];
  if (!fa || !fb) return false;
  return fa == fb || nickOf(fa, fb) || (Math.min(fa.length, fb.length) >= 3 && (fa.startsWith(fb) || fb.startsWith(fa)));
};
export const codeNamesMatch = (a, b) => a != b && (firstSame(a, b) || looksSame(a, b));

/* Rows of a results doc as { stop division code: rows } */
const rowsOf = r => { try { return typeof r.divs == "string" ? JSON.parse(r.divs) : r.divs || {}; } catch { return {}; } };

let memoSig = "", memoOut = null;
/* The alias doc plus automatic joins by code. Returns { map, names, no, auto: [[from, to], …] }. */
export function withCodes(results, al) {
  al = al || { map: {}, names: {}, no: [] };
  const R = results || {};
  const sig = JSON.stringify([al.at || 0, Object.keys(al.map || {}).length, (al.no || []).length, Object.entries(R).map(([k, v]) => k + ":" + ((v && v.at) || 0) + ":" + ((v && v.divs && v.divs.length) || 0))]);
  if (sig == memoSig && memoOut) return memoOut;
  const byCode = {}, uses = {};
  for (const [id, r] of Object.entries(R)) {
    if (id == ALIAS_DOC || !r || !r.divs) continue;
    for (const rows of Object.values(rowsOf(r))) for (const row of rows || []) {
      const k = nameKey(row && row[0]); if (!k) continue;
      (uses[k] = uses[k] || new Set()).add(id);
      if (!okCode(row[6])) continue;
      const m = byCode[row[6]] = byCode[row[6]] || {};
      (m[k] = m[k] || new Set()).add(id);
    }
  }
  const map = { ...(al.map || {}) }, no = new Set(al.no || []), auto = [], A = { map };
  for (const m of Object.values(byCode)) {
    const ks = Object.keys(m).sort((a, b) => (uses[b].size - uses[a].size) || a.localeCompare(b));   /* most-used spelling first */
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      if ([...m[a]].some(s => m[b].has(s))) continue;                     /* both at one stop: two people on one family email */
      if (!codeNamesMatch(a, b)) continue;
      const ca = canonKey(a, A), cb = canonKey(b, A);
      if (ca == cb) continue;
      const P = (x, y) => no.has([x, y].sort().join("|"));
      if (P(ca, cb) || P(a, b) || P(a, cb) || P(ca, b)) continue;
      map[cb] = ca; auto.push([cb, ca]);
    }
  }
  memoSig = sig; memoOut = { ...al, map, names: al.names || {}, no: al.no || [], auto };
  return memoOut;
}

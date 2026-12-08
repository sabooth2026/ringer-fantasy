/* =====================================================================
   Texas Ringer and Next Gen results from the Eyes on Score archive:
   loading, tidying names, all-time records and archer histories.
   Used by /ringer/, /nextgen/ and /archers/.
   ===================================================================== */
import { fetchArchive, listArchives } from "./scoring/eos2.js";
import { nameKey } from "./series-core.js";

export { nameKey };

/* "KEVIN JENSEN" / "Dan weiss" -> "Kevin Jensen" / "Dan Weiss"; mixed case like "McKay" is kept */
export const fixCase = n => String(n || "").trim().replace(/\s+/g, " ").split(" ").map(w =>
  w == w.toUpperCase() || w == w.toLowerCase() ? w.toLowerCase().replace(/(^|[-'’])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : w).join(" ");

export const KINDS = {
  ringer: n => /texas ringer/i.test(n) && !/next\s*gen|prep|series|test/i.test(n),
  nextgen: n => /next\s*gen/i.test(n),
};
export const kindOf = name => KINDS.nextgen(name) ? "nextgen" : KINDS.ringer(name) ? "ringer" : null;

/* Division of an archive group: bow code, age ("Adult", "17U", "13U" or the original label) and a tidy label */
export function groupInfo(g) {
  const s = (g.bow || "") + " " + (g.label || "");
  const bow = /bowhunter/i.test(s) ? "BH" : /barebow/i.test(s) ? "BB" : /trad/i.test(s) ? "TR" : /compound|freestyle/i.test(s) ? "FC" : /recurve/i.test(s) ? "RC" : null;
  const c = String(g.className || "");
  const age = /adult|open|senior/i.test(c) ? "Adult" : /\b17\s*u\b|\bu\s*17\b/i.test(c) ? "17U" : /\b13\s*u\b|\bu\s*13\b/i.test(c) ? "13U" : c.replace(/\s*\([^)]*\)/g, "").trim() || "Adult";
  const label = String(g.label || "").replace(/\s*·\s*Open\s*$/i, "").replace(/\s*\([^)]*\)/g, "").replace(/Bowhunter Freestyle/i, "Bowhunter");
  return { bow, age, label };
}
export const ageRank = a => a == "Adult" ? 0 : a == "17U" ? 1 : a == "13U" ? 2 : 3;
export const BOW_ORDER = ["BB", "TR", "FC", "BH", "RC"];
export const eventYear = ev => String((ev.event.days && ev.event.days[0] && ev.event.days[0].date) || "").slice(0, 4);

let listP = null; const evP = {};
/* Every archived Texas Ringer and Next Gen event, newest first: [{ id, name, date, kind }] */
export function archiveList() {
  return listP = listP || listArchives("Texas Ringer").then(L => L.filter(x => x.source == "archive" && kindOf(x.name)).map(x => ({ ...x, kind: kindOf(x.name) })));
}
export function loadEvent(id) {
  return evP[id] = evP[id] || fetchArchive(id).catch(e => { delete evP[id]; throw e; });
}
/* Loads every event of the given kinds: [{ meta, ev }] */
export async function loadAll(kinds = ["ringer", "nextgen"]) {
  const L = (await archiveList()).filter(x => kinds.includes(x.kind));
  const evs = await Promise.all(L.map(m => loadEvent(m.id).then(ev => ({ meta: m, ev })).catch(() => null)));
  return evs.filter(Boolean);
}

/* All-time records: the best qualification score in each division (ties included) */
export function records(all) {
  const R = {};
  for (const { meta, ev } of all) for (const g of ev.groups || []) {
    const gi = groupInfo(g); if (!gi.bow) continue;
    const k = gi.bow + "|" + gi.age;
    for (const e of g.entries || []) {
      if (!(e.total > 0) || !e.name) continue;
      const r = R[k] = R[k] || { bow: gi.bow, age: gi.age, score: 0, x: 0, holders: [] };
      const h = { name: fixCase(e.name), key: nameKey(e.name), year: eventYear(ev), x: (e.tieCounts || [])[0] ?? null, event: meta.id };
      if (e.total > r.score) { r.score = e.total; r.holders = [h]; }
      else if (e.total == r.score && !r.holders.some(o => o.key == h.key && o.year == h.year)) r.holders.push(h);
    }
  }
  return Object.values(R).sort((a, b) => ageRank(a.age) - ageRank(b.age) || BOW_ORDER.indexOf(a.bow) - BOW_ORDER.indexOf(b.bow));
}

/* Every archer's results across events: key -> { key, name, results:[...] } */
export function archerIndex(all) {
  const A = {};
  for (const { meta, ev } of all) {
    const elimEv = !!ev.event.hasEliminations;
    for (const g of ev.groups || []) {
      const gi = groupInfo(g), n = (g.entries || []).filter(e => e.total > 0).length;
      for (const e of g.entries || []) {
        if (!e.name) continue;
        const key = nameKey(e.name); if (!key) continue;
        const a = A[key] = A[key] || { key, name: fixCase(e.name), results: [] };
        a.results.push({ event: meta.id, eventName: ev.event.name, kind: meta.kind, year: eventYear(ev), date: (ev.event.days && ev.event.days[0] && ev.event.days[0].date) || meta.date,
          bow: gi.bow, age: gi.age, label: gi.label, total: e.total || 0, x: (e.tieCounts || [])[0] ?? null, six: (e.tieCounts || [])[1] ?? null,
          place: e.place || null, of: n, finalPlace: elimEv ? (e.finalPlace || null) : null, elim: elimEv });
      }
    }
  }
  for (const a of Object.values(A)) a.results.sort((x, y) => String(y.date).localeCompare(String(x.date)));
  return A;
}

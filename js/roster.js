/* =====================================================================
   Fantasy archer lists from Eyes on Score (new server)
   A league whose roster source is "eos" fills its archer list from the
   tournament's registered archers: name, division, bale and shooting time.
   Ids stay the same between refreshes, so teams never lose their picks:
     id = "R" + division + Eyes on Score roster number
   An archer who disappears from the tournament is kept but marked out
   (withdrawn); one who changes division gets a new entry and the old one
   is marked out, so the site's auto-pick replaces them on teams.
   ===================================================================== */
import { fetchEvent } from "./scoring/eos2.js";

/* Registered archers right now: [{ eid, n, d, b, t }] */
export async function fetchRoster({ tournamentId, allowed }) {
  const ev = await fetchEvent({ tournamentId, allowed });
  const out = [];
  for (const dv of ev.divisions) for (const r of dv.qualification) {
    if (!r.name) continue;
    out.push({ eid: String(r.sid || r.name), n: r.name, d: dv.code, b: String(r.bale || "").toUpperCase(), t: r.time || "" });
  }
  return out;
}

/* Combines the saved list with a fresh one. Returns { list, added, out, moved } */
export function mergeRoster(prev, fresh) {
  const P = Array.isArray(prev) ? prev.map(x => ({ ...x })) : [];
  const byId = new Map(P.map(x => [x.id, x]));
  const freshIds = new Set();
  let added = 0, moved = 0;
  for (const f of fresh) {
    const id = "R" + f.d + f.eid;
    freshIds.add(id);
    const cur = byId.get(id);
    if (cur) { Object.assign(cur, { n: f.n, b: f.b || cur.b || "", t: f.t || cur.t || "", out: false }); continue; }
    const was = P.find(x => x.eid == f.eid && x.d != f.d && !x.out);
    if (was) moved++; else added++;
    const a = { id, eid: f.eid, n: f.n, d: f.d, b: f.b || "", t: f.t || "", out: false };
    P.push(a); byId.set(id, a);
  }
  let out = 0;
  for (const x of P) if (!freshIds.has(x.id) && !x.out) { x.out = true; out++; }
  return { list: P, added, out, moved };
}

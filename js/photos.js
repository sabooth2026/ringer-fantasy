/* =====================================================================
   Archer photos from Eyes on Score, shared across events.
   An archer's photo is uploaded with one registration, but once they have
   one it's used for all their entries: this reads the scoreboards of the
   given tournaments and keeps each archer's newest photo, by name.
   Never youth: photos from youth divisions are ignored, and anyone who
   has shot a youth division gets no photo at all.
   Cached in this browser for 10 minutes.
   ===================================================================== */
import { eos2Get, photoUrl } from "./scoring/eos2.js";
import { nameKey } from "./series-core.js";

const CACHE = "rfPhotos", TTL = 10 * 60e3;
const YOUTH_RE = /\b\d{1,2}\s*u\b|youth|junior|cub|cadet|bowman|under\s*\d+|u\d{2}\b/i;
let mem = null, inflight = null;

const read = () => { try { return JSON.parse(localStorage.getItem(CACHE) || "null"); } catch { return null; } };
const write = v => { try { localStorage.setItem(CACHE, JSON.stringify(v)); } catch {} };

/* tids: Eyes on Score tournament ids. Calls onUpdate(map) when fresh photos arrive. Returns the map it has now. */
export function archerPhotos(tids, onUpdate) {
  const want = [...new Set((tids || []).map(String).filter(Boolean))].sort();
  const c = mem || read();
  const fresh = c && Date.now() - c.at < TTL && want.every(t => (c.tids || []).includes(t));
  if (c) mem = c;
  if (!fresh && !inflight && want.length) {
    inflight = build(want).then(v => { mem = v; write(v); inflight = null; if (onUpdate) onUpdate(v.map); }).catch(() => { inflight = null; });
  }
  return (mem && mem.map) || {};
}

async function build(tids) {
  const found = {}, youth = {};
  await Promise.all(tids.map(async t => {
    let d; try { d = await eos2Get(`/tournaments/${encodeURIComponent(t)}/scoreboard`); } catch { return; }
    for (const g of (d && d.standings) || []) {
      const label = [g.division && g.division.name, g.bowClass && g.bowClass.name].filter(Boolean).join(" ");
      const kid = YOUTH_RE.test(label);
      for (const a of g.archers || []) {
        const k = nameKey([a.firstName, a.lastName].filter(Boolean).join(" "));
        if (!k) continue;
        if (kid) { youth[k] = 1; continue; }
        const u = photoUrl(a.photoUrl); if (!u) continue;
        const n = +t || 0;   /* newer tournament (higher id) wins */
        if (!found[k] || n > found[k].n) found[k] = { u, n };
      }
    }
  }));
  const map = {};
  for (const [k, v] of Object.entries(found)) if (!youth[k]) map[k] = v.u;
  return { at: Date.now(), tids, map };
}

export const photoFor = (map, name) => (map && map[nameKey(name)]) || "";

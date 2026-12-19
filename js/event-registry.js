/* =====================================================================
   Tournaments added on the Commissioner page (Texas Ringer, Next Gen),
   and the updates the commissioner posts for any event or series stop.

   Firestore:
     events/{id}    { name, kind: "ringer"|"nextgen", start, end, venue, city, state,
                      provider: "eos2", tid, tname, regUrl, status: "upcoming"|"live"|"final",
                      fantasy: true|false, at }
     updates/{key}  { items: [ { id, text, at } ] }   key: "e-<event id>" or "s-<series stop id>"
   Practice mode (no Firebase settings yet) keeps both in this browser.
   ===================================================================== */
import { ADULT_DIVS, NEXTGEN_DIVS } from "./events.js";

export const EVENT_KINDS = {
  ringer: { label: "Texas Ringer", divs: ADULT_DIVS, page: "ringer/" },
  nextgen: { label: "Texas Ringer Next Gen", divs: NEXTGEN_DIVS, page: "nextgen/" },
};
export const STATUS = { upcoming: "Upcoming", live: "Live", final: "Final" };
export const LOCAL_EVENTS = "rfEventsLocal", LOCAL_UPDATES = "rfUpdatesLocal";
export const MAX_UPDATES = 60, UPDATE_LEN = 280;

/* Bale assignments stay hidden until the commissioner shows them, or the event goes Live */
export const balesShown = s => !!s && (s.showBales === true || s.status == "live" || s.status == "final");

export const updateKey = (type, id) => (type == "stop" ? "s-" : "e-") + id;

/* An event in the same shape the live pages use for series stops */
export function asLiveItem(e) {
  const K = EVENT_KINDS[e.kind] || EVENT_KINDS.ringer;
  return { id: e.id, type: "event", kind: e.kind || "ringer", kindLabel: K.label, name: e.name || K.label, date: e.start || "", end: e.end || e.start || "",
    club: e.venue || "", city: e.city || "", state: e.state || "", provider: e.provider || "eos2", tid: e.tid || "", tname: e.tname || "",
    divs: K.divs, status: e.status || "upcoming", regUrl: e.regUrl || "", fantasy: !!e.fantasy, showBales: e.showBales === true };
}

export const cleanUpdates = d => ((d && Array.isArray(d.items)) ? d.items : [])
  .filter(x => x && x.text).map(x => ({ id: String(x.id || x.at), text: String(x.text).slice(0, UPDATE_LEN), at: +x.at || 0 }))
  .sort((a, b) => b.at - a.at);

export const localGet = k => { try { return JSON.parse(localStorage.getItem(k) || "{}") } catch { return {} } };
export const localSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} };

/* "Just now", "12 min ago", "3:45 PM", "Sat 3:45 PM" */
export function when(at) {
  if (!at) return "";
  const m = Math.floor((Date.now() - at) / 60e3), d = new Date(at);
  if (m < 1) return "Just now"; if (m < 60) return m + " min ago";
  const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return new Date().toDateString() == d.toDateString() ? t : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " " + t;
}

/* Turns links in an update into tappable links (text is escaped first) */
export function linkify(escaped) {
  return escaped.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
}

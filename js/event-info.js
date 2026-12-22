/* =====================================================================
   Event info for a tournament or series stop: schedule, payouts, sponsors.
   Saved by the Commissioner page's Event info tab; shown on the event's
   live page.

   Firestore: eventInfo/{key}   key: "e-<event id>" or "s-<series stop id>"
     { eosTimes: true,                       show shooting times from Eyes on Score
       items: [ { id, date, time, what } ],  your own schedule items ("9:00 AM", "After line 3")
       note,                                 a note above the schedule
       pay: { on, places, tent, note, rows: { BB: [500, 300, 200, 100], ... } },
       sponsors: [ { n, url } ], at }
   ===================================================================== */
import { DIVISIONS } from "./events.js";
import { fetchLineTimes } from "./scoring/eos2.js";

export const LOCAL_INFO = "rfEventInfoLocal";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => "$" + Number(n).toLocaleString("en-US");

export function cleanInfo(d) {
  d = d || {};
  const items = (Array.isArray(d.items) ? d.items : []).filter(x => x && (x.what || x.time)).slice(0, 80)
    .map((x, i) => ({ id: String(x.id || i), date: String(x.date || "").slice(0, 10), time: String(x.time || "").slice(0, 30), what: String(x.what || "").slice(0, 140) }));
  const p = d.pay || {}, rows = {};
  Object.entries(p.rows || {}).forEach(([k, v]) => { if (DIVISIONS[k] && Array.isArray(v)) rows[k] = v.map(x => Math.max(0, Math.round(+x || 0))); });
  const sponsors = (Array.isArray(d.sponsors) ? d.sponsors : []).filter(x => x && x.n).slice(0, 30).map(x => ({ n: String(x.n).slice(0, 60), url: String(x.url || "").slice(0, 300) }));
  return { eosTimes: d.eosTimes !== false, items, note: String(d.note || "").slice(0, 400),
    pay: { on: !!p.on, places: Math.min(8, Math.max(1, +p.places || 4)), tent: !!p.tent, note: String(p.note || "").slice(0, 300), rows }, sponsors };
}

/* "2:00 PM" from "14:00" */
export const clock = t => { const m = /^(\d\d):(\d\d)$/.exec(t || ""); if (!m) return t || ""; const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
/* Minutes after midnight from "9:45 AM", "14:00" or "2pm" (null if it isn't a time) */
export function minutes(t) {
  const m = /^\s*(\d{1,2})(?::(\d\d))?\s*([ap])?\.?m?\.?\s*$/i.exec(String(t || "")); if (!m) return null;
  let h = +m[1]; const mm = +(m[2] || 0), ap = (m[3] || "").toLowerCase();
  if (h > 23 || mm > 59) return null; if (ap == "p" && h < 12) h += 12; if (ap == "a" && h == 12) h = 0;
  return h * 60 + mm;
}

const ltCache = {};
/* The days archers actually shoot, from the shooting times ("2027-01-21", "2027-01-23"), in order.
   A tournament's start date can be a day nobody shoots (a Thursday practice line and Saturday lines,
   with the tournament dated Friday). Without shooting times, the stop's own date. */
export function shootDays(lines, date) {
  const D = [...new Set((Array.isArray(lines) ? lines : []).map(l => l.date).filter(d => /^\d{4}-\d\d-\d\d$/.test(d || "")))].sort();
  return D.length ? D : date ? [date] : [];
}
/* "Thursday, January 21 & Saturday, January 23" style label for those days */
export function daysLabel(days, o, fmt) {
  if (!days.length) return "";
  if (days.length == 1) return fmt(days[0], o);
  const next = (a, b) => { const x = new Date(a + "T12:00:00"); x.setDate(x.getDate() + 1); return x.toISOString().slice(0, 10) == b; };
  const run = days.every((d, i) => !i || next(days[i - 1], d));
  return run ? fmt(days[0], o) + " – " + fmt(days[days.length - 1], o) : days.length == 2 ? fmt(days[0], o) + " & " + fmt(days[1], o) : days.slice(0, -1).map(d => fmt(d, o)).join(", ") + " & " + fmt(days[days.length - 1], o);
}
/* Shooting times from Eyes on Score, cached for 10 minutes */
export async function lineTimes(tid) {
  if (!tid) return [];
  const c = ltCache[tid]; if (c && Date.now() - c.at < 10 * 60e3) return c.list;
  try { const list = await fetchLineTimes(tid); ltCache[tid] = { at: Date.now(), list }; return list; }
  catch { return c ? c.list : null; }
}

/* Every schedule row, grouped by day: [{ date, rows: [{ time, what, eos }] }] */
export function scheduleDays(info, lines) {
  const R = [];
  if (info.eosTimes && lines) for (const l of lines) R.push({ date: l.date, time: clock(l.time), what: (l.name ? l.name + ": " : "") + "Shooting line" + (l.capacity ? ` (${Math.min(l.occupancy, l.capacity)}/${l.capacity} registered)` : ""), eos: 1, m: minutes(l.time) });
  for (const x of info.items) R.push({ date: x.date, time: x.time, what: x.what, m: minutes(x.time) });
  const days = {};
  R.forEach((r, i) => { r.i = i; (days[r.date || ""] = days[r.date || ""] || []).push(r); });
  return Object.keys(days).sort((a, b) => (a || "9").localeCompare(b || "9")).map(d => ({ date: d,
    rows: days[d].sort((a, b) => (a.m ?? 1e4) - (b.m ?? 1e4) || a.i - b.i) }));
}

const dayLabel = d => { const [y, m, dd] = String(d).split("-").map(Number); return y ? new Date(y, m - 1, dd).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "Other"; };

export function scheduleHtml(info, lines) {
  const D = scheduleDays(info, lines);
  if (!D.length) return "";
  return `${info.note ? `<p class="meta">${esc(info.note)}</p>` : ""}<div class="sch">${D.map(d => `<div class="schd"><h4>${esc(dayLabel(d.date))}</h4><ul>${d.rows.map(r => `<li${r.eos ? ' class="eos"' : ""}><span class="t">${esc(r.time)}</span><span>${esc(r.what)}</span></li>`).join("")}</ul></div>`).join("")}</div>`;
}

const ord = n => n + (["th", "st", "nd", "rd"][n % 10 > 3 || Math.floor(n % 100 / 10) == 1 ? 0 : n % 10]);
export function payoutsHtml(info, divs) {
  const p = info.pay; if (!p.on) return "";
  const D = (divs || []).filter(c => p.rows[c] && p.rows[c].some(x => x > 0)); if (!D.length) return "";
  const total = D.reduce((t, c) => t + p.rows[c].slice(0, p.places).reduce((a, b) => a + b, 0), 0);
  return `${p.tent ? `<p class="meta"><b style="color:#ffc72c">Tentative:</b> these amounts may change.</p>` : ""}<div class="tblw"><table class="ftbl"><thead><tr><th>Division</th>${Array.from({ length: p.places }, (_, i) => `<th class="n">${ord(i + 1)}</th>`).join("")}</tr></thead><tbody>
    ${D.map(c => `<tr><td><span class="tag t-${c}">${esc(DIVISIONS[c].short)}</span></td>${Array.from({ length: p.places }, (_, i) => `<td class="n">${p.rows[c][i] ? money(p.rows[c][i]) : "–"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="meta">${money(total)} total${p.note ? " · " + esc(p.note) : ""}</p>`;
}

const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ""; } catch { return ""; } };
export function sponsorsHtml(info) {
  if (!info.sponsors.length) return "";
  return `<div class="spn">${info.sponsors.map(s => { const u = safeUrl(s.url); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(s.n)}</a>` : `<span>${esc(s.n)}</span>`; }).join("")}</div>`;
}

/* Sign-ups from Eyes on Score's public line times (names stay private until the host builds the roster).
   Short: "👥 12 signed up · 28 spots left". Detailed adds each line: "Saturday 10am 12/20". */
export function signupHtml(lines, detailed) {
  if (!Array.isArray(lines) || !lines.length) return "";
  const n = lines.reduce((t, l) => t + (l.occupancy || 0), 0), cap = lines.reduce((t, l) => t + (l.capacity || 0), 0);
  const left = cap ? Math.max(0, cap - n) : null;
  const short = `👥 <b>${n}</b> signed up${left != null ? ` · ${left ? `${left} spot${left == 1 ? "" : "s"} left` : "<b>full</b>"}` : ""}`;
  /* each shooting time: its name from Eyes on Score (with the clock time added if the name has none) and the open spots */
  const label = l => { const nm = String(l.name || "").trim(), t = clock(l.time); return !nm ? t : /\d/.test(nm) || !t ? nm : `${nm} ${t}`; };
  const one = l => { const lf = l.capacity ? Math.max(0, l.capacity - (l.occupancy || 0)) : null;
    return `<span class="sgnt${lf === 0 ? " full" : ""}">${esc(label(l))} · ${lf == null ? `${l.occupancy || 0} signed up` : lf ? `<b>${lf}</b> left` : "full"}</span>`; };
  return `<div class="sgnd"><span>${short}</span><span class="sgnl">Shooting times: ${lines.map(one).join("")}</span></div>`;
}

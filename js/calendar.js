/* =====================================================================
   Month calendar: every event shown on the day (or days) it runs.
   Used on /live/ (Calendar section) and /series/#calendar.

   monthHtml(items, ym) returns the calendar for month ym ("YYYY-MM").
   items: [{ name, date "YYYY-MM-DD", end?, href, kind, status, live, sub }]
     kind: "series" | "ringer" | "nextgen" | "event"   (sets the colour)
     status: "upcoming" | "live" | "final"; live: true while scoring
   Buttons carry data-calnav="-1" | "1" | "today": the page moves the month
   with shiftMonth() and renders again. Styles are added once, here.
   ===================================================================== */

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = String(s || "").split("-").map(Number); return y && m ? new Date(y, m - 1, d || 1) : null; };

export const thisMonth = () => ymd(new Date()).slice(0, 7);
export function shiftMonth(ym, by) { const d = parse(ym + "-01") || new Date(); d.setMonth(d.getMonth() + by); return ymd(d).slice(0, 7); }
/* The month to open on: this month, unless nothing is left in it and something is coming later */
export function startMonth(items) {
  const today = ymd(new Date()), m = today.slice(0, 7);
  const ahead = items.filter(i => (i.end || i.date) >= today).map(i => i.date < today ? today : i.date).sort();
  return !ahead.length || ahead[0].slice(0, 7) == m ? m : ahead[0].slice(0, 7);
}

/* In a day box, "2027 Ringer Series - Texas Archery 1" shows as "Texas Archery 1": every stop starts the same */
const short = i => i.kind == "series" ? (String(i.name).replace(/^\s*\d{4}\s+(the\s+)?ringer series\s*[-–—·:|]\s*/i, "") || i.name) : i.name;
const KIND = { series: "Ringer Series", ringer: "Texas Ringer", nextgen: "Next Gen", event: "Event" };

function css() {
  if (document.getElementById("calcss")) return;
  const st = document.createElement("style"); st.id = "calcss";
  st.textContent = `
.cal{border:1px solid #3b3b3e;border-radius:16px;background:#111214;overflow:hidden}
.calh{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #2a2a30;flex-wrap:wrap}
.calh h3{margin:0 auto 0 4px;font-family:Forum,Georgia,serif;font-weight:400;font-size:28px}
.calh button{font:inherit;font-size:15px;background:none;color:#ddd;border:1px solid #4a4a50;border-radius:99px;padding:6px 14px;min-height:36px;cursor:pointer}
.calh button:hover{border-color:#fff;color:#fff}.calh .nav{font-size:20px;padding:2px 14px}
.calk{display:flex;gap:14px;flex-wrap:wrap;padding:8px 14px;font-size:13px;color:#b4b4b4;border-bottom:1px solid #2a2a30}
.calk i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.calg{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}
.calw{padding:6px 8px;font-size:12px;letter-spacing:1px;color:#8a8a92;text-align:left;border-bottom:1px solid #2a2a30}
.cald{min-height:104px;padding:6px;border-right:1px solid #222228;border-bottom:1px solid #222228;display:flex;flex-direction:column;gap:4px;min-width:0}
.cald:nth-child(7n){border-right:0}
.cald .n{font-size:13px;color:#cfcfd4;width:24px;height:24px;line-height:24px;text-align:center;border-radius:50%}
.cald.out{background:#0b0b0d}.cald.out .n{color:#55555c}.cald.past .n{color:#77777e}
.cald.today .n{background:#e70000;color:#fff;font-weight:700}
.ce{display:block;font-family:inherit;letter-spacing:0;font-weight:400;font-size:12.5px;line-height:1.25;padding:4px 7px;border-radius:6px;color:#fff;text-decoration:none;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-word;border-left:3px solid transparent}
.ce:hover{filter:brightness(1.25)}
.ce.k-series{background:#1d3466;border-left-color:#5b84e0}.ce.k-ringer{background:#5c0d10;border-left-color:#e70000}
.ce.k-nextgen{background:#4a3a0a;border-left-color:#ffc72c}.ce.k-event{background:#2c2c33;border-left-color:#9a9aa2}
.creg{display:block;margin:3px 0 0;padding:4px 7px;border-radius:6px;background:#e70000;color:#fff;font-size:12px;font-weight:700;text-align:center;text-decoration:none}.creg:hover{background:#b80000}
.ce.cfin{opacity:.55}.ce.clive{box-shadow:0 0 0 1px #e70000 inset}
.ce .clv{display:inline-block;width:7px;height:7px;border-radius:50%;background:#e70000;margin-right:5px;vertical-align:1px}
.calk .k-series{background:#5b84e0}.calk .k-ringer{background:#e70000}.calk .k-nextgen{background:#ffc72c}.calk .k-event{background:#9a9aa2}
.cala{display:none}
.cale{padding:16px;color:#b4b4b4;font-size:15px;border-top:1px solid #2a2a30}
@media (max-width:700px){
  .cald{min-height:54px;padding:4px 2px;align-items:center}
  .cald .ce{font-size:0;padding:0;width:8px;height:8px;border-radius:50%;border:0;display:block}
  .cald .ce .clv{display:none}
  .cald .ce.k-series{background:#5b84e0}.cald .ce.k-ringer{background:#e70000}.cald .ce.k-nextgen{background:#ffc72c}.cald .ce.k-event{background:#9a9aa2}
  .cald .ces{display:flex;gap:3px;flex-wrap:wrap;justify-content:center}
  .cald .creg{display:none}
  .cala .creg{display:inline-block;margin:-2px 14px 10px;padding:10px 16px;font-size:14px;min-height:44px;box-sizing:border-box}
  .cala{display:block;border-top:1px solid #2a2a30}
  .cala h4{margin:0;padding:10px 14px 4px;font-size:13px;letter-spacing:1px;color:#ffc72c;font-weight:600}
  .cala .ce{display:block;font-size:15px;margin:4px 14px 8px;padding:8px 10px;white-space:normal}
  .cala .ce small{display:block;color:#c8c8ce;font-size:12.5px}
  .calw{text-align:center;padding:6px 0}
}
#calprint{display:none}
@media print{
  html.calprinting body>*:not(#calprint){display:none!important}
  html.calprinting,html.calprinting body{background:#fff!important;color:#000!important}
  html.calprinting #calprint{display:block;font-family:Georgia,"Times New Roman",serif;color:#000;font-size:11.5pt}
  #calprint .ph{display:flex;align-items:center;gap:14px;border-bottom:2pt solid #000;padding-bottom:8pt;margin-bottom:6pt}
  #calprint .ph img{width:56px;height:auto;background:#000;border-radius:8px;padding:5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  #calprint h1{margin:0;font-size:22pt;font-weight:700}
  #calprint .ph p{margin:2pt 0 0;font-size:10pt}
  #calprint h2{font-size:14pt;margin:14pt 0 4pt;padding-bottom:2pt;border-bottom:1pt solid #000;break-after:avoid}
  #calprint table{width:100%;border-collapse:collapse;table-layout:fixed}
  #calprint th:nth-child(1){width:17%}#calprint th:nth-child(2){width:43%}#calprint th:nth-child(3){width:26%}#calprint th:nth-child(4){width:14%}
  #calprint th{text-align:left;font-size:9pt;letter-spacing:.5pt;text-transform:uppercase;border-bottom:1pt solid #000;padding:3pt 6pt}
  #calprint td{padding:5pt 6pt;border-bottom:.5pt solid #999;vertical-align:top}
  #calprint tr{break-inside:avoid}
  #calprint td.d{font-weight:700}
  #calprint td.k{}
  #calprint .ft{margin-top:14pt;font-size:9pt}
  @page{margin:.6in}
}`;
  document.head.appendChild(st);
}

let printItems = [];
/* Print: every shoot from today on, by month, black on white */
function printList() {
  const today = ymd(new Date());
  const L = printItems.filter(i => (i.end || i.date) >= today).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const when = i => { const a = parse(i.date), b = i.end && i.end != i.date ? parse(i.end) : null;
    const f = d => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    if (Array.isArray(i.days) && i.days.length > 1 && i.days.length < (b ? Math.round((b - a) / 864e5) + 1 : 1)) return i.days.map(d => f(parse(d))).join(" & ");
    return b ? `${f(a)} – ${b.getMonth() == a.getMonth() ? b.getDate() : f(b)}` : f(a); };
  const months = []; for (const i of L) { const m = i.date.slice(0, 7), g = months.find(x => x[0] == m); g ? g[1].push(i) : months.push([m, [i]]); }
  const logo = location.origin + "/img/ringer-logo.png";
  const asOf = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  return `<div class="ph">${logo ? `<img src="${esc(logo)}" alt="">` : ""}<div><h1>Upcoming shoots</h1><p>texasringer.live · as of ${esc(asOf)}</p></div></div>
    ${months.length ? months.map(([m, I]) => `<h2>${esc(parse(m + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" }))}</h2>
      <table><thead><tr><th>Date</th><th>Shoot</th><th>Where</th><th>Type</th></tr></thead><tbody>${I.map(i => `<tr><td class="d">${esc(when(i))}</td><td>${esc(i.name)}</td><td>${esc(i.sub || "")}</td><td class="k">${esc(KIND[i.kind] || "Event")}</td></tr>`).join("")}</tbody></table>`).join("")
      : `<p>No upcoming shoots are listed yet.</p>`}
    <p class="ft">Dates can change. Check texasringer.live for the latest, sign-ups and live scores.</p>`;
}
document.addEventListener("click", e => {
  if (!e.target.closest("[data-calprint]")) return;
  let box = document.getElementById("calprint");
  if (!box) { box = document.createElement("div"); box.id = "calprint"; document.body.appendChild(box); }
  box.innerHTML = printList();
  document.documentElement.classList.add("calprinting");
  const done = () => { document.documentElement.classList.remove("calprinting"); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  const img = box.querySelector("img");
  const go = () => setTimeout(() => print(), 50);
  img && !img.complete ? (img.onload = img.onerror = go) : go();
});

export function monthHtml(items, ym) {
  css(); printItems = items;
  const first = parse(ym + "-01"), today = ymd(new Date());
  const startCell = new Date(first); startCell.setDate(1 - first.getDay());
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const cells = Math.ceil((first.getDay() + last.getDate()) / 7) * 7;
  /* events on a given day, in date then name order; a multi-day event appears on each day */
  const on = day => items.filter(i => Array.isArray(i.days) && i.days.length ? i.days.includes(day) : i.date <= day && (i.end || i.date) >= day).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  const chip = (i, long) => {
    const cls = `ce k-${KIND[i.kind] ? i.kind : "event"}${i.live ? " clive" : i.status == "final" || (i.end || i.date) < today ? " cfin" : ""}`;
    const tip = [i.name, KIND[i.kind] || "", i.sub || "", i.live ? "Live now" : ""].filter(Boolean).join(" · ");
    /* i.reg: a registration link, shown as a red Register button under an open event */
    const reg = i.reg && !i.live && i.status != "final" && (i.end || i.date) >= today ? `<a class="creg" href="${esc(i.reg)}" target="_blank" rel="noopener" aria-label="Register for ${esc(i.name)}">📝 Register</a>` : "";
    return `<a class="${cls}" href="${esc(i.href)}" title="${esc(tip)}">${i.live ? `<span class="clv"></span>` : ""}${esc(long ? i.name : short(i))}${long && i.sub ? `<small>${esc(i.sub)}</small>` : ""}</a>${reg}`;
  };
  let grid = "";
  for (let k = 0; k < cells; k++) {
    const d = new Date(startCell); d.setDate(startCell.getDate() + k);
    const day = ymd(d), out = d.getMonth() != first.getMonth();
    const L = out ? [] : on(day);
    grid += `<div class="cald${out ? " out" : ""}${day == today ? " today" : day < today ? " past" : ""}"><span class="n">${d.getDate()}</span>${L.length ? `<div class="ces">${L.map(i => chip(i)).join("")}</div>` : ""}</div>`;
  }
  /* phone: the month's events as a list under the grid */
  const days = [];
  for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) { const day = ymd(d), L = on(day); if (L.length) days.push([new Date(d), L]); }
  const agenda = days.map(([d, L]) => `<h4>${esc(d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase())}</h4>${L.map(i => chip(i, true)).join("")}`).join("");
  const kinds = [...new Set(items.map(i => KIND[i.kind] ? i.kind : "event"))];
  const title = first.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const isNow = ym == today.slice(0, 7);
  return `<div class="cal" role="region" aria-label="Event calendar, ${esc(title)}">
    <div class="calh"><h3>${esc(title)}</h3>${isNow ? "" : `<button data-calnav="today">Today</button>`}<button data-calprint title="Print every upcoming shoot">Print all shoots</button><button class="nav" data-calnav="-1" aria-label="Previous month">‹</button><button class="nav" data-calnav="1" aria-label="Next month">›</button></div>
    ${kinds.length > 1 ? `<div class="calk">${kinds.map(k => `<span><i class="k-${k}"></i>${KIND[k]}</span>`).join("")}</div>` : ""}
    <div class="calg">${["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(w => `<div class="calw">${w}</div>`).join("")}${grid}</div>
    ${days.length ? `<div class="cala">${agenda}</div>` : `<div class="cale">No events in ${esc(title)}.</div>`}
  </div>`;
}

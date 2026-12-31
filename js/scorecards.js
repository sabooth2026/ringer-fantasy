/* =====================================================================
   Custom scorecards (Ring Leader → an event → 🖨 Scorecards)

   Upload the scorecard PDF that Eyes on Score prints for a line. This
   reads every page in the browser (no upload anywhere): archer, bale,
   division, distance, the bale's scoring code and its QR code. It then
   prints one Texas Ringer scorecard per archer, with a sponsor logo in
   the bottom-right corner. "Print a blank scorecard" prints one card
   with the archer, bale and division left empty, to fill in by hand.

   The QR code is copied square-for-square from the Eyes on Score PDF,
   so it scans exactly like theirs. The sponsor logo is kept in this
   browser for each event.
   ===================================================================== */

import { DIVISIONS } from "./events.js";
import { fetchEvent as eos2Event } from "./scoring/eos2.js";
import { fixCase } from "./archive-data.js";
import { nameKey } from "./series-core.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* QR codes for the EyesonScore Archery app, drawn in the footer of every card
   (App Store: apps.apple.com/app/id6822802667 · Google Play: com.eyesonscore.tablet). Checked: both scan to those links. */
export const APP_QR = { apple: { n: 29, d: "M0 0h7v1h-7zM9 0h1v1h-1zM15 0h6v1h-6zM22 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h2v1h-2zM12 1h1v1h-1zM14 1h2v1h-2zM18 1h3v1h-3zM22 1h1v1h-1zM28 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM11 2h1v1h-1zM14 2h3v1h-3zM22 2h1v1h-1zM24 2h3v1h-3zM28 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM9 3h1v1h-1zM15 3h2v1h-2zM18 3h1v1h-1zM22 3h1v1h-1zM24 3h3v1h-3zM28 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h3v1h-3zM12 4h1v1h-1zM15 4h2v1h-2zM18 4h2v1h-2zM22 4h1v1h-1zM24 4h3v1h-3zM28 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM11 5h2v1h-2zM14 5h2v1h-2zM17 5h1v1h-1zM19 5h2v1h-2zM22 5h1v1h-1zM28 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h7v1h-7zM13 7h1v1h-1zM15 7h1v1h-1zM17 7h2v1h-2zM20 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM4 8h1v1h-1zM6 8h1v1h-1zM9 8h1v1h-1zM11 8h4v1h-4zM17 8h1v1h-1zM19 8h2v1h-2zM24 8h1v1h-1zM27 8h1v1h-1zM0 9h3v1h-3zM4 9h1v1h-1zM8 9h2v1h-2zM11 9h1v1h-1zM13 9h2v1h-2zM17 9h2v1h-2zM20 9h4v1h-4zM25 9h1v1h-1zM28 9h1v1h-1zM0 10h2v1h-2zM3 10h1v1h-1zM5 10h4v1h-4zM10 10h1v1h-1zM13 10h1v1h-1zM16 10h1v1h-1zM18 10h1v1h-1zM21 10h1v1h-1zM23 10h1v1h-1zM26 10h3v1h-3zM2 11h1v1h-1zM4 11h1v1h-1zM10 11h1v1h-1zM13 11h3v1h-3zM17 11h1v1h-1zM21 11h3v1h-3zM27 11h1v1h-1zM2 12h2v1h-2zM6 12h1v1h-1zM8 12h2v1h-2zM11 12h1v1h-1zM14 12h2v1h-2zM17 12h1v1h-1zM20 12h4v1h-4zM25 12h1v1h-1zM27 12h2v1h-2zM0 13h1v1h-1zM3 13h1v1h-1zM5 13h1v1h-1zM7 13h2v1h-2zM10 13h1v1h-1zM12 13h1v1h-1zM17 13h2v1h-2zM20 13h3v1h-3zM25 13h1v1h-1zM28 13h1v1h-1zM0 14h1v1h-1zM2 14h2v1h-2zM6 14h4v1h-4zM12 14h2v1h-2zM16 14h1v1h-1zM18 14h1v1h-1zM20 14h1v1h-1zM22 14h1v1h-1zM24 14h2v1h-2zM27 14h2v1h-2zM0 15h2v1h-2zM3 15h3v1h-3zM8 15h1v1h-1zM17 15h1v1h-1zM20 15h1v1h-1zM23 15h1v1h-1zM25 15h1v1h-1zM27 15h1v1h-1zM3 16h2v1h-2zM6 16h2v1h-2zM11 16h2v1h-2zM17 16h7v1h-7zM25 16h1v1h-1zM27 16h2v1h-2zM2 17h2v1h-2zM5 17h1v1h-1zM9 17h5v1h-5zM22 17h1v1h-1zM25 17h2v1h-2zM28 17h1v1h-1zM0 18h1v1h-1zM2 18h1v1h-1zM4 18h4v1h-4zM11 18h2v1h-2zM14 18h1v1h-1zM16 18h2v1h-2zM22 18h1v1h-1zM24 18h1v1h-1zM27 18h2v1h-2zM1 19h5v1h-5zM7 19h1v1h-1zM9 19h1v1h-1zM12 19h3v1h-3zM17 19h5v1h-5zM23 19h1v1h-1zM25 19h1v1h-1zM27 19h1v1h-1zM0 20h1v1h-1zM4 20h1v1h-1zM6 20h2v1h-2zM9 20h1v1h-1zM14 20h1v1h-1zM17 20h1v1h-1zM20 20h5v1h-5zM8 21h3v1h-3zM12 21h1v1h-1zM14 21h1v1h-1zM19 21h2v1h-2zM24 21h1v1h-1zM26 21h3v1h-3zM0 22h7v1h-7zM9 22h5v1h-5zM16 22h1v1h-1zM18 22h3v1h-3zM22 22h1v1h-1zM24 22h2v1h-2zM27 22h2v1h-2zM0 23h1v1h-1zM6 23h1v1h-1zM9 23h4v1h-4zM15 23h1v1h-1zM17 23h2v1h-2zM20 23h1v1h-1zM24 23h2v1h-2zM28 23h1v1h-1zM0 24h1v1h-1zM2 24h3v1h-3zM6 24h1v1h-1zM8 24h3v1h-3zM15 24h1v1h-1zM17 24h1v1h-1zM20 24h5v1h-5zM27 24h2v1h-2zM0 25h1v1h-1zM2 25h3v1h-3zM6 25h1v1h-1zM9 25h1v1h-1zM11 25h1v1h-1zM17 25h1v1h-1zM19 25h1v1h-1zM24 25h1v1h-1zM26 25h3v1h-3zM0 26h1v1h-1zM2 26h3v1h-3zM6 26h1v1h-1zM8 26h3v1h-3zM13 26h2v1h-2zM16 26h1v1h-1zM19 26h1v1h-1zM21 26h1v1h-1zM23 26h3v1h-3zM28 26h1v1h-1zM0 27h1v1h-1zM6 27h1v1h-1zM9 27h2v1h-2zM12 27h2v1h-2zM16 27h2v1h-2zM19 27h3v1h-3zM27 27h1v1h-1zM0 28h7v1h-7zM8 28h2v1h-2zM11 28h1v1h-1zM14 28h1v1h-1zM17 28h4v1h-4zM22 28h1v1h-1zM24 28h1v1h-1zM27 28h2v1h-2z" }, google: { n: 37, d: "M0 0h7v1h-7zM11 0h1v1h-1zM16 0h1v1h-1zM21 0h3v1h-3zM25 0h1v1h-1zM28 0h1v1h-1zM30 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM9 1h1v1h-1zM13 1h2v1h-2zM16 1h3v1h-3zM20 1h1v1h-1zM25 1h4v1h-4zM30 1h1v1h-1zM36 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h6v1h-6zM16 2h1v1h-1zM21 2h2v1h-2zM26 2h1v1h-1zM30 2h1v1h-1zM32 2h3v1h-3zM36 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h2v1h-2zM12 3h2v1h-2zM15 3h1v1h-1zM17 3h2v1h-2zM20 3h1v1h-1zM22 3h1v1h-1zM25 3h3v1h-3zM30 3h1v1h-1zM32 3h3v1h-3zM36 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h1v1h-1zM10 4h1v1h-1zM12 4h3v1h-3zM16 4h8v1h-8zM25 4h1v1h-1zM28 4h1v1h-1zM30 4h1v1h-1zM32 4h3v1h-3zM36 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h1v1h-1zM10 5h2v1h-2zM14 5h2v1h-2zM17 5h1v1h-1zM21 5h2v1h-2zM25 5h4v1h-4zM30 5h1v1h-1zM36 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM24 6h1v1h-1zM26 6h1v1h-1zM28 6h1v1h-1zM30 6h7v1h-7zM8 7h1v1h-1zM12 7h1v1h-1zM14 7h1v1h-1zM17 7h2v1h-2zM21 7h1v1h-1zM23 7h1v1h-1zM26 7h1v1h-1zM28 7h1v1h-1zM0 8h1v1h-1zM2 8h5v1h-5zM9 8h1v1h-1zM11 8h1v1h-1zM13 8h2v1h-2zM16 8h1v1h-1zM21 8h1v1h-1zM23 8h4v1h-4zM30 8h5v1h-5zM0 9h2v1h-2zM4 9h1v1h-1zM8 9h8v1h-8zM17 9h2v1h-2zM20 9h2v1h-2zM23 9h1v1h-1zM26 9h1v1h-1zM28 9h2v1h-2zM31 9h1v1h-1zM35 9h1v1h-1zM1 10h1v1h-1zM5 10h6v1h-6zM15 10h3v1h-3zM19 10h1v1h-1zM21 10h2v1h-2zM24 10h5v1h-5zM30 10h2v1h-2zM33 10h1v1h-1zM35 10h2v1h-2zM1 11h1v1h-1zM3 11h1v1h-1zM7 11h1v1h-1zM9 11h1v1h-1zM12 11h2v1h-2zM15 11h1v1h-1zM19 11h3v1h-3zM26 11h1v1h-1zM30 11h2v1h-2zM33 11h1v1h-1zM36 11h1v1h-1zM2 12h1v1h-1zM6 12h1v1h-1zM9 12h3v1h-3zM13 12h1v1h-1zM15 12h3v1h-3zM19 12h2v1h-2zM22 12h6v1h-6zM29 12h4v1h-4zM34 12h3v1h-3zM4 13h2v1h-2zM8 13h2v1h-2zM12 13h2v1h-2zM16 13h1v1h-1zM18 13h3v1h-3zM23 13h2v1h-2zM28 13h1v1h-1zM31 13h1v1h-1zM3 14h2v1h-2zM6 14h2v1h-2zM15 14h1v1h-1zM18 14h1v1h-1zM22 14h1v1h-1zM25 14h1v1h-1zM27 14h2v1h-2zM31 14h3v1h-3zM35 14h2v1h-2zM1 15h4v1h-4zM10 15h1v1h-1zM14 15h3v1h-3zM28 15h5v1h-5zM35 15h2v1h-2zM0 16h1v1h-1zM3 16h1v1h-1zM5 16h4v1h-4zM10 16h4v1h-4zM18 16h1v1h-1zM20 16h11v1h-11zM32 16h1v1h-1zM34 16h1v1h-1zM1 17h2v1h-2zM4 17h1v1h-1zM9 17h2v1h-2zM12 17h1v1h-1zM14 17h3v1h-3zM23 17h1v1h-1zM25 17h1v1h-1zM28 17h1v1h-1zM31 17h1v1h-1zM34 17h2v1h-2zM0 18h1v1h-1zM4 18h1v1h-1zM6 18h2v1h-2zM12 18h1v1h-1zM14 18h1v1h-1zM20 18h1v1h-1zM22 18h1v1h-1zM24 18h1v1h-1zM26 18h2v1h-2zM29 18h1v1h-1zM32 18h1v1h-1zM35 18h2v1h-2zM2 19h2v1h-2zM8 19h5v1h-5zM14 19h1v1h-1zM16 19h1v1h-1zM18 19h1v1h-1zM21 19h4v1h-4zM28 19h1v1h-1zM30 19h3v1h-3zM36 19h1v1h-1zM0 20h2v1h-2zM3 20h8v1h-8zM13 20h2v1h-2zM17 20h1v1h-1zM20 20h1v1h-1zM22 20h1v1h-1zM24 20h3v1h-3zM29 20h2v1h-2zM32 20h3v1h-3zM0 21h1v1h-1zM3 21h1v1h-1zM5 21h1v1h-1zM7 21h2v1h-2zM10 21h2v1h-2zM13 21h1v1h-1zM16 21h8v1h-8zM28 21h1v1h-1zM33 21h1v1h-1zM1 22h1v1h-1zM3 22h1v1h-1zM6 22h4v1h-4zM15 22h3v1h-3zM20 22h2v1h-2zM26 22h2v1h-2zM29 22h5v1h-5zM35 22h2v1h-2zM0 23h1v1h-1zM5 23h1v1h-1zM8 23h4v1h-4zM14 23h2v1h-2zM17 23h2v1h-2zM21 23h3v1h-3zM26 23h1v1h-1zM28 23h5v1h-5zM35 23h1v1h-1zM0 24h1v1h-1zM2 24h1v1h-1zM6 24h1v1h-1zM10 24h3v1h-3zM14 24h1v1h-1zM16 24h1v1h-1zM21 24h1v1h-1zM23 24h3v1h-3zM29 24h2v1h-2zM32 24h1v1h-1zM34 24h2v1h-2zM0 25h4v1h-4zM8 25h1v1h-1zM12 25h4v1h-4zM18 25h1v1h-1zM20 25h4v1h-4zM28 25h2v1h-2zM33 25h1v1h-1zM0 26h1v1h-1zM4 26h1v1h-1zM6 26h2v1h-2zM9 26h2v1h-2zM12 26h2v1h-2zM15 26h2v1h-2zM19 26h1v1h-1zM26 26h3v1h-3zM30 26h2v1h-2zM34 26h3v1h-3zM0 27h1v1h-1zM3 27h3v1h-3zM9 27h2v1h-2zM12 27h1v1h-1zM15 27h1v1h-1zM19 27h3v1h-3zM24 27h1v1h-1zM26 27h1v1h-1zM28 27h5v1h-5zM36 27h1v1h-1zM0 28h1v1h-1zM4 28h1v1h-1zM6 28h1v1h-1zM9 28h4v1h-4zM14 28h2v1h-2zM17 28h1v1h-1zM19 28h1v1h-1zM22 28h1v1h-1zM24 28h2v1h-2zM28 28h9v1h-9zM8 29h3v1h-3zM16 29h1v1h-1zM19 29h2v1h-2zM23 29h1v1h-1zM25 29h1v1h-1zM27 29h2v1h-2zM32 29h2v1h-2zM35 29h1v1h-1zM0 30h7v1h-7zM9 30h1v1h-1zM11 30h2v1h-2zM15 30h2v1h-2zM18 30h1v1h-1zM20 30h1v1h-1zM22 30h1v1h-1zM25 30h2v1h-2zM28 30h1v1h-1zM30 30h1v1h-1zM32 30h1v1h-1zM34 30h1v1h-1zM36 30h1v1h-1zM0 31h1v1h-1zM6 31h1v1h-1zM8 31h2v1h-2zM12 31h1v1h-1zM15 31h1v1h-1zM19 31h2v1h-2zM23 31h2v1h-2zM27 31h2v1h-2zM32 31h2v1h-2zM35 31h1v1h-1zM0 32h1v1h-1zM2 32h3v1h-3zM6 32h1v1h-1zM8 32h1v1h-1zM10 32h2v1h-2zM13 32h1v1h-1zM15 32h1v1h-1zM18 32h5v1h-5zM24 32h9v1h-9zM34 32h1v1h-1zM36 32h1v1h-1zM0 33h1v1h-1zM2 33h3v1h-3zM6 33h1v1h-1zM8 33h2v1h-2zM11 33h3v1h-3zM15 33h2v1h-2zM21 33h1v1h-1zM23 33h1v1h-1zM25 33h2v1h-2zM29 33h2v1h-2zM32 33h1v1h-1zM34 33h1v1h-1zM36 33h1v1h-1zM0 34h1v1h-1zM2 34h3v1h-3zM6 34h1v1h-1zM8 34h1v1h-1zM10 34h1v1h-1zM12 34h2v1h-2zM20 34h3v1h-3zM24 34h6v1h-6zM34 34h3v1h-3zM0 35h1v1h-1zM6 35h1v1h-1zM12 35h1v1h-1zM16 35h1v1h-1zM18 35h1v1h-1zM21 35h2v1h-2zM27 35h2v1h-2zM30 35h1v1h-1zM32 35h1v1h-1zM36 35h1v1h-1zM0 36h7v1h-7zM8 36h1v1h-1zM11 36h2v1h-2zM17 36h1v1h-1zM24 36h3v1h-3zM29 36h1v1h-1zM32 36h5v1h-5z" } };
const appQr = (q, label) => `<div class="scap"><svg viewBox="-1 -1 ${q.n + 2} ${q.n + 2}" shape-rendering="crispEdges" role="img" aria-label="QR code: EyesonScore Archery on ${label}"><rect x="-1" y="-1" width="${q.n + 2}" height="${q.n + 2}" fill="#fff"/><path d="${q.d}" fill="#000"/></svg><span>${label}</span></div>`;
const APPS_HTML = `<div class="scapps"><div class="scapt">Get the EyesonScore Archery app</div><div class="scapr">${appQr(APP_QR.apple, "App Store")}${appQr(APP_QR.google, "Google Play")}</div></div>`;

const LOGO = new URL("../img/ringer-logo-print.png", import.meta.url).href;
const FONTS = "https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;600;700;800&display=swap";

/* ---------------- reading the Eyes on Score PDF ---------------- */

/* Windows-1252 bytes 0x80-0x9F that differ from Latin-1 */
const W1252 = { 0x80: "€", 0x82: "‚", 0x84: "„", 0x85: "…", 0x8a: "Š", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x99: "™", 0x9a: "š", 0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ" };
const winAnsi = bytes => bytes.map(b => W1252[b] || String.fromCharCode(b)).join("");

async function inflate(u8) {
  const ds = new DecompressionStream("deflate");
  const out = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(out);
}

/* The raw bytes of object `n`'s stream, inflated if it is FlateDecode */
async function objStream(u8, s, n) {
  const m = new RegExp(`(^|[^0-9])${n} 0 obj`).exec(s); if (!m) return null;
  const at = m.index + m[0].length, st = s.indexOf("stream", at), dict = s.slice(at, st);
  if (st < 0) return null;
  let a = st + 6; if (s[a] == "\r") a++; if (s[a] == "\n") a++;
  let b = s.indexOf("endstream", a); if (s[b - 1] == "\n") b--; if (s[b - 1] == "\r") b--;
  const raw = u8.slice(a, b);
  return /FlateDecode/.test(dict) ? inflate(raw) : raw;
}

/* Content streams of every page, in page order */
async function pageStreams(u8) {
  const s = new TextDecoder("latin1").decode(u8);
  const kids = /\/Type\s*\/Pages[\s\S]*?\/Kids\s*\[([^\]]*)\]/.exec(s);
  const pages = kids ? [...kids[1].matchAll(/(\d+)\s+0\s+R/g)].map(x => +x[1]) : [];
  const out = [];
  for (const p of pages) {
    const m = new RegExp(`(^|[^0-9])${p} 0 obj([\\s\\S]*?)endobj`).exec(s); if (!m) continue;
    const c = /\/Contents\s*(\d+)\s+0\s+R/.exec(m[2]) || /\/Contents\s*\[\s*(\d+)\s+0\s+R/.exec(m[2]);
    const st = c && await objStream(u8, s, +c[1]);
    if (st) out.push(new TextDecoder("latin1").decode(st));
  }
  return out;
}

/* Text lines of one page (top to bottom), from its content stream */
function pageLines(cs) {
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
                         a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
  const toks = cs.match(/<[0-9A-Fa-f\s]*>|\((?:\\.|[^\\)])*\)|\[|\]|\/[^\s\/\[\]<>()]+|[-+]?\d*\.?\d+|[A-Za-z'"*]+/g) || [];
  let ctm = [1, 0, 0, 1, 0, 0], tm = [1, 0, 0, 1, 0, 0], tlm = tm; const stack = [], ops = [], runs = [];
  let arr = null;
  const str = t => t[0] == "<" ? winAnsi((t.slice(1, -1).replace(/\s/g, "").match(/../g) || []).map(h => parseInt(h, 16)))
    : t.slice(1, -1).replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, e) => ({ n: "\n", r: "\r", t: "\t", b: "", f: "" }[e] ?? (/\d/.test(e) ? String.fromCharCode(parseInt(e, 8)) : e)));
  const emit = text => { if (!text) return; const p = mul(tm, ctm); runs.push({ x: p[4], y: p[5], text }); };
  for (const t of toks) {
    if (t == "[") { arr = []; continue; }
    if (t == "]") { ops.push(arr); arr = null; continue; }
    if (arr) { arr.push(t); continue; }
    if (/^[-+]?\d*\.?\d+$/.test(t) || t[0] == "/" || t[0] == "<" || t[0] == "(") { ops.push(t); continue; }
    const n = k => ops.slice(-k).map(Number);
    switch (t) {
      case "q": stack.push(ctm); break;
      case "Q": ctm = stack.pop() || [1, 0, 0, 1, 0, 0]; break;
      case "cm": ctm = mul(n(6), ctm); break;
      case "BT": tm = tlm = [1, 0, 0, 1, 0, 0]; break;
      case "Tm": tm = tlm = n(6); break;
      case "Td": case "TD": { const [x, y] = n(2); tlm = mul([1, 0, 0, 1, x, y], tlm); tm = tlm; break; }
      case "Tj": case "'": case '"': emit(str(ops[ops.length - 1] || "()")); break;
      case "TJ": { const a = ops[ops.length - 1]; if (Array.isArray(a)) emit(a.filter(x => x[0] == "<" || x[0] == "(").map(str).join("")); break; }
    }
    ops.length = 0;
  }
  /* group runs into lines by height on the page, left to right */
  const lines = [];
  for (const r of runs.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const L = lines.find(l => Math.abs(l.y - r.y) < 2);
    L ? L.runs.push(r) : lines.push({ y: r.y, runs: [r] });
  }
  return lines.sort((a, b) => b.y - a.y).map(l => l.runs.sort((a, b) => a.x - b.x).map(r => r.text).join("").replace(/\s+/g, " ").trim()).filter(Boolean);
}

/* Division with Male or Female, e.g. "Barebow Male" or "13U Barebow Male". Eyes on Score's scoreboard
   says which group (and so which gender) each archer is in; the PDF's own text is kept when it doesn't. */
const SEX = { M: "Male", W: "Female" };
/* Every Ringer tournament shoots 20 yards, whatever distance the Eyes on Score PDF prints */
const DIST = "20 yd";
const tidyDiv = d => String(d || "").replace(/\b(Men|Boys)\b/g, "Male").replace(/\b(Women|Girls)\b/g, "Female").replace(/\s+/g, " ").trim();
export async function addGenders(cards, tid) {
  for (const c of cards) c.division = tidyDiv(c.division);
  if (!tid) return cards;
  let ev; try { ev = await eos2Event({ tournamentId: tid, allowed: Object.keys(DIVISIONS), cleanName: fixCase, genders: true }); } catch { return cards; }
  const by = {};
  for (const d of ev.divisions || []) {
    const D = DIVISIONS[d.code]; if (!D || !D.gender) continue;
    const label = `${DIVISIONS[D.base].name} ${SEX[D.gender]}`;
    for (const q of d.qualification || []) { const k = nameKey(q.name); (by[k] = by[k] || []).push({ label, bale: String(q.bale || "").toUpperCase() }); }
  }
  for (const c of cards) {
    const L = by[nameKey(c.name)]; if (!L || !L.length) continue;
    const hit = L.find(x => x.bale && x.bale == String(c.bale || "").toUpperCase()) || (L.length == 1 ? L[0] : null);
    if (hit) c.division = hit.label;
  }
  return cards;
}

/* The QR code as an SVG path, copied from the page's drawing (a grid of filled squares) */
function pageQr(cs) {
  const m = /([\d.]+) 0 0 \1 0 0 cm\s+q\s+\/DeviceRGB cs\s+0 0 0 scn\s+([\d.\sml h]+?)\s+f\b/.exec(cs);
  if (!m) return null;
  let max = 0;
  const d = m[2].trim().split(/\s+/).reduce((acc, tok, i, A) => {
    if (tok == "m" || tok == "l") { const x = +A[i - 2], y = +A[i - 1]; max = Math.max(max, x, y); acc.push(`${tok == "m" ? "M" : "L"}${x} ${y}`); }
    else if (tok == "h") acc.push("Z");
    return acc;
  }, []).join("");
  return max ? { d, size: max } : null;
}

export async function readEosPdf(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder("latin1").decode(u8.slice(0, 5)) != "%PDF-") throw new Error("That file isn't a PDF.");
  const pages = await pageStreams(u8);
  if (!pages.length) throw new Error("Couldn't read any pages from that PDF.");
  /* the line comes from the file name Eyes on Score gives it: "...-Saturday-10am-scorecards.pdf" */
  const fm = /-([A-Za-z]+day)-(\d{1,2}(?:-\d{2})?(?:am|pm))-scorecards/i.exec(file.name || "");
  const line = fm ? `${fm[1]} ${fm[2].replace("-", ":")}` : "";
  const cards = [];
  for (const cs of pages) {
    const L = pageLines(cs);
    const who = L.map(l => /^(.+?)\s+[—–-]\s+Bale\s+(\S+)$/.exec(l)).find(Boolean);
    if (!who) continue;
    const divLine = L.find(l => l.includes("·") && /\d+\s*m\b|yd/i.test(l)) || L.find(l => l.includes("·")) || "";
    const parts = divLine.split("·").map(x => x.trim()).filter(Boolean);
    const dist = parts.find(p => /^\d+\s*(m|yd|yds|yards)$/i.test(p)) || "";
    const division = parts.filter(p => p != dist).join(" ");
    const scanAt = L.findIndex(l => /^scan to score$/i.test(l));
    const code = (scanAt > 0 ? L[scanAt - 1] : "").replace(/\s/g, "");
    cards.push({ title: L[0] || "", name: who[1].trim(), bale: who[2], division, dist, code: /^[A-Z0-9]{4,10}$/.test(code) ? code : "", qr: pageQr(cs), line });
  }
  if (!cards.length) throw new Error("That PDF doesn't look like an Eyes on Score scorecard file.");
  return cards;
}

/* ---------------- the printed card ---------------- */

const css = () => {
  if (document.getElementById("sccss")) return;
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONTS; document.head.appendChild(l);
  const st = document.createElement("style"); st.id = "sccss";
  st.textContent = `
#scprint{display:none}
.sctab{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0}
.sctab th,.sctab td{text-align:left;padding:6px 8px;border-bottom:1px solid #2a2a30}
.sctab th{font-size:12px;letter-spacing:1px;color:#9a9aa2}
.scspon{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:8px 0}
.scspon img{max-width:200px;max-height:64px;background:#fff;border-radius:6px;padding:4px}
.scfile{position:relative;overflow:hidden}.scfile input{position:absolute;inset:0;opacity:0;cursor:pointer}
@media print{
  @page{size:letter;margin:0}
  html.scprinting body>*:not(#scprint){display:none!important}
  html.scprinting,html.scprinting body{background:#fff!important;margin:0!important;padding:0!important}
  html.scprinting #scprint{display:block}
}
#scprint .card{width:8.5in;height:11in;box-sizing:border-box;padding:.42in .5in .4in;position:relative;background:#fff;color:#111;font-family:Inter,Arial,sans-serif;display:flex;flex-direction:column;gap:10pt;page-break-after:always;break-after:page;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
#scprint .card:last-child{page-break-after:auto;break-after:auto}
#scprint .flag{position:absolute;left:0;right:0;top:0;height:6pt;display:flex}#scprint .flag i{flex:1}
#scprint .hd{display:flex;align-items:center;gap:12pt}
#scprint .hd .logo{width:72pt;height:auto;flex:none}
#scprint .ttl{flex:1;min-width:0}
#scprint .k{font-size:9pt;font-weight:800;letter-spacing:2.5pt;color:#c40000}
#scprint h1{margin:1pt 0 0;font-family:Anton,Impact,sans-serif;font-weight:400;font-size:27pt;line-height:1.05;text-transform:uppercase}
#scprint .sub{font-size:9.5pt;color:#333;margin-top:2pt}
#scprint .qr{flex:none;text-align:center;border:1.2pt solid #111;border-radius:7pt;padding:5pt 7pt 4pt;width:76pt;box-sizing:border-box}
#scprint .qr svg{width:60pt;height:60pt;display:block;margin:0 auto}
#scprint .qr .code{font-family:"Courier New",monospace;font-weight:700;font-size:11pt;letter-spacing:2pt;margin-top:3pt}
#scprint .qr .cap{font-size:7.5pt;color:#444}
#scprint .qr .blank{height:60pt;border:1pt dashed #999;border-radius:4pt;display:flex;align-items:center;justify-content:center;font-size:7.5pt;color:#666}
#scprint .who{display:flex;border:1.5pt solid #111;border-radius:7pt;overflow:hidden}
#scprint .who>div{padding:7pt 11pt;display:flex;flex-direction:column;justify-content:center}
#scprint .who .lb{font-size:7.5pt;font-weight:700;letter-spacing:1.5pt;color:#444}
#scprint .who .nm{flex:1;min-height:40pt}
#scprint .who .nm b{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:24pt;line-height:1.1;text-transform:uppercase}
#scprint .who .dv{width:150pt;border-left:1.5pt solid #111}
#scprint .who .dv b{font-size:14pt;line-height:1.2}
#scprint .who .bl{width:78pt;background:#111;color:#fff;align-items:center}
#scprint .who .bl .lb{color:#ffc72c}
#scprint .card.empty .who .bl{background:#fff;color:#111;border-left:1.5pt solid #111}#scprint .card.empty .who .bl .lb{color:#444}
#scprint .card.empty .who>div{min-height:46pt;justify-content:flex-start}
#scprint .who .bl b{font-family:Anton,Impact,sans-serif;font-weight:400;font-size:32pt;line-height:1}
#scprint .rule{display:flex;justify-content:space-between;font-size:8.5pt;color:#222;gap:10pt}
#scprint table.grid{width:100%;border-collapse:collapse;table-layout:fixed}
#scprint .grid th{height:20pt;font-size:8pt;font-weight:700;letter-spacing:1pt;text-transform:uppercase;border:1pt solid #111;background:#ececec;text-align:center;padding:0}
#scprint .grid th.run{background:#111;color:#fff}#scprint .grid th.sv{background:#fff3cc}
#scprint .grid td{height:25.5pt;border:.75pt solid #999;padding:0}
#scprint .grid td.e{border:1pt solid #111;text-align:center;font-weight:700;font-size:10.5pt;background:#f3f3f3}
#scprint .grid td.a5{border-right:1.5pt solid #111}
#scprint .grid td.run{border-left:1.5pt solid #111;border-right:1.5pt solid #111}
#scprint .grid tr.half td{border-bottom:2pt solid #111}
#scprint .tot{display:flex;gap:9pt}
#scprint .tot>div{border:1.5pt solid #111;border-radius:7pt;padding:5pt 10pt;height:52pt;box-sizing:border-box}
#scprint .tot .t{flex:2;border-width:2pt}#scprint .tot .s{flex:1}#scprint .tot .sv{background:#fff3cc}
#scprint .tot b{font-size:8pt;font-weight:800;letter-spacing:1.5pt;display:block}#scprint .tot small{font-size:7.5pt;color:#444}
#scprint .sig{display:flex;gap:30pt;margin-top:12pt}
#scprint .sig div{flex:1;border-top:1pt solid #111;padding-top:3pt;font-size:8.5pt;color:#333}
#scprint .ft{margin-top:auto;display:flex;align-items:flex-end;gap:12pt;border-top:.75pt solid #bbb;padding-top:7pt}
#scprint .ft .msg{flex:1;font-size:8.5pt;line-height:1.4}
#scprint .ft .scapps{display:flex;flex-direction:column;align-items:center;gap:2pt;flex:none}
#scprint .ft .scapt{font-size:7pt;font-weight:800;letter-spacing:.6pt;text-transform:uppercase;color:#111;white-space:nowrap}
#scprint .ft .scapr{display:flex;gap:8pt}
#scprint .ft .scap{display:flex;flex-direction:column;align-items:center;gap:1pt}
#scprint .ft .scap svg{width:46pt;height:46pt;display:block}
#scprint .ft .scap span{font-size:7pt;color:#333;white-space:nowrap}
#scprint .ft .sp{width:130pt;height:48pt;display:flex;align-items:center;justify-content:flex-end}
#scprint .ft .sp img{max-width:150pt;max-height:48pt;object-fit:contain}
#scprint .fill{display:inline-block;min-width:120pt;border-bottom:1pt solid #111;height:14pt}`;
  document.head.appendChild(st);
};

function cardHtml(c, ev, sponsor) {
  const m = /^\s*(\d{4})\s+(?:the\s+)?Ringer Series\s*[-–—:·]\s*(.+)$/i.exec(ev.title || c.title || "");
  const kicker = m ? `THE RINGER SERIES · ${m[1]}` : ev.kicker || "";
  const big = m ? m[2] : (ev.title || c.title || "");
  const sub = [ev.date, c.line ? `${c.line} line` : "", "12 ends × 5 arrows", DIST].filter(Boolean).map(esc).join(" · ");
  const qr = c.qr ? `<svg viewBox="0 0 ${c.qr.size} ${c.qr.size}" shape-rendering="crispEdges" role="img" aria-label="Scoring QR code"><path d="${c.qr.d}" fill="#000"/></svg>` : `<div class="blank">Scoring code</div>`;
  const rows = Array.from({ length: 12 }, (_, i) => `<tr${i == 5 ? ' class="half"' : ""}><td class="e">${i + 1}</td><td></td><td></td><td></td><td></td><td class="a5"></td><td></td><td class="run"></td><td></td><td></td></tr>`).join("");
  return `<section class="card${c.name ? "" : " empty"}">
    <div class="flag" aria-hidden="true"><i style="background:#1f3f8f"></i><i style="background:#fff;border-bottom:.75pt solid #ccc"></i><i style="background:#e70000"></i></div>
    <div class="hd"><img class="logo" src="${LOGO}" alt="Texas Ringer"><div class="ttl">${kicker ? `<div class="k">${esc(kicker)}</div>` : ""}<h1>${esc(big)}</h1><div class="sub">${sub}</div></div>
      <div class="qr">${qr}<div class="code">${c.code ? esc(c.code) : "&nbsp;"}</div><div class="cap">${c.code ? "Scan to score" : "Write in code"}</div></div></div>
    <div class="who"><div class="nm"><span class="lb">ARCHER</span><b>${c.name ? esc(c.name) : "&nbsp;"}</b></div><div class="dv"><span class="lb">DIVISION</span><b>${c.division ? esc(c.division) : "&nbsp;"}</b></div><div class="bl"><span class="lb">BALE</span><b>${c.bale ? esc(c.bale) : "&nbsp;"}</b></div></div>
    <div class="rule"><span>Score each arrow <b>7 · 6 · 5 · 4 · 3 · 2 · 1</b> or <b>M</b> for a miss, highest to lowest.</span><span>Tiebreak: most 7s, then most 6s</span></div>
    <table class="grid"><thead><tr><th style="width:34pt">End</th><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th style="width:52pt">End</th><th class="run" style="width:58pt">Running</th><th class="sv" style="width:36pt">7s</th><th style="width:36pt">6s</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tot"><div class="t"><b>TOTAL SCORE</b><small>out of 420</small></div><div class="s sv"><b>7s</b></div><div class="s"><b>6s</b></div></div>
    <div class="sig"><div>Archer signature</div><div>Scorer signature</div></div>
    <div class="ft"><div class="msg"><b>Live scores: texasringer.live</b><br>${m ? "Your best 3 stops count toward the series standings." : "Follow every arrow live at texasringer.live."}</div><div class="sp">${sponsor ? `<img src="${sponsor}" alt="Sponsor">` : ""}</div>${APPS_HTML}</div>
  </section>`;
}

async function printCards(cards, ev, sponsor) {
  css();
  let box = document.getElementById("scprint");
  if (!box) { box = document.createElement("div"); box.id = "scprint"; document.body.appendChild(box); }
  box.innerHTML = cards.map(c => cardHtml(c, ev, sponsor)).join("");
  /* wait for the logo, sponsor and fonts so the first page isn't printed blank */
  await Promise.all([...box.querySelectorAll("img")].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]); } catch {}
  document.documentElement.classList.add("scprinting");
  const done = () => { document.documentElement.classList.remove("scprinting"); removeEventListener("afterprint", done); };
  addEventListener("afterprint", done);
  setTimeout(() => print(), 60);
}

/* ---------------- the Ring Leaders tab ---------------- */

const S = { key: "", cards: null, file: "", err: "", busy: false, msg: "" };
let rerender = () => {};
const SP = key => "rfScSponsor:" + key;
const getSponsor = key => { try { return localStorage.getItem(SP(key)) || ""; } catch { return ""; } };

/* Shrink an uploaded logo so it fits in the browser's storage and prints crisply */
function shrinkImage(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(new Error("Couldn't read that image."));
    r.onload = () => { const im = new Image(); im.onerror = () => rej(new Error("That file isn't an image the browser can open."));
      im.onload = () => { const k = Math.min(1, 900 / im.width, 320 / im.height), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL("image/png")); };
      im.src = r.result; };
    r.readAsDataURL(file);
  });
}

/* ev: { key, title, date, kicker } for the event that's open */
let curEv = null;
export function scorecardsView(ev) {
  css(); curEv = ev;
  if (S.key != ev.key) Object.assign(S, { key: ev.key, cards: null, file: "", err: "", msg: "" });
  const sp = getSponsor(ev.key), C = S.cards;
  const list = C ? [...C].sort((a, b) => String(a.bale).localeCompare(String(b.bale), undefined, { numeric: true })) : [];
  return `<section class="cmcard"><h3>🖨 Scorecards</h3>
    <p>Print Texas Ringer scorecards from the scorecard PDF Eyes on Score makes for each line. Each card keeps the bale's <b>Scan to score</b> QR code, so archers score the same way.</p>
    <div class="row"><label class="btn scfile">${S.busy ? "Reading…" : C ? "Upload a different PDF" : "Upload Eyes on Score scorecard PDF"}<input type="file" id="scpdf" accept="application/pdf,.pdf" aria-label="Eyes on Score scorecard PDF"></label>
      ${C ? `<button class="btn" data-sc="print">Print ${C.length} scorecard${C.length == 1 ? "" : "s"}</button>` : ""}</div>
    ${S.err ? `<p class="bad">${esc(S.err)}</p>` : ""}
    ${C ? `<p class="meta">${esc(S.file)}${C[0].line ? ` · ${esc(C[0].line)} line` : ""} · ${C.length} archer${C.length == 1 ? "" : "s"}${C.some(c => !c.code) ? " · ⚠ some cards have no scoring code" : ""}</p>
      <table class="sctab"><thead><tr><th>Bale</th><th>Archer</th><th>Division</th><th>Code</th></tr></thead><tbody>${list.map(c => `<tr><td><b>${esc(c.bale)}</b></td><td>${esc(c.name)}</td><td>${esc(c.division)} · ${DIST}</td><td>${c.code ? `<code>${esc(c.code)}</code>` : "—"}</td></tr>`).join("")}</tbody></table>` : ""}
    <h4 style="margin:18px 0 4px">Sponsor (bottom-right corner)</h4>
    <div class="scspon">${sp ? `<img src="${sp}" alt="Sponsor logo">` : `<span class="meta">No sponsor logo yet.</span>`}
      <label class="btn ghost scfile">${sp ? "Change logo" : "Upload sponsor logo"}<input type="file" id="scsponsor" accept="image/*" aria-label="Sponsor logo"></label>
      ${sp ? `<button class="btn ghost" data-sc="nosponsor">Remove</button>` : ""}</div>
    <p class="meta">Saved in this browser for this event. A PNG with a clear background prints best.</p>
    <h4 style="margin:18px 0 4px">Blank scorecard</h4>
    <p class="meta">One card with the archer, division, bale and code left empty, to fill in by hand. Print as many copies as you need.</p>
    <div class="row"><button class="btn ghost" data-sc="blank">Print a blank scorecard</button></div>
    ${S.msg ? `<p class="meta">${esc(S.msg)}</p>` : ""}
  </section>`;
}

export function initScorecards(render) {
  rerender = render;
  document.addEventListener("change", async e => {
    const t = e.target; if (!curEv) return;
    if (t.id == "scpdf" && t.files && t.files[0]) {
      const f = t.files[0]; Object.assign(S, { busy: true, err: "", msg: "" }); rerender(true);
      try { S.cards = await addGenders(await readEosPdf(f), curEv.tid); S.file = f.name; }
      catch (er) { S.err = (er && er.message) || "Couldn't read that PDF."; }
      S.busy = false; rerender(true);
    }
    if (t.id == "scsponsor" && t.files && t.files[0]) {
      try { const url = await shrinkImage(t.files[0]); localStorage.setItem(SP(curEv.key), url); S.msg = "Sponsor logo saved."; }
      catch (er) { S.msg = (er && er.message) || "Couldn't save that logo. Try a smaller image."; }
      rerender(true);
    }
  });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-sc]"); if (!b || !curEv) return;
    const a = b.dataset.sc, sp = getSponsor(curEv.key);
    if (a == "print" && S.cards) printCards([...S.cards].sort((x, y) => String(x.bale).localeCompare(String(y.bale), undefined, { numeric: true })), curEv, sp);
    if (a == "blank") printCards([{ name: "", bale: "", division: "", dist: "", code: "", qr: null, line: "" }], curEv, sp);
    if (a == "nosponsor") { try { localStorage.removeItem(SP(curEv.key)); } catch {} S.msg = ""; rerender(true); }
  });
}

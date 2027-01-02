/* =====================================================================
   The Ringer Series host agreement: the starting text, and the helpers the
   host signing page (host/) and the Ring Leaders page share.

   Firestore (rules: firestore-host.rules)
     hostAgreement/v{N}       public: each published version's text; never changed once published
     hostInvites/{token}      one private signing link per stop; the token is the secret in the link
     hostSignatures/{token}   the signed record: the exact text, the stop details, both signatures.
                              Created once by the host, countersigned once by a Ring Leader, never deleted.

   Text format: ## headings, paragraphs, "- " bullets, "1. " numbered items,
   **bold**, and | tables |. Words in [BRACKETS] that match a stop detail
   below are filled in for each stop; any other [BRACKETS] are blanks the
   Ring Leader should fill in before sending.
   ===================================================================== */

export const FILL_KEYS = {
  "STOP NAME": "Stop name", "STOP DATE": "Stop date", "CLUB NAME": "Host club", "CLUB LOCATION": "City",
  "HOST NAME": "Host contact name", "HOST EMAIL": "Host contact email", "HOST PHONE": "Host contact phone",
};

export const DEFAULT_TEXT = `# Ringer Series Host Agreement

This agreement sets out how a club hosts a stop of The Ringer Series. The host provides the range and buys the targets; the series runs registration, scoring and the website; and the host receives 50% of registration fees plus $1 per registered archer.

## Key terms at a glance

| Term | What it means |
| --- | --- |
| Host payout | 50% of all registration fees for the stop, plus $1 for every archer registered |
| Target allowance | The $1 per archer helps cover the host's cost of buying targets |
| Onsite payments | Registration fees paid to the host at the shop are kept by the host and subtracted from the payout |
| Targets | The host buys all targets for the stop |
| Registration and scoring | Run by the series through Eyes on Score |
| Payout timing | Within [14] days after the stop's scores are final |
| Signatures | Signed by the host and by the series |

## 1. Parties and event

This agreement is between **[SERIES LEGAL NAME]** ("the Series"), which runs The Ringer Series and texasringer.live, and **[CLUB NAME]** ("the Host").

The Host agrees to host this stop:

- **Stop:** [STOP NAME]
- **Date:** [STOP DATE]
- **Location:** [CLUB NAME], [CLUB LOCATION]
- **Host contact:** [HOST NAME], [HOST EMAIL], [HOST PHONE]

The stop details are filled in from the stop's listing on texasringer.live.

## 2. Series format

Every stop shoots the same round so scores compare fairly across the series.

- **Round:** 12 ends of 5 arrows (60 arrows), scored 7 to 1 on the official Ringer target face.
- **Divisions:** the divisions listed for the stop, split into Men's and Women's where Eyes on Score is set up that way.
- **Scoring:** archers score on Eyes on Score; live results show on texasringer.live.
- **Standings:** each archer's best 3 stop scores count toward the series. An archer may shoot a stop more than once, but only their best score at that stop counts.
- **Finals:** held the last week of April. Any club that has hosted a stop this season can host a Final. An archer's Finals score counts 2 times its value and is added to their best 3 stop scores.
- **National records** cannot be set or broken at a series stop.

## 3. Host responsibilities

The Host will:

1. **Provide the range** for each shooting line: bales, target stands, a safe shooting line and waiting area, and enough room for the number of archers registered.
2. **Buy all targets** for the stop: official Ringer target faces, enough for every registered archer. The $1 per archer in section 5 helps cover this cost.
3. **Run check-in** on the day, using the check-in tools on texasringer.live, and have the range set to the bale assignments before each line starts.
4. **Provide a range official** who runs the line, enforces safety and handles scoring disputes with the Series.
5. **Keep the Series informed** of any change to the date, times, capacity or facility as early as possible.
6. **Collect onsite payments** only at the Series' published registration fee, and report every onsite payment to the Series by the end of the stop.

## 4. Series responsibilities

The Series will:

1. **Set up registration** for the stop on Eyes on Score, including fees, divisions and shooting lines, and collect online registration fees.
2. **Run scoring and results:** the Eyes on Score tournament, live scores, the Live scoring and Bale assignments TV screens, and the stop's results and series standings on texasringer.live.
3. **Provide scorecards and check-in tools** for the Host to use on the day.
4. **Promote the stop** on texasringer.live and the Series' channels, listing the Host's name and club.
5. **Pay the Host** as set out in section 5.

## 5. Registration fees and host payout

The Host receives 50% of all registration fees for the stop plus $1 for every registered archer. Fees the Host collects onsite are subtracted, because the Host already holds that money.

1. **Registration fee:** the Series sets the fee for the stop at **$30 per adult entry** and **$25 per youth entry** (10U, 13U and 17U). Online fees are paid to the Series through Eyes on Score.
2. **Host share:** 50% of all registration fees for the stop, whether paid online or onsite, [before / after] payment processing fees.
3. **Target allowance:** $1 for every archer registered for the stop, to help cover the Host's cost of buying targets.
4. **Onsite payments:** if an archer pays the registration fee to the Host at the shop, the Host keeps that payment, and the full amount is subtracted from the Host's payout.
5. **Payout = Host share + target allowance − onsite payments kept by the Host.** If onsite payments are more than the Host share plus allowance, the Host pays the difference to the Series.
6. **Timing:** the Series pays the Host within [14] days after the stop's scores are final, by Stripe or check, with a statement showing every entry.
7. **Each entry counts:** an archer who shoots the stop more than once pays for and counts as each entry.

**Example** (made-up numbers): 30 archers register, 20 adults at $30 and 10 youth at $25, so registration fees total $850, including 4 adults who paid $30 each at the shop.

| Line | Amount |
| --- | --- |
| Host share: 50% of $850 | $425 |
| Target allowance: 30 archers × $1 | + $30 |
| Onsite payments kept by the Host: 4 × $30 | − $120 |
| **Paid to the Host after the stop** | **$335** |

With the $120 it collected at the shop, the Host ends up with $455 in total.

## 6. Safety, insurance and liability

1. **Range safety:** the Host runs the stop under its normal range rules and safe archery practice, and may remove anyone who shoots unsafely.
2. **Insurance:** the Host keeps general liability insurance for its facility covering archery events, of at least **[COVERAGE AMOUNT]**. The Host's insurance covers the stop, and the Host names the Series as an additional insured and gives the Series proof of coverage before the stop.
3. **Waivers:** archers sign [the Host's waiver / the Series' waiver at registration] before shooting.
4. **Host responsible for incidents and injuries:** the Host is responsible for everyone's safety at the stop and for any incident, accident, injury, loss or damage that happens at the stop or on the Host's property. The Host handles any such claim through its own insurance. **The Ringer Series, [SERIES LEGAL NAME], and the people who run the Series, including its owners, organizers, staff and volunteers, are not responsible for any incident or for anyone who is hurt at the stop.**
5. **Indemnity:** to the fullest extent the law allows, **the Host will defend, indemnify and hold harmless the Series, [SERIES LEGAL NAME], and its owners, organizers, staff and volunteers from any claim, lawsuit, cost or loss arising from an incident or injury at the stop, including claims that say the Series was negligent.**

## 7. Photos, media and results

1. The Series may publish the stop's scores, results, standings and archer names on texasringer.live and its channels.
2. Either party may take and share photos and video of the stop to promote The Ringer Series and the Host, following any archer's request not to be photographed.
3. The Host may use The Ringer Series name and logo to promote its stop, and the Series may use the Host's name and logo to list and promote the stop.

## 8. Cancellation, weather and changes

1. **Host cancels:** the Host gives the Series at least **[30] days' notice** if it can't host the stop. Registration fees already paid are refunded to archers or moved to another stop.
2. **Weather or emergency:** if the stop can't run safely on the day, the Host and Series agree together to delay, reschedule or cancel it. If it's rescheduled, this agreement covers the new date.
3. **Payout if cancelled:** if a stop is cancelled and fees are refunded, no host share or target allowance is owed, except that the Series pays the Host [the target allowance / an agreed amount] for targets already bought.
4. **Changes to this agreement** must be agreed by both parties in writing; email is fine.

## 9. General terms

1. **Term:** this agreement covers the stop in section 1 for the 2027 Ringer Series season.
2. **Relationship:** the Host and the Series are independent; neither is an employee, partner or agent of the other.
3. **Whole agreement:** this is the full agreement for the stop and replaces any earlier understanding about it.
4. **Governing law:** the laws of the State of Texas.
5. **Electronic signature:** both parties agree that signing electronically on texasringer.live has the same effect as signing on paper.

## 10. Signatures

By typing their name and checking "I agree", each signer confirms they have read this agreement and are authorized to sign for their party. The Host signs first, through its private link. The Series then countersigns, and both parties can download the signed copy.
`;

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* Put the stop's details in place of [STOP NAME] etc. Blanks with no value stay as [BRACKETS]. */
export function fillText(md, fill) {
  if (!fill) return String(md || "");
  /* A stop detail left empty (e.g. no phone) is simply left out, with its comma */
  return String(md || "").replace(/(,\s*)?\[([A-Z][A-Z ]+)\]/g, (m, c, k) => !FILL_KEYS[k] || fill[k] == null ? m : fill[k] ? (c || "") + fill[k] : "");
}
/* [BRACKETS] still left after filling: the Ring Leader should settle these before sending */
export function blanksIn(md, fill) {
  const t = fill ? fillText(md, fill) : String(md || ""), out = [];
  for (const m of t.matchAll(/\[[^\]\n]{1,80}\]/g)) {
    if (!fill && FILL_KEYS[m[0].slice(1, -1)]) continue;   /* filled in for each stop */
    if (!out.includes(m[0])) out.push(m[0]);
  }
  return out;
}

const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\[([^\]\n]{1,80})\]/g, '<mark class="hblank">[$1]</mark>');

/* Small Markdown → HTML for the agreement. Escapes everything first. */
export function mdToHtml(md) {
  const L = String(md || "").replace(/\r/g, "").split("\n"), out = [];
  let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(l))) { const n = m[1].length; out.push(`<h${n + 1} class="hah${n}">${inline(m[2])}</h${n + 1}>`); i++; continue; }
    if (/^\s*\|/.test(l)) {
      const rows = []; while (i < L.length && /^\s*\|/.test(L[i])) rows.push(L[i++]);
      const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const body = rows.filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r));
      const head = rows.length > 1 && /^\s*\|[\s:|-]+\|\s*$/.test(rows[1]) ? body.shift() : null;
      out.push(`<table class="hatab">${head ? `<thead><tr>${cells(head).map(c => `<th>${inline(c)}</th>`).join("")}</tr></thead>` : ""}<tbody>${body.map(r => `<tr>${cells(r).map(c => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*[-*]\s+/.test(L[i])) it.push(L[i++].replace(/^\s*[-*]\s+/, "")); out.push(`<ul>${it.map(x => `<li>${inline(x)}</li>`).join("")}</ul>`); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { const it = []; while (i < L.length && /^\s*\d+[.)]\s+/.test(L[i])) it.push(L[i++].replace(/^\s*\d+[.)]\s+/, "")); out.push(`<ol>${it.map(x => `<li>${inline(x)}</li>`).join("")}</ol>`); continue; }
    const p = []; while (i < L.length && L[i].trim() && !/^(#{1,3}\s|\s*\||\s*[-*]\s+|\s*\d+[.)]\s+)/.test(L[i])) p.push(L[i++]);
    out.push(`<p>${inline(p.join(" "))}</p>`);
  }
  return out.join("\n");
}

/* Styles for the agreement text and signature block (host page and Ring Leader preview) */
export const AGREEMENT_CSS = `
.hadoc{line-height:1.6}.hadoc h2.hah1{font-size:clamp(28px,4vw,38px);margin:0 0 10px}.hadoc h3.hah2{font-size:24px;margin:24px 0 6px}.hadoc h4.hah3{font-size:18px;margin:16px 0 4px}
.hadoc p{margin:8px 0}.hadoc ul,.hadoc ol{margin:8px 0;padding-left:24px}.hadoc li{margin:4px 0}
.hadoc .hatab{border-collapse:collapse;width:100%;margin:10px 0;font-size:15px}.hadoc .hatab th,.hadoc .hatab td{border:1px solid #3b3b3e;padding:6px 10px;text-align:left;vertical-align:top}.hadoc .hatab th{background:#1a1a1e}
.hadoc mark.hblank{background:#4a3a00;color:#ffd75e;border-radius:4px;padding:0 3px}
.hasig{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:14px 0}
.hasig>div{border:1px solid #3b3b3e;border-radius:12px;padding:12px 14px}.hasig .k{font-size:12px;letter-spacing:2px;color:var(--gold,#ffc72c)}
.hasig .sg{font-family:"Brush Script MT","Segoe Script","Snell Roundhand",cursive;font-size:30px;line-height:1.2;margin:6px 0 2px;border-bottom:1px solid #666}
.hasig .wait{color:#b4b4b4;font-style:italic;margin:10px 0}
@media print{.hadoc mark.hblank{background:none;color:#000}.hadoc .hatab th{background:#eee}.hadoc .hatab th,.hadoc .hatab td,.hasig>div{border-color:#999}.hasig .k{color:#000}}`;

export function sigBlock(sig, fmtWhen) {
  const H = sig && sig.host, S = sig && sig.series;
  const one = (who, x, org) => `<div><div class="k">${who}</div>${x ? `<div class="sg">${esc(x.sig)}</div>
    <div><b>${esc(x.name)}</b>${x.title ? `, ${esc(x.title)}` : ""}</div><div>${esc(org)}</div><div class="meta">${esc(x.email || "")}${x.phone ? " · " + esc(x.phone) : ""}</div>
    <div class="meta">Signed ${esc(fmtWhen(x.signedAt || sig.signedAt))}</div>` : `<p class="wait">Not signed yet</p><div>${esc(org)}</div>`}</div>`;
  const fill = (sig && sig.fill) || {};
  return `<div class="hasig">${one("HOST", H && { ...H, signedAt: sig.signedAt }, fill["CLUB NAME"] || "Host")}${one("THE RINGER SERIES", S, "The Ringer Series")}</div>`;
}

export function newToken() {
  const b = new Uint8Array(18); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

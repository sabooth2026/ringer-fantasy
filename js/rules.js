/* =====================================================================
   Tournament rules: the Texas Ringer and The Ringer Series each have their
   own rules, shown on their pages and edited on the Ring Leaders page.
   Firestore eventInfo/rules-ringer and eventInfo/rules-series: { text, at }
   (eventInfo: everyone reads, Ring Leaders write). Until a Ring Leader
   saves a version, the defaults below are shown.

   Writing rules (the same in the editor):
     # Chapter title        a section people open and close
     ## Heading             a heading inside a section
     - item                 a bullet
     **words**              bold
     a blank line           starts a new paragraph
   ===================================================================== */
export const RULE_SETS = {
  ringer: { title: "Texas Ringer rules", key: "rules-ringer", page: "Texas Ringer page" },
  nextgen: { title: "Texas Ringer Next Gen rules", key: "rules-nextgen", page: "Next Gen page" },
  series: { title: "Ringer Series rules", key: "rules-series", page: "Ringer Series page (Rules tab)" },
};

const EQUIPMENT = `# Equipment definitions
## Recurve
- Recurve archers may use stabilizers and adjustable sights.
- No magnification is allowed in the sight.
- No mechanical release aids are allowed. Archers must use fingers, a glove or a finger tab to hold the string.

## Recurve Barebow (if it has wheels, it's a compound)
- This equipment class is reserved for recurve bows with no sights.
- An arrow rest, arrow plate and cushion plunger are allowed, but a clicker, draw check and level are prohibited.
- Riser weights are permitted.
- The entire unstrung bow must be able to pass through a 12.2 cm ring.
- "String walking" is allowed in this class.
- No mechanical release aids are allowed. Archers must use fingers, a glove or a finger tab to hold the string.

## Freestyle Compound
- Any type of sights or stabilizers are allowed in this class, as long as the rear stabilizer does not touch the archer's body.

## Bowhunter Freestyle Compound
- Bows in this class are limited to five fixed pins in the sight with no magnification, and a front stabilizer no more than 12 inches long as measured from the bow's riser. (For example, any quick release connectors attached to the bow and all stabilizer weights or vibration dampening attachments are included in the 12-inch maximum length.)
- No modifications to the sight, peep, draw weight or other related equipment on the bow are allowed once scoring begins.

## Traditional
- No metal risers
- No string walking
- No sights
- Recurve, longbow or Asiatic bow (max 12" stabilizer)
- Carbon, aluminum or wood arrows are acceptable.

**There are no restrictions on arrow diameter in any division.**

**Equipment checks will not be performed before shooting.** It is the archer's responsibility to make sure their equipment follows the rules above. Judges may spot-check equipment, and equipment found to be illegal may result in disqualification of the archer or zeros for the ends shot with that equipment.`;

const SCORING = `# Scoring
- The scoring area values are 7, 6, 5, 4, 3, 2 and 1.
- On the 5-spot target face, the only scoring values are 7, 6, 5 and 4. An arrow not touching a scoring area is scored as a Miss.
- A 7 is an arrow entirely inside the center area without touching the line.
- A 6 is an arrow that touches the blue line around the center area.
- The line that separates the scoring areas is entirely in the higher scoring area (all the arrow must do is touch the line for the higher score), except for the center area, which is scored as above.
- An archer who shoots more than five arrows at the target loses the arrows of higher value in that end. A penalty of one point is assessed for each arrow shot over the prescribed number. The penalty comes only after the extra arrow or arrows are shot.`;

export const DEFAULT_RULES = {
  ringer: `# Prize money
60% of your division's entry fees go toward prize money!

Prize money is based on the entry fee, minus processing fees, and is rounded to the nearest $5.

## Payout percentages by division size
- 1-2 archers: 1st 80%, 2nd 20%
- 1-3 archers: 1st 65%, 2nd 25%, 3rd 10%
- 4+ archers: 1st 50%, 2nd 30%, 3rd 20%
- 15+ archers: 1st 50%, 2nd 25%, 3rd 15%, 4th 10%

# Tournament format
Qualification rounds are Friday and Saturday.

Qualification rounds are 12 ends of 5 arrows, for a total of 60 arrows scored. Archers have 4 minutes to shoot their 5 arrows.

Two official practice ends take place before the start of each qualification round. There is no open practice in the competition range.

## Elimination rounds
The top 16 adult archers from each division advance to the elimination rounds on Sunday.

Bracket play is used: Round of 16, Round of 4 (for finals seeding only: all archers in the Round of 4 shoot in the Finals), and Finals.

Finals are held Sunday afternoon live on the platforms and consist of a 3rd place match and a championship match.

## Divisions (20 yards; 10U shoots 10 yards)
Open divisions: male and female archers shoot together.

If there is only 1 archer in your division, you will be moved up to the next division.

${EQUIPMENT}

# Procedure
- Shooters must straddle the shooting line.
- An end is 5 arrows with a time limit of 4 minutes.
- Official timing (qualifications and eliminations): the audible signal is the official signal for the start and end of shooting. The countdown clock and display are visual aids only.
- An arrow must be released before the audible signal that ends the archer's time to shoot.
- An archer may shoot all five arrows into the same spot on a 5-spot target and they all still score.
- The qualification round is 12 scoring ends.
- After 6 ends, the bottom shooters move to the top target and the top shooters move to the bottom target.
- There are two official practice ends before each qualification round.
- Qualification ties: most 7s, then most 6s. If still tied, a 1-arrow shoot-off or a coin flip, depending on whether the archers are available.
- Elimination ties: a 1-arrow shoot-off, closest to the center. If a winner can't be determined, reshoot closest to the center.

# Jury of Appeal
The Texas Ringer will appoint a three-person Jury of Appeal before the start of competition. The Jury provides a fair and impartial review when an archer, parent/guardian, coach or team representative believes a tournament rule was applied incorrectly, or a decision unfairly affected an archer.

## Filing an appeal
- Cost: $50 cash per appeal (refunded if the decision is overturned).
- An appeal must be submitted to the Chair of Judges or Tournament Director as soon as reasonably possible after the decision or incident being appealed.
- If the appeal could affect an archer advancing to the next round, elimination match, Lucky Ringer, Final 8 or any other stage of competition, the intent to appeal must be made before the next round or match begins.
- The appeal must clearly identify the decision or incident being appealed, the people involved, the reason for the appeal, and the Texas Ringer rule believed to have been applied incorrectly, when applicable.

## The Jury
The Jury of Appeal consists of three people who know archery and the Texas Ringer rules and can evaluate the appeal fairly and impartially.

A Jury member with an actual or perceived conflict of interest involving the archer, coach, family or circumstances of the appeal must step aside. The Tournament Director or Chair of Judges may appoint an alternate.

## Jury decision
The Jury may speak with the appellant, judges, tournament officials, witnesses or anyone else needed to understand the circumstances.

The Jury reviews the Texas Ringer rules that apply and the facts of the incident, and decides by majority vote. **The decision of the Jury of Appeal is final.**

Any awards, payouts, advancement or results directly affected by an appeal may be withheld until the Jury has decided.

## Limits of appeal
A Jury of Appeal reviews the application or interpretation of tournament rules and other protestable decisions.

A judge's determination is final and is not subject to appeal.

The Jury may not create or change a Texas Ringer rule during an appeal. Its job is to decide whether the rules in effect for the competition were applied correctly and fairly.

${SCORING}

# Elimination rounds (before the finals)
- Shoot-off format: Round of 16, then Round of 4.
- The winners of the two Round of 4 matches advance to the Championship match; the losers advance to the 3rd place match.
- Each round is 3 scoring ends.
- An end is 5 arrows with a time limit of 4 minutes.
- Top score moves on.
- Ties are not decided by the number of 7s: any tie is decided by a one-arrow shoot-off closest to the center, with more one-arrow shoot-offs if a winner can't be determined.

# Finals
- Each match is 3 scoring ends of 5 arrows.
- Archers alternate shots and have 20 seconds to shoot each arrow.
- Top score wins.
- Ties are decided by a one-arrow shoot-off closest to the center. If a winner can't be determined, reshoot closest to the center.
- Every final has a 3rd place match and a Championship match, unless there are fewer than 4 archers in the division.
- Divisions with 3 archers go straight to a shoot-up format with no elimination rounds: seed 3 shoots seed 2, and the winner shoots seed 1 in the Championship match.
- Divisions with only 2 archers go straight to a Championship match with no elimination rounds.`,

  nextgen: `# About Next Gen
Texas Ringer Next Gen is the Texas Ringer for youth archers: the same round, the same target and the same scoring.

# Prize money and awards
Prize money and awards for Next Gen will be announced before the event.

# Tournament format
Qualification rounds are 12 ends of 5 arrows, for a total of 60 arrows scored. Archers have 4 minutes to shoot their 5 arrows.

Two official practice ends take place before the start of each qualification round. There is no open practice in the competition range.

## Elimination rounds
The elimination format for Next Gen will be posted before the event.

## Divisions
- 13U: Barebow, Freestyle Compound, Bowhunter and Recurve.
- 17U: Barebow, Freestyle Compound, Bowhunter and Recurve.
- Boys and girls shoot together in one field per division.
- Shooting distances will be posted before the event.

${EQUIPMENT}

# Procedure
- Shooters must straddle the shooting line.
- An end is 5 arrows with a time limit of 4 minutes.
- Official timing: the audible signal is the official signal for the start and end of shooting. The countdown clock and display are visual aids only.
- An arrow must be released before the audible signal that ends the archer's time to shoot.
- An archer may shoot all five arrows into the same spot on a 5-spot target and they all still score.
- The qualification round is 12 scoring ends.
- After 6 ends, the bottom shooters move to the top target and the top shooters move to the bottom target.
- Qualification ties: most 7s, then most 6s. If still tied, a 1-arrow shoot-off or a coin flip, depending on whether the archers are available.
- Elimination ties: a 1-arrow shoot-off, closest to the center. If a winner can't be determined, reshoot closest to the center.

${SCORING}`,

  series: `# How the Series works
The Ringer Series is a season of stops at clubs and shops. Every stop shoots the same round. Your best 3 stop scores, plus your Finals score counted twice, make your Series total.

- Each stop is one qualification round: 12 ends of 5 arrows, 60 arrows scored.
- Archers have 4 minutes to shoot their 5 arrows.
- Two official practice ends take place before each round.
- If you shoot a stop more than once, only your best round at that stop counts. Different stops always count, even on the same weekend.
- Only complete 60-arrow rounds count toward the Series.
- Every stop shoots the official Ringer target face.
- There are no elimination rounds at a Series stop.

# Divisions (20 yards; 10U shoots 10 yards)
**Male and female archers are ranked in separate divisions** (Boys and Girls for youth).

- Adult: Barebow, Traditional, Freestyle Compound, Bowhunter and Recurve.
- 10U, 13U and 17U: Barebow, Freestyle Compound, Bowhunter and Recurve.
- A score counts in the age class you shot it in.

# Standings
- Your best 3 stop scores are added together, plus your Finals score counted twice, for your Series total.
- Archers with 3 scores are ranked first, by total. Archers with fewer than 3 are listed below them.
- Ties: most 7s in your 3 counted scores, then your next-best score. Archers still tied share the place.

# Finals
- Finals are held the last week of April.
- Any club or shop that has hosted a Series stop this season can host a Final.
- **Finals count double:** your Finals score is worth 2 times its value and is added to your best 3 stop scores.

${EQUIPMENT}

# Procedure
- Shooters must straddle the shooting line.
- An end is 5 arrows with a time limit of 4 minutes.
- An arrow must be released before the signal that ends the archer's time to shoot.
- An archer may shoot all five arrows into the same spot on a 5-spot target and they all still score.
- The round is 12 scoring ends.
- After 6 ends, the bottom shooters move to the top target and the top shooters move to the bottom target.
- Ties at a stop: most 7s, then most 6s.

${SCORING}`,
};

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

export const RULES_CSS = `
.rules{display:grid;gap:10px}
.rules details{background:var(--card,#121215);border:1px solid var(--line,#2a2a30);border-radius:14px;padding:0 18px}
.rules summary{cursor:pointer;list-style:none;padding:15px 0;font-family:Forum,Georgia,serif;font-size:24px;display:flex;justify-content:space-between;align-items:center;gap:12px}
.rules summary::-webkit-details-marker{display:none}
.rules summary::after{content:"+";font-family:Pridi,Georgia,serif;font-size:24px;color:var(--red,#e70000)}
.rules details[open] summary::after{content:"–"}
.rules .rb{padding:0 0 16px;color:#dcdcdc}
.rules .rb h4{margin:16px 0 6px;font-size:17px;color:#fff}
.rules .rb p{margin:8px 0}.rules .rb ul{margin:6px 0;padding-left:22px}.rules .rb li{margin:4px 0}
.rules .rb b{color:#fff}
.rules .rtop{margin:0;padding:12px 0;color:#dcdcdc}
@media print{.rules details{border-color:#999}.rules .rb,.rules .rtop{color:#000}}`;

/* Rules text → HTML: each "# " chapter is a section people open and close */
export function rulesHtml(text, opts = {}) {
  const out = [], lines = String(text || "").replace(/\r/g, "").split("\n");
  let sec = null, list = null, para = [], top = [];
  const flushPara = () => { if (para.length) { (sec ? sec.body : top).push(`<p>${inline(para.join(" "))}</p>`); para = []; } };
  const flushList = () => { if (list) { (sec ? sec.body : top).push(`<ul>${list.map(l => `<li>${inline(l)}</li>`).join("")}</ul>`); list = null; } };
  const flushSec = () => { flushPara(); flushList(); if (sec) out.push(sec); sec = null; };
  for (const raw of lines) {
    const l = raw.trim();
    if (/^#\s+/.test(l) && !/^##/.test(l)) { flushSec(); sec = { title: l.replace(/^#\s+/, ""), body: [] }; continue; }
    if (/^##\s+/.test(l)) { flushPara(); flushList(); (sec ? sec.body : top).push(`<h4>${inline(l.replace(/^##\s+/, ""))}</h4>`); continue; }
    if (/^[-*•]\s+/.test(l)) { flushPara(); (list = list || []).push(l.replace(/^[-*•]\s+/, "")); continue; }
    if (!l) { flushPara(); flushList(); continue; }
    flushList(); para.push(l);
  }
  flushSec();
  const open = opts.open || 0;
  return `<div class="rules">${top.length ? `<div class="rtop">${top.join("")}</div>` : ""}${out.map((s, i) => `<details${i < open || opts.allOpen ? " open" : ""}><summary>${inline(s.title)}</summary><div class="rb">${s.body.join("")}</div></details>`).join("")}</div>`;
}

/* Live rules: cb(text) now and whenever a Ring Leader saves */
export function watchRules(fs, db, which, cb) {
  const k = RULE_SETS[which].key;
  return fs.onSnapshot(fs.doc(db, "eventInfo", k), s => cb((s.exists() && String(s.data().text || "").trim()) || DEFAULT_RULES[which]), () => cb(DEFAULT_RULES[which]));
}

/* For pages that don't load Firebase themselves (the Texas Ringer page) */
export async function mountRules(el, which) {
  if (!el) return;
  try { const st = document.createElement("style"); st.textContent = RULES_CSS; document.head.appendChild(st); } catch {}
  el.innerHTML = rulesHtml(DEFAULT_RULES[which]);
  const fc = (window.RINGER_CONFIG || {}).firebaseConfig || {};
  if (!fc.apiKey || /PASTE/.test(fc.apiKey)) return;
  try {
    const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
    const app = await import(SDK + "firebase-app.js"), fs = await import(SDK + "firebase-firestore.js");
    const a = app.getApps().length ? app.getApp() : app.initializeApp(fc);
    const db = fs.getFirestore(a);
    let last = "";
    watchRules(fs, db, which, t => { if (t == last) return; last = t; const open = [...el.querySelectorAll("details")].map(d => d.open); el.innerHTML = rulesHtml(t); el.querySelectorAll("details").forEach((d, i) => { if (open[i]) d.open = true; }); });
  } catch {}
}

/* ---------- Ring Leader: edit the rules ---------- */
export function createRulesAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode }), esc, toast, rerender } */
  const saved = {}, draft = {}, msg = {};
  for (const w of Object.keys(RULE_SETS)) { saved[w] = null; draft[w] = null; msg[w] = ""; }
  let busy = false, armReset = "", preview = "", pick = (() => { try { return RULE_SETS[localStorage.getItem("rfCmRules")] ? localStorage.getItem("rfCmRules") : "ringer"; } catch { return "ringer"; } })();
  try { const st = document.createElement("style"); st.textContent = RULES_CSS + `
.ruled textarea{width:100%;box-sizing:border-box;min-height:460px;font:14px/1.55 ui-monospace,Menlo,Consolas,monospace;padding:12px;border-radius:10px;border:1px solid #444;background:#0b0b0d;color:#fff;resize:vertical}
.ruled .help{font-size:13px;color:#a9a9b0;margin:6px 0 10px}.ruled .help code{background:#1d1d22;padding:1px 6px;border-radius:5px;color:#fff}`; document.head.appendChild(st); } catch {}
  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    for (const w of Object.keys(RULE_SETS)) subs.push(fs.onSnapshot(fs.doc(db, "eventInfo", RULE_SETS[w].key), s => { saved[w] = s.exists() ? s.data() : {}; dep.rerender(); }, () => { saved[w] = {}; dep.rerender(); }));
  }
  const textOf = w => draft[w] ?? (saved[w] && String(saved[w].text || "").trim() ? saved[w].text : DEFAULT_RULES[w]);
  function view(w) {
    const { mode } = dep.get(), E = dep.esc, t = textOf(w);
    const head = `<h3>📜 ${E(RULE_SETS[w].title)}</h3><p class="meta">Shown on the ${E(RULE_SETS[w].page)}. Changes show there as soon as you save.</p>`;
    if (mode != "fb") return `<section class="cmcard ruled">${head}<p class="meta">This needs the live database, so it doesn't work in practice mode.</p></section>`;
    if (saved[w] === null) return `<section class="cmcard ruled">${head}<p class="meta">Loading…</p></section>`;
    const changed = draft[w] !== null && draft[w] !== (saved[w].text || DEFAULT_RULES[w]);
    const at = saved[w].at ? new Date(saved[w].at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
    return `<section class="cmcard ruled">${head}
      <p class="help">Type <code># Chapter</code> for a section people open and close, <code>## Heading</code> for a heading, <code>- </code> at the start of a line for a bullet, <code>**words**</code> for bold. Leave a blank line between paragraphs.</p>
      <textarea id="ru-${w}" data-ru="${w}" spellcheck="true">${E(t)}</textarea>
      ${msg[w] ? `<p class="${/saved/i.test(msg[w]) ? "ok" : "bad"}">${E(msg[w])}</p>` : ""}
      <div class="row"><button class="btn" data-a="rusave" data-k="${w}"${busy || !changed ? " disabled" : ""}>${busy ? "Saving…" : changed ? "Save rules" : "Saved"}</button>
        <button class="btn ghost" data-a="ruprev" data-k="${w}">${preview == w ? "Hide preview" : "👁 Preview"}</button>
        ${changed ? `<button class="btn ghost" data-a="ruundo" data-k="${w}">Undo changes</button>` : ""}
        <button class="btn ghost" data-a="rudefault" data-k="${w}">${armReset == w ? "Tap again to load the original rules" : "Start over from the original rules"}</button></div>
      <p class="meta">${at ? `Last saved ${E(at)}.` : "Showing the original rules. Nothing saved yet."}</p>
      ${preview == w ? `<div style="margin-top:12px">${rulesHtml(t, { allOpen: true })}</div>` : ""}</section>`;
  }
  /* The Ring Leaders page's 📜 Rules section: pick which tournament's rules to edit */
  function viewAll() {
    const bar = `<div class="cmtabs" role="tablist">${Object.entries(RULE_SETS).map(([k, r]) => `<button role="tab" class="${pick == k ? "on" : ""}" aria-selected="${pick == k}" data-a="rupick" data-k="${k}">${dep.esc(r.title.replace(/ rules$/, ""))}</button>`).join("")}</div>`;
    return bar + view(pick);
  }
  async function act(a, b) {
    const w = b && b.dataset.k; if (!RULE_SETS[w]) return false;
    if (a == "rupick") { pick = w; armReset = ""; preview = ""; try { localStorage.setItem("rfCmRules", w); } catch {} dep.rerender(true); return true; }
    if (a == "ruprev") { preview = preview == w ? "" : w; dep.rerender(true); return true; }
    if (a == "ruundo") { draft[w] = null; msg[w] = ""; dep.rerender(true); return true; }
    if (a == "rudefault") { if (armReset != w) { armReset = w; dep.rerender(true); return true; } armReset = ""; draft[w] = DEFAULT_RULES[w]; msg[w] = "Loaded the original rules. Press Save rules to use them."; dep.rerender(true); return true; }
    if (a == "rusave") {
      const text = String(textOf(w)).slice(0, 200000);
      if (text.trim().length < 20) { msg[w] = "The rules look empty."; dep.rerender(true); return true; }
      busy = true; dep.rerender(true);
      const { fs, db } = dep.get();
      try { await fs.setDoc(fs.doc(db, "eventInfo", RULE_SETS[w].key), { text, at: Date.now() }); draft[w] = null; msg[w] = "Saved. The rules are updated on the site."; dep.toast("Rules saved"); }
      catch (e) { msg[w] = e && e.code == "permission-denied" ? "The database refused. Check that you're signed in as a Ring Leader." : "Couldn't save. Try again."; }
      busy = false; dep.rerender(true); return true;
    }
    return false;
  }
  function onEvent(e) {
    const w = e.target && e.target.dataset && e.target.dataset.ru; if (!w || e.type != "input") return;
    draft[w] = e.target.value; msg[w] = "";
    const btn = document.querySelector(`[data-a="rusave"][data-k="${w}"]`); if (btn) { btn.disabled = false; btn.textContent = "Save rules"; }
  }
  return { watch, view, viewAll, act, onEvent };
}

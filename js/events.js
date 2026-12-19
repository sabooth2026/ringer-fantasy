/* =====================================================================
   texasringer.live: events and divisions
   Every page (home, live scoring, fantasy, The Ringer Series) reads its
   events and divisions from here, so adding an event or a division is a
   settings change, not new code.
   ===================================================================== */

/* ---- Divisions ----------------------------------------------------
   One entry per division code. Adult codes are the bow style (BB, TR...).
   Youth codes add the age class (BB10 = 10U Barebow, BB13 = 13U Barebow, BB17 = 17U Barebow).
   A division is one field for men and women unless Eyes on Score splits it
   by gender at a Ringer Series stop: then it becomes "BBM"/"BBW" (below). */
const BOW = {
  BB: { name: "Barebow",            short: "Barebow",     tick: "Barebow",     color: "#2c4f9e" },
  TR: { name: "Traditional",        short: "Traditional", tick: "Traditional", color: "#8a5a2b" },
  FC: { name: "Freestyle Compound", short: "Compound",    tick: "Freestyle",   color: "#c40000" },
  BH: { name: "Bowhunter",          short: "Bowhunter",   tick: "Bowhunter",   color: "#4d6a29" },
  RC: { name: "Recurve",            short: "Recurve",     tick: "Recurve",     color: "#6d3fb0" },
};

export const DIVISIONS = {};
for (const [b, v] of Object.entries(BOW)) DIVISIONS[b] = { ...v, bow: b, age: "adult" };
for (const b of ["FC", "BH", "RC", "BB"]) for (const age of ["10", "13", "17"]) {
  const v = BOW[b];
  DIVISIONS[b + age] = { name: `${age}U ${v.name}`, short: `${age}U ${v.short}`, tick: `${age}U ${v.tick}`,
                         color: v.color, bow: b, age: age + "U" };
}

/* Men's and women's fields: when Eyes on Score splits a Ringer Series division by gender, archers land in
   "BBM"/"BBW" (Barebow Men/Women; youth: "BB13M" = 13U Barebow Boys). Same colour as the mixed division. */
for (const c of Object.keys(DIVISIONS)) {
  const d = DIVISIONS[c], youth = d.age != "adult";
  for (const [g, adult, kid] of [["M", "Men", "Boys"], ["W", "Women", "Girls"]]) {
    const w = youth ? kid : adult;
    DIVISIONS[c + g] = { ...d, name: `${d.name} ${w}`, short: `${d.short} ${w}`, tick: `${d.tick} ${w}`, gender: g, base: c };
  }
}
export const baseDiv = c => (DIVISIONS[c] && DIVISIONS[c].base) || c;
export const withGenders = L => L.flatMap(c => [c, c + "M", c + "W"]);
/* Sort division codes by an event's list of (mixed) divisions: Barebow, Barebow Men, Barebow Women, Traditional... */
export const divRank = divs => c => { const i = divs.indexOf(baseDiv(c)); return (i < 0 ? 999 : i) * 3 + ({ M: 1, W: 2 }[DIVISIONS[c] && DIVISIONS[c].gender] || 0); };
export const sortDivs = (codes, divs) => { const r = divRank(divs || []); return [...codes].sort((a, b) => r(a) - r(b)); };

export const ADULT_DIVS = ["BB", "TR", "FC", "BH", "RC"];
/* Every youth division (10U is Ringer Series only; Texas Ringer Next Gen runs 13U and 17U) */
export const YOUTH_DIVS = ["FC10", "BH10", "RC10", "BB10", "FC13", "BH13", "RC13", "BB13", "FC17", "BH17", "RC17", "BB17"];
export const NEXTGEN_DIVS = ["FC13", "BH13", "RC13", "BB13", "FC17", "BH17", "RC17", "BB17"];
/* Every Ringer Series stop runs every division, so a stop's saved list only adds to this
   (stops saved before a division existed still show it). Events keep their own list. */
export const SERIES_DIVS = [...ADULT_DIVS, ...YOUTH_DIVS];
export const stopDivs = s => s && s.type == "event" ? (s.divs || []) : [...new Set([...SERIES_DIVS, ...((s && s.divs) || [])])];

/* Works out a division code from a scoring-system group name, e.g.
   "Barebow Adult Open" -> "BB", "Recurve 13U" -> "RC13". Returns null when
   the group isn't one of the event's divisions. */
export function matchDivision(groupName, allowed = Object.keys(DIVISIONS)) {
  const k = String(groupName || "").toLowerCase();
  const bow = k.startsWith("trad") || /\btrad/.test(k) ? "TR"
    : k.includes("compound") ? "FC"
    : k.includes("bowhunter") ? "BH"
    : k.includes("barebow") ? "BB"
    : k.includes("recurve") ? "RC" : null;
  if (!bow) return null;
  const age = /\b10\s*u\b|\bu\s*-?\s*10\b/.test(k) ? "10" : /\b13\s*u\b|\bu\s*-?\s*13\b/.test(k) ? "13" : /\b17\s*u\b|\bu\s*-?\s*17\b/.test(k) ? "17" : null;
  if (!age && /youth|junior|cub|\b1\d\s*u\b|\bu\s*-?\s*1\d\b/.test(k)) return null; /* some other youth class */
  const code = age ? bow + age : bow;
  return allowed.includes(code) ? code : null;
}

/* ---- Events -------------------------------------------------------
   kind: "ringer" | "nextgen" | "series-stop"
   scoring: where results come from. provider "eos" = the old Eyes on Score server
   (js/scoring/eos.js); provider "eos2" = the new Eyes on Score server at
   eyesonscore.online (js/scoring/eos2.js), where tournamentId is its number. */
export const EVENTS = {
  "ringer-2026": {
    name: "2026 Texas Ringer", kind: "ringer", season: "2026",
    dates: { start: "2026-12-04", end: "2026-12-06" },
    divisions: ADULT_DIVS,
    pay: { BB: [1300, 650, 390, 260], TR: [1080, 540, 320, 215], FC: [1210, 580, 350, 230], BH: [680, 350, 200, 150], RC: [560, 340, 225] },
    elimAt: { BB: 7, TR: 7, BH: 10.5, RC: 10.5, FC: 15 }, /* elimination start, hour of the day (fallback when the scoring system has no times) */
    scoring: { provider: "eos", name: "2026 Texas Ringer", tournamentId: "bVptMG1EOFB4eWhPdnVmOXhTVm9DZz09",
               feed: "https://texasringer.eyesonscore.com/events/2026/" },
    /* Final results: [name, qualification seed, payout] for gold, silver, bronze, 4th */
    podium: {
      BB: [["Kevin Jensen", 2, 1300], ["Dan Weiss", 16, 650], ["Nathan Shaw", 6, 390], ["Nathan Schoeneberg", 4, 260]],
      TR: [["Jon Starks", 1, 1080], ["Michael Davenport", 6, 540], ["Jordan Sullivan", 2, 320], ["Justin Rokohl", 4, 215]],
      FC: [["Aaron Dominey", 6, 1210], ["Adam Shackelford", 5, 580], ["Carson Krahe", 2, 350], ["Khadijah El-Abid", 9, 230]],
      BH: [["Chase Manor", 2, 680], ["Joshua Poindexter", 4, 350], ["Julian Castruita", 1, 200], ["Craig Cato", 3, 150]],
      RC: [["Alex Gilliam", 2, 560], ["Catalina Gnoriega", 1, 340], ["Vivian Wong", 6, 225]],
    },
    /* National records set at this event: division -> [score, [names]] */
    records: { BB: [328, ["Matt Hudson"]], TR: [315, ["Jon Starks"]], BH: [404, ["Julian Castruita", "Chase Manor"]], RC: [387, ["Catalina Gnoriega"]] },
  },
  "ringer-2025": { /* last year's results; used for the site's test mode */
    name: "2025 Texas Ringer", kind: "ringer", season: "2025",
    divisions: ADULT_DIVS,
    pay: { BB: [1300, 650, 390, 260], TR: [1080, 540, 320, 215], FC: [1210, 580, 350, 230], BH: [680, 350, 200, 150], RC: [560, 340, 225] },
    elimAt: { BB: 7, TR: 7, BH: 10.5, RC: 10.5, FC: 15 },
    scoring: { provider: "eos", name: "2025 Texas Ringer", tournamentId: "V0V0bVVGaUNzUjZrajNQN0p4eUU3QT09",
               feed: "https://texasringer.eyesonscore.com/events/2025/" },
  },
  /* Texas Ringer Next Gen: add the next one here once its dates are set, e.g.
  "nextgen-2027": { name: "2027 Texas Ringer Next Gen", kind: "nextgen", season: "2027",
                    dates: { start: "", end: "" }, divisions: NEXTGEN_DIVS, pay: {}, elimAt: {},
                    scoring: { provider: "eos", name: "", tournamentId: "" } }, */
};

/* The fantasy game still refers to seasons by year ("2026", "2025"). */
export const SEASON_EVENT = { "2026": "ringer-2026", "2025": "ringer-2025" };
export const eventForSeason = s => EVENTS[SEASON_EVENT[s]] || EVENTS["ringer-2026"];

/* ---- The Ringer Series --------------------------------------------
   Stops are added from the Commissioner screen and saved in Firestore;
   these are the season's rules. */
export const SERIES = {
  "ringer-series-2027": {
    name: "The Ringer Series", season: "2027",
    divisions: withGenders([...ADULT_DIVS, ...YOUTH_DIVS]),   /* mixed, plus men's and women's when a stop splits them */
    genders: true,         /* a stop set up as Male and Female in Eyes on Score ranks men and women separately */
    countBest: 3,          /* each archer's best 3 scores count */
    ageRule: "on-the-day", /* a score counts in the age class the archer shot it in */
    round: { ends: 12, arrows: 5, total: 60 },  /* every stop shoots 12 ends of 5 arrows (60 arrows) */
    perVenueLimit: 1,      /* one score per stop: an archer who shoots a stop more than once keeps only their best score there.
                              Different stops always count, even on the same weekend. */
    nationalRecords: false, /* national records can't be set or broken at a series stop: never flag or show them */
  },
};

/* Inject the division colour classes (.t-BB etc.) for every division, so
   youth divisions get badges without hand-written CSS. */
export function divisionCSS() {
  return Object.entries(DIVISIONS).map(([c, d]) => `.t-${c}{background:${d.color}}`).join("");
}

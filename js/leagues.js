/* =====================================================================
   Ringer Fantasy Games: league settings
   One entry per fantasy league. A league follows one tournament (an event
   in js/events.js) and sets its own team, lock time, scoring and prizes.
   ===================================================================== */

/* Team templates. Each slot is a division code, a bow style that takes either
   youth age class ("BOW:FC" = 13U or 17U Compound), or "FLEX" (any archer). */
export const TEAM_TEMPLATES = {
  ringer: ["BB", "TR", "FC", "BH", "RC", "FLEX", "FLEX"],                 /* one per adult division + 2 Flex */
  nextgen: ["BOW:FC", "BOW:BH", "BOW:RC", "BOW:BB", "FLEX", "FLEX", "FLEX"], /* one per bow style + 3 Flex */
};

/* Ringer-style scoring (qualification place + eliminations). Edit numbers per league. */
export const RINGER_SCORING = {
  preset: "ringer",
  qualDepth: 32,  /* qualification rank points: 1st = 32, 2nd = 31 ... 32nd = 1 */
  cut: 16,        /* top 16 per division move on to eliminations */
  cutBonus: 5,    /* bonus for making the top 16 */
  win: { r: 10, q: 10, s: 15, f: 20, b: 10 }, /* per match won: Round of 16, Quarterfinal, Semifinal, Gold, Bronze */
};

export const LEAGUES = {
  "ringer-2026": {
    name: "2026 Ringer Fantasy Games",
    event: "ringer-2026",          /* the tournament in js/events.js */
    kind: "ringer",
    lockAt: "2026-12-04T14:00:00-06:00",
    team: TEAM_TEMPLATES.ringer,
    captain: 1.5,                  /* captain's points multiplier */
    scoring: RINGER_SCORING,
    roster: { source: "built-in" },  /* 2026: archer list typed into js/app.js. New leagues: "eos" (from registration) */
    data: "legacy",                /* 2026 data stays where it is (teams/, league/*, posts/, reacts/) */
    photos: true,
  },
  /* Next leagues are added from the Commissioner screen (coming in a later step), e.g.
  "nextgen-2027": { name: "2027 Next Gen Fantasy", event: "nextgen-2027", kind: "nextgen",
                    lockAt: "", team: TEAM_TEMPLATES.nextgen, captain: 1.5, scoring: RINGER_SCORING,
                    roster: { source: "eos" }, data: "league", photos: false }, */
};

/* The league these pages show. The fantasy loader (js/fantasy-boot.js) picks it from the
   address (/fantasy/?league=<id>) and hands it over as window.__LEAGUE before the app starts. */
export const CURRENT_LEAGUE = "ringer-2026";
export const currentLeague = () => (typeof window != "undefined" && window.__LEAGUE) || { ...LEAGUES[CURRENT_LEAGUE], id: CURRENT_LEAGUE };

/* Divisions each kind of event runs, used as defaults on the Create League form */
export const KIND_DIVISIONS = {
  ringer: ["BB", "TR", "FC", "BH", "RC"],
  nextgen: ["FC13", "BH13", "RC13", "BB13", "FC17", "BH17", "RC17", "BB17"],
};

/* A league saved from the Commissioner screen (Firestore leagues/<id>) -> settings the app uses.
   The saved document holds:
   { name, kind, status: "draft"|"open"|"final", lockAt (timestamp), teamSize, team: [...slots], captain,
     prizes: {1,2,3}, photos, event: { name, season, start, end, divisions: [...], provider: "eos2", tournamentId } } */
export function leagueFromDoc(id, d) {
  const ev = d.event || {};
  const lockAt = d.lockAt && typeof d.lockAt.toDate == "function" ? d.lockAt.toDate().toISOString()
    : d.lockAt && d.lockAt.seconds ? new Date(d.lockAt.seconds * 1000).toISOString() : String(d.lockAt || "");
  const kind = d.kind == "nextgen" ? "nextgen" : "ringer";
  const team = Array.isArray(d.team) && d.team.length ? d.team.map(String) : TEAM_TEMPLATES[kind];
  return {
    id, name: String(d.name || id), kind, status: d.status || "draft", lockAt,
    team, captain: +d.captain > 0 ? +d.captain : 1.5,
    scoring: { ...RINGER_SCORING, ...(d.scoring || {}) },
    roster: { source: "eos" }, data: "league", photos: d.photos !== false && kind != "nextgen" ? true : !!d.photos,
    prizes: d.prizes || {},
    eventDef: {
      name: String(ev.name || d.name || ""), kind, season: String(ev.season || (ev.start || "").slice(0, 4) || ""),
      dates: { start: ev.start || "", end: ev.end || ev.start || "" },
      divisions: Array.isArray(ev.divisions) && ev.divisions.length ? ev.divisions : KIND_DIVISIONS[kind],
      pay: ev.pay || {}, elimAt: ev.elimAt || {},
      scoring: { provider: ev.provider || "eos2", name: String(ev.name || ""), tournamentId: String(ev.tournamentId || ""), archiveId: String(ev.archiveId || "") },
      showBales: ev.showBales === true, status: String(ev.status || "upcoming"),
    },
  };
}

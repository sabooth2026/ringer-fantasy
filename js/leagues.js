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

/* The league the fantasy pages show (until the fantasy home page lists them all) */
export const CURRENT_LEAGUE = "ringer-2026";
export const currentLeague = () => LEAGUES[CURRENT_LEAGUE];

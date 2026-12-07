/* =====================================================================
   Scoring connector: Eyes on Score
   Turns an Eyes on Score tournament into the site's standard results
   format, so the rest of the site never deals with Eyes on Score itself:

   { divisions: [ { code, name,
       qualification: [ { name, rank, score, x, run, shot, of, bale, tc, sid, tid } ],
       bracket: { rounds: [ { name, matches: [ { a, b } ] } ] } } ] }
   (a and b: { name, seed, winner, sc, ends, of, bale, ts })

   When the new scoring server's API is ready, a sibling file with the same
   fetchEvent() shape replaces this one for the events that use it.
   ===================================================================== */

export const EOS_API = "https://api.eyesonscore.com/api/";
/* Public scoreboard key from the EOS Scoreboard Site API documentation. Read-only. */
export const EOS_KEY = "08a42685c4d02c948fd16848e38e194bab23d2ba90d390e14b772122f631c3b0b18f8cc3170040fa";

export async function eosPost(path) {
  const r = await fetch(EOS_API + path, { method: "POST", headers: { Authorization: "Bearer " + EOS_KEY }, cache: "no-store" });
  const j = await r.json();
  if (j.status_code && j.status_code != 200) throw new Error(j.message || "Eyes on Score error");
  return j.data;
}

/* Rows in Eyes on Score responses are objects keyed "0", "1", ... */
export const eosRows = o => Object.keys(o || {}).filter(k => /^\d+$/.test(k)).sort((a, b) => a - b).map(k => o[k]);

/* Finds a tournament's id by its exact name (used when an event has no id saved). */
export async function findTournamentId(name, post = eosPost) {
  for (const st of ["ongoing", "upcoming", "completed"]) {
    const d = await post(`tournament_list?is_private=false&page=1&tournament_status=${st}&source=globalSearch&search=${encodeURIComponent(name)}`);
    const t = (d.tournamentData || []).find(x => String(x.tournament_name).trim().toLowerCase() == String(name).toLowerCase());
    if (t) return t.tournaments_id;
  }
  throw new Error(`Couldn't find "${name}" on Eyes on Score`);
}

/* Options:
   tournamentId  Eyes on Score tournament id
   mapDivision   group name -> division code, or null to skip the group
   post          API call (swappable for tests)
   cleanName     tidies archer names
   normName      loose name key used to match archers across rounds
   sessionCode   Eyes on Score session text -> the event's shooting-time code
   pairs         first-round seed pairs, e.g. [[1,16],[8,9],...]
   endsPerMatch  elimination match length (3 ends at the Ringer) */
export async function fetchEvent({ tournamentId, mapDivision, post = eosPost, cleanName = s => String(s || "").trim(),
                                   normName = s => String(s || "").toLowerCase().trim(), sessionCode = () => "",
                                   pairs = [], endsPerMatch = 3 }) {
  const q = await post(`tournament_score_list?is_private=false&id=${encodeURIComponent(tournamentId)}&for_fav=true`);
  const groups = (q && q.sortingResult) || {};
  const divisions = [];
  const isBye = p => !p || !p.name || String(p.name).toUpperCase() == "BYE";

  for (const [gname, g] of Object.entries(groups)) {
    const code = mapDivision(gname);
    if (!code) continue;

    const qualification = eosRows(g).filter(r => r && r.name && String(r.name).toUpperCase() != "BYE").map(r => {
      const done = !(r.total_arrow_count > 0) || r.total_attended_arrows_count >= r.total_arrow_count;
      /* rank_with_score is unreliable (it showed 1 for everyone in 2026); the site re-ranks by score and 7s */
      return { name: cleanName(r.name), rank: +r.rank_with_score || +r.rank || 0, score: done ? +r.total_score || 0 : 0,
               x: r.dynamic_one_shooter_score != null ? +r.dynamic_one_shooter_score : null, /* 7s */
               six: r.dynamic_two_shooter_score != null ? +r.dynamic_two_shooter_score : null, /* 6s */
               run: +r.total_score || 0, shot: +r.total_attended_arrows_count || 0, of: +r.total_arrow_count || 0,
               bale: r.target || "", tc: sessionCode(r.session), sid: r.shooter_id || "", tid: r.tournament_id || "" };
    });

    const rounds = [];
    for (const er of (g.elimination_round_list || []).filter(e => !/^qualification$/i.test(String(e.tournament_name).trim()))) {
      let s = null;
      try {
        const b = await post(`bracket_tournament_score_list?is_private=false&id=${encodeURIComponent(er.id)}&for_fav=true&elimination_group=${encodeURIComponent(gname)}`);
        s = b && b.sortingResult && b.sortingResult[gname];
      } catch {}
      const ents = eosRows(s);
      if (!ents.length) break; /* rounds not set up yet */
      const P = e => {
        const ends = Object.keys(e).filter(k => /^end_\d+$/.test(k));
        return { name: cleanName(e.name), seed: +e.rank || 0, winner: e.winner == 1 || e.is_winner == "1",
                 sc: e.total_score != null && e.total_score !== "" ? +e.total_score : null,
                 ends: ends.filter(k => e[k] !== null && e[k] !== "").length, of: endsPerMatch,
                 bale: String(e.target || "").toUpperCase().replace(/\s+/g, ""),
                 ts: (String(e.session || "").match(/\d{1,2}-\d{1,2}-\d{4}\s+\d{1,2}:\d{2}\s*(AM|PM)/i) || [""])[0] };
      };
      const matches = [];
      for (let i = 0; i + 1 < ents.length; i += 2) matches.push({ a: P(ents[i]), b: P(ents[i + 1]) });
      /* first bracket round: seeds come from bracket position (Eyes on Score lists tied archers with the same rank) */
      if (!rounds.length && pairs.length && matches.length == pairs.length) matches.forEach((m, i) => {
        const [lo, hi] = pairs[i]; const ra = m.a.seed || 99, rb = m.b.seed || 99;
        if (ra <= rb) { m.a.seed = lo; m.b.seed = hi } else { m.a.seed = hi; m.b.seed = lo }
      });
      rounds.push({ name: er.tournament_name, matches });
    }

    /* Eyes on Score flags the current leader as "winner" after the first end: only trust it once every end is shot */
    rounds.forEach(r => r.matches.forEach(m => [m.a, m.b].forEach(p => { if (p && p.winner && (p.ends || 0) < (p.of || endsPerMatch)) p.winner = false })));
    /* Matches moved by hand in Eyes on Score have no winner flag: whoever shows up in the next round won */
    for (let i = 0; i + 1 < rounds.length; i++) {
      const nx = new Set(rounds[i + 1].matches.flatMap(m => [m.a, m.b]).filter(p => !isBye(p)).map(p => normName(p.name)));
      rounds[i].matches.forEach(m => {
        if (m.a.winner || m.b.winner) return;
        const ia = m.a.name && nx.has(normName(m.a.name)), ib = m.b.name && nx.has(normName(m.b.name));
        if (ia && !ib) m.a.winner = true; else if (ib && !ia) m.b.winner = true;
      });
    }
    divisions.push({ code, name: gname, qualification, bracket: { rounds } });
  }
  return { divisions };
}

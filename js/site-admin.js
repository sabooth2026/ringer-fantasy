/* =====================================================================
   Ring Leaders page → Tournaments: show or hide Ringer Fantasy on the site.
   Firestore eventInfo/site { fantasy: true|false, at, by }
   (eventInfo is public to read and only Ring Leaders can write it.)
   js/sitebar.js reads it on every page.
   ===================================================================== */
export function createSiteAdmin(dep) {
  /* dep: { get: () => ({ fs, db, mode, user }), esc, toast, rerender } */
  let fantasy = false, loaded = false, busy = false, err = "";
  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    subs.push(fs.onSnapshot(fs.doc(db, "eventInfo", "site"), s => {
      fantasy = !!(s.exists() && s.data().fantasy); loaded = true;
      try { localStorage.setItem("rfFantasyOn", fantasy ? "1" : "0"); } catch {}
      dep.rerender();
    }, () => { loaded = true; dep.rerender(); }));
  }
  function view() {
    const { mode } = dep.get(); if (mode != "fb") return "";
    if (!loaded) return `<section class="cmcard"><p class="meta" style="margin:0">🎯 Ringer Fantasy: loading…</p></section>`;
    return `<section class="cmcard" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px">
      <div><b>🎯 Ringer Fantasy on the website: ${fantasy ? `<span class="ok">Shown</span>` : `<span class="bad">Hidden</span>`}</b>
        <div class="meta">${fantasy ? "The Fantasy menu link and home page tile are showing, and anyone can play." : "The Fantasy menu link and home page tile are hidden, and the fantasy page shows a “taking a break” note. You can still open it as a Ring Leader."}</div>
        ${err ? `<p class="bad" style="margin:6px 0 0">${dep.esc(err)}</p>` : ""}</div>
      <button class="btn${fantasy ? " ghost" : ""}" data-a="sffantasy"${busy ? " disabled" : ""}>${busy ? "Saving…" : fantasy ? "Hide Ringer Fantasy" : "Show Ringer Fantasy"}</button></section>`;
  }
  async function act(a) {
    if (a != "sffantasy") return false;
    const { fs, db, user } = dep.get();
    busy = true; err = ""; dep.rerender(true);
    try {
      await fs.setDoc(fs.doc(db, "eventInfo", "site"), { fantasy: !fantasy, at: Date.now(), by: (user && user.email || "").toLowerCase() }, { merge: true });
      dep.toast(!fantasy ? "Ringer Fantasy is now shown on the website" : "Ringer Fantasy is now hidden");
    } catch (e) { err = e && e.code == "permission-denied" ? "The database refused the change." : "Couldn't save. Try again."; }
    busy = false; dep.rerender(true); return true;
  }
  return { watch, view, act, isOn: () => fantasy, loaded: () => loaded };
}

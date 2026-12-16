/* =====================================================================
   Commissioner page → Ringer Series tab → 📷 Archer photos.
   Upload many photos at once: each file's name is the archer's name
   ("Scott Booth.jpg"). Photos are cropped square, shrunk, and saved to
   Firestore archerPhotos/{name key}; the Live and Ringer Series pages show
   them next to that archer's name. Remove takes a photo off a name.
   ===================================================================== */
import { PHOTO_COLL, nameFromFile, loadImage, autoCrop, fitCrop, renderCrop } from "./photos.js";
import { nameKey } from "./series-core.js";
import { YOUTH_DIVS, baseDiv } from "./events.js";

export function createPhotoAdmin(dep) {
  /* dep: { get: () => ({ fs, db, user, mode }), esc, toast, rerender, seriesId } */
  const esc = dep.esc;
  let saved = [], names = {}, youth = {}, pending = [], busy = false, reading = 0, arm = null, q = "", denied = false, msg = "", adj = -1, drag = null;
  try { const st = document.createElement("style"); st.textContent = `
.phdrop{border:2px dashed #444;border-radius:14px;padding:16px;text-align:center;margin-top:10px;transition:.15s}
.phdrop.over{border-color:var(--gold,#ffc72c);background:#1d1806}
.phdrop label.btn{cursor:pointer}
.phgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:10px}
.phtile{border:1px solid #2c2c33;border-radius:12px;padding:10px;display:grid;gap:6px;justify-items:center;text-align:center}
.phtile img{width:96px;height:96px;border-radius:50%;object-fit:cover;border:3px solid var(--gold,#ffc72c)}
.phtile b{font-size:14px;line-height:1.2}.phtile input{width:100%;font:inherit;font-size:14px;padding:6px 8px;border-radius:8px;border:1px solid #444;background:#0b0b0d;color:#fff;text-align:center}
.phadj{border:1px solid var(--gold,#ffc72c);border-radius:14px;padding:14px;margin-top:12px;display:flex;flex-wrap:wrap;gap:16px;align-items:center}
.phadj canvas{width:260px;height:260px;border-radius:12px;touch-action:none;cursor:grab;background:#111;flex:none}.phadj canvas:active{cursor:grabbing}
.phadj .ctl{display:grid;gap:10px;min-width:220px;flex:1}.phadj input[type=range]{width:100%}
.phtile .phst{font-size:12px;line-height:1.3;border-radius:99px;padding:2px 10px;background:#2a2a33;color:#ccc}.phtile .phst.ok{background:#1f5f3a;color:#fff}.phtile .phst.rep{background:#0b2a6b;color:#fff}.phtile .phst.warn{background:#5a4300;color:#ffd75e}`; document.head.appendChild(st); } catch {}

  function watch(subs) {
    const { fs, db, mode } = dep.get(); if (mode != "fb") return;
    subs.push(fs.onSnapshot(fs.collection(db, PHOTO_COLL), s => { saved = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.name).localeCompare(String(b.name))); denied = false; dep.rerender(); },
      e => { if (e && e.code == "permission-denied") { denied = true; dep.rerender(); } }));
    /* archer names from the series results, to show which photos match someone */
    subs.push(fs.onSnapshot(fs.collection(db, "series", dep.seriesId, "results"), s => {
      names = {}; youth = {};
      s.docs.forEach(d => { let dv = d.data().divs; try { dv = typeof dv == "string" ? JSON.parse(dv) : dv || {}; } catch { dv = {}; }
        for (const [code, rows] of Object.entries(dv || {})) for (const r of rows || []) { const k = nameKey(r && r[0]); if (!k) continue; names[k] = r[0]; if (YOUTH_DIVS.includes(baseDiv(code))) youth[k] = 1; } });
      dep.rerender();
    }, () => {}));
  }

  const statusOf = name => {
    const k = nameKey(name);
    if (!k) return ["warn", "Type the archer's name"];
    if (youth[k]) return ["warn", "Youth archer: won't show"];
    if (saved.some(p => p.id == k)) return ["rep", "Replaces their photo"];
    if (names[k]) return ["ok", "Matches " + names[k]];
    return ["", "No scores under this name yet"];
  };

  function view() {
    const { mode } = dep.get();
    const head = `<h3>📷 Archer photos</h3><p class="meta">Photos show next to archers' names on the Ringer Series leaderboards, their archer pages and their scorecards on the Live page. Name each file with the archer's name, like <b>Scott Booth.jpg</b>, and upload as many as you like at once. Families can also add their own archers' photos on My Performance; remove any that aren't appropriate. Photos never show in youth divisions.</p>`;
    if (mode != "fb") return `<section class="cmcard">${head}<p class="meta">Photos need the live database, so they don't work in practice mode.</p></section>`;
    if (denied) return `<section class="cmcard">${head}<p class="bad">The database won't open archer photos yet. Publish the archerPhotos rules in the Firebase console, then refresh.</p></section>`;
    const S = q ? saved.filter(p => String(p.name).toLowerCase().includes(q.toLowerCase())) : saved;
    if (adj >= 0) requestAnimationFrame(drawAdj);   /* the editor's canvas is redrawn after every screen update */
    return `<section class="cmcard">${head}
      <div class="phdrop" id="phdrop"><label class="btn">⬆️ Upload photos<input type="file" id="phfile" accept="image/*" multiple hidden></label>
        <p class="meta" style="margin:8px 0 0">or drag photos here${reading ? ` · reading ${reading}…` : ""}</p></div>
      ${pending.length ? `<h4 class="cmh4">Ready to save (${pending.length})</h4><p class="meta">Check each name; fix any that don't match how the archer's name shows on the scoreboard.</p>
        <div class="phgrid">${pending.map((p, i) => { const [c, t] = statusOf(p.name); return `<div class="phtile"><img src="${esc(p.img)}" alt=""><input data-phname="${i}" value="${esc(p.name)}" maxlength="80"><span class="phst ${c}">${esc(t)}</span>${p.face ? "" : `<span class="meta" style="font-size:12px">No face found: check it</span>`}<div><button class="lnk" data-a="phadj" data-k="${i}">${adj == i ? "Close" : "Adjust"}</button> · <button class="lnk" data-a="phdrop1" data-k="${i}">Don't save</button></div></div>`; }).join("")}</div>
        ${adj >= 0 && pending[adj] ? adjView(pending[adj]) : ""}
        ${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
        <div class="row"><button class="btn" data-a="phsave"${busy ? " disabled" : ""}>${busy ? "Saving…" : `Save ${pending.length} photo${pending.length == 1 ? "" : "s"}`}</button><button class="btn ghost" data-a="phclear">Cancel</button></div>` : ""}
      <h4 class="cmh4">Photos on the site (${saved.length})</h4>
      ${saved.length > 12 ? `<input class="cmsearch" id="phq" placeholder="Search names" value="${esc(q)}" style="margin-top:6px">` : ""}
      ${S.length ? `<div class="phgrid">${S.map(p => `<div class="phtile"><img src="${esc(p.img)}" alt="" loading="lazy"><b>${esc(p.name)}</b>${youth[p.id] ? (p.public === true ? `<span class="phst">Youth: parent chose to show it</span>` : `<span class="phst warn">Youth: shows only to the family</span>`) : ""}${p.by ? `<span class="meta" style="font-size:12px;overflow-wrap:anywhere">Added by ${esc(p.by)}</span>` : ""}
        ${arm == p.id ? `<div class="row" style="margin:0;justify-content:center"><button class="btn ghost sm" data-a="pharm">Keep</button><button class="btn danger sm" data-a="phdel" data-k="${esc(p.id)}">Remove</button></div>` : `<button class="btn ghost sm" data-a="phdel" data-k="${esc(p.id)}">Remove photo</button>`}</div>`).join("")}</div>`
        : `<p class="meta">${saved.length ? "No photos match that search." : "No photos yet."}</p>`}
    </section>`;
  }

  function adjView(p) {
    const M = Math.min(p.im.naturalWidth, p.im.naturalHeight), z = Math.round(M / p.crop.s * 100);
    return `<div class="phadj"><canvas id="phcv" width="520" height="520"></canvas>
      <div class="ctl"><b>Adjust ${esc(p.name || "photo")}</b><p class="meta" style="margin:0">Drag the photo to move it. Keep the face inside the circle.</p>
        <label class="meta">Zoom<input type="range" id="phzoom" min="100" max="${Math.max(100, Math.round(M / 40 * 100))}" value="${z}"></label>
        <div class="row" style="margin:0"><button class="btn ghost sm" data-a="phauto">↺ Center on face</button><button class="btn sm" data-a="phadjdone">Done</button></div></div></div>`;
  }
  /* Draw the photo inside the editor, with the circle the site shows */
  function drawAdj() {
    const p = pending[adj], cv = document.getElementById("phcv"); if (!p || !cv) return;
    const g = cv.getContext("2d"), S = cv.width, c = p.crop;
    g.clearRect(0, 0, S, S); g.drawImage(p.im, c.x, c.y, c.s, c.s, 0, 0, S, S);
    g.save(); g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.rect(0, 0, S, S); g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2, true); g.fill("evenodd");
    g.strokeStyle = "#ffc72c"; g.lineWidth = 6; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 4, 0, Math.PI * 2); g.stroke(); g.restore();
  }
  const refresh = p => { p.img = renderCrop(p.im, p.crop); const t = document.querySelectorAll(".phtile img")[pending.indexOf(p)]; if (t) t.src = p.img; };

  async function addFiles(list) {
    const files = [...(list || [])].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|gif)$/i.test(f.name));
    if (!files.length) return;
    reading += files.length; msg = ""; dep.rerender(true);
    for (const f of files) {
      try { const im = await loadImage(f), crop = await autoCrop(im), name = nameFromFile(f.name), k = nameKey(name);
        const item = { name, im, crop, face: crop.face, img: renderCrop(im, crop) };
        const at = pending.findIndex(p => nameKey(p.name) == k && k); if (at >= 0) pending[at] = item; else pending.push(item); }
      catch (e) { dep.toast(`${f.name}: ${(e && e.message) || "couldn't read it"}`); }
      reading--; dep.rerender(true);
    }
  }

  async function act(a, b) {
    const k = b && b.dataset.k, { fs, db, user } = dep.get();
    if (a == "phdrop1") { pending.splice(+k, 1); adj = -1; dep.rerender(true); return true; }
    if (a == "phclear") { pending = []; msg = ""; adj = -1; dep.rerender(true); return true; }
    if (a == "phadj") { adj = adj == +k ? -1 : +k; dep.rerender(true); requestAnimationFrame(drawAdj); return true; }
    if (a == "phadjdone") { adj = -1; dep.rerender(true); return true; }
    if (a == "phauto") { const p = pending[adj]; if (p) { p.crop = await autoCrop(p.im); p.face = p.crop.face; refresh(p); dep.rerender(true); requestAnimationFrame(drawAdj); } return true; }
    if (a == "pharm") { arm = null; dep.rerender(true); return true; }
    if (a == "phdel") {
      if (arm != k) { arm = k; dep.rerender(true); return true; }
      try { await fs.deleteDoc(fs.doc(db, PHOTO_COLL, k)); dep.toast("Photo removed"); } catch (e) { dep.toast(e && e.code == "permission-denied" ? "The database refused. Check the archerPhotos rules." : "Couldn't remove it."); }
      arm = null; dep.rerender(true); return true;
    }
    if (a == "phsave") {
      adj = -1;
      const bad = pending.find(p => !nameKey(p.name)); if (bad) { msg = "Every photo needs an archer's name."; dep.rerender(true); return true; }
      const keys = pending.map(p => nameKey(p.name)); const dup = keys.find((x, i) => keys.indexOf(x) != i);
      if (dup) { msg = `Two photos have the same name (${pending[keys.indexOf(dup)].name}). Remove one.`; dep.rerender(true); return true; }
      busy = true; msg = ""; dep.rerender(true);
      let n = 0;
      for (const p of pending.slice()) {
        try { await fs.setDoc(fs.doc(db, PHOTO_COLL, nameKey(p.name)), { name: p.name.trim(), img: p.img, at: fs.serverTimestamp(), by: String(user && user.email || "").toLowerCase() }); pending.splice(pending.indexOf(p), 1); n++; }
        catch (e) { msg = e && e.code == "permission-denied" ? "The database refused. Publish the archerPhotos rules in the Firebase console." : `Couldn't save ${p.name}.`; break; }
      }
      busy = false; if (n) dep.toast(`${n} photo${n == 1 ? "" : "s"} saved`); dep.rerender(true); return true;
    }
    return false;
  }

  function onEvent(e) {
    if (e.type == "change" && e.target.id == "phfile") { addFiles(e.target.files); e.target.value = ""; return; }
    if (e.type == "input" && e.target.dataset && e.target.dataset.phname != null) { const p = pending[+e.target.dataset.phname]; if (p) p.name = e.target.value; return; }
    if (e.type == "change" && e.target.dataset && e.target.dataset.phname != null) { dep.rerender(true); return; }
    if (e.type == "input" && e.target.id == "phzoom") {
      const p = pending[adj]; if (!p) return; const M = Math.min(p.im.naturalWidth, p.im.naturalHeight), s = M * 100 / +e.target.value;
      const cx = p.crop.x + p.crop.s / 2, cy = p.crop.y + p.crop.s / 2;
      p.crop = fitCrop(p.im, { ...p.crop, s, x: cx - s / 2, y: cy - s / 2 }); drawAdj(); if (e.type == "input") clearTimeout(onEvent.z), onEvent.z = setTimeout(() => refresh(p), 120); return;
    }
    if (e.type == "input" && e.target.id == "phq") { q = e.target.value; clearTimeout(onEvent.t); onEvent.t = setTimeout(() => { dep.rerender(true); const n = document.getElementById("phq"); if (n) { n.focus(); n.setSelectionRange(q.length, q.length); } }, 250); }
  }
  /* drag the photo inside the Adjust editor */
  document.addEventListener("pointerdown", e => { if (e.target.id != "phcv" || !pending[adj]) return; drag = { x: e.clientX, y: e.clientY }; e.target.setPointerCapture(e.pointerId); });
  document.addEventListener("pointermove", e => {
    if (!drag || e.target.id != "phcv") return; const p = pending[adj]; if (!p) return;
    const k = p.crop.s / e.target.getBoundingClientRect().width;
    p.crop = fitCrop(p.im, { ...p.crop, x: p.crop.x - (e.clientX - drag.x) * k, y: p.crop.y - (e.clientY - drag.y) * k }); drag = { x: e.clientX, y: e.clientY }; drawAdj();
  });
  document.addEventListener("pointerup", () => { if (drag && pending[adj]) refresh(pending[adj]); drag = null; });
  /* drag and drop onto the upload box */
  document.addEventListener("dragover", e => { const z = e.target.closest && e.target.closest("#phdrop"); if (!z) return; e.preventDefault(); z.classList.add("over"); });
  document.addEventListener("dragleave", e => { const z = e.target.closest && e.target.closest("#phdrop"); if (z) z.classList.remove("over"); });
  document.addEventListener("drop", e => { const z = e.target.closest && e.target.closest("#phdrop"); if (!z) return; e.preventDefault(); z.classList.remove("over"); addFiles(e.dataTransfer && e.dataTransfer.files); });

  return { watch, view, act, onEvent };
}

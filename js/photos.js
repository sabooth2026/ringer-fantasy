/* =====================================================================
   Archer photos, uploaded by commissioners on the Commissioner page
   (Ringer Series tab → 📷 Archer photos).
   Firestore archerPhotos/{name key}: { name, img (small JPEG data URL), at, by }.
   Matched to archers by name, so one photo shows for all of an archer's entries.
   Pages never show photos in youth divisions or Next Gen events.
   (Photos uploaded on Eyes on Score are not used.)
   ===================================================================== */
import { nameKey } from "./series-core.js";

export const PHOTO_COLL = "archerPhotos";
const okImg = s => typeof s == "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 300000;

/* Calls onChange(map) with { nameKey: dataUrl } now and whenever photos change */
export function watchPhotos(fs, db, onChange) {
  return fs.onSnapshot(fs.collection(db, PHOTO_COLL), s => {
    const m = {}; s.docs.forEach(d => { const v = d.data(); if (okImg(v.img)) m[d.id] = v.img; });
    onChange(m);
  }, () => onChange({}));
}

export const photoFor = (map, name) => (map && map[nameKey(name)]) || "";

/* File name → archer name: "Scott_Booth (2).jpg" → "Scott Booth" */
export const nameFromFile = f => String(f || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/\s*\(\d+\)$/, "").replace(/[_.-]+/g, " ").replace(/\s+/g, " ").trim();

/* Square, face-friendly crop (top-centered), 240×240 JPEG */
export async function shrinkPhoto(file, size = 240) {
  const url = URL.createObjectURL(file);
  try {
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That file isn't a photo this browser can open.")); i.src = url; });
    const w = im.naturalWidth, h = im.naturalHeight, s = Math.min(w, h);
    const sx = (w - s) / 2, sy = h > w ? Math.min((h - s) * 0.2, h - s) : 0;   /* portraits: keep the top, where faces are */
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"); g.fillStyle = "#222"; g.fillRect(0, 0, size, size);
    g.drawImage(im, sx, sy, s, s, 0, 0, size, size);
    let q = 0.85, out = c.toDataURL("image/jpeg", q);
    while (out.length > 120000 && q > 0.4) { q -= 0.1; out = c.toDataURL("image/jpeg", q); }
    return out;
  } finally { URL.revokeObjectURL(url); }
}

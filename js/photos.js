/* =====================================================================
   Archer photos, uploaded by commissioners on the Commissioner page
   (Ringer Series tab → 📷 Archer photos).
   Firestore archerPhotos/{name key}: { name, img (small JPEG data URL), at, by }.
   Matched to archers by name, so one photo shows for all of an archer's entries.
   Pages show photos in youth divisions and Next Gen events only when a parent turned on
   "show on the public site" for that photo on My Performance (public: true).
   (Photos uploaded on Eyes on Score are not used.)
   ===================================================================== */
import { nameKey } from "./series-core.js";

export const PHOTO_COLL = "archerPhotos";
const okImg = s => typeof s == "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 300000;

/* Calls onChange(map) with { nameKey: dataUrl } now and whenever photos change */
export function watchPhotos(fs, db, onChange) {
  return fs.onSnapshot(fs.collection(db, PHOTO_COLL), s => {
    const m = {}; s.docs.forEach(d => { const v = d.data(); if (okImg(v.img)) { m[d.id] = v.img; if (v.public === true) m["pub:" + d.id] = true; } });
    onChange(m);
  }, () => onChange({}));
}

export const photoFor = (map, name) => (map && map[nameKey(name)]) || "";
/* Youth archers' photos show on public pages only when a parent chose to show them (public: true) */
export const youthPhotoFor = (map, name) => (map && map["pub:" + nameKey(name)] && map[nameKey(name)]) || "";

/* File name → archer name: "Scott_Booth (2).jpg" → "Scott Booth" */
export const nameFromFile = f => String(f || "").replace(/\.[a-z0-9]{2,5}$/i, "").replace(/\s*\(\d+\)$/, "").replace(/[_.-]+/g, " ").replace(/\s+/g, " ").trim();

/* ---------- uploading: open a photo, find the face, crop a square around it ---------- */
export function loadImage(file) {
  const url = URL.createObjectURL(file);
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => { URL.revokeObjectURL(url); rej(new Error("That file isn't a photo this browser can open.")); }; i.src = url; });
}

/* Face finder: the browser's own if it has one, else Google's MediaPipe face detector (loaded once, only on the Commissioner page) */
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";
let detP = null;
function detector() {
  return detP || (detP = (async () => {
    if ("FaceDetector" in window) { try { const fd = new window.FaceDetector({ fastMode: false, maxDetectedFaces: 5 }); return async im => (await fd.detect(im)).map(f => f.boundingBox); } catch {} }
    const V = await import(MP + "/vision_bundle.mjs");
    const files = await V.FilesetResolver.forVisionTasks(MP + "/wasm");
    const fd = await V.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: "IMAGE", minDetectionConfidence: 0.4 });
    return async im => fd.detect(im).detections.map(d => { const b = d.boundingBox; return { x: b.originX, y: b.originY, width: b.width, height: b.height }; });
  })().catch(() => null));
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* A square crop { x, y, s } in the photo's pixels: around the largest face (head and shoulders), or top-centered if no face is found */
export async function autoCrop(im) {
  const W = im.naturalWidth, H = im.naturalHeight, M = Math.min(W, H);
  let f = null;
  try { const det = await detector(); if (det) { const L = await det(im); f = (L || []).sort((a, b) => b.width * b.height - a.width * a.height)[0] || null; } } catch {}
  if (!f || !(f.width > 4)) return { x: (W - M) / 2, y: H > W ? Math.min((H - M) * 0.2, H - M) : 0, s: M, face: false };
  const s = clamp(Math.max(f.width, f.height) * 2.3, Math.min(M, f.width * 1.2), M);
  const cx = f.x + f.width / 2, cy = f.y + f.height * 0.55;   /* a little below the eyes, so the face sits in the middle */
  return { x: clamp(cx - s / 2, 0, W - s), y: clamp(cy - s / 2, 0, H - s), s, face: true };
}
/* Keep a crop inside the photo */
export function fitCrop(im, c) {
  const W = im.naturalWidth, H = im.naturalHeight, M = Math.min(W, H), s = clamp(c.s, Math.min(40, M), M);
  return { ...c, s, x: clamp(c.x, 0, W - s), y: clamp(c.y, 0, H - s) };
}
/* The cropped square as a small JPEG */
export function renderCrop(im, c, size = 240) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const g = cv.getContext("2d"); g.fillStyle = "#222"; g.fillRect(0, 0, size, size);
  g.drawImage(im, c.x, c.y, c.s, c.s, 0, 0, size, size);
  let q = 0.85, out = cv.toDataURL("image/jpeg", q);
  while (out.length > 120000 && q > 0.4) { q -= 0.1; out = cv.toDataURL("image/jpeg", q); }
  return out;
}

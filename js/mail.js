/* =====================================================================
   Sending emails through the commissioner's Google Apps Script
   (apps-script/ringer-email.gs, sends from their Gmail).
   The script's web app URL is saved on the Commissioner page:
   Firestore series/{seriesId}/settings/mail { url }.
   The script decides every recipient; the site only says which email
   to send and passes a link token or form details.
   ===================================================================== */
/* Personal accounts: script.google.com/macros/s/…/exec; Google Workspace accounts: script.google.com/a/macros/<domain>/s/…/exec */
const OK_URL = /^https:\/\/script\.google(usercontent)?\.com\/(a\/macros\/[A-Za-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/;
export const okMailUrl = u => OK_URL.test(String(u || "").trim());

export function watchMail(fs, db, seriesId, cb) {
  return fs.onSnapshot(fs.doc(db, "series", seriesId, "settings", "mail"), s => { const u = s.exists() ? s.data().url : ""; cb(okMailUrl(u) ? u : ""); }, () => cb(""));
}
export async function getMailUrl(fs, db, seriesId) {
  try { const s = await fs.getDoc(fs.doc(db, "series", seriesId, "settings", "mail")); const u = s.exists() ? s.data().url : ""; return okMailUrl(u) ? u : ""; } catch { return ""; }
}

/* Returns { ok, error? }. Sent as text/plain so the browser doesn't need a CORS preflight. */
export async function sendMail(url, type, data) {
  if (!okMailUrl(url)) return { ok: false, error: "Email isn't set up yet." };
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ type, ...data }), redirect: "follow" });
    const j = await r.json().catch(() => null);
    return j && typeof j.ok == "boolean" ? j : { ok: false, error: "The email service didn't answer properly." };
  } catch { return { ok: false, error: "Couldn't reach the email service." }; }
}

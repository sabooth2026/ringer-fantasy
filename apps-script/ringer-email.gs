/* =====================================================================
   texasringer.live email sender (Google Apps Script, sends from your Gmail)

   YOUR ADDRESS: scott@texasringer.com (set in SITE_EMAIL below)
   - If scott@texasringer.com is a Google (Workspace) account you sign in to Gmail with:
     sign in to script.google.com AS scott@texasringer.com for the setup. Emails then come from it.
   - If it's email hosted somewhere else (GoDaddy, Outlook, etc.): set it up in your Gmail as
     "Send mail as" (Gmail → Settings → Accounts → Send mail as → Add another email address),
     then in this file delete the two slashes in front of the GmailApp line in send_() and put
     two slashes in front of the MailApp line. Emails then come from scott@texasringer.com
     through your Gmail. (Google will ask for wider Gmail permission when you authorize.)
   Either way, alerts and copies go to SITE_EMAIL and replies come back to it.

   SETUP (one time)
   1. Go to script.google.com → New project. Delete what's there and paste this whole file.
   2. Pick "authorize" in the menu next to ▶ Run, click Run, then Review permissions → choose your
      account → Advanced → Go to project (unsafe) → Allow. (This gives it permission to send email.)
   3. Click Deploy → New deployment → gear icon → Web app.
        Execute as: Me      Who has access: Anyone
      Click Deploy.
   4. Copy the Web app URL (ends in /exec).
   5. On texasringer.live: Commissioner → Ringer Series → Stops → ✉️ Sending emails →
      paste the URL → Save → Send a test email.

   WHO GETS WHAT (the website can never choose a recipient)
   - test, hostRequest, hostSigned  → only you (SITE_EMAIL)
   - targetOrder                    → only the target company email saved on the Commissioner page
                                      (series settings), with Reply-To set to the customer; you get a copy
   - hostInvite, hostCountersigned  → only the host email stored with that agreement link
                                      (a stop's, or a host request's)
   - hostInsurance                  → only the host email stored with that insurance upload link
   Each kind is limited per hour, so a flood of requests can't use up your Gmail.

   If you change this code later: Deploy → Manage deployments → ✏️ → Version: New version → Deploy
   (the URL stays the same).
   ===================================================================== */

const SITE = "https://texasringer.live/";
const PROJECT = "ringer-fantasy";
const SERIES = "ringer-series-2027";
const FROM_NAME = "The Ringer Series";
const SITE_EMAIL = "scott@texasringer.com";   // alerts and copies go here; replies come back here
const LIMITS = { test: 10, hostRequest: 20, hostSigned: 30, targetOrder: 20, hostInvite: 40, hostCountersigned: 40, hostInsurance: 40 };   // per hour

function doPost(e) {
  let out;
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const type = String(d.type || "");
    if (!LIMITS[type]) throw new Error("Unknown email type");
    if (!underLimit_(type)) throw new Error("Too many emails right now. Try again later.");
    out = HANDLERS[type](d) || { ok: true };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
/* Run this once from the editor (pick "authorize" next to ▶ Run, then click Run) to give the script
   permission to send email and read the site's data. Then redeploy: Deploy → Manage deployments → ✏️ →
   Version: New version → Deploy. */
function authorize() {
  const left = MailApp.getRemainingDailyQuota();
  UrlFetchApp.fetch(SITE, { muteHttpExceptions: true });
  Logger.log("All set. Emails left today: " + left);
}
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, service: "texasringer.live email" })).setMimeType(ContentService.MimeType.JSON);
}

const HANDLERS = {
  test: function () {
    send_({ to: admin_(), subject: "Test email from texasringer.live", html: p_("Emails from texasringer.live are working. They're sent from this Gmail account.") });
  },

  /* "Want to host a stop?" form → you */
  hostRequest: function (d) {
    const r = d.request || {};
    const YN = { yes: "Yes", no: "No", unsure: "Not sure" };
    const rows = [["Name", r.name], ["Club or shop", r.club], ["Email", r.email], ["Phone", r.phone], ["City", r.city], ["Website", r.web],
      ["Bales", r.bales], ["Archers per bale", r.perBale], ["Dates", r.dates], ["Shooting lines", r.lines],
      ["Indoor 18m", YN[r.indoor]], ["Hosted before", YN[r.hosted]], ["Insurance", YN[r.insured]], [r.kind == "info" ? "Question" : "Notes", r.notes]];
    send_({ to: admin_(), replyTo: okEmail_(r.email) ? r.email : "",
      subject: (r.kind == "info" ? "Question" : "Host request") + " from " + clip_(r.name, 60) + (r.club ? " (" + clip_(r.club, 60) + ")" : ""),
      html: p_(r.kind == "info" ? "Someone asked about The Ringer Series:" : "Someone wants to host a Ringer Series stop:") + table_(rows) +
        p_('<a href="' + SITE + 'commish/#series/requests">Open host requests on the Commissioner page</a>. Reply to this email to answer them.') });
  },

  /* Host signed their agreement → you */
  hostSigned: function (d) {
    const s = fsGet_("hostSignatures/" + token_(d.token));
    if (!s || !s.host) throw new Error("No signed agreement for that link");
    const F = s.fill || {}, H = s.host;
    send_({ to: admin_(), replyTo: okEmail_(H.email) ? H.email : "",
      subject: "Host signed: " + clip_(F["STOP NAME"] || "a Ringer Series stop", 100),
      html: p_(esc_(H.name) + (H.title ? ", " + esc_(H.title) : "") + " signed the host agreement for <b>" + esc_(F["STOP NAME"] || "their stop") + "</b>" + (F["CLUB NAME"] ? " (" + esc_(F["CLUB NAME"]) + ")" : "") + ".") +
        p_('Countersign it on the stop\'s Host agreement tab: <a href="' + SITE + 'commish/#s:' + encodeURIComponent(s.stop || "") + '/host">open it</a>.') });
  },

  /* Commissioner sends a stop's signing link → the host on that link */
  hostInvite: function (d) {
    const t = token_(d.token), iv = fsGet_("hostInvites/" + t);
    if (!iv) throw new Error("That signing link doesn't exist");
    const F = iv.fill || {}, to = F["HOST EMAIL"];
    if (!okEmail_(to)) throw new Error("This stop has no host email");
    if (!once_("inv:" + t, 5)) throw new Error("This link was already emailed several times today");
    const first = String(F["HOST NAME"] || "").split(/\s+/)[0] || "there", link = SITE + "host/#" + t, again = !!d.again;
    const fromRequest = !!iv.request;   /* made from a host request, before the stop is set up */
    send_({ to: to, bcc: admin_(), replyTo: admin_(),
      subject: (again ? "Reminder: " : "") + "Ringer Series host agreement: " + clip_(F["STOP NAME"] || "your stop", 100),
      html: p_("Hi " + esc_(first) + ",") +
        (again ? p_("Just a reminder about the Ringer Series host agreement for <b>" + esc_(F["STOP NAME"] || "your stop") + "</b>. When you have a minute, please read and sign it here:")
          : fromRequest ? p_("Thanks for wanting to host <b>" + esc_(F["STOP NAME"] || "a Ringer Series stop") + "</b>! The next step is the Ringer Series host agreement. Please read and sign it here:")
          : p_("Thanks for hosting <b>" + esc_(F["STOP NAME"] || "a Ringer Series stop") + "</b>" + (F["STOP DATE"] ? " on " + esc_(F["STOP DATE"]) : "") + ". Please read and sign the Ringer Series host agreement here:")) +
        button_(link, "Read and sign the agreement") +
        p_("It takes about a minute. This link is just for " + esc_(F["CLUB NAME"] || "your club") + ", so please don't share it. Once you sign, we'll countersign, and you can print or save the signed copy from the same link.") +
        p_("Thanks,<br>The Ringer Series") });
  },

  /* Commissioner countersigned → the host who signed */
  hostCountersigned: function (d) {
    const t = token_(d.token), s = fsGet_("hostSignatures/" + t);
    if (!s || !s.series || !s.host) throw new Error("That agreement isn't countersigned yet");
    if (!okEmail_(s.host.email)) throw new Error("No host email on the signed agreement");
    if (!once_("cs:" + t, 1)) return { ok: true, skipped: true };
    const F = s.fill || {}, first = String(s.host.name || "").split(/\s+/)[0] || "there";
    send_({ to: s.host.email, bcc: admin_(), replyTo: admin_(),
      subject: "Signed: Ringer Series host agreement for " + clip_(F["STOP NAME"] || "your stop", 100),
      html: p_("Hi " + esc_(first) + ",") +
        p_("Your host agreement for <b>" + esc_(F["STOP NAME"] || "your stop") + "</b> is fully signed by you and The Ringer Series. Print it or save it as a PDF for your records:") +
        button_(SITE + "host/#" + t, "Open the signed agreement") + p_("Thanks for hosting!<br>The Ringer Series") });
  },

  /* Commissioner asks a host for their certificate of insurance → the host on that upload link */
  hostInsurance: function (d) {
    const t = token_(d.token), ir = fsGet_("hostInsurance/" + t);
    if (!ir) throw new Error("That insurance link doesn't exist");
    const to = ir.email;
    if (!okEmail_(to)) throw new Error("There's no email for this host");
    if (!once_("ins:" + t, 5)) throw new Error("This link was already emailed several times today");
    const first = String(ir.name || "").split(/\s+/)[0] || "there", again = !!d.again;
    send_({ to: to, bcc: admin_(), replyTo: admin_(),
      subject: (again ? "Reminder: " : "") + "Certificate of insurance" + (ir.club ? " for " + clip_(ir.club, 80) : "") + " · Ringer Series",
      html: p_("Hi " + esc_(first) + ",") +
        p_(again ? "Just a reminder: we still need a copy of your certificate of insurance before your Ringer Series stop."
          : "Thanks for wanting to host a Ringer Series stop" + (ir.club ? " at <b>" + esc_(ir.club) + "</b>" : "") + "! We need a copy of your certificate of insurance before the stop.") +
        p_("You can send it here. A PDF or a clear photo of the certificate is fine:") +
        button_(SITE + "insurance/#" + t, "Send my certificate") +
        p_("This link is just for you, so please don't share it. Only the Ringer Series commissioners can see what you send.") +
        p_("Thanks,<br>The Ringer Series") });
  },

  /* Order form → the target company saved on the Commissioner page (you get a copy) */
  targetOrder: function (d) {
    const tg = fsGet_("series/" + SERIES + "/settings/targets");
    if (!tg || !okEmail_(tg.email)) throw new Error("No target company email is set up");
    const o = d.order || {};
    if (!okEmail_(o.email) || String(o.name || "").trim().length < 2 || !(+o.qty >= 1)) throw new Error("The order is missing details");
    const rows = [["Quantity", clip_(o.qty, 10)], ["Name", o.name], ["Club or shop", o.club], ["Email", o.email], ["Phone", o.phone], ["Ship to", o.address], ["Notes", o.notes]];
    send_({ to: tg.email, bcc: admin_(), replyTo: o.email,
      subject: "Texas Ringer Targets order: " + clip_(o.qty, 10) + " for " + clip_(o.name, 60) + (o.club ? " (" + clip_(o.club, 60) + ")" : ""),
      html: p_("Hello" + (tg.company ? " " + esc_(tg.company) : "") + ",") + p_("A new order for <b>Texas Ringer Targets</b> came in from texasringer.live:") + table_(rows) +
        p_("Reply to this email to reach " + esc_(o.name) + " directly.") });
  },
};

/* ---------- helpers ---------- */
function admin_() { return SITE_EMAIL || Session.getEffectiveUser().getEmail(); }
function send_(m) {
  const opt = { name: FROM_NAME, htmlBody: wrap_(m.html), replyTo: m.replyTo || admin_() };
  if (m.bcc && m.bcc != m.to) opt.bcc = m.bcc;
  MailApp.sendEmail(m.to, m.subject, strip_(m.html), opt);
  // GmailApp.sendEmail(m.to, m.subject, strip_(m.html), Object.assign({ from: SITE_EMAIL }, opt));   // "Send mail as" setup: use this line instead of the one above
}
function underLimit_(type) {
  const c = CacheService.getScriptCache(), k = "n:" + type + ":" + Math.floor(Date.now() / 3600e3), n = +(c.get(k) || 0);
  if (n >= LIMITS[type]) return false;
  c.put(k, String(n + 1), 3700); return true;
}
function once_(key, max) {
  const c = CacheService.getScriptCache(), n = +(c.get(key) || 0);
  if (n >= max) return false;
  c.put(key, String(n + 1), 6 * 3600); return true;
}
function token_(t) { t = String(t || ""); if (!/^[A-Za-z0-9_-]{20,64}$/.test(t)) throw new Error("Bad link"); return t; }
function okEmail_(s) { return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(String(s || "")) && String(s).length <= 120; }
function clip_(s, n) { s = String(s == null ? "" : s).replace(/[\r\n]+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; }
function esc_(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function p_(h) { return '<p style="margin:0 0 14px">' + h + "</p>"; }
function button_(href, label) { return '<p style="margin:18px 0 22px"><a href="' + esc_(href) + '" style="background:#e70000;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px;display:inline-block">' + esc_(label) + '</a></p><p style="margin:0 0 14px;font-size:13px;color:#666">Or copy this link: ' + esc_(href) + "</p>"; }
function table_(rows) {
  return '<table style="border-collapse:collapse;margin:0 0 16px;font-size:14px">' + rows.filter(function (r) { return r[1] != null && String(r[1]).trim() !== ""; }).map(function (r) {
    return '<tr><td style="padding:4px 14px 4px 0;color:#666;vertical-align:top;white-space:nowrap">' + esc_(r[0]) + '</td><td style="padding:4px 0;white-space:pre-wrap">' + esc_(clip_(r[1], 2000).replace(/ {2,}/g, " ")) + "</td></tr>";
  }).join("") + "</table>";
}
function wrap_(h) { return '<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#111;max-width:600px">' + h + '<p style="margin:24px 0 0;font-size:12px;color:#888">Sent from texasringer.live</p></div>'; }
function strip_(h) { return String(h).replace(/<br>/g, "\n").replace(/<\/p>/g, "\n\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim(); }

/* Read a public Firestore document (the same data the website reads) */
function fsGet_(path) {
  const url = "https://firestore.googleapis.com/v1/projects/" + PROJECT + "/databases/(default)/documents/" + path.split("/").map(encodeURIComponent).join("/");
  const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (r.getResponseCode() != 200) return null;
  return fields_(JSON.parse(r.getContentText()).fields || {});
}
function fields_(f) { const o = {}; Object.keys(f).forEach(function (k) { o[k] = val_(f[k]); }); return o; }
function val_(v) {
  if (v == null) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return +v.integerValue;
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("nullValue" in v) return null;
  if ("mapValue" in v) return fields_(v.mapValue.fields || {});
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(val_);
  return null;
}
